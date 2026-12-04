//! Key manager implementation (adapter)

use std::collections::HashMap;
use std::sync::Arc;

use async_trait::async_trait;
use kaspa_hashes::{Hasher, PersonalMessageSigningHash};
use secrecy::{ExposeSecret, SecretString};
use std::sync::RwLock;
use tracing::{info, warn};

/// Maximum number of rotation events to keep in history.
/// Prevents unbounded memory growth.
const MAX_HISTORY_SIZE: usize = 1000;

/// Maximum number of networks that can be registered.
/// Prevents unbounded memory growth from malicious admin requests.
const MAX_NETWORKS: usize = 100;

use crate::features::keys::application::ports::{KeyManager, KeyStatusInfo};
use crate::features::keys::domain::{DualKeyPair, KeyError, KeyId, ManagedKey, RotationEvent};

/// In-memory key manager with rotation support.
///
/// This is the adapter implementation of the KeyManager port.
pub struct KeyManagerImpl {
    /// Key pairs indexed by network
    keys: RwLock<HashMap<String, DualKeyPair>>,
    /// Rotation history
    history: RwLock<Vec<RotationEvent>>,
    /// Key version counter per network
    versions: RwLock<HashMap<String, u32>>,
}

impl KeyManagerImpl {
    /// Create a new empty key manager.
    pub fn new() -> Self {
        Self {
            keys: RwLock::new(HashMap::new()),
            history: RwLock::new(Vec::new()),
            versions: RwLock::new(HashMap::new()),
        }
    }

    /// Initialize with a key for a network.
    ///
    /// This is typically called during application startup.
    pub fn init_network(
        &self,
        network: &str,
        private_key: SecretString,
        address: String,
    ) -> Result<(), KeyError> {
        // Check network limit before adding
        {
            let keys = self.keys.read().map_err(|e| {
                warn!("Keys lock poisoned: {}", e);
                KeyError::LockPoisoned
            })?;
            if !keys.contains_key(network) && keys.len() >= MAX_NETWORKS {
                return Err(KeyError::TooManyNetworks(MAX_NETWORKS));
            }
        }

        let version = self.next_version(network)?;
        let key_id = KeyId::new(network, version);

        let managed_key = ManagedKey::new(key_id.clone(), private_key, address);
        let key_pair = DualKeyPair::new(network.to_string(), managed_key);

        self.keys
            .write()
            .map_err(|e| {
                warn!("Keys lock poisoned: {}", e);
                KeyError::LockPoisoned
            })?
            .insert(network.to_string(), key_pair);
        info!("Initialized key for network {}: {}", network, key_id);

        Ok(())
    }

    fn next_version(&self, network: &str) -> Result<u32, KeyError> {
        let mut versions = self.versions.write().map_err(|e| {
            warn!("Versions lock poisoned: {}", e);
            KeyError::LockPoisoned
        })?;
        let version = versions.entry(network.to_string()).or_insert(0);
        *version += 1;
        Ok(*version)
    }

    fn log_event(&self, event: RotationEvent) {
        match self.history.write() {
            Ok(mut h) => {
                h.push(event);
                // Prevent unbounded growth - remove oldest 10% when limit reached
                if h.len() > MAX_HISTORY_SIZE {
                    let drain_count = MAX_HISTORY_SIZE / 10;
                    h.drain(0..drain_count);
                    info!("Trimmed {} old rotation events from history", drain_count);
                }
            }
            Err(e) => {
                warn!("Failed to log rotation event: history lock poisoned: {}", e);
            }
        }
    }

    /// Find the last successful rotation event for a network.
    fn find_last_rotation(&self, network: &str) -> Option<chrono::DateTime<chrono::Utc>> {
        self.history
            .read()
            .ok()
            .and_then(|history| {
                history
                    .iter()
                    .rev()
                    .find(|e| e.network == network && e.success && e.old_key_id.is_some())
                    .map(|e| e.timestamp)
            })
    }
}

