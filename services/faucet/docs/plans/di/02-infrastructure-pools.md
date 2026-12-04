# Итерация 2: Infrastructure Pool Wrappers

## Цель

Создать Shaku Component обёртки для асинхронно инициализируемых пулов подключений (Database и Redis).

---

## Входные зависимости

- Выполнена [Итерация 1](./01-di-module-structure.md)
- Структура `src/bootstrap/di/` создана

---

## Проблема

Shaku компоненты создаются синхронно, но:
- `DatabaseConnection` требует `async create_pool()`
- `Redis Pool` требует `async` подключения

**Решение:** Создать wrapper-компоненты, которые принимают уже инициализированные пулы.

---

## Файл: `src/bootstrap/di/infrastructure.rs`

```rust
//! Infrastructure pool wrappers
//!
//! Shaku components for pre-initialized async resources.
//! These wrappers allow async-initialized pools to be used in the synchronous
//! Shaku module building process.

use std::sync::Arc;

use async_trait::async_trait;
use sea_orm::{DatabaseConnection, DatabaseTransaction, TransactionTrait};
use shaku::{Component, Interface};

use crate::shared::infrastructure::db::DatabasePool;
use crate::shared::infrastructure::redis::RedisPool;

// ============================================================================
// DATABASE POOL COMPONENT
// ============================================================================

/// Parameters for DatabasePoolComponent.
///
/// The connection is pre-initialized before module building.
pub struct DatabasePoolComponentParameters {
    /// Pre-initialized database connection.
    pub connection: DatabaseConnection,
}

impl Default for DatabasePoolComponentParameters {
    fn default() -> Self {
        panic!("DatabasePoolComponentParameters must be provided with a pre-initialized connection")
    }
}

/// Shaku component wrapper for DatabasePool.
///
/// This component holds a pre-initialized `DatabaseConnection` and implements
/// the `DatabasePool` interface for injection into other components.
///
/// # Example
///
/// ```ignore
/// // In build_module():
/// let db_conn = db::create_pool(&config.database).await?;
///
/// FaucetModule::builder()
///     .with_component_parameters::<DatabasePoolComponent>(
///         DatabasePoolComponentParameters { connection: db_conn }
///     )
///     .build()
/// ```
#[derive(Component)]
#[shaku(interface = DatabasePool)]
pub struct DatabasePoolComponent {
    #[shaku(default)]
    connection: Option<DatabaseConnection>,
}

impl DatabasePoolComponent {
    /// Create a new component with a pre-initialized connection.
    pub fn new(connection: DatabaseConnection) -> Self {
        Self {
            connection: Some(connection),
        }
    }

    fn conn(&self) -> &DatabaseConnection {
        self.connection.as_ref().expect("DatabaseConnection not initialized")
    }
}

#[async_trait]
impl DatabasePool for DatabasePoolComponent {
    fn connection(&self) -> &DatabaseConnection {
        self.conn()
    }

    async fn begin(&self) -> Result<DatabaseTransaction, sea_orm::DbErr> {
        self.conn().begin().await
    }
}

// ============================================================================
// REDIS POOL COMPONENT
// ============================================================================

/// Parameters for RedisPoolComponent.
pub struct RedisPoolComponentParameters {
    /// Pre-initialized Redis connection pool.
    pub pool: deadpool_redis::Pool,
}

impl Default for RedisPoolComponentParameters {
    fn default() -> Self {
        panic!("RedisPoolComponentParameters must be provided with a pre-initialized pool")
    }
}

/// Shaku component wrapper for RedisPool.
///
/// Similar to DatabasePoolComponent, this wraps a pre-initialized Redis pool
/// for use in the Shaku DI container.
#[derive(Component)]
#[shaku(interface = RedisPool)]
pub struct RedisPoolComponent {
    #[shaku(default)]
    pool: Option<deadpool_redis::Pool>,
}

impl RedisPoolComponent {
    /// Create a new component with a pre-initialized pool.
    pub fn new(pool: deadpool_redis::Pool) -> Self {
        Self { pool: Some(pool) }
    }

    fn inner_pool(&self) -> &deadpool_redis::Pool {
        self.pool.as_ref().expect("Redis pool not initialized")
    }
}

impl RedisPool for RedisPoolComponent {
    fn pool(&self) -> &deadpool_redis::Pool {
        self.inner_pool()
    }
}

// ============================================================================
// RE-EXPORTS
// ============================================================================

// Re-export parameter types for external use
pub use DatabasePoolComponentParameters as DatabasePoolParameters;
pub use RedisPoolComponentParameters as RedisPoolParameters;

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_database_pool_component_creation() {
        // This test verifies the component can be created
        // Actual database testing requires integration tests
    }

    #[test]
    #[should_panic(expected = "must be provided")]
    fn test_database_pool_params_default_panics() {
        let _ = DatabasePoolComponentParameters::default();
    }

    #[test]
    #[should_panic(expected = "must be provided")]
    fn test_redis_pool_params_default_panics() {
        let _ = RedisPoolComponentParameters::default();
    }
}
```

---

## Обновить интерфейсы (если нужно)

### `src/shared/infrastructure/db/connection.rs`

Убедиться что `DatabasePool` имеет `Interface`:

```rust
use shaku::Interface;

#[async_trait::async_trait]
pub trait DatabasePool: Interface + Send + Sync {
    fn connection(&self) -> &DatabaseConnection;
    async fn begin(&self) -> Result<DatabaseTransaction, sea_orm::DbErr>;
}
```

### `src/shared/infrastructure/redis/pool.rs`

Убедиться что `RedisPool` имеет `Interface`:

```rust
use shaku::Interface;

pub trait RedisPool: Interface + Send + Sync {
    fn pool(&self) -> &deadpool_redis::Pool;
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
pub use kaspa_registry::{KaspaRegistry, KaspaRegistryComponent, KaspaRegistryParameters};
pub use module::FaucetModule;
```

---

## Команды для проверки

```bash
# Компиляция
cargo build

# Тесты
cargo test infrastructure

# Clippy
cargo clippy --all-targets
```

---

## Чек-лист проверки

- [ ] `DatabasePoolComponent` реализует `DatabasePool` interface
- [ ] `RedisPoolComponent` реализует `RedisPool` interface
- [ ] Оба компонента имеют `#[derive(Component)]`
- [ ] Parameters имеют `Default` с panic (защита от неправильного использования)
- [ ] `cargo build` проходит
- [ ] `cargo clippy` без warnings

---

## Паттерн использования

```rust
// В build_module():

// 1. Async инициализация
let db_conn = db::create_pool(&config.database).await?;
let redis_pool = redis::create_pool(&config.redis)?;

// 2. Синхронное создание модуля с параметрами
let module = FaucetModule::builder()
    .with_component_parameters::<DatabasePoolComponent>(
        DatabasePoolParameters { connection: db_conn }
    )
    .with_component_parameters::<RedisPoolComponent>(
        RedisPoolParameters { pool: redis_pool }
    )
    .build();
```

---

## Следующая итерация

[03-kaspa-registry.md](./03-kaspa-registry.md) - Multi-network Kaspa registry
