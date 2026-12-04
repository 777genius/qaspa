# Итерация 1: Project Setup

## Цель

Создать базовую структуру проекта с Feature-Based архитектурой, рабочей конфигурацией и минимальным axum сервером.

## Результат

- Компилируемый Rust проект
- Feature-Based структура папок (DDD + Clean Architecture внутри каждой фичи)
- Bootstrap модуль для инициализации
- Shared kernel для общего кода
- Загрузка конфигурации
- Hello World HTTP endpoint

---

## Шаги

### 1.1 Создать Cargo.toml

**Файл:** `services/faucet/Cargo.toml`

```toml
[package]
name = "qaspa-faucet"
version = "0.1.0"
edition = "2021"
authors = ["Qaspa Team"]
description = "Faucet API for Qaspa Network"
repository = "https://github.com/qaspa/faucet"
license = "MIT"

[dependencies]
# Kaspa (path для разработки)
kaspa-wrpc-client = { path = "../../rpc/wrpc/client" }
kaspa-rpc-core = { path = "../../rpc/core" }
kaspa-consensus-core = { path = "../../consensus/core" }
kaspa-addresses = { path = "../../crypto/addresses" }
kaspa-txscript = { path = "../../crypto/txscript" }

# Web
axum = { version = "0.8", features = ["macros"] }
tower = "0.5"
tower-http = { version = "0.6", features = ["cors", "trace", "request-id"] }
tower_governor = "0.8"

# Async
tokio = { version = "1.48", features = ["full"] }
async-trait = "0.1"

# DI Container
shaku = "0.6"
shaku_axum = "0.2"

# Database
sea-orm = { version = "1.1", features = ["sqlx-postgres", "runtime-tokio-rustls", "macros"] }
sea-orm-migration = "1.1"

# Cache
deadpool-redis = "0.22"
redis = { version = "0.27", features = ["tokio-comp"] }

# Serialization
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
toml = "0.8"

# Config
config = "0.14"
secrecy = "0.10"

# Errors & Logging
thiserror = "2.0"
anyhow = "1.0"
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter", "json"] }

# Utils
uuid = { version = "1.11", features = ["v4", "serde"] }
chrono = { version = "0.4", features = ["serde"] }
validator = { version = "0.19", features = ["derive"] }

# HTTP Client
reqwest = { version = "0.12", features = ["json"] }

# Metrics
metrics = "0.24"
metrics-exporter-prometheus = "0.16"

[dev-dependencies]
axum-test = "16"
mockall = "0.13"
tokio-test = "0.4"
```

---

### 1.2 Создать Feature-Based структуру папок

```bash
# Корневые директории
mkdir -p services/faucet/src
mkdir -p services/faucet/config
mkdir -p services/faucet/migration/src

# Bootstrap - инициализация приложения
mkdir -p services/faucet/src/bootstrap

# Shared Kernel - общий код между фичами
mkdir -p services/faucet/src/shared/domain/value_objects
mkdir -p services/faucet/src/shared/domain/events
mkdir -p services/faucet/src/shared/application/cqrs
mkdir -p services/faucet/src/shared/application/ports
mkdir -p services/faucet/src/shared/infrastructure/db
mkdir -p services/faucet/src/shared/infrastructure/redis
mkdir -p services/faucet/src/shared/infrastructure/http

# Feature: Claim (основная функциональность)
mkdir -p services/faucet/src/features/claim/domain
mkdir -p services/faucet/src/features/claim/application/commands
mkdir -p services/faucet/src/features/claim/application/queries
mkdir -p services/faucet/src/features/claim/application/services
mkdir -p services/faucet/src/features/claim/application/ports
mkdir -p services/faucet/src/features/claim/infrastructure/persistence
mkdir -p services/faucet/src/features/claim/infrastructure/kaspa
mkdir -p services/faucet/src/features/claim/presentation

# Feature: Status
mkdir -p services/faucet/src/features/status/application/queries
mkdir -p services/faucet/src/features/status/presentation

# Feature: Captcha
mkdir -p services/faucet/src/features/captcha/application/ports
mkdir -p services/faucet/src/features/captcha/application/services
mkdir -p services/faucet/src/features/captcha/infrastructure

# Feature: Rate Limit
mkdir -p services/faucet/src/features/rate_limit/domain
mkdir -p services/faucet/src/features/rate_limit/application/services
mkdir -p services/faucet/src/features/rate_limit/infrastructure

# Feature: Audit
mkdir -p services/faucet/src/features/audit/domain
mkdir -p services/faucet/src/features/audit/application/event_handlers
mkdir -p services/faucet/src/features/audit/infrastructure

# Feature: Metrics
mkdir -p services/faucet/src/features/metrics/application/event_handlers
mkdir -p services/faucet/src/features/metrics/presentation

# Feature: Health
mkdir -p services/faucet/src/features/health/presentation

# Feature: Webhooks (опционально)
mkdir -p services/faucet/src/features/webhooks/domain
mkdir -p services/faucet/src/features/webhooks/application/event_handlers
mkdir -p services/faucet/src/features/webhooks/infrastructure

# API Composition
mkdir -p services/faucet/src/api
```

