//! Admin API handlers
//!
//! HTTP handlers for admin endpoints.

use std::net::IpAddr;
use std::sync::Arc;

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{Duration, Utc};

use super::dto::{
    AddWhitelistRequest, ClaimStatsQuery, ClaimStatsResponse, ClearCacheRequest,
    FaucetStatsResponse, RateLimitStatusResponse, WhitelistEntryResponse,
};
use crate::features::admin::application::{AdminError, AdminService};
use crate::features::admin::domain::{AdminAction, CacheType, TargetType, WhitelistEntry};
use crate::shared::domain::value_objects::WalletAddress;
use crate::shared::infrastructure::http::{ApiError, ApiResponse};

/// Maximum expiration time for whitelist entries (365 days).
const MAX_EXPIRATION_HOURS: u32 = 24 * 365;

/// Admin state containing the admin service
pub struct AdminState {
    pub admin_service: Arc<dyn AdminService>,
}

// ============ Rate Limit Handlers ============

/// POST /admin/{network}/rate-limits/ip/{ip}/reset
///
/// Reset rate limit for an IP address.
pub async fn reset_ip_rate_limit(
    Path((network, ip)): Path<(String, String)>,
    State(state): State<Arc<AdminState>>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    let ip_addr: IpAddr = ip
        .parse()
        .map_err(|_| ApiError::bad_request(format!("Invalid IP address: {}", ip)))?;

    state
        .admin_service
        .reset_rate_limit_ip(ip_addr, &network)
        .await
        .map_err(admin_error_to_api)?;

    // Log the action
    let action = AdminAction::RateLimitReset {
        target: ip.clone(),
        target_type: TargetType::Ip,
    };
    let _ = state.admin_service.log_action(action, "admin").await;

    Ok(ApiResponse::ok(()))
}

/// POST /admin/{network}/rate-limits/address/{address}/reset
///
/// Reset rate limit for a wallet address.
pub async fn reset_address_rate_limit(
    Path((network, address)): Path<(String, String)>,
    State(state): State<Arc<AdminState>>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    state
        .admin_service
        .reset_rate_limit_address(&address, &network)
        .await
        .map_err(admin_error_to_api)?;

    // Log the action
    let action = AdminAction::RateLimitReset {
        target: address.clone(),
        target_type: TargetType::Address,
    };
    let _ = state.admin_service.log_action(action, "admin").await;

    Ok(ApiResponse::ok(()))
}

/// GET /admin/rate-limits/{key}
///
/// Get rate limit status for a key.
pub async fn get_rate_limit_status(
    Path(key): Path<String>,
    State(state): State<Arc<AdminState>>,
) -> Result<Json<ApiResponse<RateLimitStatusResponse>>, (StatusCode, Json<ApiError>)> {
    let status = state
        .admin_service
        .get_rate_limit_status(&key)
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(RateLimitStatusResponse::from(status)))
}

// ============ Whitelist Handlers ============

/// POST /admin/whitelist
///
/// Add an entry to the whitelist.
pub async fn add_to_whitelist(
    State(state): State<Arc<AdminState>>,
    Json(request): Json<AddWhitelistRequest>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    let entry = match request.entry_type.as_str() {
        "ip" => {
            // Validate IP address
            let _: IpAddr = request
                .value
                .parse()
                .map_err(|_| ApiError::bad_request("Invalid IP address"))?;
            WhitelistEntry::new_ip(request.value.clone(), "admin".to_string(), request.reason)
        }
        "address" => {
            // Validate Kaspa address format
            WalletAddress::new(&request.value).map_err(|e| {
                ApiError::bad_request(format!("Invalid Kaspa address: {}", e))
            })?;
            WhitelistEntry::new_address(
                request.value.clone(),
                "admin".to_string(),
                request.reason,
            )
        }
        _ => {
            return Err(ApiError::bad_request(
                "Invalid type. Use 'ip' or 'address'",
            ))
        }
    };

    // Apply expiration if specified (with max limit to prevent abuse)
    let entry = if let Some(hours) = request.expires_in_hours {
        if hours > MAX_EXPIRATION_HOURS {
            return Err(ApiError::bad_request(format!(
                "Expiration time too long. Maximum is {} hours ({} days)",
                MAX_EXPIRATION_HOURS,
                MAX_EXPIRATION_HOURS / 24
            )));
        }
        entry.with_expiration(Utc::now() + Duration::hours(hours as i64))
    } else {
        entry
    };

    state
        .admin_service
        .add_to_whitelist(entry)
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(()))
}

