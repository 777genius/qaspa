//! Claim Service
//!
//! Core business logic for processing faucet claims.

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use rand::Rng;
use shaku::{Component, Interface};
use tracing::{debug, error, info, warn};

use crate::features::abuse_protection::application::ports::{
    AbuseProtectionError, AbuseProtectionServicePort,
};
use crate::features::captcha::application::ports::{CaptchaError, CaptchaVerifierPort};
use crate::features::claim::application::services::transaction_service::{
    TransactionError, TransactionServicePort,
};
use crate::features::claim::domain::{
    Claim, ClaimId, ClaimRepository, ClaimRepositoryError, ClaimStatus,
};
use crate::features::claim::infrastructure::persistence::{PendingTxError, PendingTxRepository};
use crate::features::rate_limit::application::ports::RateLimitError;
use crate::features::rate_limit::application::services::RateLimitServicePort;
use crate::shared::application::ports::EventPublisher;
use crate::shared::domain::events::{
    ClaimCompletedEvent, ClaimFailedEvent, ClaimRequestedEvent, DomainEvent,
};
use crate::shared::domain::value_objects::{Amount, NetworkId, TransactionId, WalletAddress};

/// Claim service port - main interface for processing claims.
#[async_trait]
pub trait ClaimServicePort: Interface + Send + Sync {
    /// Process a new faucet claim request.
    ///
    /// This is the main entry point for claim processing:
    /// 1. Verify CAPTCHA
    /// 2. Check rate limits
    /// 3. Create claim record
    /// 4. Submit transaction
    /// 5. Update claim status
    async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimServiceError>;

    /// Get claim history for an address.
    async fn get_claim_history(
        &self,
        address: &WalletAddress,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimServiceError>;

    /// Get a claim by ID.
    async fn get_claim(&self, claim_id: &ClaimId) -> Result<Option<Claim>, ClaimServiceError>;
}

/// Request to process a new claim.
#[derive(Debug, Clone)]
pub struct ClaimRequest {
    /// Recipient wallet address.
    pub address: WalletAddress,
    /// Network identifier.
    pub network: String,
    /// CAPTCHA token from client.
    pub captcha_token: String,
    /// Client IP address.
    pub ip_address: IpAddr,
    /// Payout amount (from network config).
    pub payout_amount: Amount,
    /// Optional idempotency key to prevent duplicate claims.
    pub idempotency_key: Option<String>,
}

/// Response from successful claim processing.
#[derive(Debug, Clone)]
pub struct ClaimResponse {
    /// The claim ID.
    pub claim_id: ClaimId,
    /// Transaction ID (if successful).
    pub tx_id: Option<String>,
    /// Amount sent.
    pub amount: Amount,
    /// Final status.
    pub status: ClaimStatus,
    /// Human-readable message.
    pub message: String,
}

impl ClaimResponse {
    pub fn success(claim: &Claim, tx_id: &str) -> Self {
        Self {
            claim_id: *claim.id(),
            tx_id: Some(tx_id.to_string()),
            amount: claim.amount(),
            status: ClaimStatus::Completed,
            message: format!(
                "Successfully sent {} sompi. Transaction: {}",
                claim.amount().as_sompi(),
                tx_id
            ),
        }
    }

    pub fn failed(claim: &Claim, reason: &str) -> Self {
        Self {
            claim_id: *claim.id(),
            tx_id: None,
            amount: claim.amount(),
            status: ClaimStatus::Failed,
            message: reason.to_string(),
        }
    }
}

/// Claim service errors.
#[derive(Debug, thiserror::Error)]
pub enum ClaimServiceError {
    /// CAPTCHA verification failed.
    #[error("CAPTCHA verification failed: {0}")]
    CaptchaFailed(String),

    /// Rate limit exceeded.
    #[error("Rate limit exceeded: {0}")]
    RateLimitExceeded(String),

    /// Abuse protection blocked.
    #[error("Abuse protection: {0}")]
    AbuseProtectionBlocked(String),

    /// Transaction failed.
    #[error("Transaction failed: {0}")]
    TransactionFailed(String),

    /// Repository error.
    #[error("Database error: {0}")]
    RepositoryError(String),

    /// Invalid request.
    #[error("Invalid request: {0}")]
    InvalidRequest(String),

