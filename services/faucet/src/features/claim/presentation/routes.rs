//! Claim routes
//!
//! Defines routes for claim-related endpoints.

use std::sync::Arc;

use axum::{
    routing::{get, post},
    Router,
};

use crate::api::AppState;

use super::handlers::{claim_funds, get_claim_history};

/// Build claim routes
///
/// Routes:
/// - POST / - Request funds from faucet
/// - GET /{address}/history - Get claim history for address
pub fn claim_routes() -> Router<Arc<AppState>> {
    Router::new()
        .route("/", post(claim_funds))
        .route("/{address}/history", get(get_claim_history))
}
