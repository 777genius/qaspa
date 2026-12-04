//! Admin whitelist E2E tests
//!
//! Tests for admin whitelist management endpoints.

use reqwest::StatusCode;
use serde_json::json;
use serial_test::serial;

use crate::common::{assert_security_headers, TestServer};

/// Test: GET whitelist returns list
#[tokio::test]
#[serial]
async fn test_admin_get_whitelist() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/whitelist").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert!(body["success"].as_bool().unwrap());
    assert!(body["data"].is_array());
}

/// Test: POST add IP to whitelist
#[tokio::test]
#[serial]
async fn test_admin_add_ip_to_whitelist() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post_json(
            "/admin/whitelist",
            &json!({
                "value": "192.168.1.100",
                "type": "ip",
                "reason": "Testing"
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: POST add address to whitelist
#[tokio::test]
#[serial]
async fn test_admin_add_address_to_whitelist() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post_json(
            "/admin/whitelist",
            &json!({
                "value": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "type": "address",
                "reason": "VIP user"
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: POST add with expiration
#[tokio::test]
#[serial]
async fn test_admin_add_whitelist_with_expiration() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post_json(
            "/admin/whitelist",
            &json!({
                "value": "192.168.1.200",
                "type": "ip",
                "reason": "Temporary access",
                "expires_in_hours": 24
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: DELETE from whitelist
#[tokio::test]
#[serial]
async fn test_admin_remove_from_whitelist() {
    let server = TestServer::with_admin().await;

    // First add entry
    server
        .admin_post_json(
            "/admin/whitelist",
            &json!({
                "value": "10.0.0.1",
                "type": "ip"
            }),
        )
        .await;

    // Then remove it
    let response = server.admin_delete("/admin/whitelist/10.0.0.1").await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: Invalid whitelist entry type
#[tokio::test]
#[serial]
async fn test_admin_add_invalid_whitelist_type() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post_json(
            "/admin/whitelist",
            &json!({
                "value": "some-value",
                "type": "invalid_type"
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// Test: Missing value in whitelist request
#[tokio::test]
#[serial]
async fn test_admin_add_whitelist_missing_value() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post_json(
            "/admin/whitelist",
            &json!({
                "type": "ip"
            }),
        )
        .await;

    // Missing required field returns 422 Unprocessable Entity
    assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
}

/// Test: Whitelist endpoint has security headers
#[tokio::test]
#[serial]
async fn test_admin_whitelist_has_security_headers() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/whitelist").await;

    assert_security_headers(&response);
}

/// Test: POST to cache clear endpoint
#[tokio::test]
#[serial]
async fn test_admin_clear_cache() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post_json(
            "/admin/cache/clear",
            &json!({
                "cache_type": "all"
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: Clear rate limits cache only
#[tokio::test]
#[serial]
async fn test_admin_clear_rate_limits_cache() {
    let server = TestServer::with_admin().await;

    let response = server
        .admin_post_json(
            "/admin/cache/clear",
            &json!({
                "cache_type": "rate_limits"
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::OK);
}
