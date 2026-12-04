# Итерация 2: Prometheus Metrics

**Severity:** CRITICAL
**Estimated effort:** 6-8 часов
**Dependencies:** Нет (можно делать параллельно с Health Checks)

---

## Цель

Реализовать полноценный сбор и экспорт метрик в формате Prometheus:
- Counters: количество claims, ошибок, rate limit violations
- Histograms: latency операций
- Gauges: текущий баланс, активные соединения

---

## Текущее состояние

**Файл:** `src/features/metrics/presentation/handlers.rs`

```rust
pub async fn metrics_handler() -> impl IntoResponse {
    "# Metrics endpoint\n# HELP faucet_up Faucet is up\n# TYPE faucet_up gauge\nfaucet_up 1\n"
}
```

**Проблемы:**
1. Возвращает hardcoded текст вместо реальных метрик
2. Зависимости `metrics` и `metrics-exporter-prometheus` в Cargo.toml НЕ используются
3. Невозможно мониторить production (SLO, alerting)

**Cargo.toml (строки 75-76):**
```toml
metrics = "0.24.3"
metrics-exporter-prometheus = "0.17"
```

---

## Требования

### Обязательные метрики

| Метрика | Тип | Labels | Описание |
|---------|-----|--------|----------|
| `faucet_claims_total` | Counter | `network`, `status` | Всего claims |
| `faucet_claims_amount_sompi_total` | Counter | `network` | Сумма выданных средств |
| `faucet_errors_total` | Counter | `network`, `error_type` | Ошибки по типам |
| `faucet_rate_limit_hits_total` | Counter | `network`, `limit_type` | Rate limit violations |
| `faucet_request_duration_seconds` | Histogram | `endpoint`, `method` | Latency |
| `faucet_claim_duration_seconds` | Histogram | `network` | Время обработки claim |
| `faucet_balance_sompi` | Gauge | `network` | Текущий баланс |
| `faucet_active_connections` | Gauge | `service` | Активные подключения |

### Формат экспорта

```
# HELP faucet_claims_total Total number of claim requests
# TYPE faucet_claims_total counter
faucet_claims_total{network="devnet",status="success"} 1234
faucet_claims_total{network="devnet",status="failed"} 56

# HELP faucet_claim_duration_seconds Time to process a claim
# TYPE faucet_claim_duration_seconds histogram
faucet_claim_duration_seconds_bucket{network="devnet",le="0.1"} 100
faucet_claim_duration_seconds_bucket{network="devnet",le="0.5"} 200
faucet_claim_duration_seconds_bucket{network="devnet",le="1.0"} 250
faucet_claim_duration_seconds_bucket{network="devnet",le="+Inf"} 260
faucet_claim_duration_seconds_sum{network="devnet"} 45.6
faucet_claim_duration_seconds_count{network="devnet"} 260
```

---

## Архитектура решения

### Компоненты

```
src/features/metrics/
├── application/
│   ├── ports/
│   │   └── metrics_collector.rs   # MetricsCollector trait (port)
│   └── mod.rs
├── infrastructure/
│   └── prometheus_metrics.rs      # PrometheusMetricsCollector (adapter)
├── presentation/
│   └── handlers.rs                # HTTP handler
└── mod.rs
```

> **Архитектурное соответствие:**
> - `MetricsCollector` trait в `application/ports/` - абстракция (port)
> - `PrometheusMetricsCollector` в `infrastructure/` - реализация (adapter)
> - Инжектируется через Shaku DI, без глобальных переменных
> - Следует Hexagonal Architecture (Ports & Adapters)

### Port Definition

