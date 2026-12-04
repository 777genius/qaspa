# Итерация 7: Presentation Layer

## Цель

Реализовать HTTP API:
- DTOs (Request/Response)
- HTTP Handlers
- Middleware (CORS, Rate Limiting, Request ID)
- Extractors (IP Address, Network)
- API Router

## Результат

- Полноценный REST API
- Валидация входных данных
- CORS настроен
- Rate limiting на уровне HTTP

---

## Шаги

### 7.1 Создать Shared HTTP Infrastructure

**Файл:** `src/shared/infrastructure/http/mod.rs`

```rust
//! Shared HTTP infrastructure

mod error;
mod extractors;

pub use error::{ApiError, ApiResponse};
pub use extractors::ClientIp;
```

**Файл:** `src/shared/infrastructure/http/error.rs`

```rust
//! HTTP Error handling

use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Serialize;

/// API Error response
#[derive(Debug, Serialize)]
pub struct ApiError {
    pub error: String,
    pub code: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<serde_json::Value>,
}

impl ApiError {
    pub fn new(error: impl Into<String>, code: impl Into<String>) -> Self {
        Self {
            error: error.into(),
            code: code.into(),
            details: None,
        }
    }

    pub fn with_details(mut self, details: serde_json::Value) -> Self {
        self.details = Some(details);
        self
    }

    pub fn bad_request(message: impl Into<String>) -> (StatusCode, Json<Self>) {
        (
            StatusCode::BAD_REQUEST,
            Json(Self::new(message, "BAD_REQUEST")),
        )
    }

    pub fn not_found(message: impl Into<String>) -> (StatusCode, Json<Self>) {
        (
            StatusCode::NOT_FOUND,
            Json(Self::new(message, "NOT_FOUND")),
        )
    }

    pub fn rate_limited() -> (StatusCode, Json<Self>) {
        (
            StatusCode::TOO_MANY_REQUESTS,
            Json(Self::new("Rate limit exceeded", "RATE_LIMIT_EXCEEDED")),
        )
    }

    pub fn invalid_captcha() -> (StatusCode, Json<Self>) {
        (
            StatusCode::BAD_REQUEST,
            Json(Self::new("Invalid captcha", "INVALID_CAPTCHA")),
        )
    }

    pub fn insufficient_funds() -> (StatusCode, Json<Self>) {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(Self::new("Faucet has insufficient funds", "INSUFFICIENT_FUNDS")),
        )
    }

    pub fn internal_error() -> (StatusCode, Json<Self>) {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(Self::new("Internal server error", "INTERNAL_ERROR")),
        )
    }
}

/// API Success response wrapper
#[derive(Debug, Serialize)]
pub struct ApiResponse<T: Serialize> {
    pub success: bool,
    pub data: T,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn ok(data: T) -> Json<Self> {
        Json(Self {
            success: true,
            data,
        })
    }
}
```

**Файл:** `src/shared/infrastructure/http/extractors.rs`

```rust
//! Custom Axum extractors

use std::net::IpAddr;

use axum::{
    async_trait,
    extract::FromRequestParts,
    http::{request::Parts, HeaderMap},
};

/// Extract client IP from request
/// Checks X-Forwarded-For, X-Real-IP, then falls back to connection info
pub struct ClientIp(pub IpAddr);

#[async_trait]
impl<S> FromRequestParts<S> for ClientIp
where
    S: Send + Sync,
{
    type Rejection = ();

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        let ip = extract_client_ip(&parts.headers)
            .or_else(|| {
                parts
                    .extensions
                    .get::<axum::extract::ConnectInfo<std::net::SocketAddr>>()
                    .map(|ci| ci.0.ip())
            })
            .unwrap_or(IpAddr::from([127, 0, 0, 1]));

        Ok(ClientIp(ip))
    }
}

fn extract_client_ip(headers: &HeaderMap) -> Option<IpAddr> {
    // Try X-Forwarded-For first (may contain multiple IPs)
    if let Some(forwarded) = headers.get("x-forwarded-for") {
        if let Ok(value) = forwarded.to_str() {
            if let Some(first_ip) = value.split(',').next() {
                if let Ok(ip) = first_ip.trim().parse() {
                    return Some(ip);
                }
            }
        }
    }

    // Try X-Real-IP
    if let Some(real_ip) = headers.get("x-real-ip") {
        if let Ok(value) = real_ip.to_str() {
            if let Ok(ip) = value.parse() {
                return Some(ip);
            }
        }
    }

    None
}
```

---

### 7.2 Создать Claim DTOs

**Файл:** `src/features/claim/presentation/mod.rs`

```rust
//! Claim presentation layer

mod dto;
mod handlers;
mod routes;

pub use dto::{ClaimRequest, ClaimResponse, ClaimHistoryItem};
pub use handlers::{claim_funds, get_claim_history};
pub use routes::claim_routes;
```