---

### 1.3 Создать main.rs

**Файл:** `services/faucet/src/main.rs`

```rust
use anyhow::Result;
use tracing::info;

mod bootstrap;
mod shared;
mod features;
mod api;

#[tokio::main]
async fn main() -> Result<()> {
    // 1. Initialize tracing
    bootstrap::init_tracing();

    // 2. Load configuration
    let config = bootstrap::config::AppConfig::load()?;
    info!("Configuration loaded");

    // 3. Build and start server
    bootstrap::server::run(config).await?;

    Ok(())
}
```

---

### 1.4 Создать lib.rs

**Файл:** `services/faucet/src/lib.rs`

```rust
//! Qaspa Faucet API
//!
//! Feature-based architecture with DDD + Clean Architecture inside each feature.

pub mod bootstrap;
pub mod shared;
pub mod features;
pub mod api;
```

---

### 1.5 Создать Bootstrap модуль

**Файл:** `services/faucet/src/bootstrap/mod.rs`

```rust
//! Application bootstrap - initialization and configuration

pub mod config;
pub mod di;
pub mod server;
pub mod events;
mod tracing;

pub use self::tracing::init_tracing;
```

**Файл:** `services/faucet/src/bootstrap/tracing.rs`

```rust
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

pub fn init_tracing() {
    tracing_subscriber::registry()
        .with(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .with(tracing_subscriber::fmt::layer())
        .init();
}
```

**Файл:** `services/faucet/src/bootstrap/config.rs`

```rust
use anyhow::Result;
use secrecy::SecretString;
use serde::Deserialize;
use std::collections::HashMap;

#[derive(Debug, Deserialize)]
pub struct AppConfig {
    pub server: ServerConfig,
    pub database: DatabaseConfig,
    pub redis: RedisConfig,
    pub captcha: CaptchaConfig,
    pub rate_limit: RateLimitConfig,
    pub networks: HashMap<String, NetworkSettings>,
}

#[derive(Debug, Deserialize)]
pub struct ServerConfig {
    pub host: String,
    pub port: u16,
}

#[derive(Debug, Deserialize)]
pub struct DatabaseConfig {
    pub url: SecretString,
    pub max_connections: u32,
}

#[derive(Debug, Deserialize)]
pub struct RedisConfig {
    pub url: String,
    pub max_connections: u32,
}

#[derive(Debug, Deserialize)]
pub struct CaptchaConfig {
    pub enabled: bool,
    pub turnstile_secret: SecretString,
    pub turnstile_site_key: String,
}

#[derive(Debug, Deserialize)]
pub struct RateLimitConfig {
    pub requests_per_second: u64,
    pub burst_size: u32,
}

#[derive(Debug, Deserialize, Clone)]
pub struct NetworkSettings {
    pub enabled: bool,
    pub network_id: String,
    pub rpc_url: String,
    pub faucet_address: String,
    pub private_key: SecretString,
    pub payout_amount: u64,
    pub daily_limit_per_ip: u32,
    pub daily_limit_per_address: u32,
}

impl AppConfig {
    pub fn load() -> Result<Self> {
        let config = config::Config::builder()
            .add_source(config::File::with_name("config/default"))
            .add_source(config::File::with_name("config/local").required(false))
            .add_source(config::Environment::with_prefix("FAUCET").separator("__"))
            .build()?;

        let app_config: AppConfig = config.try_deserialize()?;
        Ok(app_config)
    }
}
```

**Файл:** `services/faucet/src/bootstrap/events.rs`