```rust
// src/features/metrics/application/ports/metrics_collector.rs

use std::time::Duration;

/// Port: Metrics collection abstraction
///
/// Allows different metrics backends (Prometheus, StatsD, etc.)
#[async_trait]
pub trait MetricsCollector: shaku::Interface + Send + Sync {
    /// Record a successful claim
    fn record_claim_success(&self, network: &str, amount_sompi: u64, duration: Duration);

    /// Record a failed claim
    fn record_claim_failure(&self, network: &str, error_type: &str, duration: Duration);

    /// Record rate limit hit
    fn record_rate_limit_hit(&self, network: &str, limit_type: &str);

    /// Record CAPTCHA verification result
    fn record_captcha_result(&self, status: &str);

    /// Update balance gauge
    fn set_balance(&self, network: &str, balance_sompi: u64);

    /// Record Kaspa RPC call duration
    fn record_rpc_duration(&self, network: &str, operation: &str, duration: Duration);

    /// Render metrics for export (Prometheus format)
    fn render(&self) -> String;
}
```

### Использование в коде (через DI)

```rust
// В ClaimService - инжектируется через Shaku
pub struct ClaimServiceImpl {
    #[shaku(inject)]
    metrics: Arc<dyn MetricsCollector>,
    // ... other dependencies
}

impl ClaimServiceImpl {
    pub async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimError> {
        let start = Instant::now();

        let result = self.do_process_claim(request).await;
        let duration = start.elapsed();

        match &result {
            Ok(response) => {
                self.metrics.record_claim_success(&request.network, response.amount_sompi, duration);
            }
            Err(e) => {
                self.metrics.record_claim_failure(&request.network, e.error_type(), duration);
            }
        }

        result
    }
}

// В RateLimiter
pub struct RedisRateLimiter {
    #[shaku(inject)]
    metrics: Arc<dyn MetricsCollector>,
}

impl RateLimiter for RedisRateLimiter {
    async fn check(&self, key: &RateLimitKey) -> Result<RateLimitResult, RateLimitError> {
        if exceeded {
            self.metrics.record_rate_limit_hit(&key.network(), key.limit_type());
        }
        // ...
    }
}
```

---

## Файлы для изменения

| Файл | Действие | Описание |
|------|----------|----------|
| `src/features/metrics/application/ports/metrics_collector.rs` | Создать | MetricsCollector trait (port) |
| `src/features/metrics/application/mod.rs` | Создать | Application layer exports |
| `src/features/metrics/infrastructure/prometheus_metrics.rs` | Создать | PrometheusMetricsCollector (adapter) |
| `src/features/metrics/infrastructure/mod.rs` | Создать | Infrastructure exports |
| `src/features/metrics/presentation/handlers.rs` | Изменить | HTTP handler с DI |
| `src/features/metrics/mod.rs` | Изменить | Feature exports |
| `src/features/claim/application/services/claim_service.rs` | Изменить | Inject MetricsCollector |
| `src/features/rate_limit/infrastructure/redis_limiter.rs` | Изменить | Inject MetricsCollector |
| `src/features/captcha/infrastructure/turnstile.rs` | Изменить | Inject MetricsCollector |
| `src/api/state.rs` | Изменить | Добавить `metrics: Arc<dyn MetricsCollector>` |
| `src/bootstrap/di/module.rs` | Изменить | Register PrometheusMetricsCollector |

---

## Детальный план реализации

### Шаг 1: MetricsCollector Port

**Файл:** `src/features/metrics/application/ports/metrics_collector.rs`

```rust
//! Metrics collection port
//!
//! Defines the abstraction for metrics collection, allowing different backends.

use std::time::Duration;

/// Port: Metrics collection abstraction
///
/// Implementations can use Prometheus, StatsD, OpenTelemetry, etc.
/// Follows Hexagonal Architecture - this is the port that domain/application layers use.
pub trait MetricsCollector: shaku::Interface + Send + Sync {
    /// Record a successful claim
    fn record_claim_success(&self, network: &str, amount_sompi: u64, duration: Duration);

    /// Record a failed claim
    fn record_claim_failure(&self, network: &str, error_type: &str, duration: Duration);

    /// Record rate limit hit
    fn record_rate_limit_hit(&self, network: &str, limit_type: &str);

    /// Record CAPTCHA verification result
    fn record_captcha_result(&self, status: &str);

    /// Update balance gauge
    fn set_balance(&self, network: &str, balance_sompi: u64);

    /// Record Kaspa RPC call duration
    fn record_rpc_duration(&self, network: &str, operation: &str, duration: Duration);

    /// Record HTTP request duration
    fn record_request_duration(&self, method: &str, endpoint: &str, duration: Duration);

    /// Render metrics for export (implementation-specific format)
    fn render(&self) -> String;
}
```

