//! Kaspa Node Port (Interface)
//!
//! Defines the interface for Kaspa node operations.
//! Implementations are in the infrastructure layer.

use async_trait::async_trait;
use shaku::Interface;

use crate::shared::domain::value_objects::{Amount, TransactionId, WalletAddress};

/// UTXO entry from Kaspa node.
#[derive(Debug, Clone)]
pub struct UtxoEntry {
    /// Transaction outpoint
    pub outpoint: Outpoint,
    /// Amount in SOMPI
    pub amount: Amount,
    /// Script public key bytes
    pub script_public_key: Vec<u8>,
    /// Block DAA score when this UTXO was created
    pub block_daa_score: u64,
    /// Whether this is a coinbase output
    pub is_coinbase: bool,
}

/// Transaction outpoint (txid + index).
#[derive(Debug, Clone)]
pub struct Outpoint {
    /// Transaction ID as hex string
    pub transaction_id: String,
    /// Output index
    pub index: u32,
}

/// Signed transaction ready for submission.
#[derive(Debug, Clone)]
pub struct SignedTransaction {
    /// Transaction ID
    pub id: String,
    /// Serialized transaction bytes
    pub raw: Vec<u8>,
}

/// Network information from Kaspa node.
#[derive(Debug, Clone)]
pub struct NetworkInfo {
    /// Network identifier
    pub network_id: String,
    /// Whether the node is synced
    pub is_synced: bool,
    /// Current block count
    pub block_count: u64,
    /// Current header count
    pub header_count: u64,
}

/// Kaspa Node Port - interface for Kaspa node operations.
///
/// This is a domain port - implementations are in infrastructure layer.
#[async_trait]
pub trait KaspaNodePort: Interface + Send + Sync {
    /// Get UTXOs for address.
    async fn get_utxos(&self, address: &WalletAddress) -> Result<Vec<UtxoEntry>, KaspaNodeError>;

    /// Get balance for address.
    async fn get_balance(&self, address: &WalletAddress) -> Result<Amount, KaspaNodeError>;

    /// Submit signed transaction.
    async fn submit_transaction(
        &self,
        tx: SignedTransaction,
    ) -> Result<TransactionId, KaspaNodeError>;

    /// Get current network info.
    async fn get_network_info(&self) -> Result<NetworkInfo, KaspaNodeError>;

    /// Check if node is connected and synced.
    async fn is_healthy(&self) -> bool;

    /// Disconnect from the node.
    ///
    /// Should be called during graceful shutdown to clean up connections.
    async fn disconnect(&self) -> Result<(), KaspaNodeError>;
}

/// Kaspa node operation errors.
#[derive(Debug, Clone, thiserror::Error)]
pub enum KaspaNodeError {
    /// Connection to node failed
    #[error("Connection failed: {0}")]
    ConnectionFailed(String),

    /// RPC call failed
    #[error("RPC error: {0}")]
    RpcError(String),

    /// Transaction was rejected
    #[error("Transaction rejected: {0}")]
    TransactionRejected(String),

    /// Insufficient funds for transaction
    #[error("Insufficient funds")]
    InsufficientFunds,

    /// Invalid address format
    #[error("Invalid address: {0}")]
    InvalidAddress(String),

    /// Node is not synced
    #[error("Node not synced")]
    NotSynced,

    /// Transaction building failed
    #[error("Transaction build failed: {0}")]
    TransactionBuildFailed(String),

    /// RPC operation timed out
    #[error("RPC timeout: {0}")]
    Timeout(String),

    /// UTXO is locked by another operation
    #[error("UTXO locked: {0}")]
    UtxoLocked(String),
}

impl KaspaNodeError {
    pub fn connection_failed(msg: impl Into<String>) -> Self {
        Self::ConnectionFailed(msg.into())
    }

    pub fn rpc_error(msg: impl Into<String>) -> Self {
        Self::RpcError(msg.into())
    }

    pub fn transaction_rejected(msg: impl Into<String>) -> Self {
        Self::TransactionRejected(msg.into())
    }

    pub fn invalid_address(msg: impl Into<String>) -> Self {
        Self::InvalidAddress(msg.into())
    }

    pub fn transaction_build_failed(msg: impl Into<String>) -> Self {
        Self::TransactionBuildFailed(msg.into())
    }

    pub fn timeout(operation: impl Into<String>) -> Self {
        Self::Timeout(operation.into())
    }

    pub fn utxo_locked(msg: impl Into<String>) -> Self {
        Self::UtxoLocked(msg.into())
    }

    /// Check if this error is retryable
    pub fn is_retryable(&self) -> bool {
        matches!(
            self,
            KaspaNodeError::Timeout(_) | KaspaNodeError::ConnectionFailed(_)
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_messages() {
        let err = KaspaNodeError::connection_failed("timeout");
        assert!(err.to_string().contains("timeout"));

        let err = KaspaNodeError::InsufficientFunds;
        assert!(err.to_string().contains("Insufficient"));
    }

    #[test]
    fn test_outpoint_creation() {
        let outpoint = Outpoint {
            transaction_id: "abc123".to_string(),
            index: 0,
        };
        assert_eq!(outpoint.index, 0);
    }
}
