//! Status DTOs
//!
//! Response types for status HTTP endpoints.

use serde::Serialize;

use crate::features::status::application::queries::FaucetStatusResponse as QueryResponse;

/// Faucet status response
#[derive(Debug, Clone, Serialize)]
pub struct StatusResponse {
    /// Network identifier
    pub network: String,
    /// Whether the faucet is enabled
    pub enabled: bool,
    /// Current faucet balance in sompi
    pub balance: u64,
    /// Formatted balance (e.g., "1000.00 KAS")
    pub balance_formatted: String,
    /// Payout amount per claim in sompi
    pub payout_amount: u64,
    /// Formatted payout amount
    pub payout_amount_formatted: String,
    /// Whether the Kaspa node is synced
    pub is_synced: bool,
    /// Whether the faucet can process claims
    pub is_operational: bool,
}

impl StatusResponse {
    /// Create from query response
    pub fn from_query(response: QueryResponse) -> Self {
        let balance_kas = response.balance as f64 / 100_000_000.0;
        let payout_kas = response.payout_amount as f64 / 100_000_000.0;
        let is_operational = response.is_operational();

        Self {
            network: response.network,
            enabled: response.enabled,
            balance: response.balance,
            balance_formatted: format!("{:.8} KAS", balance_kas),
            payout_amount: response.payout_amount,
            payout_amount_formatted: format!("{:.8} KAS", payout_kas),
            is_synced: response.node_healthy,
            is_operational,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_status_response_formatting() {
        let query_response = QueryResponse {
            network: "testnet".to_string(),
            balance: 1_000_000_000,
            enabled: true,
            payout_amount: 100_000_000,
            claims_today: 5,
            node_healthy: true,
        };

        let response = StatusResponse::from_query(query_response);

        assert_eq!(response.network, "testnet");
        assert!(response.enabled);
        assert_eq!(response.balance, 1_000_000_000);
        assert!(response.balance_formatted.contains("10.00000000"));
        assert!(response.payout_amount_formatted.contains("1.00000000"));
        assert!(response.is_synced);
        assert!(response.is_operational);
    }
}