### Шаг 2: PrometheusMetricsCollector Adapter

**Файл:** `src/features/metrics/infrastructure/prometheus_metrics.rs`

```rust
//! Prometheus metrics adapter
//!
//! Implements MetricsCollector using Prometheus/metrics crate.

use std::sync::Arc;
use std::time::Duration;

use metrics::{counter, describe_counter, describe_gauge, describe_histogram, gauge, histogram, Unit};
use metrics_exporter_prometheus::{PrometheusBuilder, PrometheusHandle};
use parking_lot::RwLock;
use shaku::Component;
use tracing::info;

use crate::features::metrics::application::ports::MetricsCollector;

/// Adapter: Prometheus-based metrics collector
///
/// Follows Hexagonal Architecture - implements the MetricsCollector port
#[derive(Component)]
#[shaku(interface = MetricsCollector)]
pub struct PrometheusMetricsCollector {
    handle: Arc<RwLock<PrometheusHandle>>,
}

impl PrometheusMetricsCollector {
    /// Create a new Prometheus metrics collector
    pub fn new() -> Self {
        let handle = PrometheusBuilder::new()
            .install_recorder()
            .expect("Failed to install Prometheus recorder");

        info!("Prometheus metrics recorder initialized");

        let collector = Self {
            handle: Arc::new(RwLock::new(handle)),
        };

        // Register metric descriptions
        collector.register_descriptions();

        collector
    }

    fn register_descriptions(&self) {
        // Counters
        describe_counter!(
            "faucet_claims_total",
            Unit::Count,
            "Total number of claim requests"
        );
        describe_counter!(
            "faucet_claims_amount_sompi_total",
            Unit::Count,
            "Total amount of SOMPI distributed"
        );
        describe_counter!(
            "faucet_errors_total",
            Unit::Count,
            "Total number of errors by type"
        );
        describe_counter!(
            "faucet_rate_limit_hits_total",
            Unit::Count,
            "Number of rate limit violations"
        );
        describe_counter!(
            "faucet_captcha_verifications_total",
            Unit::Count,
            "CAPTCHA verification attempts"
        );

        // Histograms
        describe_histogram!(
            "faucet_request_duration_seconds",
            Unit::Seconds,
            "HTTP request duration"
        );
        describe_histogram!(
            "faucet_claim_duration_seconds",
            Unit::Seconds,
            "Time to process a claim end-to-end"
        );
        describe_histogram!(
            "faucet_kaspa_rpc_duration_seconds",
            Unit::Seconds,
            "Kaspa RPC call duration"
        );

        // Gauges
        describe_gauge!(
            "faucet_balance_sompi",
            Unit::Count,
            "Current faucet balance in SOMPI"
        );
        describe_gauge!(
            "faucet_info",
            Unit::Count,
            "Faucet build information"
        );

        // Set static info gauge
        gauge!("faucet_info", "version" => env!("CARGO_PKG_VERSION")).set(1.0);
    }
}

impl MetricsCollector for PrometheusMetricsCollector {
    fn record_claim_success(&self, network: &str, amount_sompi: u64, duration: Duration) {
        counter!("faucet_claims_total", "network" => network.to_string(), "status" => "success")
            .increment(1);
        counter!("faucet_claims_amount_sompi_total", "network" => network.to_string())
            .increment(amount_sompi);
        histogram!("faucet_claim_duration_seconds", "network" => network.to_string())
            .record(duration.as_secs_f64());
    }

    fn record_claim_failure(&self, network: &str, error_type: &str, duration: Duration) {
        counter!("faucet_claims_total", "network" => network.to_string(), "status" => "failed")
            .increment(1);
        counter!("faucet_errors_total", "network" => network.to_string(), "error_type" => error_type.to_string())
            .increment(1);
        histogram!("faucet_claim_duration_seconds", "network" => network.to_string())
            .record(duration.as_secs_f64());
    }

    fn record_rate_limit_hit(&self, network: &str, limit_type: &str) {
        counter!("faucet_rate_limit_hits_total",
            "network" => network.to_string(),
            "limit_type" => limit_type.to_string()
        ).increment(1);
    }

    fn record_captcha_result(&self, status: &str) {
        counter!("faucet_captcha_verifications_total", "status" => status.to_string())
            .increment(1);
    }

    fn set_balance(&self, network: &str, balance_sompi: u64) {
        gauge!("faucet_balance_sompi", "network" => network.to_string())
            .set(balance_sompi as f64);
    }

    fn record_rpc_duration(&self, network: &str, operation: &str, duration: Duration) {
        histogram!("faucet_kaspa_rpc_duration_seconds",
            "network" => network.to_string(),
            "operation" => operation.to_string()
        ).record(duration.as_secs_f64());
    }

    fn record_request_duration(&self, method: &str, endpoint: &str, duration: Duration) {
        histogram!("faucet_request_duration_seconds",
            "method" => method.to_string(),
            "endpoint" => endpoint.to_string()
        ).record(duration.as_secs_f64());
    }

    fn render(&self) -> String {
        self.handle.read().render()
    }
}

impl Default for PrometheusMetricsCollector {
    fn default() -> Self {
        Self::new()
    }
}
```

