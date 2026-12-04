//! Key management HTTP handlers

use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde_json::json;

use super::dto::{
    AddKeyResponse, AddSecondaryKeyRequest, KeyStatusResponse, NetworkKeyStatus,
    RotationHistoryItem, RotationResponse,
};
use crate::features::keys::application::KeyManager;

/// Maximum allowed network name length.
const MAX_NETWORK_NAME_LEN: usize = 50;

/// Validate network parameter to prevent DoS and injection attacks.
fn validate_network(network: &str) -> Result<(), (StatusCode, Json<serde_json::Value>)> {
    if network.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({
                "success": false,
                "error": {
                    "code": "INVALID_NETWORK",
                    "message": "Network name cannot be empty"
                }
            })),
        ));
    }

    if network.len() > MAX_NETWORK_NAME_LEN {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({
                "success": false,
                "error": {
                    "code": "INVALID_NETWORK",
                    "message": format!("Network name too long (max {} chars)", MAX_NETWORK_NAME_LEN)
                }
            })),
        ));
    }

    // Only allow alphanumeric, dash, and underscore
    if !network.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({
                "success": false,
                "error": {
                    "code": "INVALID_NETWORK",
                    "message": "Network name contains invalid characters"
                }
            })),
        ));
    }

    Ok(())
}

/// State for key management endpoints.
pub struct KeysState {
    pub key_manager: Arc<dyn KeyManager>,
}

/// GET /admin/keys/status
///
/// Get the status of all managed keys.
pub async fn get_key_status(
    State(state): State<Arc<KeysState>>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let status = state.key_manager.get_status().await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({
                "success": false,
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": e.to_string()
                }
            })),
        )
    })?;

    let networks: Vec<NetworkKeyStatus> = status
        .into_iter()
        .map(|(network, info)| NetworkKeyStatus {
            network,
            primary_key_id: info.primary_key_id.to_string(),
            primary_address: info.primary_address,
            secondary_key_id: info.secondary_key_id.map(|k| k.to_string()),
            secondary_address: info.secondary_address,
            rotation_ready: info.rotation_ready,
            last_rotation: info.last_rotation.map(|dt| dt.to_rfc3339()),
        })
        .collect();

    Ok(Json(json!({
        "success": true,
        "data": KeyStatusResponse { networks }
    })))
}

/// POST /admin/keys/{network}/secondary
///
/// Add a secondary key for rotation preparation.
pub async fn add_secondary_key(
    Path(network): Path<String>,
    State(state): State<Arc<KeysState>>,
    Json(request): Json<AddSecondaryKeyRequest>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    // Validate network parameter first
    validate_network(&network)?;

    // private_key is already SecretString (zeroized during deserialization)
    let key_id = state
        .key_manager
        .add_secondary_key(&network, request.private_key, "admin")
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_REQUEST,
                Json(json!({
                    "success": false,
                    "error": {
                        "code": "KEY_ERROR",
                        "message": e.to_string()
                    }
                })),
            )
        })?;

    Ok(Json(json!({
        "success": true,
        "data": AddKeyResponse {
            key_id: key_id.to_string(),
            network,
            message: "Secondary key added. Ready for rotation.".to_string(),
        }
    })))
}

/// POST /admin/keys/{network}/rotate
///
/// Rotate the primary key (promote secondary to primary).
pub async fn rotate_key(
    Path(network): Path<String>,
    State(state): State<Arc<KeysState>>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    // Validate network parameter first
    validate_network(&network)?;

    // Check if rotation is ready
    let ready = state
        .key_manager
        .is_rotation_ready(&network)
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_REQUEST,
                Json(json!({
                    "success": false,
                    "error": {
                        "code": "KEY_ERROR",
                        "message": e.to_string()
                    }
                })),
            )
        })?;

    if !ready {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({
                "success": false,
                "error": {
                    "code": "ROTATION_NOT_READY",
                    "message": "Rotation not ready. Add secondary key first."
                }
            })),
        ));
    }

    // Perform rotation
    let event = state
        .key_manager
        .rotate_key(&network, "admin")
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({
                    "success": false,
                    "error": {
                        "code": "ROTATION_FAILED",
                        "message": e.to_string()
                    }
                })),
            )
        })?;

    Ok(Json(json!({
        "success": true,
        "data": RotationResponse {
            old_key_id: event.old_key_id.map(|k| k.to_string()),
            new_key_id: event.new_key_id.to_string(),
            network,
            timestamp: event.timestamp.to_rfc3339(),
        }
    })))
}

/// GET /admin/keys/{network}/history
///
/// Get rotation history for a network.
pub async fn get_rotation_history(
    Path(network): Path<String>,
    State(state): State<Arc<KeysState>>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    // Validate network parameter first
    validate_network(&network)?;

    let history = state
        .key_manager
        .get_rotation_history(&network, 50)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({
                    "success": false,
                    "error": {
                        "code": "INTERNAL_ERROR",
                        "message": e.to_string()
                    }
                })),
            )
        })?;

    let items: Vec<RotationHistoryItem> = history
        .into_iter()
        .map(|e| RotationHistoryItem {
            event_type: format!("{:?}", e.event_type),
            old_key_id: e.old_key_id.map(|k| k.to_string()),
            new_key_id: e.new_key_id.to_string(),
            timestamp: e.timestamp.to_rfc3339(),
            initiated_by: e.initiated_by,
            success: e.success,
            error: e.error_message,
        })
        .collect();

    Ok(Json(json!({
        "success": true,
        "data": items
    })))
}
