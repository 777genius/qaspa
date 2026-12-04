//! Test server setup
//!
//! Provides TestServer with full application state for E2E testing.

use std::net::SocketAddr;
use std::sync::Arc;

use reqwest::Client;
use secrecy::SecretString;
use tokio::net::TcpListener;

use qaspa_faucet::api::{build_router, AppState, GlobalRateLimitConfig};
use qaspa_faucet::features::admin::presentation::handlers::AdminState;

use super::fixtures::TEST_ADMIN_TOKEN;
use super::mocks::{
    MockAdminService, MockClaimService, MockE2ERateLimiter, MockHealthChecker, MockMetricsCollector,
    MockStatusHandler,
};

/// Test server with all dependencies mocked
pub struct TestServer {
    /// Server address
    pub addr: SocketAddr,
    /// HTTP client for making requests
    pub client: Client,
    /// Admin token for authenticated requests
    pub admin_token: String,
    /// Health checker (for test manipulation)
    pub health_checker: Arc<MockHealthChecker>,
    /// Metrics collector (for test verification)
    pub metrics: Arc<MockMetricsCollector>,
    /// Whether admin routes are enabled
    pub admin_enabled: bool,
}

impl TestServer {
    /// Create a new test server with default mocks
    pub async fn new() -> Self {
        Self::with_mocks(
            MockHealthChecker::all_healthy(),
            MockMetricsCollector::default(),
            MockE2ERateLimiter::default(),
            MockClaimService::default(),
            MockStatusHandler::default(),
            false, // admin_enabled
        )
        .await
    }

    /// Create a new test server with admin routes enabled
    pub async fn with_admin() -> Self {
        Self::with_mocks(
            MockHealthChecker::all_healthy(),
            MockMetricsCollector::default(),
            MockE2ERateLimiter::default(),
            MockClaimService::default(),
            MockStatusHandler::default(),
            true, // admin_enabled
        )
        .await
    }

    /// Create a test server with custom mocks
    pub async fn with_mocks(
        health_checker: MockHealthChecker,
        metrics: MockMetricsCollector,
        rate_limiter: MockE2ERateLimiter,
        claim_service: MockClaimService,
        status_handler: MockStatusHandler,
        admin_enabled: bool,
    ) -> Self {
        let health_checker = Arc::new(health_checker);
        let metrics = Arc::new(metrics);

        // Build AppState with mocks
        let app_state = Arc::new(AppState::new(
            Arc::new(claim_service),
            Arc::new(status_handler),
            Arc::new(rate_limiter),
            health_checker.clone(),
            metrics.clone(),
        ));

        // Build admin state if enabled
        let (admin_state, admin_token_secret) = if admin_enabled {
            let admin_state = Arc::new(AdminState {
                admin_service: Arc::new(MockAdminService::default()),
            });
            let token = SecretString::from(TEST_ADMIN_TOKEN.to_string());
            (Some(admin_state), Some(token))
        } else {
            (None, None)
        };

        // Build router
        let router = build_router(
            app_state,
            &["http://localhost:3000".to_string()],
            admin_state,
            admin_token_secret,
            None, // keys_state
            GlobalRateLimitConfig::default(),
        );

        // Start server on random port
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();

        // Spawn server task with connect_info for rate limiter IP extraction
        tokio::spawn(async move {
            axum::serve(
                listener,
                router.into_make_service_with_connect_info::<SocketAddr>(),
            )
            .await
            .unwrap();
        });

        // Give server time to start
        tokio::time::sleep(tokio::time::Duration::from_millis(50)).await;

        Self {
            addr,
            client: Client::new(),
            admin_token: TEST_ADMIN_TOKEN.to_string(),
            health_checker,
            metrics,
            admin_enabled,
        }
    }

    /// Create a test server with unhealthy database
    pub async fn with_db_down() -> Self {
        Self::with_mocks(
            MockHealthChecker::with_db_down(),
            MockMetricsCollector::default(),
            MockE2ERateLimiter::default(),
            MockClaimService::default(),
            MockStatusHandler::default(),
            false,
        )
        .await
    }

    /// Create a test server with unhealthy Redis
    pub async fn with_redis_down() -> Self {
        Self::with_mocks(
            MockHealthChecker::with_redis_down(),
            MockMetricsCollector::default(),
            MockE2ERateLimiter::default(),
            MockClaimService::default(),
            MockStatusHandler::default(),
            false,
        )
        .await
    }

    /// Get full URL for a path
    pub fn url(&self, path: &str) -> String {
        format!("http://{}{}", self.addr, path)
    }

    /// Make GET request
    pub async fn get(&self, path: &str) -> reqwest::Response {
        self.client
            .get(self.url(path))
            .send()
            .await
            .expect("Request failed")
    }

    /// Make POST request with JSON body
    pub async fn post_json<T: serde::Serialize>(&self, path: &str, body: &T) -> reqwest::Response {
        self.client
            .post(self.url(path))
            .json(body)
            .send()
            .await
            .expect("Request failed")
    }

    /// Make GET request with admin auth
    pub async fn admin_get(&self, path: &str) -> reqwest::Response {
        self.client
            .get(self.url(path))
            .header("Authorization", format!("Bearer {}", self.admin_token))
            .send()
            .await
            .expect("Request failed")
    }

    /// Make POST request with admin auth
    pub async fn admin_post_json<T: serde::Serialize>(
        &self,
        path: &str,
        body: &T,
    ) -> reqwest::Response {
        self.client
            .post(self.url(path))
            .header("Authorization", format!("Bearer {}", self.admin_token))
            .json(body)
            .send()
            .await
            .expect("Request failed")
    }

    /// Make POST request with admin auth (empty body)
    pub async fn admin_post(&self, path: &str) -> reqwest::Response {
        self.client
            .post(self.url(path))
            .header("Authorization", format!("Bearer {}", self.admin_token))
            .send()
            .await
            .expect("Request failed")
    }

    /// Make DELETE request with admin auth
    pub async fn admin_delete(&self, path: &str) -> reqwest::Response {
        self.client
            .delete(self.url(path))
            .header("Authorization", format!("Bearer {}", self.admin_token))
            .send()
            .await
            .expect("Request failed")
    }
}

/// Helper to assert response status and get body
pub async fn assert_status_and_body(
    response: reqwest::Response,
    expected_status: reqwest::StatusCode,
) -> String {
    let status = response.status();
    let body = response.text().await.unwrap_or_default();

    assert_eq!(
        status, expected_status,
        "Expected status {}, got {}. Body: {}",
        expected_status, status, body
    );

    body
}

/// Helper to check security headers
pub fn assert_security_headers(response: &reqwest::Response) {
    let headers = response.headers();

    assert_eq!(
        headers.get("x-content-type-options").map(|v| v.to_str().unwrap()),
        Some("nosniff"),
        "Missing X-Content-Type-Options header"
    );

    assert_eq!(
        headers.get("x-frame-options").map(|v| v.to_str().unwrap()),
        Some("DENY"),
        "Missing X-Frame-Options header"
    );

    assert!(
        headers.get("referrer-policy").is_some(),
        "Missing Referrer-Policy header"
    );
}
