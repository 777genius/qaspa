# Итерация 1: Health Checks

**Severity:** CRITICAL
**Estimated effort:** 4-6 часов
**Dependencies:** Нет

---

## Цель

Реализовать полноценные health и readiness проверки для Kubernetes/Docker orchestration:
- `/health` (liveness) - приложение живо и способно обрабатывать запросы
- `/ready` (readiness) - все зависимости доступны, можно принимать трафик

---

## Текущее состояние

**Файл:** `src/features/health/presentation/handlers.rs`

```rust
pub async fn health_check() -> impl IntoResponse {
    (StatusCode::OK, "OK")  // ← Всегда 200, ничего не проверяет
}

pub async fn readiness_check() -> impl IntoResponse {
    (StatusCode::OK, "OK")  // ← Всегда 200, ничего не проверяет
}
```

**Проблемы:**
1. Kubernetes будет думать что сервис здоров даже если БД/Redis/Kaspa недоступны
2. Трафик будет направляться на нездоровые поды
3. Невозможно отловить деградацию сервиса

---

## Требования

### Liveness Probe (`/health`)
- Быстрый ответ (< 100ms)
- Проверяет только что процесс жив
- НЕ проверяет внешние зависимости (чтобы не убить под при временной недоступности БД)

### Readiness Probe (`/ready`)
- Timeout до 5 секунд
- Проверяет ВСЕ критические зависимости:
  - PostgreSQL connectivity
  - Redis connectivity
  - Kaspa node connectivity (хотя бы один enabled network)
- Возвращает детальный статус каждой зависимости
- HTTP 200 только если ВСЕ зависимости здоровы
- HTTP 503 с деталями если что-то недоступно

---

## Архитектура решения

### Новые компоненты

```
src/features/health/
├── application/
│   ├── ports/
│   │   └── health_checker.rs      # HealthChecker trait (port)
│   └── mod.rs
├── infrastructure/
│   └── composite_health_checker.rs # CompositeHealthChecker (adapter)
├── domain/
│   └── health_status.rs           # HealthStatus, DependencyStatus (value objects)
├── presentation/
│   ├── handlers.rs                # HTTP handlers
│   └── dto.rs                     # Response DTOs
└── mod.rs
```

> **Архитектурное соответствие:**
> - `HealthChecker` trait в `application/ports/` - абстракция (port)
> - `CompositeHealthChecker` в `infrastructure/` - реализация (adapter)
> - Следует Hexagonal Architecture (Ports & Adapters)

### Интерфейс HealthChecker

```rust
#[async_trait]
pub trait HealthChecker: Interface + Send + Sync {
    /// Quick liveness check (process is alive)
    async fn check_liveness(&self) -> HealthStatus;

    /// Full readiness check (all dependencies)
    async fn check_readiness(&self) -> ReadinessStatus;
}
```

### Domain Types

```rust
#[derive(Debug, Clone, Serialize)]
pub struct HealthStatus {
    pub status: Status,
    pub uptime_seconds: u64,
    pub version: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReadinessStatus {
    pub status: Status,
    pub dependencies: Vec<DependencyStatus>,
    pub checked_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DependencyStatus {
    pub name: String,
    pub status: Status,
    pub latency_ms: Option<u64>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Healthy,
    Degraded,
    Unhealthy,
}
```

---

## Файлы для изменения

| Файл | Действие | Описание |
|------|----------|----------|
| `src/features/health/domain/mod.rs` | Создать | Domain types exports |
| `src/features/health/domain/health_status.rs` | Создать | Value Objects (HealthStatus, DependencyStatus) |
| `src/features/health/application/ports/health_checker.rs` | Создать | HealthChecker trait (port) |
| `src/features/health/application/mod.rs` | Создать | Application layer exports |
| `src/features/health/infrastructure/composite_health_checker.rs` | Создать | CompositeHealthChecker (adapter) |
| `src/features/health/infrastructure/mod.rs` | Создать | Infrastructure exports |
| `src/features/health/presentation/handlers.rs` | Изменить | HTTP handlers с DI |
| `src/features/health/presentation/dto.rs` | Создать | Response DTOs |
| `src/features/health/mod.rs` | Изменить | Feature exports |
| `src/api/state.rs` | Изменить | Добавить `health_checker: Arc<dyn HealthChecker>` |
| `src/bootstrap/server.rs` | Изменить | Resolve health_checker |
| `src/bootstrap/di/module.rs` | Изменить | Register CompositeHealthChecker |

---

## Детальный план реализации

### Шаг 1: Domain Types

**Файл:** `src/features/health/domain/health_status.rs`

