//! Health endpoint E2E tests
//!
//! Tests for /health, /ready, and /health/detailed endpoints.

use reqwest::StatusCode;
use serial_test::serial;

use crate::common::{assert_security_headers, TestServer};

/// Test: GET /health returns 200 OK
#[tokio::test]
#[serial]
async fn test_health_returns_ok() {
    let server = TestServer::new().await;

    let response = server.get("/health").await;

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.text().await.unwrap();
    assert_eq!(body, "OK");
}

/// Test: GET /health includes security headers
#[tokio::test]
#[serial]
async fn test_health_has_security_headers() {
    let server = TestServer::new().await;

    let response = server.get("/health").await;

    assert_eq!(response.status(), StatusCode::OK);
    assert_security_headers(&response);
}

/// Test: GET /ready returns 200 when all dependencies healthy
#[tokio::test]
#[serial]
async fn test_ready_when_healthy() {
    let server = TestServer::new().await;

    let response = server.get("/ready").await;

    assert_eq!(response.status(), StatusCode::OK);
    // Ready endpoint returns JSON with health status when using full AppState
    let body = response.text().await.unwrap();
    // It can be "OK" or JSON - both are valid
    assert!(!body.is_empty(), "Response body should not be empty");
}

/// Test: GET /ready returns 503 when database is down
#[tokio::test]
#[serial]
async fn test_ready_returns_503_when_db_down() {
    let server = TestServer::with_db_down().await;

    let response = server.get("/ready").await;

    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
}

/// Test: GET /ready returns 503 when Redis is down
#[tokio::test]
#[serial]
async fn test_ready_returns_503_when_redis_down() {
    let server = TestServer::with_redis_down().await;

    let response = server.get("/ready").await;

    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
}

/// Test: GET /health/detailed returns JSON with dependency statuses
#[tokio::test]
#[serial]
async fn test_detailed_health_shows_dependencies() {
    let server = TestServer::new().await;

    let response = server.get("/health/detailed").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();

    // Check overall structure
    assert!(body.get("status").is_some(), "Missing status field");
    assert!(body.get("version").is_some(), "Missing version field");
    assert!(body.get("dependencies").is_some(), "Missing dependencies field");

    // Check dependencies array
    let dependencies = body["dependencies"].as_array().unwrap();
    assert!(!dependencies.is_empty(), "Dependencies should not be empty");

    // Each dependency should have name and status
    for dep in dependencies {
        assert!(dep.get("name").is_some(), "Dependency missing name");
        assert!(dep.get("status").is_some(), "Dependency missing status");
    }
}

/// Test: GET /health/detailed shows unhealthy status when dependency down
#[tokio::test]
#[serial]
async fn test_detailed_health_shows_unhealthy_status() {
    let server = TestServer::with_db_down().await;

    let response = server.get("/health/detailed").await;

    // When db is down (disconnected), status = unhealthy, and returns 503
    // Degraded would return 200, but Unhealthy returns 503
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);

    let body: serde_json::Value = response.json().await.unwrap();
    let status = body["status"].as_str().unwrap();

    // Status should be "unhealthy" when DB is disconnected
    assert_eq!(status, "unhealthy", "Status should be unhealthy when DB is down");
}

/// Test: POST /health returns 405 Method Not Allowed
#[tokio::test]
#[serial]
async fn test_health_post_method_not_allowed() {
    let server = TestServer::new().await;

    let response = server
        .client
        .post(server.url("/health"))
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
}

/// Test: Security headers present on all health endpoints
#[tokio::test]
#[serial]
async fn test_security_headers_on_health_endpoints() {
    let server = TestServer::new().await;

    let endpoints = ["/health", "/ready", "/health/detailed"];

    for endpoint in endpoints {
        let response = server.get(endpoint).await;
        assert_security_headers(&response);
    }
}
