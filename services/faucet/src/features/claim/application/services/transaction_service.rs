//! Transaction Service
//!
//! Handles creating and submitting transactions to the Kaspa network.
//! Supports multiple networks via KaspaRegistry.
//!
//! # UTXO Locking
//!
//! Uses UtxoLockManager to prevent double-spend vulnerabilities when
//! multiple concurrent requests try to use the same UTXOs.

use std::sync::Arc;

use async_trait::async_trait;
use shaku::{Component, Interface};
use tracing::{debug, info};
use uuid::Uuid;

use crate::bootstrap::di::KaspaRegistry;
use crate::features::claim::application::ports::{KaspaNodeError, SignedTransaction};
use crate::features::claim::infrastructure::kaspa::UtxoLockError;
use crate::shared::domain::value_objects::{Amount, TransactionId, WalletAddress};

/// Transaction service port.
#[async_trait]
pub trait TransactionServicePort: Interface + Send + Sync {
    /// Send a payout transaction.
    ///
    /// Builds a transaction, signs it, and submits to the network.
    async fn send_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
    ) -> Result<TransactionId, TransactionError>;

    /// Get the faucet balance for a specific network.
    async fn get_faucet_balance(&self, network: &str) -> Result<u64, TransactionError>;

    /// Check if any Kaspa node is healthy.
    async fn is_healthy(&self) -> bool;
}

/// Transaction service errors.
#[derive(Debug, Clone, thiserror::Error)]
pub enum TransactionError {
    /// Insufficient balance in faucet.
    #[error("Insufficient balance: available {available}, required {required}")]
    InsufficientBalance { available: u64, required: u64 },

    /// Network not configured.
    #[error("Network not configured: {0}")]
    NetworkNotConfigured(String),

    /// Node communication error.
    #[error("Node error: {0}")]
    NodeError(String),

    /// Transaction building failed.
    #[error("Build error: {0}")]
    BuildError(String),

    /// Transaction was rejected.
    #[error("Transaction rejected: {0}")]
    Rejected(String),

    /// UTXOs are locked by another transaction.
    #[error("UTXOs are currently locked: {0}")]
    UtxoLocked(String),

    /// Amount calculation overflow.
    #[error("Amount overflow: values exceed maximum u64")]
    AmountOverflow,
}

impl From<UtxoLockError> for TransactionError {
    fn from(err: UtxoLockError) -> Self {
        TransactionError::UtxoLocked(err.to_string())
    }
}

impl From<KaspaNodeError> for TransactionError {
    fn from(err: KaspaNodeError) -> Self {
        match err {
            KaspaNodeError::ConnectionFailed(msg) => TransactionError::NodeError(msg),
            KaspaNodeError::RpcError(msg) => TransactionError::NodeError(msg),
            KaspaNodeError::TransactionRejected(msg) => TransactionError::Rejected(msg),
            KaspaNodeError::InsufficientFunds => TransactionError::InsufficientBalance {
                available: 0,
                required: 0,
            },
            KaspaNodeError::InvalidAddress(msg) => TransactionError::BuildError(msg),
            KaspaNodeError::NotSynced => TransactionError::NodeError("Node not synced".to_string()),
            KaspaNodeError::TransactionBuildFailed(msg) => TransactionError::BuildError(msg),
            KaspaNodeError::Timeout(op) => TransactionError::NodeError(format!("Timeout: {}", op)),
            KaspaNodeError::UtxoLocked(msg) => TransactionError::Rejected(format!("UTXO locked: {}", msg)),
        }
    }
}

/// Estimated transaction fee in sompi.
const ESTIMATED_FEE: u64 = 10000;

/// Transaction service implementation.
///
/// Uses KaspaRegistry for multi-network support. Each network has its own
/// Kaspa client, transaction builder, and faucet address.
#[derive(Component)]
#[shaku(interface = TransactionServicePort)]
pub struct TransactionService {
    /// Registry of Kaspa clients by network
    #[shaku(inject)]
    kaspa_registry: Arc<dyn KaspaRegistry>,
}

