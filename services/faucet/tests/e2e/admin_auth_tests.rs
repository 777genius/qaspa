//! Admin authentication E2E tests
//!
//! Tests for admin API authentication middleware.

use reqwest::StatusCode;
use serial_test::serial;

use crate::common::TestServer;

/// Test: Request without auth header returns 401
#[tokio::test]
#[serial]
async fn test_admin_no_auth_header() {
    let server = TestServer::with_admin().await;

    // Request without Authorization header
    let response = server.get("/admin/stats").await;

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

/// Test: Request with invalid token returns 401
#[tokio::test]
#[serial]
async fn test_admin_invalid_token() {
    let server = TestServer::with_admin().await;

    let response = server
        .client
        .get(server.url("/admin/stats"))
        .header("Authorization", "Bearer wrong_token")
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

/// Test: Request with valid token returns 200
#[tokio::test]
#[serial]
async fn test_admin_valid_token() {
    let server = TestServer::with_admin().await;

    let response = server.admin_get("/admin/stats").await;

    assert_eq!(response.status(), StatusCode::OK);
}

/// Test: Request with Basic auth instead of Bearer returns 401
#[tokio::test]
#[serial]
async fn test_admin_basic_auth_rejected() {
    let server = TestServer::with_admin().await;

    let response = server
        .client
        .get(server.url("/admin/stats"))
        .header("Authorization", "Basic dXNlcjpwYXNz") // user:pass
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

/// Test: Request with empty Bearer token returns 401
#[tokio::test]
#[serial]
async fn test_admin_empty_bearer_token() {
    let server = TestServer::with_admin().await;

    let response = server
        .client
        .get(server.url("/admin/stats"))
        .header("Authorization", "Bearer ")
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

/// Test: Request with malformed Authorization header returns 401
#[tokio::test]
#[serial]
async fn test_admin_malformed_auth_header() {
    let server = TestServer::with_admin().await;

    let response = server
        .client
        .get(server.url("/admin/stats"))
        .header("Authorization", "NotBearer token")
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

/// Test: Admin endpoint not available without admin enabled
#[tokio::test]
#[serial]
async fn test_admin_routes_not_available_by_default() {
    let server = TestServer::new().await;

    // When admin is not enabled, admin routes return 404
    let response = server.get("/admin/stats").await;

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

/// Test: All admin endpoints require auth
#[tokio::test]
#[serial]
async fn test_admin_all_endpoints_require_auth() {
    let server = TestServer::with_admin().await;

    let endpoints = [
        "/admin/stats",
        "/admin/stats/claims",
        "/admin/rate-limits/test_key",
        "/admin/whitelist",
    ];

    for endpoint in endpoints {
        let response = server.get(endpoint).await;
        assert_eq!(
            response.status(),
            StatusCode::UNAUTHORIZED,
            "Endpoint {} should require auth",
            endpoint
        );
    }
}

/// Test: Auth applies to POST endpoints too
#[tokio::test]
#[serial]
async fn test_admin_post_requires_auth() {
    let server = TestServer::with_admin().await;

    // POST without auth
    let response = server
        .client
        .post(server.url("/admin/testnet/rate-limits/ip/127.0.0.1/reset"))
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

/// Test: Auth applies to DELETE endpoints
#[tokio::test]
#[serial]
async fn test_admin_delete_requires_auth() {
    let server = TestServer::with_admin().await;

    // DELETE without auth
    let response = server
        .client
        .delete(server.url("/admin/whitelist/some_key"))
        .send()
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}
