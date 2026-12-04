//! Key manager port (abstraction)

use std::collections::HashMap;
use std::sync::Arc;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use secrecy::SecretString;

use crate::features::keys::domain::{KeyError, KeyId, ManagedKey, RotationEvent};

/// Port: Key management abstraction
///
/// Follows Hexagonal Architecture - defines the contract for key management.
/// Implementations can use in-memory storage, HashiCorp Vault, AWS KMS, etc.
#[async_trait]
pub trait KeyManager: Send + Sync {
    /// Get the signing key for a network.
    ///
    /// Returns Arc to allow safe concurrent access without lifetime issues.
    async fn get_signing_key(&self, network: &str) -> Result<Arc<ManagedKey>, KeyError>;

    /// Get all keys for a network (for verification of pending transactions).
    ///
    /// Returns both primary and secondary keys.
    async fn get_verification_keys(&self, network: &str) -> Result<Vec<Arc<ManagedKey>>, KeyError>;

    /// Add a new secondary key (preparation for rotation).
    async fn add_secondary_key(
        &self,
        network: &str,
        key: SecretString,
        initiated_by: &str,
    ) -> Result<KeyId, KeyError>;

    /// Rotate the primary key (promote secondary to primary).
    async fn rotate_key(&self, network: &str, initiated_by: &str) -> Result<RotationEvent, KeyError>;

    /// Check if rotation is ready for a network (has secondary key).
    async fn is_rotation_ready(&self, network: &str) -> Result<bool, KeyError>;

    /// Get key status for all networks.
    ///
    /// Returns error if internal lock is poisoned.
    async fn get_status(&self) -> Result<HashMap<String, KeyStatusInfo>, KeyError>;

    /// Get rotation history.
    ///
    /// Returns error if internal lock is poisoned.
    async fn get_rotation_history(&self, network: &str, limit: usize) -> Result<Vec<RotationEvent>, KeyError>;
}

/// Key status information for a network.
#[derive(Debug, Clone)]
pub struct KeyStatusInfo {
    /// Primary key identifier
    pub primary_key_id: KeyId,
    /// Primary key address
    pub primary_address: String,
    /// Secondary key identifier (if set)
    pub secondary_key_id: Option<KeyId>,
    /// Secondary key address (if set)
    pub secondary_address: Option<String>,
    /// Whether rotation is ready
    pub rotation_ready: bool,
    /// Last rotation timestamp
    pub last_rotation: Option<DateTime<Utc>>,
}
