//! Admin rate limit E2E tests
//!
//! Tests for admin rate limit management endpoints.

use reqwest::StatusCode;
use serial_test::serial;

use crate::common::{assert_security_headers, TestServer};

/// Test: POST reset IP rate limit succeeds
#[tokio::test]
#[serial]
async fn test_admin_reset_ip_rate_limit() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post("/admin/testnet/rate-limits/ip/192.168.1.1/reset")
        .await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert!(body["success"].as_bool().unwrap());
}

/// Test: POST reset address rate limit succeeds
#[tokio::test]
#[serial]
async fn test_admin_reset_address_rate_limit() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post("/admin/testnet/rate-limits/address/kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e/reset")
        .await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: GET rate limit status returns info
#[tokio::test]
#[serial]
async fn test_admin_get_rate_limit_status() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/rate-limits/test_key").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert!(body["success"].as_bool().unwrap());

    let data = &body["data"];
    assert!(data["key"].is_string());
    assert!(data["current_count"].is_u64());
    assert!(data["limit"].is_u64());
    assert!(data["ttl_seconds"].is_u64());
    assert!(data["remaining"].is_u64());
    assert!(data["is_whitelisted"].is_boolean());
}

/// Test: Reset IP with invalid IP returns 400
#[tokio::test]
#[serial]
async fn test_admin_reset_ip_invalid_format() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post("/admin/testnet/rate-limits/ip/not-an-ip/reset")
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// Test: Rate limit endpoint has security headers
#[tokio::test]
#[serial]
async fn test_admin_rate_limit_has_security_headers() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/rate-limits/test_key").await;

    assert_security_headers(&response);
}

/// Test: GET to reset endpoint returns 405
#[tokio::test]
#[serial]
async fn test_admin_reset_get_not_allowed() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_get("/admin/testnet/rate-limits/ip/192.168.1.1/reset")
        .await;

    assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
}
