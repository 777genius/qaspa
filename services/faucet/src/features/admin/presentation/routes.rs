//! Admin API routes
//!
//! Route definitions for admin endpoints with authentication middleware.

use std::sync::Arc;

use axum::{
    middleware,
    routing::{delete, get, post},
    Router,
};
use secrecy::SecretString;

use super::handlers::{
    add_to_whitelist, clear_cache, get_claim_stats, get_rate_limit_status, get_stats,
    list_whitelist, remove_from_whitelist, reset_address_rate_limit, reset_ip_rate_limit,
    AdminState,
};
use super::middleware::admin_auth;

/// Build admin API routes with authentication.
///
/// All routes require Bearer token authentication.
///
/// # Routes
///
/// ## Rate Limits
/// - `POST /{network}/rate-limits/ip/{ip}/reset` - Reset IP rate limit
/// - `POST /{network}/rate-limits/address/{address}/reset` - Reset address rate limit
/// - `GET /rate-limits/{key}` - Get rate limit status
///
/// ## Whitelist
/// - `POST /whitelist` - Add to whitelist
/// - `GET /whitelist` - List whitelist entries
/// - `DELETE /whitelist/{key}` - Remove from whitelist
///
/// ## Statistics
/// - `GET /stats` - Get faucet statistics
/// - `GET /stats/claims` - Get claim statistics for period
///
/// ## Cache
/// - `POST /cache/clear` - Clear cache
pub fn admin_routes(admin_state: Arc<AdminState>, admin_token: SecretString) -> Router {
    Router::new()
        // Rate limits
        .route(
            "/{network}/rate-limits/ip/{ip}/reset",
            post(reset_ip_rate_limit),
        )
        .route(
            "/{network}/rate-limits/address/{address}/reset",
            post(reset_address_rate_limit),
        )
        .route("/rate-limits/{key}", get(get_rate_limit_status))
        // Whitelist
        .route("/whitelist", post(add_to_whitelist))
        .route("/whitelist", get(list_whitelist))
        .route("/whitelist/{key}", delete(remove_from_whitelist))
        // Stats
        .route("/stats", get(get_stats))
        .route("/stats/claims", get(get_claim_stats))
        // Cache
        .route("/cache/clear", post(clear_cache))
        // Apply state
        .with_state(admin_state)
        // Apply auth middleware to all routes
        .layer(middleware::from_fn(move |req, next| {
            let token = admin_token.clone();
            admin_auth(token, req, next)
        }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::admin::application::AdminService;
    use async_trait::async_trait;
    use std::net::IpAddr;

    // Mock admin service for testing
    struct MockAdminService;

    #[async_trait]
    impl AdminService for MockAdminService {
        async fn reset_rate_limit_ip(
            &self,
            _ip: IpAddr,
            _network: &str,
        ) -> Result<(), crate::features::admin::application::AdminError> {
            Ok(())
        }

        async fn reset_rate_limit_address(
            &self,
            _address: &str,
            _network: &str,
        ) -> Result<(), crate::features::admin::application::AdminError> {
            Ok(())
        }

        async fn get_rate_limit_status(
            &self,
            _key: &str,
        ) -> Result<
            crate::features::admin::application::RateLimitStatus,
            crate::features::admin::application::AdminError,
        > {
            Ok(crate::features::admin::application::RateLimitStatus {
                key: "test".to_string(),
                current_count: 0,
                limit: 10,
                ttl_seconds: 3600,
                is_whitelisted: false,
            })
        }

        async fn add_to_whitelist(
            &self,
            _entry: crate::features::admin::domain::WhitelistEntry,
        ) -> Result<(), crate::features::admin::application::AdminError> {
            Ok(())
        }

        async fn remove_from_whitelist(
            &self,
            _key: &str,
        ) -> Result<(), crate::features::admin::application::AdminError> {
            Ok(())
        }

        async fn get_whitelist(
            &self,
        ) -> Result<
            Vec<crate::features::admin::domain::WhitelistEntry>,
            crate::features::admin::application::AdminError,
        > {
            Ok(vec![])
        }

        async fn is_whitelisted(
            &self,
            _value: &str,
        ) -> Result<bool, crate::features::admin::application::AdminError> {
            Ok(false)
        }

        async fn get_stats(
            &self,
        ) -> Result<
            crate::features::admin::application::FaucetStats,
            crate::features::admin::application::AdminError,
        > {
            Ok(crate::features::admin::application::FaucetStats {
                total_claims: 0,
                total_amount_sompi: 0,
                unique_addresses: 0,
                claims_last_24h: 0,
                amount_last_24h_sompi: 0,
                pending_claims: 0,
                failed_claims: 0,
            })
        }

        async fn get_claim_stats(
            &self,
            period: crate::features::admin::application::StatsPeriod,
        ) -> Result<
            crate::features::admin::application::ClaimStats,
            crate::features::admin::application::AdminError,
        > {
            Ok(crate::features::admin::application::ClaimStats {
                period,
                claims_count: 0,
                total_amount_sompi: 0,
                unique_addresses: 0,
                avg_amount_sompi: 0,
                success_rate: 0.0,
            })
        }

        async fn clear_cache(
            &self,
            _cache_type: crate::features::admin::domain::CacheType,
        ) -> Result<(), crate::features::admin::application::AdminError> {
            Ok(())
        }

        async fn log_action(
            &self,
            _action: crate::features::admin::domain::AdminAction,
            _admin_id: &str,
        ) -> Result<(), crate::features::admin::application::AdminError> {
            Ok(())
        }
    }

    #[test]
    fn test_admin_routes_creation() {
        let admin_state = Arc::new(AdminState {
            admin_service: Arc::new(MockAdminService),
        });
        let admin_token = SecretString::from("test_token".to_string());

        let _router = admin_routes(admin_state, admin_token);
        // Router should be created without panicking
    }
}
