//! Dual-key pair for zero-downtime rotation

use std::sync::Arc;

use super::{KeyId, ManagedKey};

/// Dual-key pair for zero-downtime rotation.
///
/// Supports a primary key for signing and an optional secondary key
/// for preparation of rotation. During rotation, the secondary becomes
/// the new primary.
pub struct DualKeyPair {
    /// Primary key (used for signing)
    primary: Arc<ManagedKey>,
    /// Secondary key (for rotation/fallback)
    secondary: Option<Arc<ManagedKey>>,
    /// Network this key pair belongs to
    network: String,
}

impl DualKeyPair {
    /// Create a new dual key pair with only a primary key.
    pub fn new(network: String, primary: ManagedKey) -> Self {
        Self {
            primary: Arc::new(primary),
            secondary: None,
            network,
        }
    }

    /// Add a secondary key.
    pub fn with_secondary(mut self, secondary: ManagedKey) -> Self {
        self.secondary = Some(Arc::new(secondary));
        self
    }

    /// Get the active signing key.
    pub fn signing_key(&self) -> Arc<ManagedKey> {
        Arc::clone(&self.primary)
    }

    /// Get all keys for verification (both primary and secondary).
    pub fn verification_keys(&self) -> Vec<Arc<ManagedKey>> {
        let mut keys = vec![Arc::clone(&self.primary)];
        if let Some(ref secondary) = self.secondary {
            keys.push(Arc::clone(secondary));
        }
        keys
    }

    /// Rotate: promote secondary to primary.
    ///
    /// Returns the old primary for audit/cleanup.
    pub fn rotate(&mut self) -> Option<Arc<ManagedKey>> {
        if let Some(new_primary) = self.secondary.take() {
            let old_primary = std::mem::replace(&mut self.primary, new_primary);

            tracing::info!(
                "Key rotation complete for {}: {} -> {}",
                self.network,
                old_primary.id,
                self.primary.id
            );

            Some(old_primary)
        } else {
            tracing::warn!(
                "Cannot rotate: no secondary key available for {}",
                self.network
            );
            None
        }
    }

    /// Set a new secondary key (preparation for rotation).
    pub fn set_secondary(&mut self, key: ManagedKey) {
        if self.secondary.is_some() {
            tracing::warn!("Replacing existing secondary key for {}", self.network);
        }
        self.secondary = Some(Arc::new(key));
    }

    /// Check if rotation is ready (secondary key exists).
    pub fn is_rotation_ready(&self) -> bool {
        self.secondary.is_some()
    }

    /// Get the network name.
    pub fn network(&self) -> &str {
        &self.network
    }

    /// Get the primary key ID.
    pub fn primary_id(&self) -> &KeyId {
        &self.primary.id
    }

    /// Get the secondary key ID if available.
    pub fn secondary_id(&self) -> Option<&KeyId> {
        self.secondary.as_ref().map(|k| &k.id)
    }

    /// Get the primary address.
    pub fn primary_address(&self) -> &str {
        &self.primary.address
    }

    /// Get the secondary address if available.
    pub fn secondary_address(&self) -> Option<&str> {
        self.secondary.as_ref().map(|k| k.address.as_str())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use secrecy::SecretString;

    fn create_test_key(network: &str, version: u32) -> ManagedKey {
        let id = KeyId::new(network, version);
        let key = SecretString::from("0".repeat(64));
        ManagedKey::new(id, key, format!("kaspa:addr{}", version))
    }

    #[test]
    fn test_dual_key_pair_creation() {
        let key1 = create_test_key("testnet", 1);
        let pair = DualKeyPair::new("testnet".to_string(), key1);

        assert_eq!(pair.network(), "testnet");
        assert_eq!(pair.primary_id().as_str(), "testnet_v1");
        assert!(!pair.is_rotation_ready());
    }

    #[test]
    fn test_dual_key_pair_with_secondary() {
        let key1 = create_test_key("testnet", 1);
        let key2 = create_test_key("testnet", 2);
        let pair = DualKeyPair::new("testnet".to_string(), key1).with_secondary(key2);

        assert!(pair.is_rotation_ready());
        assert_eq!(pair.secondary_id().map(|k| k.as_str()), Some("testnet_v2"));
    }

    #[test]
    fn test_rotation() {
        let key1 = create_test_key("testnet", 1);
        let key2 = create_test_key("testnet", 2);
        let mut pair = DualKeyPair::new("testnet".to_string(), key1).with_secondary(key2);

        assert_eq!(pair.primary_id().as_str(), "testnet_v1");

        let old = pair.rotate();
        assert!(old.is_some());
        assert_eq!(old.unwrap().id.as_str(), "testnet_v1");
        assert_eq!(pair.primary_id().as_str(), "testnet_v2");
        assert!(!pair.is_rotation_ready());
    }

    #[test]
    fn test_rotation_without_secondary_fails() {
        let key1 = create_test_key("testnet", 1);
        let mut pair = DualKeyPair::new("testnet".to_string(), key1);

        let result = pair.rotate();
        assert!(result.is_none());
    }

    #[test]
    fn test_verification_keys() {
        let key1 = create_test_key("testnet", 1);
        let key2 = create_test_key("testnet", 2);
        let pair = DualKeyPair::new("testnet".to_string(), key1).with_secondary(key2);

        let keys = pair.verification_keys();
        assert_eq!(keys.len(), 2);
    }
}
