# Итерация 1: Структура DI модуля

## Цель

Создать базовую структуру директории `src/bootstrap/di/` с заглушками для всех компонентов.

---

## Входные зависимости

- Прочитана [Итерация 0](./00-current-state.md)
- Понятна текущая архитектура

---

## Создаваемые файлы

### 1. `src/bootstrap/di/mod.rs`

```rust
//! Dependency Injection module
//!
//! Shaku-based DI container for qaspa-faucet.

mod builder;
mod infrastructure;
mod kaspa_registry;
mod module;

pub use builder::build_module;
pub use kaspa_registry::{KaspaRegistry, KaspaRegistryComponent};
pub use module::FaucetModule;

// Re-export parameter types for external configuration
pub use infrastructure::{DatabasePoolParameters, RedisPoolParameters};
pub use kaspa_registry::KaspaRegistryParameters;
```

### 2. `src/bootstrap/di/module.rs`

```rust
//! FaucetModule definition
//!
//! Main Shaku module containing all application components.

use shaku::module;

// TODO: Import all components after they are ready
// use crate::features::...

module! {
    /// Main DI module for the faucet application.
    ///
    /// Contains all infrastructure and application components.
    pub FaucetModule {
        components = [
            // Will be populated in iteration 5
        ],
        providers = []
    }
}
```

### 3. `src/bootstrap/di/infrastructure.rs`

```rust
//! Infrastructure pool wrappers
//!
//! Shaku components for pre-initialized async resources.

// Will be populated in iteration 2

/// Placeholder for DatabasePool parameters
#[derive(Default)]
pub struct DatabasePoolParameters;

/// Placeholder for RedisPool parameters
#[derive(Default)]
pub struct RedisPoolParameters;
```

### 4. `src/bootstrap/di/kaspa_registry.rs`

```rust
//! Kaspa client registry
//!
//! Multi-network support for Kaspa node clients.

use shaku::Interface;

// Will be populated in iteration 3

/// Registry for Kaspa node clients (placeholder)
pub trait KaspaRegistry: Interface + Send + Sync {}

/// Placeholder component
pub struct KaspaRegistryComponent;

/// Placeholder parameters
#[derive(Default)]
pub struct KaspaRegistryParameters;
```

### 5. `src/bootstrap/di/builder.rs`

```rust
//! Async module builder
//!
//! Initializes async resources and builds the DI module.

use std::sync::Arc;
use anyhow::Result;

use crate::bootstrap::config::AppConfig;
use super::module::FaucetModule;

/// Build the DI module with all dependencies initialized.
///
/// This function:
/// 1. Creates database connection pool
/// 2. Creates Redis connection pool
/// 3. Connects to Kaspa networks
/// 4. Builds the Shaku module with all components
///
/// # Errors
///
/// Returns error if any connection fails.
pub async fn build_module(_config: &AppConfig) -> Result<Arc<FaucetModule>> {
    // TODO: Implement in iteration 6
    todo!("DI module builder not yet implemented")
}
```

---

## Изменения в существующих файлах

### `src/bootstrap/mod.rs`

Заменить:
```rust
pub mod di;
```

На:
```rust
pub mod di;
```

Если `di.rs` существует, удалить его - Rust автоматически найдёт `di/mod.rs`.

---

## Команды для выполнения

```bash
# 1. Создать директорию
mkdir -p src/bootstrap/di

# 2. Удалить старый placeholder
rm -f src/bootstrap/di.rs

# 3. Создать файлы (через редактор)

# 4. Проверить компиляцию
cargo build

# 5. Запустить тесты
cargo test
```

---

## Чек-лист проверки

- [ ] Создана директория `src/bootstrap/di/`
- [ ] Удалён `src/bootstrap/di.rs`
- [ ] Созданы все 5 файлов с заглушками
- [ ] `cargo build` проходит без ошибок
- [ ] `cargo test` проходит
- [ ] Модуль корректно экспортируется из `bootstrap`

---

## Ожидаемые ошибки

На этом этапе `build_module()` возвращает `todo!()`, поэтому:
- Сервер не должен вызывать `build_module()` напрямую
- Тесты, использующие DI, должны использовать mock'и

---

## Следующая итерация

[02-infrastructure-pools.md](./02-infrastructure-pools.md) - Pool wrapper components