```rust
//! Domain Events bus initialization
//!
//! Sets up Redis Pub/Sub for domain events distribution.
//! Will be fully implemented in iteration 5-6.

use anyhow::Result;

/// Initialize event bus (placeholder)
pub async fn init_event_bus() -> Result<()> {
    // TODO: Initialize Redis Pub/Sub for domain events
    // This will be implemented in iteration 5 (Cache Infrastructure)
    Ok(())
}
```

**Файл:** `services/faucet/src/bootstrap/di.rs`

```rust
//! Dependency Injection module (shaku)
//! Will be populated in iteration 6

// Placeholder - будет реализован позже
pub struct AppModule;
```

**Файл:** `services/faucet/src/bootstrap/server.rs`

```rust
use std::net::SocketAddr;
use anyhow::Result;
use tracing::info;

use super::config::AppConfig;
use crate::api;

pub async fn run(config: AppConfig) -> Result<()> {
    // Build router
    let app = api::router::build_router();

    // Start server
    let addr: SocketAddr = format!("{}:{}", config.server.host, config.server.port)
        .parse()?;

    info!("Starting server on {}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
```

---

### 1.6 Создать Shared Kernel stub модули

**Файл:** `services/faucet/src/shared/mod.rs`

```rust
//! Shared Kernel - common code across features

pub mod domain;
pub mod application;
pub mod infrastructure;
```

**Файл:** `services/faucet/src/shared/domain/mod.rs`

```rust
//! Shared domain primitives

pub mod value_objects;
pub mod events;
pub mod errors;
```

**Файл:** `services/faucet/src/shared/domain/value_objects/mod.rs`

```rust
//! Shared value objects
//! Will be implemented in iteration 2
```

**Файл:** `services/faucet/src/shared/domain/events/mod.rs`

```rust
//! Domain events base traits
//! Will be implemented in iteration 2
```

**Файл:** `services/faucet/src/shared/domain/errors.rs`

```rust
//! Base domain errors
//! Will be implemented in iteration 2
```

**Файл:** `services/faucet/src/shared/application/mod.rs`

```rust
//! Shared application layer

pub mod cqrs;
pub mod ports;
```

**Файл:** `services/faucet/src/shared/application/cqrs/mod.rs`

```rust
//! CQRS base traits (Command, Query, Handler)
//! Will be implemented in iteration 6
```

**Файл:** `services/faucet/src/shared/application/ports/mod.rs`

```rust
//! Common ports (CachePort, EventPublisher)
//! Will be implemented in iteration 5-6
```

**Файл:** `services/faucet/src/shared/infrastructure/mod.rs`

```rust
//! Shared infrastructure

pub mod db;
pub mod redis;
pub mod http;
```

**Файл:** `services/faucet/src/shared/infrastructure/db/mod.rs`

```rust
//! Database connection pool
//! Will be implemented in iteration 3
```

**Файл:** `services/faucet/src/shared/infrastructure/redis/mod.rs`

```rust
//! Redis pool and pub/sub
//! Will be implemented in iteration 5
```

**Файл:** `services/faucet/src/shared/infrastructure/http/mod.rs`

```rust
//! HTTP error handling and extractors
//! Will be implemented in iteration 7
```

---

### 1.7 Создать Features stub модули

**Файл:** `services/faucet/src/features/mod.rs`

```rust
//! Feature modules (Vertical Slices)
//!
//! Each feature contains its own domain, application, infrastructure, and presentation layers.

pub mod claim;
pub mod status;
pub mod captcha;
pub mod rate_limit;
pub mod audit;
pub mod metrics;
pub mod health;
// pub mod webhooks; // Optional, uncomment when needed
```

**Файл:** `services/faucet/src/features/claim/mod.rs`

```rust
//! Claim feature - request faucet funds

pub mod domain;
pub mod application;
pub mod infrastructure;
pub mod presentation;
```

**Файл:** `services/faucet/src/features/claim/domain/mod.rs`

```rust
//! Claim domain layer
//! Will be implemented in iteration 2
```

**Файл:** `services/faucet/src/features/claim/application/mod.rs`

```rust
//! Claim application layer

pub mod commands;
pub mod queries;
pub mod services;
pub mod ports;
```

**Файл:** `services/faucet/src/features/claim/application/commands/mod.rs`

```rust
//! Claim commands (CQRS)
//! Will be implemented in iteration 6
```

**Файл:** `services/faucet/src/features/claim/application/queries/mod.rs`

