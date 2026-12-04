//! Kaspa client registry
//!
//! Multi-network support for Kaspa node clients.

use std::collections::HashMap;
use std::sync::Arc;

use async_trait::async_trait;
use shaku::{Component, Interface};

use crate::features::claim::application::ports::KaspaNodePort;
use crate::features::claim::infrastructure::kaspa::{TransactionBuilder, UtxoLockManager};
use crate::shared::domain::value_objects::WalletAddress;

// ============================================================================
// KASPA REGISTRY INTERFACE
// ============================================================================

/// Registry interface for accessing Kaspa clients by network.
#[async_trait]
pub trait KaspaRegistry: Interface + Send + Sync {
    /// Get the Kaspa node client for a specific network.
    fn get_client(&self, network: &str) -> Option<Arc<dyn KaspaNodePort>>;

    /// Get the transaction builder for a specific network.
    fn get_tx_builder(&self, network: &str) -> Option<Arc<TransactionBuilder>>;

    /// Get the faucet address for a specific network.
    fn get_faucet_address(&self, network: &str) -> Option<WalletAddress>;

    /// Get the UTXO lock manager for a specific network.
    fn get_utxo_lock_manager(&self, network: &str) -> Option<Arc<UtxoLockManager>>;

    /// List all available network identifiers.
    fn networks(&self) -> Vec<String>;

    /// Check if at least one network is healthy.
    async fn is_any_healthy(&self) -> bool;

    /// Disconnect all Kaspa clients gracefully.
    ///
    /// Should be called during application shutdown.
    async fn disconnect_all(&self);
}

// ============================================================================
// NETWORK ENTRY
// ============================================================================

/// Entry for a single network in the registry.
#[derive(Clone)]
pub struct NetworkEntry {
    /// Kaspa node client (pre-connected)
    pub client: Arc<dyn KaspaNodePort>,
    /// Transaction builder with private key
    pub tx_builder: Arc<TransactionBuilder>,
    /// Faucet wallet address for this network
    pub faucet_address: WalletAddress,
    /// UTXO lock manager to prevent double-spend
    pub utxo_lock_manager: Arc<UtxoLockManager>,
}

// ============================================================================
// KASPA REGISTRY COMPONENT
// ============================================================================

/// Shaku component implementing the KaspaRegistry interface.
#[derive(Component)]
#[shaku(interface = KaspaRegistry)]
pub struct KaspaRegistryComponent {
    /// Pre-initialized network entries (empty by default)
    #[shaku(default)]
    networks: HashMap<String, NetworkEntry>,
}

#[async_trait]
impl KaspaRegistry for KaspaRegistryComponent {
    fn get_client(&self, network: &str) -> Option<Arc<dyn KaspaNodePort>> {
        self.networks.get(network).map(|e| e.client.clone())
    }

    fn get_tx_builder(&self, network: &str) -> Option<Arc<TransactionBuilder>> {
        self.networks.get(network).map(|e| e.tx_builder.clone())
    }

    fn get_faucet_address(&self, network: &str) -> Option<WalletAddress> {
        self.networks.get(network).map(|e| e.faucet_address.clone())
    }

    fn get_utxo_lock_manager(&self, network: &str) -> Option<Arc<UtxoLockManager>> {
        self.networks.get(network).map(|e| e.utxo_lock_manager.clone())
    }

    fn networks(&self) -> Vec<String> {
        self.networks.keys().cloned().collect()
    }

    async fn is_any_healthy(&self) -> bool {
        for entry in self.networks.values() {
            if entry.client.is_healthy().await {
                return true;
            }
        }
        false
    }

    async fn disconnect_all(&self) {
        for (network, entry) in &self.networks {
            if let Err(e) = entry.client.disconnect().await {
                tracing::warn!("Failed to disconnect from network '{}': {}", network, e);
            } else {
                tracing::info!("Disconnected from network '{}'", network);
            }
        }
    }
}

// ============================================================================
// BUILDER HELPER
// ============================================================================

/// Builder for creating KaspaRegistryComponent parameters.
pub struct KaspaRegistryBuilder {
    networks: HashMap<String, NetworkEntry>,
}

impl KaspaRegistryBuilder {
    /// Create a new empty builder.
    pub fn new() -> Self {
        Self {
            networks: HashMap::new(),
        }
    }

    /// Add a network to the registry.
    pub fn with_network(
        mut self,
        network: impl Into<String>,
        client: Arc<dyn KaspaNodePort>,
        tx_builder: Arc<TransactionBuilder>,
        faucet_address: WalletAddress,
        utxo_lock_manager: Arc<UtxoLockManager>,
    ) -> Self {
        self.networks.insert(
            network.into(),
            NetworkEntry {
                client,
                tx_builder,
                faucet_address,
                utxo_lock_manager,
            },
        );
        self
    }

    /// Build the parameters for KaspaRegistryComponent.
    pub fn build(self) -> KaspaRegistryComponentParameters {
        KaspaRegistryComponentParameters {
            networks: self.networks,
        }
    }

    /// Returns the number of networks registered.
    pub fn network_count(&self) -> usize {
        self.networks.len()
    }

    /// Returns true if no networks are registered.
    pub fn is_empty(&self) -> bool {
        self.networks.is_empty()
    }
}

impl Default for KaspaRegistryBuilder {
    fn default() -> Self {
        Self::new()
    }
}

// Shaku auto-generates: KaspaRegistryComponentParameters
