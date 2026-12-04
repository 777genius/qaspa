//! Claim endpoint E2E tests
//!
//! Tests for POST /api/v1/{network}/claim endpoint.

use reqwest::StatusCode;
use serde_json::json;
use serial_test::serial;

use crate::common::{assert_security_headers, TestServer, VALID_CAPTCHA_TOKEN};

/// Test: Successful claim on testnet
#[tokio::test]
#[serial]
async fn test_claim_success_testnet() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert!(body["success"].as_bool().unwrap());
    assert!(body["data"]["claim_id"].is_string());
    assert!(body["data"]["amount"].is_u64());
    assert!(body["data"]["status"].is_string());
}

/// Test: Claim returns transaction ID
#[tokio::test]
#[serial]
async fn test_claim_returns_transaction_id() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN
            }),
        )
        .await;

    let body: serde_json::Value = response.json().await.unwrap();

    // Transaction ID should be present for successful claim
    assert!(
        body["data"]["transaction_id"].is_string(),
        "Transaction ID should be present"
    );
}

/// Test: Claim amount matches (non-zero)
#[tokio::test]
#[serial]
async fn test_claim_amount_non_zero() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN
            }),
        )
        .await;

    let body: serde_json::Value = response.json().await.unwrap();
    let amount = body["data"]["amount"].as_u64().unwrap();
    assert!(amount > 0, "Claim amount should be > 0");
}

/// Test: Invalid address format (too short)
#[tokio::test]
#[serial]
async fn test_claim_invalid_address_format() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:short",
                "captcha_token": VALID_CAPTCHA_TOKEN
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// Test: Invalid address prefix (mainnet on testnet endpoint)
#[tokio::test]
#[serial]
async fn test_claim_invalid_address_prefix() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);

    let body: serde_json::Value = response.json().await.unwrap();
    let error = body["error"].as_str().unwrap();
    assert!(error.contains("kaspatest:"), "Error should mention expected prefix");
}

/// Test: Missing captcha token
#[tokio::test]
#[serial]
async fn test_claim_missing_captcha() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e"
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// Test: Empty captcha token
#[tokio::test]
#[serial]
async fn test_claim_empty_captcha() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": ""
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// Test: Captcha token too long
#[tokio::test]
#[serial]
async fn test_claim_captcha_too_long() {
    let server = TestServer::new().await;

    let long_token = "a".repeat(5000);
    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": long_token
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// Test: Invalid idempotency key (special chars)
#[tokio::test]
#[serial]
async fn test_claim_invalid_idempotency_key() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN,
                "idempotency_key": "key with spaces!"
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// Test: Idempotency key too long
#[tokio::test]
#[serial]
async fn test_claim_idempotency_key_too_long() {
    let server = TestServer::new().await;

    let long_key = "a".repeat(130);
    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN,
                "idempotency_key": long_key
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

/// Test: Unknown network returns 404
#[tokio::test]
#[serial]
async fn test_claim_unknown_network() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/unknown/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

/// Test: Valid idempotency key accepted
#[tokio::test]
#[serial]
async fn test_claim_with_valid_idempotency_key() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN,
                "idempotency_key": "my-unique-key-123"
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: Claim has security headers
#[tokio::test]
#[serial]
async fn test_claim_has_security_headers() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN
            }),
        )
        .await;

    assert_security_headers(&response);
}

/// Test: GET to claim endpoint returns 405
#[tokio::test]
#[serial]
async fn test_claim_get_not_allowed() {
    let server = TestServer::new().await;

    let response = server.get("/api/v1/testnet/claim").await;

    assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
}

/// Test: Claim on devnet works
#[tokio::test]
#[serial]
async fn test_claim_devnet() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/devnet/claim",
            &json!({
                "address": "kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN
            }),
        )
        .await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: Claim formatted amount contains KAS
#[tokio::test]
#[serial]
async fn test_claim_formatted_amount() {
    let server = TestServer::new().await;

    let response = server
        .post_json(
            "/api/v1/testnet/claim",
            &json!({
                "address": "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "captcha_token": VALID_CAPTCHA_TOKEN
            }),
        )
        .await;

    let body: serde_json::Value = response.json().await.unwrap();
    let formatted = body["data"]["amount_formatted"].as_str().unwrap();
    assert!(formatted.contains("KAS"), "Formatted amount should contain KAS");
}
