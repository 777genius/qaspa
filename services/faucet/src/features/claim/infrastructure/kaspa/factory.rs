//! Kaspa Client Factory
//!
//! Factory for creating and managing Kaspa node clients per network.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use secrecy::ExposeSecret;
use tokio::sync::{Mutex, RwLock};
use tokio::time::timeout;
use tracing::{debug, info, warn};
use zeroize::Zeroize;

use crate::bootstrap::config::NetworkSettings;
use crate::features::claim::application::ports::{KaspaNodeError, KaspaNodePort};

use super::client::KaspaNodeClient;
use super::tx_builder::TransactionBuilder;

/// Timeout for Kaspa node connection attempts.
/// Prevents hanging indefinitely on unresponsive nodes.
const KASPA_CONNECT_TIMEOUT: Duration = Duration::from_secs(30);

/// Factory for creating and caching Kaspa node clients.
///
/// Manages connections to multiple networks (mainnet, testnet, devnet).
/// Uses double-checked locking to prevent race conditions when creating clients.
pub struct KaspaClientFactory {
    /// Cached clients per network.
    clients: RwLock<HashMap<String, Arc<KaspaNodeClient>>>,
    /// Transaction builders per network.
    tx_builders: RwLock<HashMap<String, Arc<TransactionBuilder>>>,
    /// Per-network creation locks to prevent concurrent client creation.
    creation_locks: Mutex<HashMap<String, Arc<Mutex<()>>>>,
}

impl KaspaClientFactory {
    /// Create a new factory.
    pub fn new() -> Self {
        Self {
            clients: RwLock::new(HashMap::new()),
            tx_builders: RwLock::new(HashMap::new()),
            creation_locks: Mutex::new(HashMap::new()),
        }
    }

    /// Get or create a client for the specified network.
    ///
    /// Uses double-checked locking to prevent race conditions when multiple
    /// requests try to create a client for the same network simultaneously.
    ///
    /// # Arguments
    ///
    /// * `network` - Network identifier (mainnet, testnet, devnet)
    /// * `settings` - Network configuration settings
    pub async fn get_client(
        &self,
        network: &str,
        settings: &NetworkSettings,
    ) -> Result<Arc<KaspaNodeClient>, KaspaNodeError> {
        // Fast path: check cache with read lock
        // IMPORTANT: Get client reference first, release lock, then check health
        // to avoid holding lock during network I/O
        let cached_client = {
            let clients = self.clients.read().await;
            clients.get(network).cloned()
        };

        if let Some(client) = cached_client {
            // Health check outside of lock to avoid blocking other requests
            if client.is_healthy().await {
                debug!("Using cached client for network: {}", network);
                return Ok(client);
            }
            // Client exists but unhealthy - will recreate below
            debug!("Cached client for {} is unhealthy, will recreate", network);
        }

        // Get or create per-network creation lock
        let creation_lock = {
            let mut locks = self.creation_locks.lock().await;
            locks
                .entry(network.to_string())
                .or_insert_with(|| Arc::new(Mutex::new(())))
                .clone()
        };

        // Acquire creation lock for this specific network
        let _creation_guard = creation_lock.lock().await;

        // Double-check after acquiring lock (another thread may have created it)
        // Again, get reference first, release lock, then check health
        let cached_client = {
            let clients = self.clients.read().await;
            clients.get(network).cloned()
        };

        if let Some(client) = cached_client {
            if client.is_healthy().await {
                debug!("Client created by another thread for network: {}", network);
                return Ok(client);
            }
        }

        // Create new client (we hold the creation lock)
        info!("Creating new Kaspa client for network: {}", network);
        let client = KaspaNodeClient::new(&settings.rpc_url, network);

        // Connect with timeout to prevent hanging on unresponsive nodes
        match timeout(KASPA_CONNECT_TIMEOUT, client.connect()).await {
            Ok(Ok(())) => {
                // Connected successfully
            }
            Ok(Err(e)) => {
                return Err(e);
            }
            Err(_) => {
                warn!(
                    "Connection to network '{}' timed out after {:?}",
                    network, KASPA_CONNECT_TIMEOUT
                );
                return Err(KaspaNodeError::connection_failed(format!(
                    "Connection timed out after {:?}",
                    KASPA_CONNECT_TIMEOUT
                )));
            }
        }

        let client = Arc::new(client);

        // Cache it
        {
            let mut clients = self.clients.write().await;
            clients.insert(network.to_string(), client.clone());
        }

        Ok(client)
    }

    /// Get or create a transaction builder for the specified network.
    ///
    /// # Arguments
    ///
    /// * `network` - Network identifier
    /// * `settings` - Network configuration with faucet address and private key
    pub async fn get_tx_builder(
        &self,
        network: &str,
        settings: &NetworkSettings,
    ) -> Result<Arc<TransactionBuilder>, KaspaNodeError> {
        // Check cache first
        {
            let builders = self.tx_builders.read().await;
            if let Some(builder) = builders.get(network) {
                debug!("Using cached TX builder for network: {}", network);
                return Ok(builder.clone());
            }
        }

        // Create new builder
        info!("Creating new TX builder for network: {}", network);

        // Decode private key from hex
        let key_hex = settings.private_key.expose_secret();
        let mut private_key = [0u8; 32];
        if let Err(e) = hex::decode_to_slice(key_hex, &mut private_key) {
            // SECURITY: Zeroize partial key data before returning error
            private_key.zeroize();
            return Err(KaspaNodeError::transaction_build_failed(format!("Invalid private key: {}", e)));
        }

        let builder = match TransactionBuilder::from_config(&settings.faucet_address, &private_key) {
            Ok(b) => {
                // SECURITY: Zeroize private key from stack memory after use
                private_key.zeroize();
                b
            }
            Err(e) => {
                // SECURITY: Zeroize private key even on error
                private_key.zeroize();
                return Err(KaspaNodeError::transaction_build_failed(e.to_string()));
            }
        };

        let builder = Arc::new(builder);

        // Cache it
        {
            let mut builders = self.tx_builders.write().await;
            builders.insert(network.to_string(), builder.clone());
        }

        Ok(builder)
    }

    /// Remove a client from the cache.
    pub async fn remove_client(&self, network: &str) {
        let mut clients = self.clients.write().await;
        if let Some(client) = clients.remove(network) {
            if let Err(e) = client.disconnect().await {
                tracing::warn!("Error disconnecting client for {}: {}", network, e);
            }
        }
    }

    /// Check health of all cached clients.
    pub async fn health_check_all(&self) -> HashMap<String, bool> {
        let clients = self.clients.read().await;
        let mut results = HashMap::new();

        for (network, client) in clients.iter() {
            let healthy = client.is_healthy().await;
            results.insert(network.clone(), healthy);
        }

        results
    }

    /// Disconnect all clients.
    pub async fn disconnect_all(&self) {
        let mut clients = self.clients.write().await;
        for (network, client) in clients.drain() {
            if let Err(e) = client.disconnect().await {
                tracing::warn!("Error disconnecting client for {}: {}", network, e);
            }
        }
    }
}

impl Default for KaspaClientFactory {
    fn default() -> Self {
        Self::new()
    }
}

impl std::fmt::Debug for KaspaClientFactory {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("KaspaClientFactory").finish()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_factory_creation() {
        let factory = KaspaClientFactory::new();
        assert!(std::mem::size_of_val(&factory) > 0);
    }

    #[tokio::test]
    async fn test_health_check_empty() {
        let factory = KaspaClientFactory::new();
        let results = factory.health_check_all().await;
        assert!(results.is_empty());
    }
}
