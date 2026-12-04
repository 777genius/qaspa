# Iteration 01: Infrastructure & Health E2E Tests

## Goal
Setup E2E test infrastructure and implement health/metrics endpoint tests.

## Prerequisites
- Docker Compose for test dependencies (PostgreSQL, Redis)
- Test configuration with mock Kaspa node
- CI/CD integration setup

## Directory Structure
```
tests/
├── e2e.rs                     # Main test entry point
├── e2e/
│   ├── mod.rs
│   ├── common/
│   │   ├── mod.rs
│   │   ├── setup.rs           # TestServer, containers
│   │   ├── client.rs          # HTTP client wrapper
│   │   ├── mocks.rs           # Kaspa/Captcha mocks
│   │   └── fixtures.rs        # Test data
│   ├── health_tests.rs
│   └── metrics_tests.rs
```

## Files to Create

### 1. `tests/e2e.rs` (entry point)
```rust
mod e2e;

// Re-export all test modules
pub use e2e::*;
```

### 2. `tests/e2e/common/setup.rs`
```rust
use std::sync::Arc;
use std::net::SocketAddr;
use tokio::net::TcpListener;
use testcontainers::{runners::AsyncRunner, ContainerAsync, ImageExt};
use testcontainers_modules::{postgres::Postgres, redis::Redis};

use qaspa_faucet::api::{build_router, AppState};
use qaspa_faucet::bootstrap::Config;

/// Test server with all dependencies
pub struct TestServer {
    pub addr: SocketAddr,
    pub client: reqwest::Client,
    pub admin_token: String,
    // Keep containers alive
    _postgres: ContainerAsync<Postgres>,
    _redis: ContainerAsync<Redis>,
}

impl TestServer {
    pub async fn new() -> Self {
        // 1. Start PostgreSQL container
        let postgres = Postgres::default()
            .with_tag("16-alpine")
            .start()
            .await
            .expect("Failed to start PostgreSQL");

        let db_url = format!(
            "postgres://postgres:postgres@127.0.0.1:{}/postgres",
            postgres.get_host_port_ipv4(5432).await.unwrap()
        );

        // 2. Start Redis container
        let redis = Redis::default()
            .with_tag("7-alpine")
            .start()
            .await
            .expect("Failed to start Redis");

        let redis_url = format!(
            "redis://127.0.0.1:{}",
            redis.get_host_port_ipv4(6379).await.unwrap()
        );

        // 3. Build test config
        let config = Config::test_config(&db_url, &redis_url);

        // 4. Run migrations
        // sqlx::migrate!().run(&pool).await.unwrap();

        // 5. Build AppState with mocks
        let app_state = Arc::new(AppState::new_for_tests(config).await);

        // 6. Build router
        let admin_token = "test-admin-token-123".to_string();
        let router = build_router(
            app_state.clone(),
            &["http://localhost:3000".to_string()],
            None, // admin_state
            Some(secrecy::SecretString::from(admin_token.clone())),
            None, // keys_state
        );

        // 7. Start server on random port
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();

        tokio::spawn(async move {
            axum::serve(listener, router).await.unwrap();
        });

        Self {
            addr,
            client: reqwest::Client::new(),
            admin_token,
            _postgres: postgres,
            _redis: redis,
        }
    }

    pub fn url(&self, path: &str) -> String {
        format!("http://{}{}", self.addr, path)
    }

    pub async fn get(&self, path: &str) -> reqwest::Response {
        self.client.get(self.url(path)).send().await.unwrap()
    }

    pub async fn post_json<T: serde::Serialize>(&self, path: &str, body: &T) -> reqwest::Response {
        self.client
            .post(self.url(path))
            .json(body)
            .send()
            .await
            .unwrap()
    }
}
```

### 2. `tests/e2e/health_tests.rs`

| Test | Endpoint | Expected |
|------|----------|----------|
| `test_health_returns_ok` | GET /health | 200, body "OK" |
| `test_ready_when_healthy` | GET /ready | 200 |
| `test_ready_returns_503_when_db_down` | GET /ready | 503 |
| `test_ready_returns_503_when_redis_down` | GET /ready | 503 |
| `test_detailed_health_shows_dependencies` | GET /health/detailed | 200 + JSON with dependencies |
| `test_detailed_health_shows_degraded_status` | GET /health/detailed | degraded when partial failure |

### 3. `tests/e2e/metrics_tests.rs`

| Test | Endpoint | Expected |
|------|----------|----------|
| `test_metrics_returns_prometheus_format` | GET /metrics | 200, content-type text/plain |
| `test_metrics_contains_required_counters` | GET /metrics | Contains faucet_claims_total, etc. |
| `test_metrics_contains_histograms` | GET /metrics | Contains request_duration_seconds |

## Implementation Steps

1. **Setup testcontainers** (2h)
   - PostgreSQL container with migrations
   - Redis container
   - Mock Kaspa gRPC server (wiremock)

2. **Create TestServer helper** (2h)
   - Start app with test config
   - Expose base URL
   - Cleanup on drop

3. **Implement health tests** (2h)
   - Basic health check
   - Readiness with dependency simulation
   - Detailed health response parsing

4. **Implement metrics tests** (1h)
   - Prometheus format validation
   - Required metrics presence

## Success Criteria
- [ ] All 9 tests pass
- [ ] Tests run in < 30s
- [ ] No flaky tests
- [ ] CI integration works

## Commands
```bash
# Run E2E tests only
cargo test --test e2e -- --test-threads=1

# Run with logging
RUST_LOG=debug cargo test --test e2e -- --nocapture
```
