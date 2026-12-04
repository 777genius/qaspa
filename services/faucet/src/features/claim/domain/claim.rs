//! Claim entity (Aggregate Root)

use std::net::IpAddr;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::shared::domain::value_objects::{Amount, NetworkId, TransactionId, WalletAddress};

use super::claim_id::ClaimId;
use super::claim_status::ClaimStatus;
use super::errors::ClaimError;

/// Faucet claim entity - the aggregate root.
///
/// Represents a request for faucet funds with full lifecycle tracking.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claim {
    /// Unique claim identifier
    id: ClaimId,
    /// Recipient wallet address
    wallet_address: WalletAddress,
    /// Amount to send
    amount: Amount,
    /// Target network
    network: NetworkId,
    /// Current claim status
    status: ClaimStatus,
    /// Requester's IP address
    ip_address: IpAddr,
    /// Transaction ID (set when submitted)
    transaction_id: Option<TransactionId>,
    /// Failure reason (set when failed/rejected)
    failure_reason: Option<String>,
    /// Creation timestamp
    created_at: DateTime<Utc>,
    /// Last update timestamp
    updated_at: DateTime<Utc>,
    /// Completion timestamp
    completed_at: Option<DateTime<Utc>>,
    /// Idempotency key to prevent duplicate claims
    idempotency_key: Option<String>,
}

impl Claim {
    /// Create a new pending claim.
    pub fn new(
        wallet_address: WalletAddress,
        amount: Amount,
        network: NetworkId,
        ip_address: IpAddr,
        idempotency_key: Option<String>,
    ) -> Self {
        let now = Utc::now();
        Self {
            id: ClaimId::new(),
            wallet_address,
            amount,
            network,
            status: ClaimStatus::Pending,
            ip_address,
            transaction_id: None,
            failure_reason: None,
            created_at: now,
            updated_at: now,
            completed_at: None,
            idempotency_key,
        }
    }

    /// Reconstruct from persistence (for repository use).
    #[allow(clippy::too_many_arguments)]
    pub fn reconstruct(
        id: ClaimId,
        wallet_address: WalletAddress,
        amount: Amount,
        network: NetworkId,
        status: ClaimStatus,
        ip_address: IpAddr,
        transaction_id: Option<TransactionId>,
        failure_reason: Option<String>,
        created_at: DateTime<Utc>,
        updated_at: DateTime<Utc>,
        completed_at: Option<DateTime<Utc>>,
        idempotency_key: Option<String>,
    ) -> Self {
        Self {
            id,
            wallet_address,
            amount,
            network,
            status,
            ip_address,
            transaction_id,
            failure_reason,
            created_at,
            updated_at,
            completed_at,
            idempotency_key,
        }
    }

    // === Getters ===

    pub fn id(&self) -> &ClaimId {
        &self.id
    }

    pub fn wallet_address(&self) -> &WalletAddress {
        &self.wallet_address
    }

    pub fn amount(&self) -> Amount {
        self.amount
    }

    pub fn network(&self) -> &NetworkId {
        &self.network
    }

    pub fn status(&self) -> ClaimStatus {
        self.status
    }

    pub fn ip_address(&self) -> IpAddr {
        self.ip_address
    }

    pub fn transaction_id(&self) -> Option<&TransactionId> {
        self.transaction_id.as_ref()
    }

    pub fn failure_reason(&self) -> Option<&str> {
        self.failure_reason.as_deref()
    }

    pub fn created_at(&self) -> DateTime<Utc> {
        self.created_at
    }

    pub fn updated_at(&self) -> DateTime<Utc> {
        self.updated_at
    }

    pub fn completed_at(&self) -> Option<DateTime<Utc>> {
        self.completed_at
    }

    pub fn idempotency_key(&self) -> Option<&str> {
        self.idempotency_key.as_deref()
    }

    // === State transitions ===

    /// Mark claim as processing.
    pub fn start_processing(&mut self) -> Result<(), ClaimError> {
        self.transition_to(ClaimStatus::Processing)?;
        Ok(())
    }

    /// Mark transaction as submitted.
    pub fn mark_submitted(&mut self, tx_id: TransactionId) -> Result<(), ClaimError> {
        self.transition_to(ClaimStatus::Submitted)?;
        self.transaction_id = Some(tx_id);
        Ok(())
    }

