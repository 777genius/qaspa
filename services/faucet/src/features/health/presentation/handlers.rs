//! Health check HTTP handlers
//!
//! Kubernetes-style health and readiness probes.

use std::sync::Arc;

use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    Json,
};

use crate::api::AppState;
use crate::features::health::domain::{HealthStatus, Status};

/// GET /health
///
/// Liveness probe - returns 200 if the service is alive.
/// This is a simple check that doesn't depend on external services.
///
/// Response:
/// - 200 OK: Service is alive
pub async fn health_check() -> impl IntoResponse {
    (StatusCode::OK, "OK")
}

/// GET /ready
///
/// Readiness probe - returns 200/503 based on dependency health.
/// Checks database, Redis, and Kaspa node connectivity.
///
/// Response:
/// - 200 OK: Service is ready to accept traffic
/// - 503 Service Unavailable: One or more dependencies are unhealthy
pub async fn readiness_check(
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    let status = state.health_checker.check_health().await;

    if status.is_ready() {
        (StatusCode::OK, Json(status))
    } else {
        (StatusCode::SERVICE_UNAVAILABLE, Json(status))
    }
}

/// GET /health/detailed
///
/// Detailed health status with all dependency information.
/// Useful for debugging and monitoring dashboards.
///
/// Response:
/// - 200 OK: Returns full health status (even if degraded/unhealthy)
pub async fn detailed_health_check(
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    let status = state.health_checker.check_health().await;

    let http_status = match status.status {
        Status::Healthy => StatusCode::OK,
        Status::Degraded => StatusCode::OK, // Still return 200 for detailed endpoint
        Status::Unhealthy => StatusCode::SERVICE_UNAVAILABLE,
    };

    (http_status, Json(status))
}

/// Simple health check without state (for routes without AppState)
pub async fn simple_health_check() -> impl IntoResponse {
    (StatusCode::OK, "OK")
}

/// Simple readiness check that returns OK
/// Used when HealthChecker is not available (dev/test environments)
pub async fn simple_readiness_check() -> impl IntoResponse {
    (StatusCode::OK, "OK")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_health_check_returns_ok() {
        let response = health_check().await.into_response();
        assert_eq!(response.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn test_simple_health_check() {
        let response = simple_health_check().await.into_response();
        assert_eq!(response.status(), StatusCode::OK);
    }
}
