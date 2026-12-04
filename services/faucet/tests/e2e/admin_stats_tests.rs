//! Admin statistics E2E tests
//!
//! Tests for GET /admin/stats and GET /admin/stats/claims endpoints.

use reqwest::StatusCode;
use serial_test::serial;

use crate::common::{assert_security_headers, TestServer};

/// Test: GET /admin/stats returns faucet statistics
#[tokio::test]
#[serial]
async fn test_admin_stats_returns_data() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/stats").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert!(body["success"].as_bool().unwrap());

    let data = &body["data"];
    assert!(data["total_claims"].is_u64());
    assert!(data["total_amount_kas"].is_string()); // Formatted as KAS string
    assert!(data["unique_addresses"].is_u64());
    assert!(data["claims_last_24h"].is_u64());
    assert!(data["amount_last_24h_kas"].is_string()); // Formatted as KAS string
    assert!(data["pending_claims"].is_u64());
    assert!(data["failed_claims"].is_u64());
}

/// Test: Stats response has reasonable values
#[tokio::test]
#[serial]
async fn test_admin_stats_reasonable_values() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/stats").await;
    let body: serde_json::Value = response.json().await.unwrap();

    // Check mock values match what we expect
    let data = &body["data"];
    assert_eq!(data["total_claims"].as_u64().unwrap(), 100);
    assert_eq!(data["unique_addresses"].as_u64().unwrap(), 50);
}

/// Test: GET /admin/stats/claims returns claim statistics
#[tokio::test]
#[serial]
async fn test_admin_claim_stats_returns_data() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/stats/claims?period=day").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert!(body["success"].as_bool().unwrap());

    let data = &body["data"];
    assert!(data["period"].is_string());
    assert!(data["claims_count"].is_u64());
    assert!(data["total_amount_kas"].is_string()); // Formatted as KAS string
    assert!(data["unique_addresses"].is_u64());
    assert!(data["avg_amount_kas"].is_string()); // Formatted as KAS string
    assert!(data["success_rate_percent"].is_f64()); // Percent (0-100)
}

/// Test: Claim stats with hour period
#[tokio::test]
#[serial]
async fn test_admin_claim_stats_hour_period() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/stats/claims?period=hour").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert_eq!(body["data"]["period"].as_str().unwrap(), "hour");
}

/// Test: Claim stats with week period
#[tokio::test]
#[serial]
async fn test_admin_claim_stats_week_period() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/stats/claims?period=week").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert_eq!(body["data"]["period"].as_str().unwrap(), "week");
}

/// Test: Claim stats with month period
#[tokio::test]
#[serial]
async fn test_admin_claim_stats_month_period() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/stats/claims?period=month").await;

    assert_eq!(response.status(), StatusCode::OK);

    let body: serde_json::Value = response.json().await.unwrap();
    assert_eq!(body["data"]["period"].as_str().unwrap(), "month");
}

/// Test: Claim stats without period uses default
#[tokio::test]
#[serial]
async fn test_admin_claim_stats_default_period() {
    let server = TestServer::with_admin().await;

    // Without period query parameter
    let response = server.admin_get("/admin/stats/claims").await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: Stats endpoint has security headers
#[tokio::test]
#[serial]
async fn test_admin_stats_has_security_headers() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/stats").await;

    assert_security_headers(&response);
}

/// Test: POST to stats endpoint returns 405
#[tokio::test]
#[serial]
async fn test_admin_stats_post_not_allowed() {
    let server = TestServer::with_admin().await;

    let response = server.admin_post("/admin/stats").await;

    assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
}