    /// Internal error.
    #[error("Internal error: {0}")]
    Internal(String),

    /// Transaction succeeded but failed to persist to database.
    /// Contains the transaction ID so client can verify on blockchain.
    #[error("Transaction {tx_id} succeeded but failed to save: {reason}. Please check blockchain.")]
    PersistenceFailed {
        tx_id: String,
        claim_id: String,
        reason: String,
    },
}

impl From<CaptchaError> for ClaimServiceError {
    fn from(err: CaptchaError) -> Self {
        ClaimServiceError::CaptchaFailed(err.to_string())
    }
}

impl From<RateLimitError> for ClaimServiceError {
    fn from(err: RateLimitError) -> Self {
        ClaimServiceError::RateLimitExceeded(err.to_string())
    }
}

impl From<TransactionError> for ClaimServiceError {
    fn from(err: TransactionError) -> Self {
        ClaimServiceError::TransactionFailed(err.to_string())
    }
}

impl From<ClaimRepositoryError> for ClaimServiceError {
    fn from(err: ClaimRepositoryError) -> Self {
        ClaimServiceError::RepositoryError(err.to_string())
    }
}

impl From<AbuseProtectionError> for ClaimServiceError {
    fn from(err: AbuseProtectionError) -> Self {
        ClaimServiceError::AbuseProtectionBlocked(err.to_string())
    }
}

/// Maximum delay between retries in milliseconds.
const MAX_RETRY_DELAY_MS: u64 = 2000;

/// Maximum retries for critical DB operations (transaction persistence).
const CRITICAL_MAX_RETRIES: u32 = 5;

/// Claim service implementation.
#[derive(Component)]
#[shaku(interface = ClaimServicePort)]
pub struct ClaimService {
    #[shaku(inject)]
    captcha_verifier: Arc<dyn CaptchaVerifierPort>,

    #[shaku(inject)]
    rate_limit_service: Arc<dyn RateLimitServicePort>,

    #[shaku(inject)]
    abuse_protection: Arc<dyn AbuseProtectionServicePort>,

    #[shaku(inject)]
    transaction_service: Arc<dyn TransactionServicePort>,

    #[shaku(inject)]
    claim_repository: Arc<dyn ClaimRepository>,

    #[shaku(inject)]
    pending_tx_repo: Arc<dyn PendingTxRepository>,

