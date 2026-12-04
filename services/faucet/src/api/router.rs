//! Main API router
//!
//! Composes all feature routes into the main application router.

use std::num::NonZeroU32;
use std::sync::Arc;
use std::time::Duration;

use axum::{
    extract::DefaultBodyLimit,
    http::{header, HeaderName, HeaderValue, Method},
    routing::get,
    Router,
};
use secrecy::SecretString;
use tower::ServiceBuilder;
use tower_governor::{
    governor::GovernorConfigBuilder,
    key_extractor::SmartIpKeyExtractor,
    GovernorLayer,
};
use tower_http::{
    cors::{AllowOrigin, Any, CorsLayer},
    request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer},
    set_header::SetResponseHeaderLayer,
    trace::TraceLayer,
};
use tracing::warn;

use super::state::AppState;
use crate::features::admin::{admin_routes, AdminState};
use crate::features::claim::presentation::claim_routes;
use crate::features::keys::{keys_routes, KeysState};
use crate::features::health::presentation::{
    detailed_health_check, health_check, readiness_check, simple_health_check,
};
use crate::features::metrics::presentation::metrics_handler;
use crate::features::status::presentation::status_routes;

/// Global rate limit configuration
pub struct GlobalRateLimitConfig {
    /// Requests per second allowed
    pub requests_per_second: u64,
    /// Burst size (allows brief spikes above RPS)
    pub burst_size: u32,
}

impl Default for GlobalRateLimitConfig {
    fn default() -> Self {
        Self {
            requests_per_second: 2,
            burst_size: 5,
        }
    }
}

/// Build the main router with all routes and middleware
pub fn build_router(
    app_state: Arc<AppState>,
    cors_origins: &[String],
    admin_state: Option<Arc<AdminState>>,
    admin_token: Option<SecretString>,
    keys_state: Option<Arc<KeysState>>,
    global_rate_limit: GlobalRateLimitConfig,
) -> Router {
    // CORS configuration
    let cors = build_cors_layer(cors_origins);

    // Request ID layer for tracing
    let request_id = ServiceBuilder::new()
        .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid))
        .layer(PropagateRequestIdLayer::x_request_id());

    // Build API v1 routes
    let api_v1 = Router::new()
        .nest("/{network}/claim", claim_routes())
        .nest("/{network}/status", status_routes())
        .with_state(app_state.clone());

    // Security headers
    let security_headers = ServiceBuilder::new()
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::REFERRER_POLICY,
            HeaderValue::from_static("strict-origin-when-cross-origin"),
        ))
        // Additional security headers for defense-in-depth
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("x-xss-protection"),
            HeaderValue::from_static("1; mode=block"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("content-security-policy"),
            HeaderValue::from_static("default-src 'none'; frame-ancestors 'none'"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("strict-transport-security"),
            HeaderValue::from_static("max-age=31536000; includeSubDomains"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("permissions-policy"),
            HeaderValue::from_static("geolocation=(), camera=(), microphone=()"),
        ));

    // Health routes need AppState for dependency checking
    let health_routes = Router::new()
        .route("/health", get(health_check))
        .route("/ready", get(readiness_check))
        .route("/health/detailed", get(detailed_health_check))
        .with_state(app_state.clone());

    // Metrics route needs AppState for rendering
    let metrics_routes = Router::new()
        .route("/metrics", get(metrics_handler))
        .with_state(app_state.clone());

    // Build main router base
    let mut router = Router::new()
        // Health endpoints (no auth, no middleware)
        .merge(health_routes)
        // Metrics endpoint
        .merge(metrics_routes)
        // API routes
        .nest("/api/v1", api_v1);

    // Conditionally add admin routes if configured
    if let (Some(admin_state), Some(ref token)) = (&admin_state, &admin_token) {
        let admin = admin_routes(admin_state.clone(), token.clone());
        router = router.nest("/admin", admin);
        tracing::info!("Admin API enabled at /admin");
    }

    // Conditionally add keys routes if configured
    if let (Some(keys_state), Some(token)) = (keys_state, admin_token) {
        let keys = keys_routes(keys_state, token);
        router = router.nest("/admin/keys", keys);
        tracing::info!("Keys API enabled at /admin/keys");
    }

    // Global rate limiting using GCRA algorithm (tower_governor)
    // This limits total requests per second across all endpoints
    let governor_conf = GovernorConfigBuilder::default()
        .per_second(global_rate_limit.requests_per_second)
        .burst_size(global_rate_limit.burst_size)
        .key_extractor(SmartIpKeyExtractor)
        .finish()
        .expect("Failed to build governor config");

    tracing::info!(
        "Global rate limit: {} RPS with burst of {}",
        global_rate_limit.requests_per_second,
        global_rate_limit.burst_size
    );

    let governor_layer = GovernorLayer::new(Arc::new(governor_conf));

    // Apply global middleware
    router
        .layer(governor_layer)
        .layer(security_headers)
        .layer(cors)
        .layer(request_id)
        .layer(TraceLayer::new_for_http())
        // SECURITY: Limit request body size to prevent memory exhaustion DoS
        // Default is 2GB which is dangerous. 64KB is plenty for faucet requests.
        .layer(DefaultBodyLimit::max(64 * 1024))
}

