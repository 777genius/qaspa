# Итерация 8: AppState Refactoring

## Цель

Рефакторинг `AppState` для работы с DI модулем вместо прямого хранения сервисов.

---

## Входные зависимости

- Выполнена [Итерация 7](./07-server-integration.md)
- Server использует DI

---

## Текущий код (`src/api/state.rs`)

```rust
pub struct AppState {
    pub claim_service: Arc<dyn ClaimServicePort>,
    pub status_handler: Arc<dyn GetFaucetStatusHandlerPort>,
    default_payout_amounts: std::collections::HashMap<String, u64>,
}

impl AppState {
    pub fn new(
        claim_service: Arc<dyn ClaimServicePort>,
        status_handler: Arc<dyn GetFaucetStatusHandlerPort>,
    ) -> Self {
        // Hardcoded payout amounts
        let mut default_payout_amounts = std::collections::HashMap::new();
        default_payout_amounts.insert("mainnet".to_string(), 100_000_000);
        // ...
    }
}
```

**Проблемы:**
1. Hardcoded payout amounts
2. Прямое хранение сервисов (дублирование с DI)
3. `new()` требует ручной передачи сервисов

---

## Новый код

```rust
//! Unified application state
//!
//! Single source of truth for app state - used by all handlers.

use std::collections::HashMap;
use std::sync::Arc;

use shaku::HasComponent;

use crate::bootstrap::di::FaucetModule;
use crate::features::claim::application::services::ClaimServicePort;
use crate::features::status::application::queries::GetFaucetStatusHandlerPort;
use crate::shared::domain::value_objects::Amount;

/// Unified application state containing all services.
///
/// This struct wraps the DI module and provides convenient access
/// to services for HTTP handlers.
///
/// # Design
///
/// Instead of storing individual services, AppState holds the entire
/// DI module. Services are resolved on-demand using `module.resolve()`.
///
/// This approach:
/// - Reduces boilerplate (no need to resolve each service manually)
/// - Ensures consistent service instances across handlers
/// - Makes it easy to add new services without changing AppState
///
/// # Example
///
/// ```ignore
/// // In handler:
/// async fn claim_funds(
///     State(state): State<Arc<AppState>>,
///     ...
/// ) -> Result<...> {
///     let service = state.claim_service();
///     service.process_claim(request).await
/// }
/// ```
pub struct AppState {
    /// DI module containing all services
    module: Arc<FaucetModule>,

    /// Default payout amounts per network (in sompi)
    /// Loaded from configuration at startup
    payout_amounts: HashMap<String, u64>,
}

impl AppState {
    /// Create AppState from DI module and configuration.
    ///
    /// # Arguments
    /// * `module` - Initialized DI module
    /// * `payout_amounts` - Payout amounts per network from config
    ///
    /// # Example
    ///
    /// ```ignore
    /// let module = di::build_module(&config).await?;
    /// let payout_amounts = config.enabled_networks()
    ///     .map(|(name, settings)| (name.clone(), settings.payout_amount))
    ///     .collect();
    /// let state = AppState::from_module(module, payout_amounts);
    /// ```
    pub fn from_module(
        module: Arc<FaucetModule>,
        payout_amounts: HashMap<String, u64>,
    ) -> Self {
        Self {
            module,
            payout_amounts,
        }
    }

    // ========================================================================
    // SERVICE ACCESSORS
    // ========================================================================

    /// Get the claim service.
    ///
    /// Resolves the service from the DI module on each call.
    /// The service is a singleton within the module.
    pub fn claim_service(&self) -> Arc<dyn ClaimServicePort> {
        self.module.resolve()
    }

    /// Get the faucet status handler.
    pub fn status_handler(&self) -> Arc<dyn GetFaucetStatusHandlerPort> {
        self.module.resolve()
    }

    // ========================================================================
    // CONFIGURATION ACCESSORS
    // ========================================================================