```rust
use chrono::{DateTime, Utc};
use serde::Serialize;

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Healthy,
    Degraded,
    Unhealthy,
}

impl Status {
    pub fn is_healthy(&self) -> bool {
        matches!(self, Self::Healthy)
    }

    pub fn is_ready(&self) -> bool {
        matches!(self, Self::Healthy | Self::Degraded)
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct HealthStatus {
    pub status: Status,
    pub uptime_seconds: u64,
    pub version: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct DependencyStatus {
    pub name: String,
    pub status: Status,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latency_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReadinessStatus {
    pub status: Status,
    pub dependencies: Vec<DependencyStatus>,
    pub checked_at: DateTime<Utc>,
}

impl ReadinessStatus {
    pub fn from_dependencies(deps: Vec<DependencyStatus>) -> Self {
        let status = if deps.iter().all(|d| d.status == Status::Healthy) {
            Status::Healthy
        } else if deps.iter().any(|d| d.status == Status::Unhealthy) {
            Status::Unhealthy
        } else {
            Status::Degraded
        };

        Self {
            status,
            dependencies: deps,
            checked_at: Utc::now(),
        }
    }
}
```

### Шаг 2: HealthChecker Port

**Файл:** `src/features/health/application/ports/health_checker.rs`

```rust
use async_trait::async_trait;

use crate::features::health::domain::{HealthStatus, ReadinessStatus};

/// Port: Health checking abstraction
///
/// Implementations provide different strategies for checking system health.
#[async_trait]
pub trait HealthChecker: shaku::Interface + Send + Sync {
    /// Quick liveness check - process is alive
    async fn check_liveness(&self) -> HealthStatus;

    /// Full readiness check - all dependencies healthy
    async fn check_readiness(&self) -> ReadinessStatus;
}
```

### Шаг 3: CompositeHealthChecker Adapter

**Файл:** `src/features/health/infrastructure/composite_health_checker.rs`

```rust
use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use once_cell::sync::Lazy;
use shaku::Component;
use tokio::time::timeout;
use tracing::warn;

use crate::features::health::application::ports::HealthChecker;
use crate::features::health::domain::{DependencyStatus, HealthStatus, ReadinessStatus, Status};
use crate::shared::infrastructure::db::DatabasePool;
use crate::shared::infrastructure::redis::RedisPool;
use crate::bootstrap::di::KaspaRegistry;

/// Application start time for uptime calculation
static START_TIME: Lazy<Instant> = Lazy::new(Instant::now);

/// Timeout for individual dependency checks
const CHECK_TIMEOUT: Duration = Duration::from_secs(5);

/// Adapter: Composite health checker that aggregates multiple dependency checks
///
/// Follows Hexagonal Architecture - implements HealthChecker port
#[derive(Component)]
#[shaku(interface = HealthChecker)]
pub struct CompositeHealthChecker {
    #[shaku(inject)]
    db_pool: Arc<dyn DatabasePool>,

    #[shaku(inject)]
    redis_pool: Arc<dyn RedisPool>,

    #[shaku(inject)]
    kaspa_registry: Arc<dyn KaspaRegistry>,
}

#[async_trait]
impl HealthChecker for CompositeHealthChecker {
    async fn check_liveness(&self) -> HealthStatus {
        HealthStatus {
            status: Status::Healthy,
            uptime_seconds: START_TIME.elapsed().as_secs(),
            version: env!("CARGO_PKG_VERSION"),
        }
    }

    async fn check_readiness(&self) -> ReadinessStatus {
        // Run all checks in parallel
        let (db_status, redis_status, kaspa_status) = tokio::join!(
            self.check_database(),
            self.check_redis(),
            self.check_kaspa(),
        );

        ReadinessStatus::from_dependencies(vec![
            db_status,
            redis_status,
            kaspa_status,
        ])
    }
}

impl CompositeHealthChecker {
    async fn check_database(&self) -> DependencyStatus {
        let start = Instant::now();

        let result = timeout(CHECK_TIMEOUT, async {
            // Try to get connection and execute simple query
            if let Some(conn) = self.db_pool.try_connection() {
                use sea_orm::ConnectionTrait;
                conn.execute_unprepared("SELECT 1").await
            } else {
                Err(sea_orm::DbErr::ConnectionAcquire(
                    sea_orm::error::RuntimeErr::Internal("Pool not initialized".into())
                ))
            }
        }).await;

        let latency_ms = start.elapsed().as_millis() as u64;

        match result {
            Ok(Ok(_)) => DependencyStatus {
                name: "postgresql".to_string(),
                status: Status::Healthy,
                latency_ms: Some(latency_ms),
                error: None,
            },
            Ok(Err(e)) => {
                warn!("Database health check failed: {}", e);
                DependencyStatus {
                    name: "postgresql".to_string(),
                    status: Status::Unhealthy,
                    latency_ms: Some(latency_ms),
                    error: Some(e.to_string()),
                }
            },
            Err(_) => {
                warn!("Database health check timed out");
                DependencyStatus {
                    name: "postgresql".to_string(),
                    status: Status::Unhealthy,
                    latency_ms: None,
                    error: Some("Timeout".to_string()),
                }
            }
        }
    }

    async fn check_redis(&self) -> DependencyStatus {
        let start = Instant::now();

        let result = timeout(CHECK_TIMEOUT, async {
            if let Some(pool) = self.redis_pool.try_pool() {
                let mut conn = pool.get().await?;
                deadpool_redis::redis::cmd("PING")
                    .query_async::<String>(&mut conn)
                    .await
            } else {
                Err(deadpool_redis::redis::RedisError::from((
                    deadpool_redis::redis::ErrorKind::IoError,
                    "Pool not initialized"
                )))
            }
        }).await;

        let latency_ms = start.elapsed().as_millis() as u64;

        match result {
            Ok(Ok(response)) if response == "PONG" => DependencyStatus {
                name: "redis".to_string(),
                status: Status::Healthy,
                latency_ms: Some(latency_ms),
                error: None,
            },
            Ok(Ok(response)) => DependencyStatus {
                name: "redis".to_string(),
                status: Status::Degraded,
                latency_ms: Some(latency_ms),
                error: Some(format!("Unexpected response: {}", response)),
            },
            Ok(Err(e)) => {
                warn!("Redis health check failed: {}", e);
                DependencyStatus {
                    name: "redis".to_string(),
                    status: Status::Unhealthy,
                    latency_ms: Some(latency_ms),
                    error: Some(e.to_string()),
                }
            },
            Err(_) => {
                warn!("Redis health check timed out");
                DependencyStatus {
                    name: "redis".to_string(),
                    status: Status::Unhealthy,
                    latency_ms: None,
                    error: Some("Timeout".to_string()),
                }
            }
        }
    }

    async fn check_kaspa(&self) -> DependencyStatus {
        let start = Instant::now();

        // Check if at least one Kaspa node is healthy
        let is_healthy = self.kaspa_registry.is_any_healthy().await;

        let latency_ms = start.elapsed().as_millis() as u64;

        if is_healthy {
            DependencyStatus {
                name: "kaspa".to_string(),
                status: Status::Healthy,
                latency_ms: Some(latency_ms),
                error: None,
            }
        } else {
            warn!("No healthy Kaspa nodes available");
            DependencyStatus {
                name: "kaspa".to_string(),
                status: Status::Unhealthy,
                latency_ms: Some(latency_ms),
                error: Some("No healthy nodes".to_string()),
            }
        }
    }
}
```

