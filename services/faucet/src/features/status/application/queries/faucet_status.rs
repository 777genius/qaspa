//! Faucet Status Query
//!
//! CQRS query for getting faucet status.

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use shaku::{Component, Interface};
use tokio::time::timeout;
use tracing::{debug, warn};

use crate::features::claim::application::services::TransactionServicePort;
use crate::shared::application::cqrs::{Query, QueryHandler};

/// Query to get faucet status.
#[derive(Debug, Clone)]
pub struct GetFaucetStatusQuery {
    /// Network identifier.
    pub network: String,
}

impl GetFaucetStatusQuery {
    pub fn new(network: String) -> Self {
        Self { network }
    }
}

/// Response with faucet status.
#[derive(Debug, Clone)]
pub struct FaucetStatusResponse {
    /// Network identifier.
    pub network: String,
    /// Current faucet balance in sompi.
    pub balance: u64,
    /// Whether the faucet is enabled.
    pub enabled: bool,
    /// Payout amount per claim in sompi.
    pub payout_amount: u64,
    /// Claims processed today.
    pub claims_today: u32,
    /// Whether the Kaspa node is healthy.
    pub node_healthy: bool,
}

impl FaucetStatusResponse {
    /// Check if the faucet can process claims.
    pub fn is_operational(&self) -> bool {
        self.enabled && self.node_healthy && self.balance >= self.payout_amount
    }
}

/// Timeout for status query operations.
const STATUS_QUERY_TIMEOUT: Duration = Duration::from_secs(10);

/// Error type for status query.
#[derive(Debug, Clone, thiserror::Error)]
pub enum StatusQueryError {
    #[error("Network not found: {0}")]
    NetworkNotFound(String),

    #[error("Failed to get status: {0}")]
    QueryFailed(String),

    #[error("Status query timed out")]
    Timeout,
}

impl Query for GetFaucetStatusQuery {
    type Output = FaucetStatusResponse;
    type Error = StatusQueryError;
}

/// Handler port for GetFaucetStatusQuery.
pub trait GetFaucetStatusHandlerPort:
    Interface + QueryHandler<GetFaucetStatusQuery, Output = FaucetStatusResponse, Error = StatusQueryError> + Send + Sync
{
}

/// Handler for GetFaucetStatusQuery.
#[derive(Component)]
#[shaku(interface = GetFaucetStatusHandlerPort)]
pub struct GetFaucetStatusHandler {
    #[shaku(inject)]
    transaction_service: Arc<dyn TransactionServicePort>,

    /// Payout amount (would come from config in real impl).
    #[shaku(default = 1_000_000_000)]
    payout_amount: u64,
}

#[async_trait]
impl QueryHandler<GetFaucetStatusQuery> for GetFaucetStatusHandler {
    type Output = FaucetStatusResponse;
    type Error = StatusQueryError;

    async fn handle(&self, query: GetFaucetStatusQuery) -> Result<Self::Output, Self::Error> {
        debug!("Getting faucet status for network: {}", query.network);

        // Wrap entire query in timeout to prevent hanging
        let result = timeout(STATUS_QUERY_TIMEOUT, async {
            // Get faucet balance for the specified network
            let balance = self
                .transaction_service
                .get_faucet_balance(&query.network)
                .await
                .map_err(|e| StatusQueryError::QueryFailed(e.to_string()))?;

            // Check node health
            let node_healthy = self.transaction_service.is_healthy().await;

            Ok(FaucetStatusResponse {
                network: query.network,
                balance,
                enabled: true, // Would come from config
                payout_amount: self.payout_amount,
                claims_today: 0, // Would query from claim repository
                node_healthy,
            })
        })
        .await;

        match result {
            Ok(inner) => inner,
            Err(_) => {
                warn!("Status query timed out after {:?}", STATUS_QUERY_TIMEOUT);
                Err(StatusQueryError::Timeout)
            }
        }
    }
}

impl GetFaucetStatusHandlerPort for GetFaucetStatusHandler {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_faucet_status_operational() {
        let status = FaucetStatusResponse {
            network: "testnet".to_string(),
            balance: 10_000_000_000,
            enabled: true,
            payout_amount: 1_000_000_000,
            claims_today: 0,
            node_healthy: true,
        };

        assert!(status.is_operational());
    }

    #[test]
    fn test_faucet_status_not_operational_disabled() {
        let status = FaucetStatusResponse {
            network: "testnet".to_string(),
            balance: 10_000_000_000,
            enabled: false,
            payout_amount: 1_000_000_000,
            claims_today: 0,
            node_healthy: true,
        };

        assert!(!status.is_operational());
    }

    #[test]
    fn test_faucet_status_not_operational_low_balance() {
        let status = FaucetStatusResponse {
            network: "testnet".to_string(),
            balance: 100,
            enabled: true,
            payout_amount: 1_000_000_000,
            claims_today: 0,
            node_healthy: true,
        };

        assert!(!status.is_operational());
    }

    #[test]
    fn test_faucet_status_not_operational_node_down() {
        let status = FaucetStatusResponse {
            network: "testnet".to_string(),
            balance: 10_000_000_000,
            enabled: true,
            payout_amount: 1_000_000_000,
            claims_today: 0,
            node_healthy: false,
        };

        assert!(!status.is_operational());
    }
}