```rust
//! Claim queries (CQRS)
//! Will be implemented in iteration 6
```

**Файл:** `services/faucet/src/features/claim/application/services/mod.rs`

```rust
//! Claim services
//! Will be implemented in iteration 6
```

**Файл:** `services/faucet/src/features/claim/application/ports/mod.rs`

```rust
//! Claim ports (KaspaNodePort)
//! Will be implemented in iteration 4
```

**Файл:** `services/faucet/src/features/claim/infrastructure/mod.rs`

```rust
//! Claim infrastructure layer

pub mod persistence;
pub mod kaspa;
```

**Файл:** `services/faucet/src/features/claim/infrastructure/persistence/mod.rs`

```rust
//! SeaORM entity and repository
//! Will be implemented in iteration 3
```

**Файл:** `services/faucet/src/features/claim/infrastructure/kaspa/mod.rs`

```rust
//! Kaspa node client and TX builder
//! Will be implemented in iteration 4
```

**Файл:** `services/faucet/src/features/claim/presentation/mod.rs`

```rust
//! Claim HTTP handlers and DTOs
//! Will be implemented in iteration 7
```

**Файл:** `services/faucet/src/features/status/mod.rs`

```rust
//! Status feature - faucet status

pub mod application;
pub mod presentation;
```

**Файл:** `services/faucet/src/features/status/application/mod.rs`

```rust
pub mod queries;
```

**Файл:** `services/faucet/src/features/status/application/queries/mod.rs`

```rust
//! Status queries
```

**Файл:** `services/faucet/src/features/status/presentation/mod.rs`

```rust
//! Status HTTP handlers
```

**Файл:** `services/faucet/src/features/captcha/mod.rs`

```rust
//! Captcha verification feature

pub mod application;
pub mod infrastructure;
```

**Файл:** `services/faucet/src/features/captcha/application/mod.rs`

```rust
pub mod ports;
pub mod services;
```

**Файл:** `services/faucet/src/features/captcha/application/ports/mod.rs`

```rust
//! CaptchaVerifierPort
```

**Файл:** `services/faucet/src/features/captcha/application/services/mod.rs`

```rust
//! Captcha service
```

**Файл:** `services/faucet/src/features/captcha/infrastructure/mod.rs`

```rust
//! Turnstile client
```

**Файл:** `services/faucet/src/features/rate_limit/mod.rs`

```rust
//! Rate limiting feature

pub mod domain;
pub mod application;
pub mod infrastructure;
```

**Файл:** `services/faucet/src/features/rate_limit/domain/mod.rs`

```rust
//! Rate limit domain
```

**Файл:** `services/faucet/src/features/rate_limit/application/mod.rs`

```rust
pub mod services;
```

**Файл:** `services/faucet/src/features/rate_limit/application/services/mod.rs`

```rust
//! Rate limit service
```

**Файл:** `services/faucet/src/features/rate_limit/infrastructure/mod.rs`

```rust
//! Redis rate limiter
```

**Файл:** `services/faucet/src/features/audit/mod.rs`

```rust
//! Audit logging feature

pub mod domain;
pub mod application;
pub mod infrastructure;
```

**Файл:** `services/faucet/src/features/audit/domain/mod.rs`

```rust
//! Audit domain
```

**Файл:** `services/faucet/src/features/audit/application/mod.rs`

```rust
pub mod event_handlers;
```

**Файл:** `services/faucet/src/features/audit/application/event_handlers/mod.rs`

```rust
//! Audit event handlers
```

**Файл:** `services/faucet/src/features/audit/infrastructure/mod.rs`

```rust
//! Audit repository
```

**Файл:** `services/faucet/src/features/metrics/mod.rs`

```rust
//! Prometheus metrics feature

pub mod application;
pub mod presentation;
```

**Файл:** `services/faucet/src/features/metrics/application/mod.rs`

```rust
pub mod event_handlers;
```

**Файл:** `services/faucet/src/features/metrics/application/event_handlers/mod.rs`

```rust
//! Metrics event handlers
```

**Файл:** `services/faucet/src/features/metrics/presentation/mod.rs`

```rust
//! GET /metrics handler
```

**Файл:** `services/faucet/src/features/health/mod.rs`

```rust
//! Health check feature

pub mod presentation;
```

**Файл:** `services/faucet/src/features/health/presentation/mod.rs`