    #[shaku(inject)]
    event_publisher: Arc<dyn EventPublisher>,
}

impl ClaimService {
    /// Save claim with retry logic for transient failures.
    async fn save_with_retry(
        &self,
        claim: &Claim,
        max_retries: u32,
    ) -> Result<(), ClaimRepositoryError> {
        let mut last_error = None;

        for attempt in 0..max_retries {
            match self.claim_repository.save(claim).await {
                Ok(()) => return Ok(()),
                Err(e) => {
                    warn!(
                        "Failed to save claim {} (attempt {}/{}): {}",
                        claim.id().to_string(),
                        attempt + 1,
                        max_retries,
                        e
                    );
                    last_error = Some(e);

                    // Exponential backoff with jitter to prevent thundering herd
                    if attempt + 1 < max_retries {
                        let base_delay = (1u64 << attempt) * 100;
                        let jitter = rand::thread_rng().gen_range(0..100);
                        let delay = std::cmp::min(base_delay + jitter, MAX_RETRY_DELAY_MS);
                        tokio::time::sleep(tokio::time::Duration::from_millis(delay)).await;
                    }
                }
            }
        }

        Err(last_error.unwrap_or_else(|| {
            ClaimRepositoryError::query("Unknown error during save")
        }))
    }
}

#[async_trait]
impl ClaimServicePort for ClaimService {
    async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimServiceError> {
        debug!(
            "Processing claim for address {} on network {} from IP {}",
            request.address.as_str(),
            request.network,
            request.ip_address
        );

        // 1. Verify CAPTCHA
        debug!("Verifying CAPTCHA token");
        let captcha_result = self
            .captcha_verifier
            .verify(&request.captcha_token, Some(request.ip_address))
            .await?;

        if !captcha_result.is_valid() {
            debug!("CAPTCHA verification failed for IP {}", request.ip_address);
            return Err(ClaimServiceError::CaptchaFailed(
                captcha_result
                    .error_codes
                    .first()
                    .cloned()
                    .unwrap_or_else(|| "Invalid CAPTCHA".to_string()),
            ));
        }

        // 2. Check abuse protection (VPN/Proxy/Tor, daily/weekly caps, cooldown)
        debug!("Checking abuse protection");
        let abuse_check = self
            .abuse_protection
            .check_claim_allowed(request.ip_address, &request.address, &request.network)
            .await?;

        if !abuse_check.allowed {
            debug!(
                "Abuse protection blocked {} / {}: {:?}",
                request.ip_address,
                request.address.as_str(),
                abuse_check.denial_reason
            );
            let reason = abuse_check
                .denial_reason
                .map(|r| r.to_string())
                .unwrap_or_else(|| "Request blocked".to_string());
            return Err(ClaimServiceError::AbuseProtectionBlocked(reason));
        }

        // 3. Check rate limits (Redis-based, backward compat)
        debug!("Checking rate limits");
        let rate_limit_result = self
            .rate_limit_service
            .check_claim_allowed(request.ip_address, &request.address, &request.network)
            .await?;

        if !rate_limit_result.allowed {
            debug!(
                "Rate limit exceeded for {} / {}",
                request.ip_address,
                request.address.as_str()
            );
            return Err(ClaimServiceError::RateLimitExceeded(
                rate_limit_result
                    .message
                    .unwrap_or_else(|| "Rate limit exceeded".to_string()),
            ));
        }

        // 3. Check idempotency key (if provided)
        if let Some(ref key) = request.idempotency_key {
            debug!("Checking idempotency key: {}", key);
            if let Some(existing_claim) = self.claim_repository.find_by_idempotency_key(key).await? {
                debug!(
                    "Found existing claim {} for idempotency key",
                    existing_claim.id().to_string()
                );
                // Return existing claim result
                if let Some(tx_id) = existing_claim.transaction_id() {
                    return Ok(ClaimResponse::success(&existing_claim, tx_id.as_str()));
                } else if existing_claim.status() == ClaimStatus::Failed {
                    return Ok(ClaimResponse::failed(
                        &existing_claim,
                        existing_claim.failure_reason().unwrap_or("Unknown error"),
                    ));
                }
                // Claim is still pending/processing - return current state
                return Ok(ClaimResponse {
                    claim_id: *existing_claim.id(),
                    tx_id: None,
                    amount: existing_claim.amount(),
                    status: existing_claim.status(),
                    message: "Claim is being processed".to_string(),
                });
            }
        }

        // 4. Create claim record directly in Processing state
        // (Combining pending + processing into single atomic save to prevent partial state)
        debug!("Creating claim record");

        // Parse network ID
        let network_id = NetworkId::from_string(&request.network)
            .ok_or_else(|| ClaimServiceError::InvalidRequest(
                format!("Invalid network: {}", request.network)
            ))?;

        let mut claim = Claim::new(
            request.address.clone(),
            request.payout_amount,
            network_id,
            request.ip_address,
            request.idempotency_key.clone(),
        );

        // Immediately mark as processing before first save
        // This ensures we don't have a stale "pending" record if we crash after save
        if let Err(e) = claim.start_processing() {
            warn!("Failed to mark claim as processing: {}", e);
        }

        // Single atomic save in Processing state
        // Handle race condition: another request may have already created claim with same idempotency key
        match self.claim_repository.save(&claim).await {
            Ok(()) => {
                // Success - claim saved, continue
            }
            Err(ClaimRepositoryError::DuplicateIdempotencyKey) => {
                // Race condition: another request already created claim with this key
                if let Some(ref key) = request.idempotency_key {
                    debug!(
                        "Idempotency race detected for key {}, fetching existing claim",
                        key
                    );
                    if let Some(existing) = self
                        .claim_repository
                        .find_by_idempotency_key(key)
                        .await?
                    {
                        // Return response based on existing claim's status
                        return match existing.status() {
                            ClaimStatus::Completed => {
                                if let Some(tx_id) = existing.transaction_id() {
                                    Ok(ClaimResponse::success(&existing, tx_id.as_str()))
                                } else {
                                    Ok(ClaimResponse::failed(&existing, "Completed without tx_id"))
                                }
                            }
                            ClaimStatus::Failed => {
                                Ok(ClaimResponse::failed(
                                    &existing,
                                    existing.failure_reason().unwrap_or("Unknown error"),
                                ))
                            }
                            _ => {
                                // Still processing
                                Ok(ClaimResponse {
                                    claim_id: *existing.id(),
                                    tx_id: None,
                                    amount: existing.amount(),
                                    status: existing.status(),
                                    message: "Claim is being processed".to_string(),
                                })
                            }
                        };
                    }
                }
                // Shouldn't happen, but handle gracefully
                return Err(ClaimServiceError::Internal(
                    "Idempotency conflict but existing claim not found".into(),
                ));
            }
            Err(e) => return Err(e.into()),
        }

        // Publish ClaimRequested event (after save to ensure claim exists)
        let requested_event = DomainEvent::ClaimRequested(ClaimRequestedEvent {
            claim_id: claim.id().to_string(),
            address: request.address.as_str().to_string(),
            amount: request.payout_amount.as_sompi(),
            network: request.network.clone(),
            ip_address: request.ip_address.to_string(),
            timestamp: chrono::Utc::now(),
        });
        if let Err(e) = self.event_publisher.publish(requested_event).await {
            warn!("Failed to publish ClaimRequested event: {}", e);
        }

        // 5. Check for pending transaction (WAL recovery)
        // If a previous attempt sent the TX but failed to persist, recover here
        if let Ok(Some(pending)) = self
            .pending_tx_repo
            .find_by_claim_id(*claim.id().as_uuid())
            .await
        {
            info!(
                "Found pending TX {} for claim {}, recovering",
                pending.tx_id,
                claim.id()
            );

            // Transaction was already sent - complete the claim
            // Validate TX ID from database (should always be valid, but defense in depth)
            let tx_id = match TransactionId::new(&pending.tx_id) {
                Ok(id) => id,
                Err(e) => {
                    error!(
                        "Invalid TX ID in pending_transactions table: {} - {}",
                        pending.tx_id, e
                    );
                    // Use unchecked as last resort - data is from our DB
                    TransactionId::new_unchecked(pending.tx_id.clone())
                }
            };
            if let Err(e) = claim.mark_submitted(tx_id) {
                warn!("Failed to mark claim as submitted during recovery: {}", e);
            }
            if let Err(e) = claim.complete() {
                warn!("Failed to mark claim as completed during recovery: {}", e);
            }

            // Try to persist (best effort - TX is already done)
            if let Err(e) = self.claim_repository.save(&claim).await {
                warn!("Failed to save recovered claim: {}", e);
            }

            // Confirm the pending TX
            let _ = self.pending_tx_repo.confirm(*claim.id().as_uuid()).await;

            return Ok(ClaimResponse::success(&claim, &pending.tx_id));
        }

        // 6. Submit transaction
        debug!("Submitting transaction");
        let tx_result = self
            .transaction_service
            .send_payout(&request.address, request.payout_amount, &request.network)
            .await;

        match tx_result {
            Ok(tx_id) => {
                // 6a. Log pending TX immediately (WAL - Write-Ahead Log)
                // This allows recovery if persistence fails after TX submission
                if let Err(e) = self
                    .pending_tx_repo
                    .log_pending(*claim.id().as_uuid(), tx_id.as_str())
                    .await
                {
                    // Non-fatal: we can still try to persist the claim
                    warn!("Failed to log pending TX: {}", e);
                }

                // 6b. Update claim to completed with retry logic
                if let Err(e) = claim.mark_submitted(tx_id.clone()) {
                    warn!("Failed to mark claim as submitted: {}", e);
                }
                if let Err(e) = claim.complete() {
                    warn!("Failed to mark claim as completed: {}", e);
                }

                // Critical: persist the transaction ID with aggressive retry
                let save_result = self.save_with_retry(&claim, CRITICAL_MAX_RETRIES).await;
                if let Err(e) = &save_result {
                    // Transaction succeeded but DB update failed after all retries
                    // The pending_tx record allows recovery on next attempt
                    error!(
                        "CRITICAL: Transaction {} succeeded but failed to persist claim {} after {} retries: {}. Pending TX logged for recovery.",
                        tx_id.as_str(),
                        claim.id().to_string(),
                        CRITICAL_MAX_RETRIES,
                        e
                    );

                    // Publish event before returning error (best effort)
                    let completed_event = DomainEvent::ClaimCompleted(ClaimCompletedEvent {
                        claim_id: claim.id().to_string(),
                        tx_id: tx_id.as_str().to_string(),
                        amount: request.payout_amount.as_sompi(),
                        timestamp: chrono::Utc::now(),
                    });
                    if let Err(pub_err) = self.event_publisher.publish(completed_event).await {
                        error!("Failed to publish completion event: {}", pub_err);
                    }

                    // Return error with TX ID so client can verify on blockchain
                    return Err(ClaimServiceError::PersistenceFailed {
                        tx_id: tx_id.as_str().to_string(),
                        claim_id: claim.id().to_string(),
                        reason: e.to_string(),
                    });
                }

                // Confirm the pending TX (success path)
                let _ = self.pending_tx_repo.confirm(*claim.id().as_uuid()).await;

                info!(
                    "Claim {} completed with tx {}",
                    claim.id().to_string(),
                    tx_id.as_str()
                );

                // Publish ClaimCompleted event
                let completed_event = DomainEvent::ClaimCompleted(ClaimCompletedEvent {
                    claim_id: claim.id().to_string(),
                    tx_id: tx_id.as_str().to_string(),
                    amount: request.payout_amount.as_sompi(),
                    timestamp: chrono::Utc::now(),
                });
                if let Err(e) = self.event_publisher.publish(completed_event).await {
                    warn!("Failed to publish ClaimCompleted event: {}", e);
                }

                Ok(ClaimResponse::success(&claim, tx_id.as_str()))
            }
            Err(e) => {
                // 6b. Update claim to failed with retry
                if let Err(fail_err) = claim.fail(e.to_string()) {
                    warn!("Failed to mark claim as failed: {}", fail_err);
                }
                if let Err(save_err) = self.save_with_retry(&claim, 3).await {
                    warn!("Failed to persist failed claim state: {}", save_err);
                }

                error!("Claim {} failed: {}", claim.id().to_string(), e);

                // Publish ClaimFailed event
                let failed_event = DomainEvent::ClaimFailed(ClaimFailedEvent {
                    claim_id: claim.id().to_string(),
                    reason: e.to_string(),
                    error_code: None,
                    timestamp: chrono::Utc::now(),
                });
                if let Err(pub_err) = self.event_publisher.publish(failed_event).await {
                    warn!("Failed to publish ClaimFailed event: {}", pub_err);
                }

                Err(ClaimServiceError::TransactionFailed(e.to_string()))
            }
        }
    }