### Шаг 4: Handlers Update

**Файл:** `src/features/health/presentation/handlers.rs`

```rust
use std::sync::Arc;

use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    Json,
};

use crate::api::AppState;
use crate::features::health::application::ports::HealthChecker;
use crate::features::health::domain::Status;

/// GET /health - Liveness probe
///
/// Returns 200 if process is running.
/// Used by Kubernetes liveness probe.
pub async fn health_check(
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    let status = state.health_checker.check_liveness().await;
    (StatusCode::OK, Json(status))
}

/// GET /ready - Readiness probe
///
/// Returns 200 if all dependencies are healthy.
/// Returns 503 if any critical dependency is unhealthy.
/// Used by Kubernetes readiness probe.
pub async fn readiness_check(
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    let status = state.health_checker.check_readiness().await;

    let http_status = match status.status {
        Status::Healthy => StatusCode::OK,
        Status::Degraded => StatusCode::OK,  // Still accept traffic
        Status::Unhealthy => StatusCode::SERVICE_UNAVAILABLE,
    };

    (http_status, Json(status))
}
```

### Шаг 5: AppState Update

```rust
// В src/api/state.rs добавить:
use crate::features::health::application::ports::HealthChecker;

pub struct AppState {
    // ... existing fields
    pub health_checker: Arc<dyn HealthChecker>,
}

// В AppState::new() добавить параметр и инициализацию
```

### Шаг 6: DI Registration

```rust
// В src/bootstrap/di/module.rs добавить:
use crate::features::health::infrastructure::CompositeHealthChecker;

module! {
    pub AppModule {
        components = [
            // ... existing components
            CompositeHealthChecker,  // Registers as HealthChecker
        ],
        // ...
    }
}
```

---

## Тонкие моменты и Edge Cases

### 1. Timeout Handling
```rust
// ВАЖНО: Каждая проверка должна иметь свой timeout
// Иначе readiness probe может зависнуть на 30+ секунд
const CHECK_TIMEOUT: Duration = Duration::from_secs(5);
```

