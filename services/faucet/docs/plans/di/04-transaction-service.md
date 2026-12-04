# Итерация 4: TransactionService → Component

## Цель

Конвертировать `TransactionService` из ручного создания в Shaku Component с инъекцией `KaspaRegistry`.

---

## Входные зависимости

- Выполнена [Итерация 3](./03-kaspa-registry.md)
- `KaspaRegistry` создан и работает

---

## Текущее состояние

Файл: `src/features/claim/application/services/transaction_service.rs`

```rust
// ТЕКУЩАЯ РЕАЛИЗАЦИЯ (ручное создание)
pub struct TransactionService {
    kaspa_client: Arc<dyn KaspaNodePort>,
    faucet_address: WalletAddress,
    tx_builder: TransactionBuilder,
}

impl TransactionService {
    pub fn new(
        kaspa_client: Arc<dyn KaspaNodePort>,
        faucet_address: WalletAddress,
        tx_builder: TransactionBuilder,
    ) -> Self {
        Self {
            kaspa_client,
            faucet_address,
            tx_builder,
        }
    }
}
```

**Проблема:** Не Component, зависит от конкретного KaspaNodeClient вместо Registry.

---

## Новая реализация

```rust
//! Transaction Service
//!
//! Service for managing Kaspa transactions across multiple networks.

use std::sync::Arc;

use async_trait::async_trait;
use shaku::{Component, Interface};
use tracing::{debug, error, info};

use crate::bootstrap::di::KaspaRegistry;
use crate::features::claim::application::ports::KaspaNodePort;
use crate::features::claim::domain::TransactionId;
use crate::features::claim::infrastructure::kaspa::TransactionBuilder;
use crate::shared::domain::value_objects::{Amount, WalletAddress};

// ============================================================================
// PORT (INTERFACE)
// ============================================================================

/// Transaction service port for sending Kaspa transactions.
#[async_trait]
pub trait TransactionServicePort: Interface + Send + Sync {
    /// Send a payout transaction to the recipient.
    ///
    /// # Arguments
    /// * `recipient` - Destination wallet address
    /// * `amount` - Amount to send in sompi
    /// * `network` - Network identifier (e.g., "testnet-10")
    ///
    /// # Returns
    /// * `Ok(TransactionId)` on success
    /// * `Err(TransactionError)` on failure
    async fn send_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
    ) -> Result<TransactionId, TransactionError>;

    /// Get the faucet balance for the default network.
    async fn get_faucet_balance(&self, network: &str) -> Result<u64, TransactionError>;

    /// Check if the transaction service is healthy.
    async fn is_healthy(&self) -> bool;
}

// ============================================================================
// ERRORS
// ============================================================================

/// Transaction service errors.
#[derive(Debug, thiserror::Error)]
pub enum TransactionError {
    /// Network not configured in registry
    #[error("Network not configured: {0}")]
    NetworkNotConfigured(String),

    /// Insufficient funds in faucet wallet
    #[error("Insufficient funds: available {available}, required {required}")]
    InsufficientFunds { available: u64, required: u64 },

    /// Failed to build transaction
    #[error("Failed to build transaction: {0}")]
    BuildFailed(String),

    /// Failed to submit transaction
    #[error("Failed to submit transaction: {0}")]
    SubmitFailed(String),

    /// Kaspa node error
    #[error("Kaspa node error: {0}")]
    NodeError(String),

    /// No UTXOs available
    #[error("No UTXOs available for spending")]
    NoUtxos,
}

// ============================================================================
// PARAMETERS
// ============================================================================

/// Parameters for TransactionService component.
#[derive(Default)]
pub struct TransactionServiceParameters {
    /// Estimated fee per transaction (in sompi)
    pub estimated_fee: u64,
}

// ============================================================================
// COMPONENT IMPLEMENTATION
// ============================================================================

/// Transaction service component.
///
/// Uses `KaspaRegistry` to support multiple networks.
/// Each network has its own client, transaction builder, and faucet address.
#[derive(Component)]
#[shaku(interface = TransactionServicePort)]
pub struct TransactionService {
    /// Registry of Kaspa clients by network
    #[shaku(inject)]
    kaspa_registry: Arc<dyn KaspaRegistry>,

    /// Estimated fee per transaction
    #[shaku(default = 10_000)]
    estimated_fee: u64,
}

#[async_trait]
impl TransactionServicePort for TransactionService {
    async fn send_payout(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
    ) -> Result<TransactionId, TransactionError> {
        info!(
            "Sending payout: {} sompi to {} on {}",
            amount.as_sompi(),
            recipient.as_str(),
            network
        );

        // 1. Get network-specific resources from registry
        let client = self.kaspa_registry
            .get_client(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        let tx_builder = self.kaspa_registry
            .get_tx_builder(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        let faucet_address = self.kaspa_registry
            .get_faucet_address(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        // 2. Get UTXOs
        debug!("Fetching UTXOs for {}", faucet_address.as_str());
        let utxos = client
            .get_utxos(faucet_address)
            .await
            .map_err(|e| TransactionError::NodeError(e.to_string()))?;

        if utxos.is_empty() {
            return Err(TransactionError::NoUtxos);
        }

        // 3. Check balance
        let total_available: u64 = utxos.iter().map(|u| u.amount).sum();
        let required = amount.as_sompi() + self.estimated_fee;

        if total_available < required {
            return Err(TransactionError::InsufficientFunds {
                available: total_available,
                required,
            });
        }

        // 4. Build transaction
        debug!("Building transaction");
        let signed_tx = tx_builder
            .build_transaction(&utxos, recipient, amount, faucet_address)
            .map_err(|e| TransactionError::BuildFailed(e.to_string()))?;

        // 5. Submit transaction
        debug!("Submitting transaction");
        let tx_id = client
            .submit_transaction(signed_tx)
            .await
            .map_err(|e| TransactionError::SubmitFailed(e.to_string()))?;

        info!("Transaction submitted: {}", tx_id.as_str());
        Ok(tx_id)
    }

    async fn get_faucet_balance(&self, network: &str) -> Result<u64, TransactionError> {
        let client = self.kaspa_registry
            .get_client(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        let faucet_address = self.kaspa_registry
            .get_faucet_address(network)
            .ok_or_else(|| TransactionError::NetworkNotConfigured(network.to_string()))?;

        client
            .get_balance(faucet_address)
            .await
            .map(|a| a.as_sompi())
            .map_err(|e| TransactionError::NodeError(e.to_string()))
    }

    async fn is_healthy(&self) -> bool {
        self.kaspa_registry.is_any_healthy().await
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_transaction_error_display() {
        let err = TransactionError::NetworkNotConfigured("testnet".to_string());
        assert!(err.to_string().contains("testnet"));

        let err = TransactionError::InsufficientFunds {
            available: 100,
            required: 200,
        };
        assert!(err.to_string().contains("100"));
        assert!(err.to_string().contains("200"));
    }
}
```