#[async_trait]
impl TransactionServicePort for TransactionService {
    async fn send_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
    ) -> Result<TransactionId, TransactionError> {
        debug!(
            "Sending payout of {} to {} on network {}",
            amount.as_sompi(),
            recipient.as_str(),
            network
        );

        // Get network-specific resources from registry
        let client = self.kaspa_registry
            .get_client(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        let tx_builder = self.kaspa_registry
            .get_tx_builder(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        let faucet_address = self.kaspa_registry
            .get_faucet_address(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        let utxo_lock_manager = self.kaspa_registry
            .get_utxo_lock_manager(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        // 0. Lock faucet address BEFORE fetching UTXOs
        // This prevents race conditions where multiple threads fetch the same UTXOs
        // before any locks are acquired (TOCTOU vulnerability)
        let _address_guard = utxo_lock_manager
            .lock_address(faucet_address.as_str())
            .await;

        debug!(
            "Acquired address lock for {}, fetching UTXOs",
            faucet_address.as_str()
        );

        // 1. Get UTXOs for faucet address (now exclusive access guaranteed)
        let utxos = client
            .get_utxos(&faucet_address)
            .await
            .map_err(TransactionError::from)?;

        if utxos.is_empty() {
            return Err(TransactionError::InsufficientBalance {
                available: 0,
                required: amount.as_sompi(),
            });
        }

        // 2. Calculate available balance
        let available: u64 = utxos.iter().map(|u| u.amount.as_sompi()).sum();
        // Use checked_add to prevent overflow when calculating required amount
        let required = amount
            .as_sompi()
            .checked_add(ESTIMATED_FEE)
            .ok_or(TransactionError::AmountOverflow)?;

        if available < required {
            return Err(TransactionError::InsufficientBalance { available, required });
        }

        // 3. Lock UTXOs to prevent double-spend from concurrent requests
        let outpoints: Vec<String> = utxos
            .iter()
            .map(|u| format!("{}:{}", u.outpoint.transaction_id, u.outpoint.index))
            .collect();

        let lock_id = Uuid::new_v4().to_string();
        debug!(lock_id = %lock_id, utxo_count = outpoints.len(), "Locking UTXOs");

        // Guard will automatically release locks when dropped
        let _utxo_guard = utxo_lock_manager
            .try_lock(&outpoints, &lock_id)
            .await
            .map_err(TransactionError::from)?;

        // 4. Build and sign transaction (UTXOs are now locked)
        debug!("Building payout transaction");
        let signed_tx = tx_builder
            .build_payout(recipient, amount, utxos)
            .map_err(|e| TransactionError::BuildError(e.to_string()))?;

        // Convert to SignedTransaction
        let signed_transaction = SignedTransaction {
            id: signed_tx.id,
            raw: signed_tx.raw,
        };

        // 5. Submit transaction
        debug!("Submitting transaction");
        let tx_id = client
            .submit_transaction(signed_transaction)
            .await
            .map_err(TransactionError::from)?;

        info!("Transaction submitted: {}", tx_id.as_str());

        // _address_guard and _utxo_guard drop here, releasing locks
        Ok(tx_id)
    }

    async fn get_faucet_balance(&self, network: &str) -> Result<u64, TransactionError> {
        let client = self.kaspa_registry
            .get_client(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        let faucet_address = self.kaspa_registry
            .get_faucet_address(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        debug!("Getting faucet balance for {}", faucet_address.as_str());

        client
            .get_balance(&faucet_address)
            .await
            .map(|amount| amount.as_sompi())
            .map_err(TransactionError::from)
    }

    async fn is_healthy(&self) -> bool {
        self.kaspa_registry.is_any_healthy().await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_conversion_insufficient_funds() {
        let kaspa_err = KaspaNodeError::InsufficientFunds;
        let tx_err: TransactionError = kaspa_err.into();

        match tx_err {
            TransactionError::InsufficientBalance { .. } => {}
            _ => panic!("Expected InsufficientBalance error"),
        }
    }

    #[test]
    fn test_error_conversion_rejected() {
        let kaspa_err = KaspaNodeError::TransactionRejected("double spend".to_string());
        let tx_err: TransactionError = kaspa_err.into();

        match tx_err {
            TransactionError::Rejected(msg) => {
                assert!(msg.contains("double spend"));
            }
            _ => panic!("Expected Rejected error"),
        }
    }
}