impl Default for KeyManagerImpl {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl KeyManager for KeyManagerImpl {
    async fn get_signing_key(&self, network: &str) -> Result<Arc<ManagedKey>, KeyError> {
        let keys = self.keys.read().map_err(|e| {
            warn!("Keys lock poisoned: {}", e);
            KeyError::LockPoisoned
        })?;
        let key_pair = keys
            .get(network)
            .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

        Ok(key_pair.signing_key())
    }

    async fn get_verification_keys(&self, network: &str) -> Result<Vec<Arc<ManagedKey>>, KeyError> {
        let keys = self.keys.read().map_err(|e| {
            warn!("Keys lock poisoned: {}", e);
            KeyError::LockPoisoned
        })?;
        let key_pair = keys
            .get(network)
            .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

        Ok(key_pair.verification_keys())
    }

    async fn add_secondary_key(
        &self,
        network: &str,
        key: SecretString,
        initiated_by: &str,
    ) -> Result<KeyId, KeyError> {
        // Derive address from key using kaspa hash
        // NOTE: In production, this should use proper Kaspa address derivation
        // from the secp256k1 public key. This is a placeholder that creates
        // a unique address from the key material using kaspa's PersonalMessageSigningHash.
        let key_bytes = key.expose_secret().as_bytes();
        let hash = PersonalMessageSigningHash::hash(key_bytes);
        let address = format!("kaspa:{}", &hex::encode(&hash.as_bytes()[..20]));

        let version = self.next_version(network)?;
        let key_id = KeyId::new(network, version);

        let managed_key = ManagedKey::new(key_id.clone(), key, address.clone());

        {
            let mut keys = self.keys.write().map_err(|e| {
                warn!("Keys lock poisoned: {}", e);
                KeyError::LockPoisoned
            })?;
            let key_pair = keys
                .get_mut(network)
                .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

            key_pair.set_secondary(managed_key);
        }

        let event = RotationEvent::secondary_added(network, key_id.clone(), initiated_by);
        self.log_event(event);

        info!(
            "Secondary key added for {}: {} (address: {})",
            network, key_id, address
        );

        Ok(key_id)
    }

    async fn rotate_key(
        &self,
        network: &str,
        initiated_by: &str,
    ) -> Result<RotationEvent, KeyError> {
        let mut keys = self.keys.write().map_err(|e| {
            warn!("Keys lock poisoned: {}", e);
            KeyError::LockPoisoned
        })?;
        let key_pair = keys
            .get_mut(network)
            .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

        if !key_pair.is_rotation_ready() {
            let event = RotationEvent::failed(
                network,
                key_pair.primary_id().clone(),
                initiated_by,
                "No secondary key available",
            );
            drop(keys); // Release lock before logging
            self.log_event(event.clone());
            return Err(KeyError::RotationNotReady(network.to_string()));
        }

        let old_id = key_pair.primary_id().clone();

        if let Some(_old_key) = key_pair.rotate() {
            let new_id = key_pair.primary_id().clone();
            let event = RotationEvent::rotated(network, old_id, new_id, initiated_by);

            drop(keys); // Release lock before logging
            self.log_event(event.clone());

            info!("Key rotated for network {}", network);
            Ok(event)
        } else {
            Err(KeyError::RotationNotReady(network.to_string()))
        }
    }

    async fn is_rotation_ready(&self, network: &str) -> Result<bool, KeyError> {
        let keys = self.keys.read().map_err(|e| {
            warn!("Keys lock poisoned: {}", e);
            KeyError::LockPoisoned
        })?;
        let key_pair = keys
            .get(network)
            .ok_or_else(|| KeyError::NetworkNotFound(network.to_string()))?;

        Ok(key_pair.is_rotation_ready())
    }