/// Check if running in production environment.
fn is_production() -> bool {
    let env_result = std::env::var("FAUCET_ENV")
        .or_else(|_| std::env::var("RUST_ENV"));

    match env_result {
        Ok(v) => v.to_lowercase() == "production" || v.to_lowercase() == "prod",
        Err(_) => {
            // SECURITY: Log warning when environment is not explicitly set
            // This helps detect misconfigured deployments
            tracing::warn!(
                "Neither FAUCET_ENV nor RUST_ENV is set. Defaulting to non-production mode. \
                 Set FAUCET_ENV=production for production deployments."
            );
            false
        }
    }
}

/// Build CORS layer with configurable origins.
///
/// # Panics
///
/// Panics in production if CORS origins are not explicitly configured.
fn build_cors_layer(origins: &[String]) -> CorsLayer {
    let allow_origin = if origins.is_empty() {
        if is_production() {
            panic!(
                "CORS: Cannot allow any origin in production! \
                 Configure cors_origins in config or set FAUCET__SERVER__CORS_ORIGINS"
            );
        }
        warn!("CORS: Allowing any origin (DEVELOPMENT ONLY - not safe for production!)");
        AllowOrigin::any()
    } else {
        let parsed: Vec<HeaderValue> = origins
            .iter()
            .filter_map(|o| {
                o.parse().map_err(|e| {
                    warn!("CORS: Failed to parse origin '{}': {}", o, e);
                    e
                }).ok()
            })
            .collect();

        if parsed.is_empty() {
            if is_production() {
                panic!(
                    "CORS: No valid origins after parsing in production! \
                     Check cors_origins configuration format."
                );
            }
            warn!("CORS: No valid origins parsed, allowing any (DEVELOPMENT ONLY)");
            AllowOrigin::any()
        } else {
            AllowOrigin::list(parsed)
        }
    };

    CorsLayer::new()
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION, header::ACCEPT])
        .allow_origin(allow_origin)
        .max_age(Duration::from_secs(3600))
}

/// Build minimal router for development/testing
pub fn build_dev_router() -> Router {
    use crate::features::health::presentation::simple_readiness_check;
    Router::new()
        .route("/health", get(simple_health_check))
        .route("/ready", get(simple_readiness_check))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_dev_router() {
        let _router = build_dev_router();
        // Router should be created without panicking
    }

    #[test]
    fn test_build_cors_layer_empty() {
        let _cors = build_cors_layer(&[]);
    }

    #[test]
    fn test_build_cors_layer_with_origins() {
        let origins = vec!["https://example.com".to_string()];
        let _cors = build_cors_layer(&origins);
    }
}
