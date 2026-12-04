# Итерация 5: Определение FaucetModule

## Цель

Создать полное определение `FaucetModule` с использованием макроса `shaku::module!`.

---

## Входные зависимости

- Выполнена [Итерация 4](./04-transaction-service.md)
- Все компоненты готовы к регистрации

---

## Компоненты для регистрации

### Pre-initialized (Pools)

| Component | Interface | Source |
|-----------|-----------|--------|
| `DatabasePoolComponent` | `DatabasePool` | `bootstrap/di/infrastructure.rs` |
| `RedisPoolComponent` | `RedisPool` | `bootstrap/di/infrastructure.rs` |
| `KaspaRegistryComponent` | `KaspaRegistry` | `bootstrap/di/kaspa_registry.rs` |

### Infrastructure

| Component | Interface | Source |
|-----------|-----------|--------|
| `SeaOrmClaimRepository` | `ClaimRepository` | `features/claim/infrastructure/persistence/repository.rs` |
| `SeaOrmAuditRepository` | `AuditRepository` | `features/audit/infrastructure/repository.rs` |
| `RedisRateLimiter` | `RateLimiter` | `features/rate_limit/infrastructure/redis_limiter.rs` |
| `RedisCache` | `CachePort` | `shared/infrastructure/redis/cache.rs` |
| `RedisEventPublisher` | `EventPublisher` | `shared/infrastructure/redis/pubsub.rs` |
| `TurnstileClient` | `CaptchaVerifierPort` | `features/captcha/infrastructure/turnstile.rs` |

### Application

| Component | Interface | Source |
|-----------|-----------|--------|
| `RateLimitService` | `RateLimitServicePort` | `features/rate_limit/application/services/rate_limit_service.rs` |
| `TransactionService` | `TransactionServicePort` | `features/claim/application/services/transaction_service.rs` |
| `ClaimService` | `ClaimServicePort` | `features/claim/application/services/claim_service.rs` |
| `GetFaucetStatusHandler` | `GetFaucetStatusHandlerPort` | `features/status/application/queries/faucet_status.rs` |

---

## Файл: `src/bootstrap/di/module.rs`

```rust
//! FaucetModule definition
//!
//! Main Shaku module containing all application components.

use shaku::module;

// ============================================================================
// INFRASTRUCTURE IMPORTS
// ============================================================================

// Database
use crate::shared::infrastructure::db::DatabasePool;

// Redis
use crate::shared::infrastructure::redis::{RedisPool, RedisCache, RedisEventPublisher};

// ============================================================================
// FEATURE IMPORTS
// ============================================================================

// Claim feature
use crate::features::claim::application::services::{ClaimService, TransactionService};
use crate::features::claim::domain::ClaimRepository;
use crate::features::claim::infrastructure::persistence::SeaOrmClaimRepository;

// Audit feature
use crate::features::audit::domain::AuditRepository;
use crate::features::audit::infrastructure::SeaOrmAuditRepository;

// Rate limit feature
use crate::features::rate_limit::application::ports::RateLimiter;
use crate::features::rate_limit::application::services::RateLimitService;
use crate::features::rate_limit::infrastructure::RedisRateLimiter;

// Captcha feature
use crate::features::captcha::application::ports::CaptchaVerifierPort;
use crate::features::captcha::infrastructure::TurnstileClient;

// Status feature
use crate::features::status::application::queries::GetFaucetStatusHandler;

// ============================================================================
// LOCAL IMPORTS
// ============================================================================

use super::infrastructure::{DatabasePoolComponent, RedisPoolComponent};
use super::kaspa_registry::KaspaRegistryComponent;

// ============================================================================
// MODULE DEFINITION
// ============================================================================

module! {
    /// Main DI module for the faucet application.
    ///
    /// This module contains all components needed to run the faucet.
    /// Components are organized in layers:
    ///
    /// 1. **Pre-initialized pools** - Database, Redis, Kaspa clients
    /// 2. **Infrastructure** - Repositories, external service adapters
    /// 3. **Application** - Business logic services
    ///
    /// # Example
    ///
    /// ```ignore
    /// let module = FaucetModule::builder()
    ///     .with_component_parameters::<DatabasePoolComponent>(db_params)
    ///     .with_component_parameters::<RedisPoolComponent>(redis_params)
    ///     .with_component_parameters::<KaspaRegistryComponent>(kaspa_params)
    ///     .build();
    ///
    /// let claim_service: Arc<dyn ClaimServicePort> = module.resolve();
    /// ```
    pub FaucetModule {
        components = [
            // ================================================================
            // PRE-INITIALIZED POOLS
            // ================================================================
            // These require async initialization before module building.
            // Parameters must be provided with pre-initialized connections.

            DatabasePoolComponent,
            RedisPoolComponent,
            KaspaRegistryComponent,

            // ================================================================
            // INFRASTRUCTURE - REPOSITORIES
            // ================================================================
            // ORM-based repositories for domain entities.

            SeaOrmClaimRepository,
            SeaOrmAuditRepository,

            // ================================================================
            // INFRASTRUCTURE - EXTERNAL SERVICES
            // ================================================================
            // Adapters for external services and caching.

            RedisRateLimiter,
            RedisCache,
            RedisEventPublisher,
            TurnstileClient,

            // ================================================================
            // APPLICATION SERVICES
            // ================================================================
            // Business logic services that orchestrate domain operations.

            RateLimitService,
            TransactionService,
            ClaimService,
            GetFaucetStatusHandler,
        ],
        providers = []
    }
}