```rust
//! GET /health, /ready handlers

use axum::response::IntoResponse;

pub async fn health_check() -> impl IntoResponse {
    "OK"
}

pub async fn readiness_check() -> impl IntoResponse {
    // TODO: Check DB, Redis, Kaspa node connections
    "OK"
}
```

---

### 1.8 Создать API модуль

**Файл:** `services/faucet/src/api/mod.rs`

```rust
//! API composition - combines all feature routes

pub mod router;
// pub mod openapi; // Optional: OpenAPI spec generation
```

**Файл:** `services/faucet/src/api/router.rs`

```rust
//! Main router combining all feature routes

use axum::{routing::get, Router};

use crate::features::health::presentation::{health_check, readiness_check};

pub fn build_router() -> Router {
    Router::new()
        // Health endpoints
        .route("/health", get(health_check))
        .route("/ready", get(readiness_check))

    // Feature routes will be added in iteration 7:
    // .nest("/api/v1", api_v1_routes())
}

// fn api_v1_routes() -> Router {
//     Router::new()
//         .nest("/:network/claim", claim_routes())
//         .nest("/:network/status", status_routes())
// }
```

---

### 1.9 Создать default.toml

**Файл:** `services/faucet/config/default.toml`

```toml
[server]
host = "0.0.0.0"
port = 8080

[database]
url = "postgres://faucet:faucet@localhost:5432/faucet"
max_connections = 10

[redis]
url = "redis://localhost:6379"
max_connections = 10

[captcha]
enabled = false
turnstile_secret = ""
turnstile_site_key = ""

[rate_limit]
requests_per_second = 2
burst_size = 5

[networks.devnet]
enabled = true
network_id = "devnet"
rpc_url = "ws://localhost:16210"
faucet_address = "kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e"
private_key = ""
payout_amount = 1000000000000
daily_limit_per_ip = 100
daily_limit_per_address = 50

[networks.testnet]
enabled = false
network_id = "testnet-10"
rpc_url = "wss://testnet.qaspa.org"
faucet_address = ""
private_key = ""
payout_amount = 100000000000
daily_limit_per_ip = 10
daily_limit_per_address = 5
```

---

## Проверка

```bash
cd services/faucet
cargo build
cargo run
# В другом терминале:
curl http://localhost:8080/health
# Ожидаемый ответ: OK

curl http://localhost:8080/ready
# Ожидаемый ответ: OK
```

---

## Структура после итерации

```
services/faucet/
├── Cargo.toml
├── config/
│   └── default.toml
├── migration/
│   └── src/
└── src/
    ├── main.rs
    ├── lib.rs
    ├── bootstrap/
    │   ├── mod.rs
    │   ├── config.rs
    │   ├── di.rs
    │   ├── server.rs
    │   ├── events.rs
    │   └── tracing.rs
    ├── shared/
    │   ├── mod.rs
    │   ├── domain/
    │   │   ├── mod.rs
    │   │   ├── value_objects/
    │   │   ├── events/
    │   │   └── errors.rs
    │   ├── application/
    │   │   ├── mod.rs
    │   │   ├── cqrs/
    │   │   └── ports/
    │   └── infrastructure/
    │       ├── mod.rs
    │       ├── db/
    │       ├── redis/
    │       └── http/
    ├── features/
    │   ├── mod.rs
    │   ├── claim/
    │   │   ├── mod.rs
    │   │   ├── domain/
    │   │   ├── application/
    │   │   │   ├── commands/
    │   │   │   ├── queries/
    │   │   │   ├── services/
    │   │   │   └── ports/
    │   │   ├── infrastructure/
    │   │   │   ├── persistence/
    │   │   │   └── kaspa/
    │   │   └── presentation/
    │   ├── status/
    │   ├── captcha/
    │   ├── rate_limit/
    │   ├── audit/
    │   ├── metrics/
    │   └── health/
    └── api/
        ├── mod.rs
        └── router.rs
```

---

## Checklist

- [ ] Cargo.toml создан с правильными зависимостями
- [ ] Feature-Based структура папок создана
- [ ] Bootstrap модуль работает
- [ ] Shared kernel stubs созданы
- [ ] Все feature stubs созданы
- [ ] API router собирает роуты
- [ ] Config загружается
- [ ] /health и /ready endpoints отвечают
- [ ] `cargo build` проходит без ошибок

---

## Следующий шаг

→ Перейти к `02-domain-layer.md`