    /// Mark claim as completed successfully.
    pub fn complete(&mut self) -> Result<(), ClaimError> {
        if self.transaction_id.is_none() {
            return Err(ClaimError::invariant("Cannot complete without transaction ID"));
        }
        self.transition_to(ClaimStatus::Completed)?;
        self.completed_at = Some(Utc::now());
        Ok(())
    }

    /// Mark claim as failed.
    pub fn fail(&mut self, reason: impl Into<String>) -> Result<(), ClaimError> {
        if self.status.is_terminal() {
            return Err(ClaimError::invalid_transition(self.status, ClaimStatus::Failed));
        }
        self.status = ClaimStatus::Failed;
        self.failure_reason = Some(reason.into());
        self.updated_at = Utc::now();
        Ok(())
    }

    /// Reject claim (e.g., rate limit exceeded).
    pub fn reject(&mut self, reason: impl Into<String>) -> Result<(), ClaimError> {
        if self.status != ClaimStatus::Pending {
            return Err(ClaimError::invalid_transition(self.status, ClaimStatus::Rejected));
        }
        self.status = ClaimStatus::Rejected;
        self.failure_reason = Some(reason.into());
        self.updated_at = Utc::now();
        Ok(())
    }

    /// Perform a status transition with validation.
    fn transition_to(&mut self, next: ClaimStatus) -> Result<(), ClaimError> {
        if !self.status.can_transition_to(next) {
            return Err(ClaimError::invalid_transition(self.status, next));
        }
        self.status = next;
        self.updated_at = Utc::now();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    fn test_claim() -> Claim {
        Claim::new(
            WalletAddress::new_unchecked(
                "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
            ),
            Amount::from_kaspa(10),
            NetworkId::Testnet(10),
            IpAddr::V4(Ipv4Addr::new(127, 0, 0, 1)),
            None,
        )
    }

    #[test]
    fn test_new_claim_is_pending() {
        let claim = test_claim();
        assert_eq!(claim.status(), ClaimStatus::Pending);
        assert!(claim.transaction_id().is_none());
        assert!(claim.failure_reason().is_none());
        assert!(claim.completed_at().is_none());
    }

    #[test]
    fn test_successful_claim_flow() {
        let mut claim = test_claim();

        // Start processing
        assert!(claim.start_processing().is_ok());
        assert_eq!(claim.status(), ClaimStatus::Processing);

        // Submit transaction
        let tx_id = TransactionId::new_unchecked(
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        );
        assert!(claim.mark_submitted(tx_id).is_ok());
        assert_eq!(claim.status(), ClaimStatus::Submitted);
        assert!(claim.transaction_id().is_some());

        // Complete
        assert!(claim.complete().is_ok());
        assert_eq!(claim.status(), ClaimStatus::Completed);
        assert!(claim.completed_at().is_some());
    }

    #[test]
    fn test_reject_pending_claim() {
        let mut claim = test_claim();
        assert!(claim.reject("Rate limit exceeded").is_ok());
        assert_eq!(claim.status(), ClaimStatus::Rejected);
        assert_eq!(claim.failure_reason(), Some("Rate limit exceeded"));
    }

    #[test]
    fn test_cannot_reject_non_pending() {
        let mut claim = test_claim();
        claim.start_processing().unwrap();
        assert!(claim.reject("Too late").is_err());
    }

    #[test]
    fn test_fail_processing_claim() {
        let mut claim = test_claim();
        claim.start_processing().unwrap();
        assert!(claim.fail("Node connection failed").is_ok());
        assert_eq!(claim.status(), ClaimStatus::Failed);
        assert_eq!(claim.failure_reason(), Some("Node connection failed"));
    }

    #[test]
    fn test_cannot_complete_without_tx_id() {
        let mut claim = test_claim();
        claim.start_processing().unwrap();
        // Skip mark_submitted
        let result = claim.transition_to(ClaimStatus::Submitted);
        assert!(result.is_ok());
        // Try to complete without transaction_id
        let result = claim.complete();
        assert!(result.is_err());
    }

    #[test]
    fn test_invalid_transition() {
        let mut claim = test_claim();
        // Cannot go directly to Completed
        let result = claim.transition_to(ClaimStatus::Completed);
        assert!(result.is_err());
    }
}
