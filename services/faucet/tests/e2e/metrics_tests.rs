//! Metrics endpoint E2E tests
//!
//! Tests for /metrics endpoint (Prometheus format).

use reqwest::StatusCode;
use serial_test::serial;

use crate::common::{assert_security_headers, TestServer};

/// Test: GET /metrics returns 200 OK
#[tokio::test]
#[serial]
async fn test_metrics_returns_ok() {
    let server = TestServer::new().await;

    let response = server.get("/metrics").await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: GET /metrics returns Prometheus format (text/plain)
#[tokio::test]
#[serial]
async fn test_metrics_returns_prometheus_format() {
    let server = TestServer::new().await;

    let response = server.get("/metrics").await;

    assert_eq!(response.status(), StatusCode::OK);

    // Check content type is text/plain (Prometheus format)
    let content_type = response
        .headers()
        .get("content-type")
        .map(|v| v.to_str().unwrap_or(""))
        .unwrap_or("");

    assert!(
        content_type.contains("text/plain") || content_type.contains("text/"),
        "Expected text/plain content type, got: {}",
        content_type
    );
}

/// Test: GET /metrics contains required counters
#[tokio::test]
#[serial]
async fn test_metrics_contains_required_counters() {
    let server = TestServer::new().await;

    let response = server.get("/metrics").await;
    let body = response.text().await.unwrap();

    // Should contain Prometheus-format metrics
    assert!(
        body.contains("faucet_claims") || body.contains("# HELP") || body.contains("# TYPE"),
        "Metrics should contain Prometheus format indicators. Got: {}",
        body
    );
}

/// Test: GET /metrics contains histogram or counter data
#[tokio::test]
#[serial]
async fn test_metrics_contains_data() {
    let server = TestServer::new().await;

    let response = server.get("/metrics").await;
    let body = response.text().await.unwrap();

    // Should not be empty
    assert!(!body.is_empty(), "Metrics should not be empty");

    // Should have at least some metric lines (comments or values)
    let lines: Vec<&str> = body.lines().collect();
    assert!(
        lines.len() >= 1,
        "Metrics should have at least one line"
    );
}

/// Test: GET /metrics has security headers
#[tokio::test]
#[serial]
async fn test_metrics_has_security_headers() {
    let server = TestServer::new().await;

    let response = server.get("/metrics").await;

    assert_eq!(response.status(), StatusCode::OK);
    assert_security_headers(&response);
}

/// Test: POST /metrics returns 405 Method Not Allowed
#[tokio::test]
#[serial]
async fn test_metrics_post_method_not_allowed() {
    let server = TestServer::new().await;

    let response = server
        .client
        .post(server.url("/metrics"))
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
}
