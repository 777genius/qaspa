//! Status HTTP handlers
//!
//! Axum handlers for status-related endpoints.

use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use tracing::{debug, warn};

use crate::api::AppState;
use crate::features::status::application::queries::GetFaucetStatusQuery;
use crate::shared::infrastructure::http::{ApiError, ApiResponse};

use super::dto::StatusResponse;

/// GET /api/v1/{network}/status
///
/// Get faucet status for a specific network.
pub async fn get_status(
    Path(network): Path<String>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<StatusResponse>>, (StatusCode, Json<ApiError>)> {
    debug!("Status request: network={}", network);

    // Validate network against known Kaspa networks
    // NOTE: This is a pre-filter for obvious invalid networks.
    // The actual network availability is checked by status_handler which
    // validates against the configured networks in KaspaRegistry.
    // TODO: Consider injecting available networks from KaspaRegistry for dynamic validation
    let valid_network_prefixes = ["mainnet", "testnet", "devnet", "simnet"];
    let is_valid = valid_network_prefixes.iter().any(|prefix| network.starts_with(prefix));
    if !is_valid {
        return Err(ApiError::not_found(format!("Unknown network: {}", network)));
    }

    let query = GetFaucetStatusQuery::new(network);

    match state.status_handler.handle(query).await {
        Ok(result) => Ok(ApiResponse::ok(StatusResponse::from_query(result))),
        Err(e) => {
            warn!("Status query failed: {}", e);
            Err(ApiError::internal_error())
        }
    }
}
