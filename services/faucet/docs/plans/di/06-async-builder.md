# Итерация 6: Async Module Builder

## Цель

Реализовать `build_module()` - асинхронную функцию для инициализации всех ресурсов и сборки DI модуля.

---

## Входные зависимости

- Выполнена [Итерация 5](./05-module-definition.md)
- `FaucetModule` определён со всеми компонентами

---

## Файл: `src/bootstrap/di/builder.rs`

```rust
//! Async module builder
//!
//! Initializes async resources and builds the DI module.

use std::sync::Arc;

use anyhow::{Context, Result};
use secrecy::ExposeSecret;
use tracing::{debug, info, warn};

use crate::bootstrap::config::AppConfig;
use crate::features::claim::infrastructure::kaspa::{KaspaNodeClient, TransactionBuilder};
use crate::features::captcha::infrastructure::TurnstileClientParameters;
use crate::features::rate_limit::application::ports::RateLimitConfig;
use crate::features::rate_limit::application::services::RateLimitServiceParameters;
use crate::features::rate_limit::infrastructure::RedisRateLimiterParameters;
use crate::shared::domain::value_objects::WalletAddress;
use crate::shared::infrastructure::db;
use crate::shared::infrastructure::redis;

use super::infrastructure::{
    DatabasePoolComponent, DatabasePoolParameters,
    RedisPoolComponent, RedisPoolParameters,
};
use super::kaspa_registry::{KaspaRegistryBuilder, KaspaRegistryParameters};
use super::module::FaucetModule;

// ============================================================================
// MAIN BUILDER FUNCTION
// ============================================================================

/// Build the DI module with all dependencies initialized.
///
/// This function performs the following steps:
/// 1. Creates database connection pool
/// 2. Creates Redis connection pool
/// 3. Connects to all enabled Kaspa networks
/// 4. Configures all component parameters
/// 5. Builds the Shaku module
///
/// # Arguments
/// * `config` - Application configuration
///
/// # Returns
/// * `Ok(Arc<FaucetModule>)` on success
/// * `Err` if any connection fails
///
/// # Example
///
/// ```ignore
/// let config = AppConfig::load()?;
/// let module = build_module(&config).await?;
///
/// // Resolve services
/// let claim_service: Arc<dyn ClaimServicePort> = module.resolve();
/// ```
pub async fn build_module(config: &AppConfig) -> Result<Arc<FaucetModule>> {
    info!("Initializing DI container...");

    // ========================================================================
    // STEP 1: Initialize Database Pool
    // ========================================================================
    info!("Connecting to database...");
    let db_conn = db::create_pool(&config.database)
        .await
        .context("Failed to create database connection pool")?;
    debug!("Database connection established");

    // ========================================================================
    // STEP 2: Initialize Redis Pool
    // ========================================================================
    info!("Connecting to Redis...");
    let redis_pool = redis::pool::create_pool(&config.redis)
        .context("Failed to create Redis connection pool")?;
    debug!("Redis connection established");

    // ========================================================================
    // STEP 3: Initialize Kaspa Clients
    // ========================================================================
    info!("Connecting to Kaspa networks...");
    let kaspa_params = initialize_kaspa_registry(config).await?;

    // ========================================================================
    // STEP 4: Build Configuration Parameters
    // ========================================================================
    debug!("Configuring component parameters...");

    // Rate limit config
    let rate_limit_config = build_rate_limit_config(config);

    // Captcha config
    let captcha_params = TurnstileClientParameters {
        config: crate::features::captcha::application::ports::CaptchaConfig {
            enabled: config.captcha.enabled,
            secret_key: config.captcha.turnstile_secret.expose_secret().clone(),
            site_key: config.captcha.turnstile_site_key.clone(),
        },
        ..Default::default()
    };

    // ========================================================================
    // STEP 5: Build Module
    // ========================================================================
    info!("Building DI module...");

    let module = FaucetModule::builder()
        // Pre-initialized pools
        .with_component_parameters::<DatabasePoolComponent>(
            DatabasePoolParameters { connection: db_conn }
        )
        .with_component_parameters::<RedisPoolComponent>(
            RedisPoolParameters { pool: redis_pool }
        )
        .with_component_parameters::<super::kaspa_registry::KaspaRegistryComponent>(
            kaspa_params
        )
        // Infrastructure configuration
        .with_component_parameters::<crate::features::rate_limit::infrastructure::RedisRateLimiter>(
            RedisRateLimiterParameters {
                config: rate_limit_config.clone(),
                ..Default::default()
            }
        )
        .with_component_parameters::<crate::features::captcha::infrastructure::TurnstileClient>(
            captcha_params
        )
        // Application service configuration
        .with_component_parameters::<crate::features::rate_limit::application::services::RateLimitService>(
            RateLimitServiceParameters {
                config: rate_limit_config,
                ..Default::default()
            }
        )
        .build();

    info!("DI container initialized successfully");
    Ok(Arc::new(module))
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/// Initialize Kaspa registry with all enabled networks.
async fn initialize_kaspa_registry(config: &AppConfig) -> Result<KaspaRegistryParameters> {
    let mut builder = KaspaRegistryBuilder::new();

    for (network_name, settings) in config.enabled_networks() {
        info!("  Connecting to network: {}", network_name);

        // Create and connect client
        let client = KaspaNodeClient::new(&settings.rpc_url, &settings.network_id);

        match client.connect().await {
            Ok(()) => {
                debug!("    Connected to {}", settings.rpc_url);
            }
            Err(e) => {
                warn!(
                    "    Failed to connect to {} ({}): {}",
                    network_name, settings.rpc_url, e
                );
                // Continue with other networks - partial connectivity is acceptable
                continue;
            }
        }

        // Parse private key
        let private_key_hex = settings.private_key.expose_secret();
        let private_key_bytes = hex::decode(private_key_hex)
            .with_context(|| format!("Invalid private key hex for network {}", network_name))?;

        if private_key_bytes.len() != 32 {
            anyhow::bail!(
                "Private key for network {} must be 32 bytes, got {}",
                network_name,
                private_key_bytes.len()
            );
        }

        let mut key_array = [0u8; 32];
        key_array.copy_from_slice(&private_key_bytes);

        // Create transaction builder
        let tx_builder = TransactionBuilder::from_private_key(&key_array)
            .with_context(|| format!("Failed to create transaction builder for {}", network_name))?;

        // Parse faucet address
        let faucet_address = WalletAddress::new(&settings.faucet_address)
            .map_err(|e| anyhow::anyhow!("Invalid faucet address for {}: {}", network_name, e))?;

        // Add to registry
        builder = builder.with_network(
            network_name,
            Arc::new(client),
            Arc::new(tx_builder),
            faucet_address,
        );

        info!("    Network {} initialized successfully", network_name);
    }

    Ok(builder.build())
}

/// Build rate limit configuration from app config.
fn build_rate_limit_config(config: &AppConfig) -> RateLimitConfig {
    // Use first enabled network's settings, or defaults
    if let Some((_, settings)) = config.enabled_networks().next() {
        RateLimitConfig {
            max_requests_per_ip: settings.daily_limit_per_ip,
            max_requests_per_address: settings.daily_limit_per_address,
            window: std::time::Duration::from_secs(24 * 60 * 60), // 24 hours
        }
    } else {
        RateLimitConfig::default()
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rate_limit_config_default() {
        let config = RateLimitConfig::default();
        assert!(config.max_requests_per_ip > 0);
        assert!(config.max_requests_per_address > 0);
    }
}
```

---

## Обработка ошибок

### Стратегия

1. **Database/Redis** - критические ошибки, fail fast
2. **Kaspa networks** - partial connectivity OK, log warnings
3. **Configuration** - validation errors, fail fast

### Логирование

```
INFO  Initializing DI container...
INFO  Connecting to database...
DEBUG Database connection established
INFO  Connecting to Redis...
DEBUG Redis connection established
INFO  Connecting to Kaspa networks...
INFO    Connecting to network: testnet-10
DEBUG     Connected to wss://testnet-10.kaspa.example.com
INFO    Network testnet-10 initialized successfully
INFO    Connecting to network: mainnet
WARN      Failed to connect to mainnet (wss://mainnet.kaspa.example.com): Connection refused
DEBUG Configuring component parameters...
INFO  Building DI module...
INFO  DI container initialized successfully
```

---

## Обновить экспорты

### `src/bootstrap/di/mod.rs`

```rust
pub use builder::build_module;
```

### `src/bootstrap/mod.rs`

```rust
pub mod config;
pub mod di;
pub mod server;
pub mod tracing;

// Re-export commonly used items
pub use config::AppConfig;
pub use di::{build_module, FaucetModule};
```

---

## Команды для проверки

```bash
# Компиляция
cargo build

# Проверить что builder компилируется
cargo build --lib

# Clippy
cargo clippy --all-targets
```

---

## Чек-лист проверки

- [ ] `build_module()` асинхронная
- [ ] Database pool создаётся первым
- [ ] Redis pool создаётся вторым
- [ ] Kaspa registry инициализируется для всех enabled networks
- [ ] Partial connectivity для Kaspa networks - OK (warn, not error)
- [ ] Все параметры компонентов передаются
- [ ] Логирование на каждом шаге
- [ ] `cargo build` проходит
- [ ] `cargo clippy` без warnings

---

## Следующая итерация

[07-server-integration.md](./07-server-integration.md) - Интеграция в server.rs