---

## Изменения в импортах

Добавить в `src/bootstrap/di/mod.rs`:

```rust
// TransactionService теперь зависит от KaspaRegistry
// Убедиться что KaspaRegistry экспортируется
pub use kaspa_registry::KaspaRegistry;
```

---

## Обновить существующие тесты

Тесты которые создавали `TransactionService::new()` нужно обновить для использования DI или mock'ов:

```rust
// Старый способ (удалить):
let service = TransactionService::new(client, address, builder);

// Новый способ (через mock):
// См. итерацию 9 для деталей тестирования
```

---

## Команды для проверки

```bash
# Компиляция
cargo build

# Тесты (могут потребовать обновления)
cargo test transaction_service

# Clippy
cargo clippy --all-targets
```

---

## Чек-лист проверки

- [ ] `TransactionService` имеет `#[derive(Component)]`
- [ ] `#[shaku(interface = TransactionServicePort)]` добавлен
- [ ] Зависимость `KaspaRegistry` инжектируется через `#[shaku(inject)]`
- [ ] Метод `new()` удалён (или оставлен для тестов)
- [ ] Все методы используют `self.kaspa_registry` вместо прямого client
- [ ] `cargo build` проходит
- [ ] Существующие тесты обновлены

---

## Следующая итерация

[05-module-definition.md](./05-module-definition.md) - Определение FaucetModule
