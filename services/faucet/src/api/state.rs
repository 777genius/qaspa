//! Unified application state
//!
//! Single source of truth for app state - used by all handlers.

use std::sync::Arc;

use crate::features::claim::application::services::ClaimServicePort;
use crate::features::health::application::HealthChecker;
use crate::features::metrics::application::MetricsCollector;
use crate::features::rate_limit::application::ports::RateLimiter;
use crate::features::status::application::queries::GetFaucetStatusHandlerPort;
use crate::shared::domain::value_objects::Amount;

/// Unified application state containing all services
///
/// This struct is shared across all feature handlers.
/// Handlers access their dependencies through this state.
pub struct AppState {
    /// Claim service for processing claims
    pub claim_service: Arc<dyn ClaimServicePort>,
    /// Status query handler
    pub status_handler: Arc<dyn GetFaucetStatusHandlerPort>,
    /// Rate limiter for API endpoints
    pub rate_limiter: Arc<dyn RateLimiter>,
    /// Health checker for dependency health checks
    pub health_checker: Arc<dyn HealthChecker>,
    /// Metrics collector for Prometheus metrics
    pub metrics: Arc<dyn MetricsCollector>,
    /// Default payout amount per network (in sompi)
    default_payout_amounts: std::collections::HashMap<String, u64>,
}

impl AppState {
    /// Create a new AppState with services
    pub fn new(
        claim_service: Arc<dyn ClaimServicePort>,
        status_handler: Arc<dyn GetFaucetStatusHandlerPort>,
        rate_limiter: Arc<dyn RateLimiter>,
        health_checker: Arc<dyn HealthChecker>,
        metrics: Arc<dyn MetricsCollector>,
    ) -> Self {
        // Default payout amounts per network
        let mut default_payout_amounts = std::collections::HashMap::new();
        default_payout_amounts.insert("mainnet".to_string(), 100_000_000); // 1 KAS
        default_payout_amounts.insert("testnet".to_string(), 1_000_000_000); // 10 KAS
        default_payout_amounts.insert("testnet-10".to_string(), 1_000_000_000);
        default_payout_amounts.insert("testnet-11".to_string(), 1_000_000_000);
        default_payout_amounts.insert("devnet".to_string(), 10_000_000_000); // 100 KAS
        default_payout_amounts.insert("simnet".to_string(), 100_000_000_000); // 1000 KAS

        Self {
            claim_service,
            status_handler,
            rate_limiter,
            health_checker,
            metrics,
            default_payout_amounts,
        }
    }

    /// Get payout amount for network
    pub fn get_payout_amount(&self, network: &str) -> Amount {
        let sompi = self
            .default_payout_amounts
            .get(network)
            .copied()
            .unwrap_or(1_000_000_000); // Default 10 KAS
        Amount::from_sompi(sompi)
    }
}