// ============================================================================
// MODULE EXTENSIONS
// ============================================================================

impl FaucetModule {
    /// Check if the module is healthy by verifying key dependencies.
    pub async fn health_check(&self) -> bool {
        // Resolve services and check their health
        use crate::features::claim::application::services::TransactionServicePort;
        use shaku::HasComponent;

        let tx_service: std::sync::Arc<dyn TransactionServicePort> = self.resolve();
        tx_service.is_healthy().await
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    // Module definition tests require full integration setup
    // See iteration 9 for testing details
}
```

---

## Проверка импортов

Убедиться что все компоненты экспортируются из своих модулей:

### `src/features/claim/infrastructure/persistence/mod.rs`

```rust
mod entity;
mod repository;

pub use repository::SeaOrmClaimRepository;
```

### `src/features/audit/infrastructure/mod.rs`

```rust
mod repository;

pub use repository::SeaOrmAuditRepository;
```

### `src/features/rate_limit/infrastructure/mod.rs`

```rust
mod redis_limiter;

pub use redis_limiter::RedisRateLimiter;
```

### `src/features/captcha/infrastructure/mod.rs`

```rust
mod turnstile;

pub use turnstile::TurnstileClient;
```

### `src/shared/infrastructure/redis/mod.rs`

```rust
mod cache;
mod pool;
mod pubsub;

pub use cache::RedisCache;
pub use pool::{RedisPool, DeadpoolRedis, create_pool};
pub use pubsub::RedisEventPublisher;
```

---

## Обновить `src/bootstrap/di/mod.rs`

```rust
//! Dependency Injection module
//!
//! Shaku-based DI container for qaspa-faucet.

mod builder;
mod infrastructure;
mod kaspa_registry;
mod module;

// Main module
pub use module::FaucetModule;

// Builder function
pub use builder::build_module;

// Infrastructure components
pub use infrastructure::{
    DatabasePoolComponent, DatabasePoolParameters,
    RedisPoolComponent, RedisPoolParameters,
};

// Kaspa registry
pub use kaspa_registry::{
    KaspaRegistry, KaspaRegistryComponent, KaspaRegistryParameters,
    KaspaRegistryBuilder, NetworkEntry,
};
```

---

## Команды для проверки

```bash
# Компиляция (важно - проверяет все импорты)
cargo build

# Проверить что модуль компилируется
cargo build --lib

# Clippy
cargo clippy --all-targets
```

---

## Возможные ошибки

### 1. "Cannot find type X in this scope"

**Причина:** Компонент не экспортируется из своего модуля.
**Решение:** Добавить `pub use` в соответствующий `mod.rs`.

### 2. "X does not implement Interface"

**Причина:** Trait не имеет `Interface` marker.
**Решение:** Добавить `use shaku::Interface` и `: Interface` в trait definition.

### 3. "Conflicting implementations"

**Причина:** Два компонента реализуют один interface.
**Решение:** Убедиться что каждый interface имеет только один компонент.

---

## Чек-лист проверки

- [ ] Все 13 компонентов добавлены в `module!`
- [ ] Все импорты корректны
- [ ] Компоненты правильно экспортируются из feature модулей
- [ ] `cargo build` проходит без ошибок
- [ ] `cargo clippy` без warnings
- [ ] Module extensions (health_check) работают

---

## Следующая итерация

[06-async-builder.md](./06-async-builder.md) - Async build_module()