### Шаг 3: Metrics Handler (с DI)

**Файл:** `src/features/metrics/presentation/handlers.rs`

```rust
//! Prometheus metrics endpoint

use std::sync::Arc;

use axum::{
    extract::State,
    http::{header, StatusCode},
    response::IntoResponse,
};

use crate::api::AppState;

/// GET /metrics - Prometheus metrics export
///
/// Returns metrics in Prometheus text format.
/// Uses injected MetricsCollector from AppState.
pub async fn metrics_handler(
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    let metrics = state.metrics.render();
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/plain; version=0.0.4; charset=utf-8")],
        metrics,
    )
}
```

### Шаг 4: Claim Service с MetricsCollector (DI)

**Файл:** `src/features/claim/application/services/claim_service.rs`

Добавить injection MetricsCollector и использовать его:

```rust
use std::sync::Arc;
use std::time::Instant;
use shaku::Component;

use crate::features::metrics::application::ports::MetricsCollector;

#[derive(Component)]
#[shaku(interface = ClaimService)]
pub struct ClaimServiceImpl {
    #[shaku(inject)]
    metrics: Arc<dyn MetricsCollector>,
    // ... other existing dependencies
}

impl ClaimServiceImpl {
    pub async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimServiceError> {
        let start = Instant::now();
        let network = request.network.clone();

        // ... existing code ...

        let result = self.do_process_claim(request).await;

        // Record metrics через DI
        let duration = start.elapsed();

        match &result {
            Ok(response) => {
                self.metrics.record_claim_success(&network, response.amount_sompi, duration);
            }
            Err(e) => {
                let error_type = Self::classify_error(e);
                self.metrics.record_claim_failure(&network, error_type, duration);
            }
        }

        result
    }

    fn classify_error(e: &ClaimServiceError) -> &'static str {
        match e {
            ClaimServiceError::RateLimitExceeded(_) => "rate_limit",
            ClaimServiceError::CaptchaFailed(_) => "captcha",
            ClaimServiceError::InsufficientBalance => "insufficient_balance",
            ClaimServiceError::TransactionFailed(_) => "transaction",
            ClaimServiceError::NetworkNotAvailable(_) => "network_unavailable",
            _ => "other",
        }
    }
}
```

