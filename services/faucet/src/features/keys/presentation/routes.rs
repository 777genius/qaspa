//! Key management routes

use std::sync::Arc;

use axum::{
    middleware,
    routing::{get, post},
    Router,
};
use secrecy::SecretString;

use super::handlers::{self, KeysState};
use crate::features::admin::presentation::middleware::admin_auth;

/// Create router for key management endpoints.
///
/// All routes require admin authentication.
pub fn keys_routes(keys_state: Arc<KeysState>, admin_token: SecretString) -> Router {
    Router::new()
        .route("/status", get(handlers::get_key_status))
        .route("/{network}/secondary", post(handlers::add_secondary_key))
        .route("/{network}/rotate", post(handlers::rotate_key))
        .route("/{network}/history", get(handlers::get_rotation_history))
        .layer(middleware::from_fn(move |req, next| {
            let token = admin_token.clone();
            async move { admin_auth(token, req, next).await }
        }))
        .with_state(keys_state)
}