### 2. Parallel Checks
```rust
// ВАЖНО: Проверки должны выполняться параллельно
// Иначе общее время = сумма всех timeout'ов
let (db, redis, kaspa) = tokio::join!(
    self.check_database(),
    self.check_redis(),
    self.check_kaspa(),
);
```

### 3. Pool Initialization
```rust
// ВАЖНО: Использовать try_connection/try_pool
// Чтобы не паниковать если пул не инициализирован
if let Some(conn) = self.db_pool.try_connection() {
    // check
} else {
    // return unhealthy
}
```

### 4. Kaspa Registry
```rust
// ВАЖНО: Проверять что ХОТЯ БЫ ОДИН узел здоров
// Не требовать ВСЕ узлы (может быть один disabled)
async fn is_any_healthy(&self) -> bool;
```

### 5. Error Masking
```rust
// ВАЖНО: НЕ возвращать детали ошибок наружу в production
// Логируем детали, возвращаем generic message
#[serde(skip_serializing_if = "Option::is_none")]
pub error: Option<String>,  // Только в dev mode?
```

### 6. Startup Probe vs Readiness
```rust
// Kubernetes различает:
// - startupProbe: дать время на инициализацию
// - readinessProbe: готов принимать трафик
// - livenessProbe: процесс жив

// Рекомендуемая конфигурация:
// startupProbe:
//   httpGet: /ready
//   periodSeconds: 5
//   failureThreshold: 30  # 150 секунд на startup
// readinessProbe:
//   httpGet: /ready
//   periodSeconds: 10
//   failureThreshold: 3
// livenessProbe:
//   httpGet: /health
//   periodSeconds: 15
//   failureThreshold: 3
```

---

## Тестирование

### Unit Tests

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_liveness_always_healthy() {
        let service = create_test_service();
        let status = service.check_liveness().await;
        assert_eq!(status.status, Status::Healthy);
    }

    #[tokio::test]
    async fn test_readiness_all_healthy() {
        let service = create_test_service_with_healthy_deps();
        let status = service.check_readiness().await;
        assert_eq!(status.status, Status::Healthy);
    }

    #[tokio::test]
    async fn test_readiness_one_unhealthy() {
        let service = create_test_service_with_broken_db();
        let status = service.check_readiness().await;
        assert_eq!(status.status, Status::Unhealthy);
    }
}
```

### Integration Tests

```rust
#[tokio::test]
async fn test_health_endpoint_returns_200() {
    let app = create_test_app().await;
    let response = app.get("/health").await;
    assert_eq!(response.status(), 200);
}

#[tokio::test]
async fn test_ready_endpoint_checks_dependencies() {
    let app = create_test_app_with_mocked_deps().await;
    let response = app.get("/ready").await;
    let body: ReadinessStatus = response.json().await;
    assert_eq!(body.dependencies.len(), 3);
}
```

---

## Критерии готовности

- [ ] `/health` возвращает 200 с JSON статусом
- [ ] `/ready` проверяет PostgreSQL connectivity
- [ ] `/ready` проверяет Redis connectivity
- [ ] `/ready` проверяет Kaspa node connectivity
- [ ] `/ready` возвращает 503 если любая зависимость недоступна
- [ ] Каждая проверка имеет timeout 5 секунд
- [ ] Проверки выполняются параллельно
- [ ] Response содержит latency для каждой зависимости
- [ ] Unit tests покрывают все сценарии
- [ ] Integration test проверяет HTTP endpoints

---

## Response Examples

### GET /health (200 OK)

```json
{
  "status": "healthy",
  "uptime_seconds": 3600,
  "version": "0.1.0"
}
```

### GET /ready (200 OK)

```json
{
  "status": "healthy",
  "dependencies": [
    {
      "name": "postgresql",
      "status": "healthy",
      "latency_ms": 2
    },
    {
      "name": "redis",
      "status": "healthy",
      "latency_ms": 1
    },
    {
      "name": "kaspa",
      "status": "healthy",
      "latency_ms": 15
    }
  ],
  "checked_at": "2024-01-15T10:30:00Z"
}
```

### GET /ready (503 Service Unavailable)

```json
{
  "status": "unhealthy",
  "dependencies": [
    {
      "name": "postgresql",
      "status": "healthy",
      "latency_ms": 2
    },
    {
      "name": "redis",
      "status": "unhealthy",
      "error": "Connection refused"
    },
    {
      "name": "kaspa",
      "status": "healthy",
      "latency_ms": 15
    }
  ],
  "checked_at": "2024-01-15T10:30:00Z"
}
```