**Файл:** `src/features/claim/presentation/dto.rs`

```rust
//! Claim DTOs

use serde::{Deserialize, Serialize};
use validator::Validate;

/// Claim funds request
#[derive(Debug, Clone, Deserialize, Validate)]
pub struct ClaimRequest {
    #[validate(length(min = 60, max = 70, message = "Invalid address length"))]
    pub address: String,

    #[serde(default)]
    pub captcha_token: String,
}

/// Claim response
#[derive(Debug, Clone, Serialize)]
pub struct ClaimResponse {
    pub claim_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub transaction_id: Option<String>,
    pub amount: u64,
    pub amount_formatted: String,
    pub status: String,
}

impl ClaimResponse {
    pub fn from_command_response(
        response: crate::features::claim::application::commands::ClaimFundsResponse,
    ) -> Self {
        let amount_kas = response.amount as f64 / 100_000_000.0;
        Self {
            claim_id: response.claim_id,
            transaction_id: response.transaction_id,
            amount: response.amount,
            amount_formatted: format!("{:.8} KAS", amount_kas),
            status: response.status,
        }
    }
}

/// Claim history item
#[derive(Debug, Clone, Serialize)]
pub struct ClaimHistoryItem {
    pub claim_id: String,
    pub transaction_id: Option<String>,
    pub amount: u64,
    pub amount_formatted: String,
    pub status: String,
    pub created_at: String,
}
```

---

### 7.3 Создать Claim Handlers

**Файл:** `src/features/claim/presentation/handlers.rs`

```rust
//! Claim HTTP handlers

use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use shaku::HasComponent;
use tracing::{info, warn};
use validator::Validate;

use crate::api::state::AppState;
use crate::features::claim::application::commands::{ClaimFundsCommand, ClaimFundsHandlerPort};
use crate::shared::infrastructure::http::{ApiError, ApiResponse, ClientIp};

use super::dto::{ClaimRequest, ClaimResponse};

/// POST /api/v1/{network}/claim
pub async fn claim_funds(
    Path(network): Path<String>,
    State(state): State<Arc<AppState>>,
    ClientIp(ip): ClientIp,
    Json(request): Json<ClaimRequest>,
) -> Result<Json<ApiResponse<ClaimResponse>>, (StatusCode, Json<ApiError>)> {
    // 1. Validate request
    if let Err(errors) = request.validate() {
        return Err(ApiError::bad_request(format!("Validation error: {}", errors)));
    }

    // 2. Validate address prefix matches network
    let expected_prefix = match network.as_str() {
        "mainnet" => "kaspa:",
        "testnet" | "testnet-10" | "testnet-11" => "kaspatest:",
        "devnet" => "kaspadev:",
        "simnet" => "kaspasim:",
        _ => {
            return Err(ApiError::not_found(format!("Unknown network: {}", network)));
        }
    };

    if !request.address.starts_with(expected_prefix) {
        return Err(ApiError::bad_request(format!(
            "Address must start with '{}' for network '{}'",
            expected_prefix, network
        )));
    }

    info!(
        "Claim request: network={}, address={}, ip={}",
        network,
        request.address,
        ip
    );

    // 3. Resolve handler from DI module
    let claim_handler: Arc<dyn ClaimFundsHandlerPort> = state.module.resolve();

    // 4. Execute command
    let command = ClaimFundsCommand {
        address: request.address,
        network: network.clone(),
        captcha_token: request.captcha_token,
        ip_address: ip,
    };

    match claim_handler.handle(command).await {
        Ok(result) => {
            info!("Claim successful: {}", result.claim_id);
            Ok(ApiResponse::ok(ClaimResponse::from_command_response(result)))
        }
        Err(e) => {
            let error_msg = e.to_string();
            warn!("Claim failed: {}", error_msg);

            if error_msg.contains("Rate limit") {
                Err(ApiError::rate_limited())
            } else if error_msg.contains("captcha") {
                Err(ApiError::invalid_captcha())
            } else if error_msg.contains("Insufficient") {
                Err(ApiError::insufficient_funds())
            } else {
                Err(ApiError::bad_request(error_msg))
            }
        }
    }
}

/// GET /api/v1/{network}/claim/{address}/history
pub async fn get_claim_history(
    Path((network, address)): Path<(String, String)>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<Vec<super::dto::ClaimHistoryItem>>>, (StatusCode, Json<ApiError>)> {
    // TODO: Implement with ClaimRepository
    // For now, return empty list
    Ok(ApiResponse::ok(vec![]))
}
```

---

### 7.4 Создать Claim Routes

**Файл:** `src/features/claim/presentation/routes.rs`