    async fn get_status(&self) -> Result<HashMap<String, KeyStatusInfo>, KeyError> {
        let keys = self.keys.read().map_err(|e| {
            warn!("Keys lock poisoned in get_status: {}", e);
            KeyError::LockPoisoned
        })?;

        let mut status = HashMap::new();

        // Release read lock on keys before acquiring history lock
        let networks: Vec<_> = keys
            .iter()
            .map(|(network, key_pair)| {
                (
                    network.clone(),
                    key_pair.primary_id().clone(),
                    key_pair.primary_address().to_string(),
                    key_pair.secondary_id().cloned(),
                    key_pair.secondary_address().map(|s| s.to_string()),
                    key_pair.is_rotation_ready(),
                )
            })
            .collect();
        drop(keys);

        for (network, primary_key_id, primary_address, secondary_key_id, secondary_address, rotation_ready) in networks {
            let info = KeyStatusInfo {
                primary_key_id,
                primary_address,
                secondary_key_id,
                secondary_address,
                rotation_ready,
                last_rotation: self.find_last_rotation(&network),
            };
            status.insert(network, info);
        }

        Ok(status)
    }

    async fn get_rotation_history(&self, network: &str, limit: usize) -> Result<Vec<RotationEvent>, KeyError> {
        let history = self.history.read().map_err(|e| {
            warn!("History lock poisoned: {}", e);
            KeyError::LockPoisoned
        })?;

        Ok(history
            .iter()
            .filter(|e| e.network == network)
            .rev()
            .take(limit)
            .cloned()
            .collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_test_manager() -> KeyManagerImpl {
        let manager = KeyManagerImpl::new();
        manager
            .init_network(
                "testnet",
                SecretString::from("0".repeat(64)),
                "kaspa:test_addr".to_string(),
            )
            .unwrap();
        manager
    }

    #[tokio::test]
    async fn test_get_signing_key() {
        let manager = create_test_manager();
        let key = manager.get_signing_key("testnet").await.unwrap();
        assert_eq!(key.address, "kaspa:test_addr");
    }

    #[tokio::test]
    async fn test_get_signing_key_network_not_found() {
        let manager = KeyManagerImpl::new();
        let result = manager.get_signing_key("unknown").await;
        assert!(matches!(result, Err(KeyError::NetworkNotFound(_))));
    }

    #[tokio::test]
    async fn test_add_secondary_key() {
        let manager = create_test_manager();

        let key_id = manager
            .add_secondary_key("testnet", SecretString::from("1".repeat(64)), "admin")
            .await
            .unwrap();

        assert_eq!(key_id.as_str(), "testnet_v2");
        assert!(manager.is_rotation_ready("testnet").await.unwrap());
    }

    #[tokio::test]
    async fn test_rotate_key() {
        let manager = create_test_manager();

        // Add secondary key first
        manager
            .add_secondary_key("testnet", SecretString::from("1".repeat(64)), "admin")
            .await
            .unwrap();

        // Rotate
        let event = manager.rotate_key("testnet", "admin").await.unwrap();

        assert!(event.success);
        assert_eq!(
            event.old_key_id.map(|k| k.as_str().to_string()),
            Some("testnet_v1".to_string())
        );
        assert_eq!(event.new_key_id.as_str(), "testnet_v2");
    }

    #[tokio::test]
    async fn test_rotate_key_without_secondary() {
        let manager = create_test_manager();

        let result = manager.rotate_key("testnet", "admin").await;
        assert!(matches!(result, Err(KeyError::RotationNotReady(_))));
    }

    #[tokio::test]
    async fn test_get_status() {
        let manager = create_test_manager();
        let status = manager.get_status().await.unwrap();

        assert!(status.contains_key("testnet"));
        let info = &status["testnet"];
        assert_eq!(info.primary_key_id.as_str(), "testnet_v1");
        assert!(!info.rotation_ready);
    }

    #[tokio::test]
    async fn test_rotation_history() {
        let manager = create_test_manager();

        // Add and rotate
        manager
            .add_secondary_key("testnet", SecretString::from("1".repeat(64)), "admin")
            .await
            .unwrap();
        manager.rotate_key("testnet", "admin").await.unwrap();

        let history = manager.get_rotation_history("testnet", 10).await.unwrap();
        assert_eq!(history.len(), 2); // secondary_added + rotated
    }
}
