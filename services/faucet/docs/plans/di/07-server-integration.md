# Итерация 7: Server Integration

## Цель

Интегрировать DI модуль в `server.rs` - заменить `build_dev_router()` на production router с реальными сервисами.

---

## Входные зависимости

- Выполнена [Итерация 6](./06-async-builder.md)
- `build_module()` работает

---

## Текущий код (`src/bootstrap/server.rs`)

```rust
pub async fn run(config: AppConfig) -> Result<()> {
    // 1. Create database pool
    let db_conn = db::create_pool(&config.database).await?;
    info!("Database connected");

    // 2. Run migrations
    migration::Migrator::up(&db_conn, None).await?;
    info!("Migrations applied");

    // 3. Build router (using dev router for now - full router needs DI setup)
    // TODO: Initialize Redis, Kaspa clients, services, and create AppState
    let app = api::build_dev_router();  // <-- ПРОБЛЕМА

    // 4. Serve
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
}
```

---

## Новый код

```rust
//! HTTP server initialization

use std::net::SocketAddr;
use std::sync::Arc;

use anyhow::{Context, Result};
use sea_orm_migration::MigratorTrait;
use shaku::HasComponent;
use tracing::info;

use super::config::AppConfig;
use super::di;
use crate::api::{self, AppState};
use crate::shared::infrastructure::db::DatabasePool;

/// Run the HTTP server with the given configuration.
///
/// # Steps
///
/// 1. Build DI module (initializes all async resources)
/// 2. Run database migrations
/// 3. Create AppState from DI module
/// 4. Build production router
/// 5. Bind and serve
///
/// # Errors
///
/// Returns error if:
/// - DI initialization fails (database, redis, kaspa connections)
/// - Migrations fail
/// - Server fails to bind or start
pub async fn run(config: AppConfig) -> Result<()> {
    // ========================================================================
    // STEP 1: Build DI Module
    // ========================================================================
    // This initializes all async resources:
    // - Database connection pool
    // - Redis connection pool
    // - Kaspa network clients
    let module = di::build_module(&config)
        .await
        .context("Failed to initialize DI container")?;

    // ========================================================================
    // STEP 2: Run Migrations
    // ========================================================================
    // Get database pool from DI module and run migrations
    let db_pool: Arc<dyn DatabasePool> = module.resolve();
    migration::Migrator::up(db_pool.connection(), None)
        .await
        .context("Failed to run database migrations")?;
    info!("Migrations applied");

    // ========================================================================
    // STEP 3: Create AppState
    // ========================================================================
    // Build payout amounts map from config
    let payout_amounts: std::collections::HashMap<String, u64> = config
        .enabled_networks()
        .map(|(name, settings)| (name.clone(), settings.payout_amount))
        .collect();

    let app_state = Arc::new(AppState::from_module(module, payout_amounts));

    // ========================================================================
    // STEP 4: Build Production Router
    // ========================================================================
    let app = api::build_router(app_state, &config.server.cors_origins);

    // ========================================================================
    // STEP 5: Bind and Serve
    // ========================================================================
    let addr: SocketAddr = format!("{}:{}", config.server.host, config.server.port)
        .parse()
        .context("Invalid server address")?;

    info!("Starting server on http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .context("Failed to bind to address")?;

    axum::serve(listener, app)
        .await
        .context("Server error")?;

    Ok(())
}

// ============================================================================
// GRACEFUL SHUTDOWN (Optional Enhancement)
// ============================================================================

/// Run server with graceful shutdown support.
///
/// Handles SIGINT (Ctrl+C) and SIGTERM signals for clean shutdown.
#[allow(dead_code)]
pub async fn run_with_shutdown(config: AppConfig) -> Result<()> {
    use tokio::signal;

    // Build everything as before
    let module = di::build_module(&config).await?;

    let db_pool: Arc<dyn DatabasePool> = module.resolve();
    migration::Migrator::up(db_pool.connection(), None).await?;
    info!("Migrations applied");

    let payout_amounts: std::collections::HashMap<String, u64> = config
        .enabled_networks()
        .map(|(name, settings)| (name.clone(), settings.payout_amount))
        .collect();

    let app_state = Arc::new(AppState::from_module(module, payout_amounts));
    let app = api::build_router(app_state, &config.server.cors_origins);

    let addr: SocketAddr = format!("{}:{}", config.server.host, config.server.port).parse()?;
    info!("Starting server on http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;

    // Serve with graceful shutdown
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    info!("Server shutdown complete");
    Ok(())
}

async fn shutdown_signal() {
    use tokio::signal;

    let ctrl_c = async {
        signal::ctrl_c()
            .await
            .expect("Failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        signal::unix::signal(signal::unix::SignalKind::terminate())
            .expect("Failed to install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => info!("Received Ctrl+C, shutting down..."),
        _ = terminate => info!("Received SIGTERM, shutting down..."),
    }
}
```

---

## Удалить build_dev_router()

Если `build_dev_router()` больше не нужен, можно удалить его из `src/api/router.rs`:

```rust
// УДАЛИТЬ:
pub fn build_dev_router() -> Router {
    Router::new()
        .route("/health", get(health_check))
}
```

Или оставить для development/testing.

---

## Обновить imports в server.rs

```rust
use super::di;  // Добавить
use crate::api::{self, AppState};  // Обновить
use crate::shared::infrastructure::db::DatabasePool;  // Добавить
use shaku::HasComponent;  // Добавить
```

---

## Команды для проверки

```bash
# Компиляция
cargo build

# Запуск (требует конфигурацию)
cargo run

# Проверить что сервер стартует
curl http://localhost:8080/health
```

---

## Ожидаемый вывод при старте

```
INFO  qaspa_faucet::bootstrap::di::builder: Initializing DI container...
INFO  qaspa_faucet::bootstrap::di::builder: Connecting to database...
INFO  qaspa_faucet::bootstrap::di::builder: Connecting to Redis...
INFO  qaspa_faucet::bootstrap::di::builder: Connecting to Kaspa networks...
INFO  qaspa_faucet::bootstrap::di::builder:   Connecting to network: testnet-10
INFO  qaspa_faucet::bootstrap::di::builder:   Network testnet-10 initialized successfully
INFO  qaspa_faucet::bootstrap::di::builder: Building DI module...
INFO  qaspa_faucet::bootstrap::di::builder: DI container initialized successfully
INFO  qaspa_faucet::bootstrap::server: Migrations applied
INFO  qaspa_faucet::bootstrap::server: Starting server on http://0.0.0.0:8080
```

---

## Чек-лист проверки

- [ ] `build_dev_router()` заменён на `build_router()`
- [ ] DI module создаётся через `di::build_module()`
- [ ] Migrations запускаются после DI init
- [ ] AppState создаётся из DI module
- [ ] Payout amounts берутся из config
- [ ] Сервер запускается без ошибок
- [ ] Health endpoint работает
- [ ] Claim endpoint работает (требует полной настройки)

---

## Следующая итерация

[08-appstate-refactor.md](./08-appstate-refactor.md) - Рефакторинг AppState
