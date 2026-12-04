# Итерация 3: Kaspa Registry (Multi-network)

## Цель

Создать реестр Kaspa клиентов для поддержки множества сетей (mainnet, testnet, devnet и т.д.).

---

## Входные зависимости

- Выполнена [Итерация 2](./02-infrastructure-pools.md)
- Pool wrappers созданы

---

## Проблема

Faucet должен поддерживать несколько сетей:
- Каждая сеть имеет свой RPC URL
- Каждая сеть имеет свой faucet address и private key
- `KaspaNodeClient` требует async `connect()`

**Решение:** Registry pattern - один компонент хранит все pre-connected клиенты.

---

## Файл: `src/bootstrap/di/kaspa_registry.rs`

```rust
//! Kaspa client registry
//!
//! Multi-network support for Kaspa node clients.
//! This module provides a registry pattern for managing Kaspa clients
//! across multiple networks.

use std::collections::HashMap;
use std::sync::Arc;

use async_trait::async_trait;
use shaku::{Component, Interface};

use crate::features::claim::application::ports::KaspaNodePort;
use crate::features::claim::infrastructure::kaspa::TransactionBuilder;
use crate::shared::domain::value_objects::WalletAddress;

// ============================================================================
// KASPA REGISTRY INTERFACE
// ============================================================================

/// Registry interface for accessing Kaspa clients by network.
///
/// This trait provides a unified way to access network-specific
/// Kaspa clients and transaction builders.
#[async_trait]
pub trait KaspaRegistry: Interface + Send + Sync {
    /// Get the Kaspa node client for a specific network.
    ///
    /// # Arguments
    /// * `network` - Network identifier (e.g., "mainnet", "testnet-10")
    ///
    /// # Returns
    /// * `Some(client)` if network is configured
    /// * `None` if network is not found
    fn get_client(&self, network: &str) -> Option<Arc<dyn KaspaNodePort>>;

    /// Get the transaction builder for a specific network.
    ///
    /// Each network has its own transaction builder with the appropriate
    /// private key and configuration.
    fn get_tx_builder(&self, network: &str) -> Option<Arc<TransactionBuilder>>;

    /// Get the faucet address for a specific network.
    fn get_faucet_address(&self, network: &str) -> Option<&WalletAddress>;

    /// List all available network identifiers.
    fn networks(&self) -> Vec<String>;

    /// Check if at least one network is healthy.
    async fn is_any_healthy(&self) -> bool;
}

// ============================================================================
// KASPA REGISTRY PARAMETERS
// ============================================================================

/// Entry for a single network in the registry.
pub struct NetworkEntry {
    /// Kaspa node client (pre-connected)
    pub client: Arc<dyn KaspaNodePort>,
    /// Transaction builder with private key
    pub tx_builder: Arc<TransactionBuilder>,
    /// Faucet wallet address for this network
    pub faucet_address: WalletAddress,
}

/// Parameters for KaspaRegistryComponent.
///
/// Contains pre-initialized clients for all configured networks.
pub struct KaspaRegistryParameters {
    /// Map of network name to network entry
    pub networks: HashMap<String, NetworkEntry>,
}

impl Default for KaspaRegistryParameters {
    fn default() -> Self {
        Self {
            networks: HashMap::new(),
        }
    }
}

// ============================================================================
// KASPA REGISTRY COMPONENT
// ============================================================================

/// Shaku component implementing the KaspaRegistry interface.
///
/// This component holds pre-connected Kaspa clients for all configured networks.
/// Clients are initialized asynchronously in `build_module()` before the module
/// is built.
///
/// # Example
///
/// ```ignore
/// // In build_module():
/// let mut networks = HashMap::new();
///
/// for (name, settings) in config.enabled_networks() {
///     let client = KaspaNodeClient::new(&settings.rpc_url, &settings.network_id);
///     client.connect().await?;
///
///     let tx_builder = TransactionBuilder::from_config(...)?;
///
///     networks.insert(name.clone(), NetworkEntry {
///         client: Arc::new(client),
///         tx_builder: Arc::new(tx_builder),
///         faucet_address: WalletAddress::new_unchecked(settings.faucet_address.clone()),
///     });
/// }
///
/// FaucetModule::builder()
///     .with_component_parameters::<KaspaRegistryComponent>(
///         KaspaRegistryParameters { networks }
///     )
///     .build()
/// ```
#[derive(Component)]
#[shaku(interface = KaspaRegistry)]
pub struct KaspaRegistryComponent {
    /// Pre-initialized network entries
    #[shaku(default)]
    networks: HashMap<String, NetworkEntry>,
}