```rust
//! Claim routes

use std::sync::Arc;

use axum::{
    routing::{get, post},
    Router,
};

use crate::api::state::AppState;
use super::handlers::{claim_funds, get_claim_history};

/// Build claim routes
pub fn claim_routes(state: Arc<AppState>) -> Router {
    Router::new()
        .route("/", post(claim_funds))
        .route("/:address/history", get(get_claim_history))
        .with_state(state)
}
```

---

### 7.5 Создать Status DTOs и Handlers

**Файл:** `src/features/status/presentation/mod.rs`

```rust
//! Status presentation layer

mod dto;
mod handlers;
mod routes;

pub use dto::StatusResponse;
pub use handlers::get_status;
pub use routes::status_routes;
```

**Файл:** `src/features/status/presentation/dto.rs`

```rust
//! Status DTOs

use serde::Serialize;

/// Faucet status response
#[derive(Debug, Clone, Serialize)]
pub struct StatusResponse {
    pub network: String,
    pub enabled: bool,
    pub balance: u64,
    pub balance_formatted: String,
    pub payout_amount: u64,
    pub payout_amount_formatted: String,
    pub daily_limit_per_ip: u32,
    pub daily_limit_per_address: u32,
    pub is_synced: bool,
}
```

**Файл:** `src/features/status/presentation/handlers.rs`

```rust
//! Status HTTP handlers

use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use shaku::HasComponent;

use crate::api::state::AppState;
use crate::features::status::application::queries::{
    GetFaucetStatusHandlerPort, GetFaucetStatusQuery,
};
use crate::shared::infrastructure::http::{ApiError, ApiResponse};

use super::dto::StatusResponse;

/// GET /api/v1/{network}/status
pub async fn get_status(
    Path(network): Path<String>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<StatusResponse>>, (StatusCode, Json<ApiError>)> {
    // Resolve handler from DI module
    let status_handler: Arc<dyn GetFaucetStatusHandlerPort> = state.module.resolve();

    let query = GetFaucetStatusQuery {
        network: network.clone(),
    };

    match status_handler.handle(query).await {
        Ok(result) => Ok(ApiResponse::ok(StatusResponse {
            network: result.network,
            enabled: result.enabled,
            balance: result.balance,
            balance_formatted: result.balance_formatted,
            payout_amount: result.payout_amount,
            payout_amount_formatted: result.payout_amount_formatted,
            daily_limit_per_ip: result.daily_limit_per_ip,
            daily_limit_per_address: result.daily_limit_per_address,
            is_synced: result.is_synced,
        })),
        Err(e) => Err(ApiError::internal_error()),
    }
}
```

**Файл:** `src/features/status/presentation/routes.rs`

```rust
//! Status routes

use std::sync::Arc;

use axum::{routing::get, Router};

use crate::api::state::AppState;
use super::handlers::get_status;

/// Build status routes
pub fn status_routes(state: Arc<AppState>) -> Router {
    Router::new().route("/", get(get_status)).with_state(state)
}
```

---

### 7.6 Создать Metrics Handler

**Файл:** `src/features/metrics/presentation/mod.rs`

```rust
//! Metrics presentation

mod handlers;

pub use handlers::metrics_handler;
```

**Файл:** `src/features/metrics/presentation/handlers.rs`

```rust
//! Metrics HTTP handler

use axum::response::IntoResponse;
use metrics_exporter_prometheus::PrometheusHandle;

/// GET /metrics
pub async fn metrics_handler(
    prometheus: axum::Extension<PrometheusHandle>,
) -> impl IntoResponse {
    prometheus.render()
}
```

---

### 7.7 Создать API State (единый AppState)

**Файл:** `src/api/state.rs`

```rust
//! Unified application state
//!
//! Single source of truth for app state - used by all handlers.

use std::sync::Arc;

use crate::bootstrap::di::AppModule;

/// Unified application state containing DI module
///
/// This struct is shared across all feature handlers.
/// All handlers resolve their dependencies from the module.
pub struct AppState {
    pub module: Arc<AppModule>,
}

impl AppState {
    pub fn new(module: Arc<AppModule>) -> Self {
        Self { module }
    }
}
```

---

### 7.8 Обновить API Router

**Файл:** `src/api/router.rs`