### Шаг 5: Rate Limiter с MetricsCollector (DI)

**Файл:** `src/features/rate_limit/infrastructure/redis_limiter.rs`

Добавить injection и использование:

```rust
use std::sync::Arc;
use shaku::Component;

use crate::features::metrics::application::ports::MetricsCollector;

#[derive(Component)]
#[shaku(interface = RateLimiter)]
pub struct RedisRateLimiter {
    #[shaku(inject)]
    pool: Arc<dyn RedisPool>,
    #[shaku(inject)]
    metrics: Arc<dyn MetricsCollector>,
}

impl RedisRateLimiter {
    async fn check_and_increment(&self, key: &RateLimitKey) -> Result<RateLimitResult, RateLimitError> {
        // ... existing code ...

        if current_count > limit {
            // Record rate limit violation через DI
            let limit_type = match key.limit_type() {
                RateLimitType::PerIp => "ip",
                RateLimitType::PerAddress => "address",
                RateLimitType::Global => "global",
            };
            self.metrics.record_rate_limit_hit(key.network(), limit_type);

            Ok(RateLimitResult::denied(...))
        } else {
            Ok(RateLimitResult::allowed(...))
        }
    }
}
```

### Шаг 6: CAPTCHA с MetricsCollector (DI)

**Файл:** `src/features/captcha/infrastructure/turnstile.rs`

```rust
use std::sync::Arc;
use shaku::Component;

use crate::features::metrics::application::ports::MetricsCollector;

#[derive(Component)]
#[shaku(interface = CaptchaVerifier)]
pub struct TurnstileCaptchaVerifier {
    #[shaku(inject)]
    metrics: Arc<dyn MetricsCollector>,
    // ... other dependencies
}

impl TurnstileCaptchaVerifier {
    pub async fn verify(&self, token: &str, ip: Option<IpAddr>) -> Result<CaptchaVerifyResult, CaptchaError> {
        let result = self.do_verify(token, ip).await;

        // Record metrics через DI
        let status = match &result {
            Ok(r) if r.success => "success",
            Ok(_) => "failed",
            Err(CaptchaError::Timeout) => "timeout",
            Err(_) => "error",
        };
        self.metrics.record_captcha_result(status);

        result
    }
}
```

### Шаг 7: Balance Gauge с MetricsCollector (DI)

**Файл:** `src/features/status/application/queries/faucet_status.rs`

```rust
use std::sync::Arc;
use shaku::Component;

use crate::features::metrics::application::ports::MetricsCollector;

#[derive(Component)]
#[shaku(interface = FaucetStatusQuery)]
pub struct FaucetStatusQueryHandler {
    #[shaku(inject)]
    metrics: Arc<dyn MetricsCollector>,
    // ... other dependencies
}

impl FaucetStatusQueryHandler {
    pub async fn handle(&self, query: GetFaucetStatusQuery) -> Result<FaucetStatus, StatusError> {
        let status = self.get_status(&query.network).await?;

        // Update balance gauge через DI
        self.metrics.set_balance(&query.network, status.balance_sompi);

        Ok(status)
    }
}
```

### Шаг 8: Request Duration Middleware с MetricsCollector

**Файл:** `src/api/middleware/metrics_middleware.rs`

