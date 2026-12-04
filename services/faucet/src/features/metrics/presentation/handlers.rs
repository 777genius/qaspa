//! Metrics HTTP handler
//!
//! Exposes Prometheus metrics endpoint.

use std::sync::Arc;

use axum::{
    extract::State,
    http::{header, StatusCode},
    response::IntoResponse,
};

use crate::api::AppState;

/// GET /metrics
///
/// Returns Prometheus-format metrics.
/// Metrics include:
/// - faucet_claims_total (counter)
/// - faucet_claims_amount_sompi_total (counter)
/// - faucet_errors_total (counter)
/// - faucet_rate_limit_hits_total (counter)
/// - faucet_captcha_verifications_total (counter)
/// - faucet_balance_sompi (gauge)
/// - faucet_info (gauge)
/// - faucet_request_duration_seconds (histogram)
/// - faucet_claim_duration_seconds (histogram)
/// - faucet_kaspa_rpc_duration_seconds (histogram)
pub async fn metrics_handler(
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    let metrics = state.metrics.render();
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/plain; version=0.0.4; charset=utf-8")],
        metrics,
    )
}

/// Simple metrics handler without state (for routes without AppState)
pub async fn simple_metrics_handler() -> impl IntoResponse {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "text/plain; version=0.0.4; charset=utf-8")],
        "# Metrics not available\nfaucet_up 1\n".to_string(),
    )
}