    /// Get payout amount for a network.
    ///
    /// Returns the configured payout amount or a default of 10 KAS.
    pub fn get_payout_amount(&self, network: &str) -> Amount {
        let sompi = self
            .payout_amounts
            .get(network)
            .copied()
            .unwrap_or(1_000_000_000); // Default 10 KAS
        Amount::from_sompi(sompi)
    }

    /// Get all configured networks.
    pub fn networks(&self) -> Vec<&str> {
        self.payout_amounts.keys().map(|s| s.as_str()).collect()
    }

    // ========================================================================
    // HEALTH CHECKS
    // ========================================================================

    /// Check if the application is healthy.
    ///
    /// Verifies that critical services are operational.
    pub async fn is_healthy(&self) -> bool {
        self.module.health_check().await
    }
}

// ============================================================================
// COMPATIBILITY LAYER (OPTIONAL)
// ============================================================================

impl AppState {
    /// Legacy constructor for tests.
    ///
    /// Creates AppState with default payout amounts.
    /// Prefer `from_module()` for production use.
    #[cfg(test)]
    pub fn new_for_testing(module: Arc<FaucetModule>) -> Self {
        let mut payout_amounts = HashMap::new();
        payout_amounts.insert("testnet".to_string(), 1_000_000_000);
        payout_amounts.insert("testnet-10".to_string(), 1_000_000_000);
        payout_amounts.insert("testnet-11".to_string(), 1_000_000_000);

        Self {
            module,
            payout_amounts,
        }
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_get_payout_amount_default() {
        // Without a real module, we can't test this fully
        // See integration tests in iteration 9
    }

    #[test]
    fn test_payout_amount_parsing() {
        let amount = Amount::from_sompi(1_000_000_000);
        assert_eq!(amount.as_sompi(), 1_000_000_000);
    }
}
```

---

## Обновить handlers

Handlers теперь используют методы вместо полей:

### До

```rust
// src/features/claim/presentation/handlers.rs
pub async fn claim_funds(
    State(state): State<Arc<AppState>>,
    ...
) -> ... {
    // Старый способ
    state.claim_service.process_claim(request).await
}
```

### После

```rust
pub async fn claim_funds(
    State(state): State<Arc<AppState>>,
    ...
) -> ... {
    // Новый способ
    state.claim_service().process_claim(request).await
}
```

---

## Файлы для обновления handlers

1. `src/features/claim/presentation/handlers.rs`
   - `claim_funds()` - использовать `state.claim_service()`
   - `get_claim_history()` - использовать `state.claim_service()`

2. `src/features/status/presentation/handlers.rs`
   - `get_faucet_status()` - использовать `state.status_handler()`

---

## Пример обновлённого handler

```rust
// src/features/claim/presentation/handlers.rs

pub async fn claim_funds(
    Path(network): Path<String>,
    State(state): State<Arc<AppState>>,
    ClientIp(ip): ClientIp,
    Json(request): Json<ClaimRequest>,
) -> Result<Json<ApiResponse<ClaimResponseDto>>, (StatusCode, Json<ApiError>)> {
    // Валидация...

    // Получаем сервис через метод
    let claim_service = state.claim_service();

    // Используем сервис
    match claim_service.process_claim(service_request).await {
        Ok(result) => {
            info!("Claim successful: {}", result.claim_id.to_string());
            Ok(ApiResponse::ok(ClaimResponseDto::from_service(result)))
        }
        Err(e) => {
            // ...
        }
    }
}
```

---

## Команды для проверки

```bash
# Компиляция
cargo build

# Тесты
cargo test

# Clippy
cargo clippy --all-targets

# Запуск
cargo run
```

---

## Чек-лист проверки

- [ ] `AppState` хранит `Arc<FaucetModule>` вместо отдельных сервисов
- [ ] `from_module()` конструктор создан
- [ ] Методы `claim_service()`, `status_handler()` добавлены
- [ ] Payout amounts берутся из переданного HashMap
- [ ] Handlers обновлены для использования методов
- [ ] `cargo build` проходит
- [ ] `cargo test` проходит
- [ ] Сервер работает корректно

---

## Следующая итерация

[09-testing-verification.md](./09-testing-verification.md) - Тестирование и верификация