/// DELETE /admin/whitelist/{key}
///
/// Remove an entry from the whitelist.
pub async fn remove_from_whitelist(
    Path(key): Path<String>,
    State(state): State<Arc<AdminState>>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    state
        .admin_service
        .remove_from_whitelist(&key)
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(()))
}

/// GET /admin/whitelist
///
/// List all whitelist entries.
pub async fn list_whitelist(
    State(state): State<Arc<AdminState>>,
) -> Result<Json<ApiResponse<Vec<WhitelistEntryResponse>>>, (StatusCode, Json<ApiError>)> {
    let entries = state
        .admin_service
        .get_whitelist()
        .await
        .map_err(admin_error_to_api)?;

    let responses: Vec<WhitelistEntryResponse> =
        entries.into_iter().map(WhitelistEntryResponse::from).collect();

    Ok(ApiResponse::ok(responses))
}

// ============ Stats Handlers ============

/// GET /admin/stats
///
/// Get overall faucet statistics.
pub async fn get_stats(
    State(state): State<Arc<AdminState>>,
) -> Result<Json<ApiResponse<FaucetStatsResponse>>, (StatusCode, Json<ApiError>)> {
    let stats = state
        .admin_service
        .get_stats()
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(FaucetStatsResponse::from(stats)))
}

/// GET /admin/stats/claims
///
/// Get claim statistics for a period.
pub async fn get_claim_stats(
    Query(query): Query<ClaimStatsQuery>,
    State(state): State<Arc<AdminState>>,
) -> Result<Json<ApiResponse<ClaimStatsResponse>>, (StatusCode, Json<ApiError>)> {
    let period = query.parse_period();

    let stats = state
        .admin_service
        .get_claim_stats(period)
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(ClaimStatsResponse::from(stats)))
}

// ============ Cache Handlers ============

/// POST /admin/cache/clear
///
/// Clear cache of specified type.
pub async fn clear_cache(
    State(state): State<Arc<AdminState>>,
    Json(request): Json<ClearCacheRequest>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    let cache_type = match request.cache_type.as_str() {
        "rate_limits" => CacheType::RateLimits,
        "utxo_locks" => CacheType::UtxoLocks,
        "all" => CacheType::All,
        _ => {
            return Err(ApiError::bad_request(
                "Invalid cache_type. Use 'rate_limits', 'utxo_locks', or 'all'",
            ))
        }
    };

    state
        .admin_service
        .clear_cache(cache_type.clone())
        .await
        .map_err(admin_error_to_api)?;

    // Log the action
    let action = AdminAction::CacheClear { cache_type };
    let _ = state.admin_service.log_action(action, "admin").await;

    Ok(ApiResponse::ok(()))
}

// ============ Helpers ============

/// Convert AdminError to API error response
fn admin_error_to_api(e: AdminError) -> (StatusCode, Json<ApiError>) {
    match e {
        AdminError::NotFound(msg) => ApiError::not_found(msg),
        AdminError::InvalidInput(msg) => ApiError::bad_request(msg),
        AdminError::Database(msg) => {
            tracing::error!("Admin database error: {}", msg);
            ApiError::internal_error()
        }
        AdminError::Redis(msg) => {
            tracing::error!("Admin Redis error: {}", msg);
            ApiError::internal_error()
        }
        AdminError::Internal(msg) => {
            tracing::error!("Admin internal error: {}", msg);
            ApiError::internal_error()
        }
    }
}