impl KaspaRegistryComponent {
    /// Create a new registry with pre-initialized networks.
    pub fn new(networks: HashMap<String, NetworkEntry>) -> Self {
        Self { networks }
    }
}

#[async_trait]
impl KaspaRegistry for KaspaRegistryComponent {
    fn get_client(&self, network: &str) -> Option<Arc<dyn KaspaNodePort>> {
        self.networks.get(network).map(|e| e.client.clone())
    }

    fn get_tx_builder(&self, network: &str) -> Option<Arc<TransactionBuilder>> {
        self.networks.get(network).map(|e| e.tx_builder.clone())
    }

    fn get_faucet_address(&self, network: &str) -> Option<&WalletAddress> {
        self.networks.get(network).map(|e| &e.faucet_address)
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
}

// ============================================================================
// BUILDER HELPER
// ============================================================================

/// Builder for creating KaspaRegistryParameters.
///
/// Provides a fluent interface for adding networks to the registry.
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
    ///
    /// # Arguments
    /// * `network` - Network identifier
    /// * `client` - Pre-connected Kaspa client
    /// * `tx_builder` - Transaction builder with private key
    /// * `faucet_address` - Faucet wallet address
    pub fn with_network(
        mut self,
        network: impl Into<String>,
        client: Arc<dyn KaspaNodePort>,
        tx_builder: Arc<TransactionBuilder>,
        faucet_address: WalletAddress,
    ) -> Self {
        self.networks.insert(
            network.into(),
            NetworkEntry {
                client,
                tx_builder,
                faucet_address,
            },
        );
        self
    }

    /// Build the parameters.
    pub fn build(self) -> KaspaRegistryParameters {
        KaspaRegistryParameters {
            networks: self.networks,
        }
    }
}

impl Default for KaspaRegistryBuilder {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_empty_registry() {
        let params = KaspaRegistryParameters::default();
        assert!(params.networks.is_empty());
    }

    #[test]
    fn test_builder_pattern() {
        let builder = KaspaRegistryBuilder::new();
        let params = builder.build();
        assert!(params.networks.is_empty());
    }
}
```

---

## Обновить `src/bootstrap/di/mod.rs`

```rust
//! Dependency Injection module

mod builder;
mod infrastructure;
mod kaspa_registry;
mod module;

pub use builder::build_module;
pub use infrastructure::{
    DatabasePoolComponent, DatabasePoolParameters,
    RedisPoolComponent, RedisPoolParameters,
};
pub use kaspa_registry::{
    KaspaRegistry, KaspaRegistryComponent, KaspaRegistryParameters,
    KaspaRegistryBuilder, NetworkEntry,
};
pub use module::FaucetModule;
```

---

## Использование в config

Структура конфигурации (уже существует в `src/bootstrap/config.rs`):

```rust
pub struct NetworkSettings {
    pub enabled: bool,
    pub rpc_url: String,
    pub network_id: String,
    pub faucet_address: String,
    pub private_key: Secret<String>,
    pub payout_amount: u64,
    // ...
}
```

---

## Команды для проверки

```bash
# Компиляция
cargo build

# Тесты
cargo test kaspa_registry

# Clippy
cargo clippy --all-targets
```

---

## Чек-лист проверки

- [ ] `KaspaRegistry` trait определён с методами `get_client`, `get_tx_builder`, `get_faucet_address`
- [ ] `KaspaRegistryComponent` реализует trait
- [ ] `KaspaRegistryBuilder` позволяет fluent добавление сетей
- [ ] `NetworkEntry` содержит все необходимые данные для сети
- [ ] `cargo build` проходит
- [ ] `cargo clippy` без warnings

---

## Следующая итерация

[04-transaction-service.md](./04-transaction-service.md) - Конвертация TransactionService в Component
