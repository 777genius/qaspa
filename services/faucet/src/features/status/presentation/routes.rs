//! Status routes
//!
//! Defines routes for status-related endpoints.

use std::sync::Arc;

use axum::{routing::get, Router};

use crate::api::AppState;

use super::handlers::get_status;

/// Build status routes
///
/// Routes:
/// - GET / - Get faucet status
pub fn status_routes() -> Router<Arc<AppState>> {
    Router::new().route("/", get(get_status))
}
