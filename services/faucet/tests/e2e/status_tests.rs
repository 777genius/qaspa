//! Status endpoint E2E tests
//!
//! Tests for GET /api/v1/{network}/status endpoint.

use reqwest::StatusCode;
use serial_test::serial;

use crate::common::{assert_security_headers, TestServer};

/// Test: GET /api/v1/testnet/status returns 200 with status info
#[tokio::test]
#[serial]
async fn test_status_testnet() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/testnet/status").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();

    // Check API response wrapper
    assert!(body["success"].as_bool().unwrap(), "Response should be successful");
    assert!(body["data"].is_object(), "Data should be present");

    // Check status fields
    let data = &body["data"];
    assert_eq!(data["network"].as_str().unwrap(), "testnet");
    assert!(data["enabled"].is_boolean());
    assert!(data["balance"].is_u64());
    assert!(data["payout_amount"].is_u64());
    assert!(data["is_synced"].is_boolean());
    assert!(data["is_operational"].is_boolean());
}

/// Test: GET /api/v1/devnet/status returns 200
#[tokio::test]
#[serial]
async fn test_status_devnet() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/devnet/status").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert!(body["success"].as_bool().unwrap());
    assert_eq!(body["data"]["network"].as_str().unwrap(), "devnet");
}

/// Test: GET /api/v1/mainnet/status returns 200
#[tokio::test]
#[serial]
async fn test_status_mainnet() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/mainnet/status").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert!(body["success"].as_bool().unwrap());
}

/// Test: GET /api/v1/unknown/status returns 404
#[tokio::test]
#[serial]
async fn test_status_unknown_network() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/unknown/status").await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);

    let body: serde_json::Value = response.json().await.unwrap();
    // Error response has "error" and "code" fields, not "success"
    assert!(body["error"].is_string(), "Error response should have error field");
    assert_eq!(body["code"].as_str().unwrap(), "NOT_FOUND");
}

/// Test: GET /api/v1/invalid123/status returns 404
#[tokio::test]
#[serial]
async fn test_status_invalid_network_prefix() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/invalid123/status").await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

/// Test: Status shows balance > 0 (mocked)
#[tokio::test]
#[serial]
async fn test_status_shows_balance() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/testnet/status").await;
    let body: serde_json::Value = response.json().await.unwrap();

    let balance = body["data"]["balance"].as_u64().unwrap();
    assert!(balance > 0, "Balance should be > 0");
}

/// Test: Status shows is_synced field
#[tokio::test]
#[serial]
async fn test_status_shows_sync_state() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/testnet/status").await;
    let body: serde_json::Value = response.json().await.unwrap();

    // is_synced should be present and boolean
    assert!(body["data"]["is_synced"].is_boolean());
}

/// Test: Status includes formatted balance
#[tokio::test]
#[serial]
async fn test_status_includes_formatted_balance() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/testnet/status").await;
    let body: serde_json::Value = response.json().await.unwrap();

    let formatted = body["data"]["balance_formatted"].as_str().unwrap();
    assert!(formatted.contains("KAS"), "Formatted balance should contain KAS");
}

/// Test: Status has security headers
#[tokio::test]
#[serial]
async fn test_status_has_security_headers() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/testnet/status").await;

    assert_security_headers(&response);
}

/// Test: POST to status returns 405
#[tokio::test]
#[serial]
async fn test_status_post_not_allowed() {
    let server = TestServer::new().await;

    let response = server
        .client
        .post(server.url("/api/v1/testnet/status"))
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
}