```rust
use std::sync::Arc;
use std::time::Instant;

use axum::{
    body::Body,
    extract::State,
    http::Request,
    middleware::Next,
    response::Response,
};

use crate::api::AppState;

/// Middleware для записи HTTP request duration
///
/// Получает MetricsCollector из AppState через Extension
pub async fn track_request_metrics(
    State(state): State<Arc<AppState>>,
    request: Request<Body>,
    next: Next,
) -> Response {
    let start = Instant::now();
    let method = request.method().to_string();
    let path = request.uri().path().to_string();

    let response = next.run(request).await;

    let duration = start.elapsed();
    let endpoint = normalize_path(&path);

    // Record через DI
    state.metrics.record_request_duration(&method, endpoint, duration);

    response
}

/// Normalize path to avoid high cardinality
fn normalize_path(path: &str) -> &'static str {
    match path {
        "/health" => "/health",
        "/ready" => "/ready",
        "/metrics" => "/metrics",
        p if p.starts_with("/api/v1/") && p.contains("/claim") => "/api/v1/{network}/claim",
        p if p.starts_with("/api/v1/") && p.contains("/status") => "/api/v1/{network}/status",
        p if p.contains("/history") => "/api/v1/{network}/claim/{address}/history",
        _ => "/other",
    }
}
```

### Шаг 9: DI Registration

**Файл:** `src/bootstrap/di/module.rs`

```rust
use crate::features::metrics::infrastructure::PrometheusMetricsCollector;

module! {
    pub AppModule {
        components = [
            // ... existing components
            PrometheusMetricsCollector,  // Registers as MetricsCollector
        ],
        // ...
    }
}
```

### Шаг 10: AppState Update

**Файл:** `src/api/state.rs`

```rust
use std::sync::Arc;
use crate::features::metrics::application::ports::MetricsCollector;

pub struct AppState {
    // ... existing fields
    pub metrics: Arc<dyn MetricsCollector>,
}
```

---

## Тонкие моменты и Edge Cases

### 1. High Cardinality Labels

```rust
// ПЛОХО: Каждый IP/адрес создаёт отдельную серию
counter!("claims", "ip" => ip_address)  // ← Memory explosion!

// ХОРОШО: Фиксированные labels
counter!("claims", "network" => "devnet", "status" => "success")
```

### 2. Metric Names Convention

```rust
// Prometheus naming convention:
// - snake_case
// - Prefix с названием приложения
// - Suffix с unit (_seconds, _bytes, _total)

// ХОРОШО:
"faucet_claims_total"
"faucet_request_duration_seconds"
"faucet_balance_sompi"

// ПЛОХО:
"claims"
"requestDuration"
"balance"
```

### 3. Histogram Buckets

```rust
// Default buckets могут не подходить
// Для latency faucet claim (обычно 0.5-5 секунд):
PrometheusBuilder::new()
    .set_buckets_for_metric(
        Matcher::Full("faucet_claim_duration_seconds".to_string()),
        &[0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]
    )
```

### 4. Thread Safety

```rust
// metrics crate использует thread-local storage
// Безопасно вызывать из любого async контекста
// НО: нужно быть осторожным с labels (clone если нужно)

let network = request.network.clone();  // ← Clone для перемещения в другой контекст
```

### 5. Memory Usage

```rust
// Каждая уникальная комбинация labels = отдельная серия в памяти
// Оценка: ~1KB per series
// При 100 сетях × 10 типов ошибок = 1000 серий = ~1MB
// Приемлемо, но следить за cardinality
```

### 6. DI и Тестирование

```rust
// Преимущество DI: легко создать mock для тестов
pub struct MockMetricsCollector {
    claims: AtomicU64,
    errors: AtomicU64,
}

impl MetricsCollector for MockMetricsCollector {
    fn record_claim_success(&self, _network: &str, _amount: u64, _duration: Duration) {
        self.claims.fetch_add(1, Ordering::Relaxed);
    }
    // ...
}

#[tokio::test]
async fn test_claim_records_metrics() {
    let mock_metrics = Arc::new(MockMetricsCollector::new());
    let service = ClaimServiceImpl::new(mock_metrics.clone());

    service.process_claim(request).await.unwrap();

    assert_eq!(mock_metrics.claims.load(Ordering::Relaxed), 1);
}
```

### 7. PrometheusMetricsCollector как Singleton

