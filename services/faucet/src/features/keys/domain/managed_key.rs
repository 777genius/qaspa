//! Managed key entity

use chrono::{DateTime, Utc};
use secrecy::{ExposeSecret, SecretString};

use super::{KeyId, KeyStatus};

/// A managed key with metadata.
#[derive(Clone)]
pub struct ManagedKey {
    /// Unique identifier
    pub id: KeyId,
    /// The secret key material
    key: SecretString,
    /// Public address derived from key
    pub address: String,
    /// When the key was created/imported
    pub created_at: DateTime<Utc>,
    /// When the key was last used
    pub last_used_at: Option<DateTime<Utc>>,
    /// Key status
    pub status: KeyStatus,
}

impl ManagedKey {
    /// Create a new managed key.
    pub fn new(id: KeyId, key: SecretString, address: String) -> Self {
        Self {
            id,
            key,
            address,
            created_at: Utc::now(),
            last_used_at: None,
            status: KeyStatus::Active,
        }
    }

    /// Access the secret key material.
    /// Use with extreme caution - exposes secret.
    pub fn expose_key(&self) -> &str {
        self.key.expose_secret()
    }

    /// Mark key as used.
    pub fn mark_used(&mut self) {
        self.last_used_at = Some(Utc::now());
    }

    /// Deactivate key (for rotation).
    pub fn deactivate(&mut self) {
        self.status = KeyStatus::Inactive;
    }

    /// Mark key for deletion.
    pub fn mark_for_deletion(&mut self) {
        self.status = KeyStatus::PendingDeletion;
    }

    /// Check if key is active.
    pub fn is_active(&self) -> bool {
        self.status == KeyStatus::Active
    }
}

impl Drop for ManagedKey {
    fn drop(&mut self) {
        // SecretString handles zeroization internally
        tracing::debug!("Dropping managed key: {}", self.id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_managed_key_creation() {
        let id = KeyId::new("testnet", 1);
        let key = SecretString::from("0".repeat(64));
        let key = ManagedKey::new(id.clone(), key, "kaspa:test".to_string());

        assert_eq!(key.id, id);
        assert_eq!(key.address, "kaspa:test");
        assert!(key.is_active());
        assert!(key.last_used_at.is_none());
    }

    #[test]
    fn test_managed_key_lifecycle() {
        let id = KeyId::new("testnet", 1);
        let key = SecretString::from("0".repeat(64));
        let mut key = ManagedKey::new(id, key, "kaspa:test".to_string());

        // Mark as used
        key.mark_used();
        assert!(key.last_used_at.is_some());

        // Deactivate
        key.deactivate();
        assert!(!key.is_active());
        assert_eq!(key.status, KeyStatus::Inactive);

        // Mark for deletion
        key.mark_for_deletion();
        assert_eq!(key.status, KeyStatus::PendingDeletion);
    }
}