    async fn get_claim_history(
        &self,
        address: &WalletAddress,
        limit: u32,
    ) -> Result<Vec<Claim>, ClaimServiceError> {
        self.claim_repository
            .find_by_address(address, limit)
            .await
            .map_err(ClaimServiceError::from)
    }

    async fn get_claim(&self, claim_id: &ClaimId) -> Result<Option<Claim>, ClaimServiceError> {
        self.claim_repository
            .find_by_id(claim_id)
            .await
            .map_err(ClaimServiceError::from)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_claim_response_success() {
        let claim = Claim::new(
            WalletAddress::new_unchecked("kaspatest:test".to_string()),
            Amount::from_sompi(1_000_000_000),
            NetworkId::Testnet(10),
            "127.0.0.1".parse().unwrap(),
            None,
        );

        let response = ClaimResponse::success(&claim, "tx123");
        assert!(response.tx_id.is_some());
        assert_eq!(response.status, ClaimStatus::Completed);
    }

    #[test]
    fn test_claim_response_failed() {
        let claim = Claim::new(
            WalletAddress::new_unchecked("kaspatest:test".to_string()),
            Amount::from_sompi(1_000_000_000),
            NetworkId::Testnet(10),
            "127.0.0.1".parse().unwrap(),
            None,
        );

        let response = ClaimResponse::failed(&claim, "Insufficient funds");
        assert!(response.tx_id.is_none());
        assert_eq!(response.status, ClaimStatus::Failed);
        assert!(response.message.contains("Insufficient"));
    }
}