```rust
// PrometheusMetricsCollector создаётся один раз через Shaku
// metrics_exporter_prometheus::install_recorder() можно вызывать только раз

// В module.rs - регистрируется как singleton
module! {
    pub AppModule {
        components = [
            PrometheusMetricsCollector,  // Singleton
        ],
    }
}
```

---

## Тестирование

### Unit Tests

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_classification() {
        assert_eq!(classify_error(&ClaimServiceError::RateLimitExceeded("".into())), "rate_limit");
        assert_eq!(classify_error(&ClaimServiceError::CaptchaFailed("".into())), "captcha");
    }

    #[test]
    fn test_path_normalization() {
        assert_eq!(normalize_path("/health"), "/health");
        assert_eq!(normalize_path("/api/v1/devnet/claim"), "/api/v1/{network}/claim");
        assert_eq!(normalize_path("/api/v1/testnet/claim/kaspatest:xxx/history"), "/api/v1/{network}/claim/{address}/history");
    }
}
```

### Integration Tests

```rust
#[tokio::test]
async fn test_metrics_endpoint_returns_prometheus_format() {
    init_metrics();
    let app = create_test_app().await;

    let response = app.get("/metrics").await;
    assert_eq!(response.status(), 200);

    let body = response.text().await;
    assert!(body.contains("# HELP"));
    assert!(body.contains("# TYPE"));
    assert!(body.contains("faucet_info"));
}

#[tokio::test]
async fn test_claim_increments_counter() {
    init_metrics();

    // Make a claim
    let service = create_test_claim_service();
    service.process_claim(test_request()).await.unwrap();

    // Check metrics
    let handle = get_metrics_handle().unwrap();
    let output = handle.render();
    assert!(output.contains("faucet_claims_total"));
}
```

---

## Критерии готовности

- [ ] `/metrics` возвращает Prometheus format
- [ ] Счётчик `faucet_claims_total` инкрементируется при каждом claim
- [ ] Счётчик `faucet_errors_total` разбит по типам ошибок
- [ ] Histogram `faucet_claim_duration_seconds` записывает latency
- [ ] Gauge `faucet_balance_sompi` обновляется при запросе статуса
- [ ] Rate limit violations отслеживаются
- [ ] CAPTCHA результаты отслеживаются
- [ ] Request duration middleware работает
- [ ] Нет high cardinality labels
- [ ] Unit tests написаны
- [ ] Integration test проверяет /metrics endpoint

---

## Grafana Dashboard (пример)

```json
{
  "panels": [
    {
      "title": "Claims per minute",
      "type": "graph",
      "targets": [{
        "expr": "sum(rate(faucet_claims_total[1m])) by (network, status)"
      }]
    },
    {
      "title": "Claim latency p99",
      "type": "graph",
      "targets": [{
        "expr": "histogram_quantile(0.99, rate(faucet_claim_duration_seconds_bucket[5m]))"
      }]
    },
    {
      "title": "Error rate",
      "type": "stat",
      "targets": [{
        "expr": "sum(rate(faucet_errors_total[5m])) / sum(rate(faucet_claims_total[5m]))"
      }]
    },
    {
      "title": "Balance",
      "type": "gauge",
      "targets": [{
        "expr": "faucet_balance_sompi / 100000000"
      }]
    }
  ]
}
```

---

## Alerting Rules (пример)

```yaml
groups:
  - name: faucet
    rules:
      - alert: FaucetHighErrorRate
        expr: sum(rate(faucet_errors_total[5m])) / sum(rate(faucet_claims_total[5m])) > 0.1
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "High error rate on faucet"

      - alert: FaucetLowBalance
        expr: faucet_balance_sompi < 10000000000  # 100 KAS
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "Faucet balance is low"

      - alert: FaucetHighLatency
        expr: histogram_quantile(0.99, rate(faucet_claim_duration_seconds_bucket[5m])) > 10
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "Claim latency is high"
```