```rust
//! Main API router

use std::sync::Arc;
use std::time::Duration;

use axum::{
    http::{header, Method},
    routing::get,
    Router,
};
use tower::ServiceBuilder;
use tower_http::{
    cors::{Any, CorsLayer},
    request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer},
    trace::TraceLayer,
};

use crate::features::claim::presentation::{claim_routes, handlers::AppState};
use crate::features::health::presentation::{health_check, readiness_check};
use crate::features::status::presentation::status_routes;

/// Build the main router
pub fn build_router(app_state: Arc<AppState>) -> Router {
    // CORS configuration
    let cors = CorsLayer::new()
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION])
        .allow_origin(Any)
        .max_age(Duration::from_secs(3600));

    // Request ID layer
    let request_id = ServiceBuilder::new()
        .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid))
        .layer(PropagateRequestIdLayer::x_request_id());

    // Build API v1 routes (shared state)
    let api_v1 = Router::new()
        .nest("/:network/claim", claim_routes(app_state.clone()))
        .nest("/:network/status", status_routes(app_state));

    // Main router
    Router::new()
        // Health endpoints (no middleware)
        .route("/health", get(health_check))
        .route("/ready", get(readiness_check))
        // API routes
        .nest("/api/v1", api_v1)
        // Global middleware
        .layer(cors)
        .layer(request_id)
        .layer(TraceLayer::new_for_http())
}

/// Build router for development (minimal state)
pub fn build_dev_router() -> Router {
    Router::new()
        .route("/health", get(health_check))
        .route("/ready", get(readiness_check))
}
```

---

### 7.9 Обновить API mod.rs

**Файл:** `src/api/mod.rs`

```rust
//! API composition layer

pub mod router;
pub mod state;

pub use router::{build_router, build_dev_router};
pub use state::AppState;
```

---

### 7.10 Обновить Bootstrap Server

**Файл:** `src/bootstrap/server.rs`

```rust
//! HTTP Server bootstrap

use std::net::SocketAddr;
use std::sync::Arc;

use anyhow::Result;
use sea_orm_migration::MigratorTrait;
use tracing::info;

use super::config::AppConfig;
use super::di::build_module;
use super::kaspa::init_kaspa;
use super::redis::init_redis;
use crate::api::{self, AppState};
use crate::shared::infrastructure::db;

pub async fn run(config: AppConfig) -> Result<()> {
    // 1. Create database pool
    let db_conn = db::create_pool(&config.database).await?;
    info!("Database connected");

    // 2. Run migrations
    migration::Migrator::up(&db_conn, None).await?;
    info!("Migrations applied");

    // 3. Create Redis pool
    let redis_pool = init_redis(&config.redis).await?;
    info!("Redis connected");

    // 4. Initialize Kaspa clients
    let (kaspa_factory, tx_builders) = init_kaspa(&config).await?;
    info!("Kaspa clients initialized");

    // 5. Build DI module
    let db_pool: Arc<dyn crate::shared::infrastructure::db::DatabasePool> =
        Arc::new(crate::shared::infrastructure::db::SeaOrmPool::new(db_conn));
    let redis_arc: Arc<dyn crate::shared::infrastructure::redis::RedisPool> = Arc::new(redis_pool);

    let module = Arc::new(build_module(db_pool, redis_arc));

    // 6. Create unified app state with DI module
    let app_state = Arc::new(AppState::new(module));

    // 7. Build router
    let app = api::build_router(app_state);

    // 8. Start server
    let addr: SocketAddr = format!("{}:{}", config.server.host, config.server.port).parse()?;

    info!("Starting server on {}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
```

---

## API Endpoints (финальный список)

```
POST /api/v1/{network}/claim
  Request:
    {
      "address": "kaspa:qqqqq...",
      "captcha_token": "xxx"
    }
  Response:
    {
      "success": true,
      "data": {
        "claim_id": "uuid",
        "transaction_id": "abc123...",
        "amount": 100000000,
        "amount_formatted": "1.00 KAS",
        "status": "completed"
      }
    }

GET /api/v1/{network}/status
  Response:
    {
      "success": true,
      "data": {
        "network": "devnet",
        "enabled": true,
        "balance": 1000000000000,
        "balance_formatted": "10000.00 KAS",
        "payout_amount": 100000000,
        "payout_amount_formatted": "1.00 KAS",
        "daily_limit_per_ip": 100,
        "daily_limit_per_address": 50,
        "is_synced": true
      }
    }

GET /api/v1/{network}/claim/{address}/history
  Response:
    {
      "success": true,
      "data": [
        {
          "claim_id": "uuid",
          "transaction_id": "abc123...",
          "amount": 100000000,
          "status": "completed",
          "created_at": "2024-01-15T12:00:00Z"
        }
      ]
    }

GET /health
  Response: "OK"

GET /ready
  Response: "OK"

GET /metrics
  Response: Prometheus format
```

---

## Checklist

- [ ] Shared HTTP error types созданы
- [ ] ClientIp extractor создан
- [ ] Claim DTOs созданы (Request, Response)
- [ ] Claim handlers созданы (claim_funds, get_history)
- [ ] Status DTOs и handlers созданы
- [ ] Metrics handler создан
- [ ] CORS middleware настроен
- [ ] Request ID middleware настроен
- [ ] API router собирает все routes
- [ ] Bootstrap обновлён для полного запуска
- [ ] `cargo build` проходит

---

## Следующий шаг

→ Перейти к `08-testing.md`
