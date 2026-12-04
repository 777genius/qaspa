//! Claim Funds Command
//!
//! CQRS command for processing faucet claims.

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use shaku::{Component, Interface};

use crate::features::claim::application::services::{
    ClaimRequest, ClaimResponse, ClaimServiceError, ClaimServicePort,
};
use crate::shared::application::cqrs::{Command, CommandHandler};
use crate::shared::domain::value_objects::{Amount, WalletAddress};

/// Command to claim funds from the faucet.
#[derive(Debug, Clone)]
pub struct ClaimFundsCommand {
    /// Recipient wallet address.
    pub address: WalletAddress,
    /// Network identifier.
    pub network: String,
    /// CAPTCHA token from client.
    pub captcha_token: String,
    /// Client IP address.
    pub ip_address: IpAddr,
    /// Payout amount (from network config).
    pub payout_amount: Amount,
    /// Optional idempotency key to prevent duplicate claims.
    pub idempotency_key: Option<String>,
}

impl ClaimFundsCommand {
    /// Create a new claim funds command.
    pub fn new(
        address: WalletAddress,
        network: String,
        captcha_token: String,
        ip_address: IpAddr,
        payout_amount: Amount,
        idempotency_key: Option<String>,
    ) -> Self {
        Self {
            address,
            network,
            captcha_token,
            ip_address,
            payout_amount,
            idempotency_key,
        }
    }
}

impl Command for ClaimFundsCommand {
    type Output = ClaimResponse;
    type Error = ClaimServiceError;
}

/// Handler port for ClaimFundsCommand.
pub trait ClaimFundsHandlerPort:
    Interface + CommandHandler<ClaimFundsCommand, Output = ClaimResponse, Error = ClaimServiceError> + Send + Sync
{
}

/// Handler for ClaimFundsCommand.
#[derive(Component)]
#[shaku(interface = ClaimFundsHandlerPort)]
pub struct ClaimFundsHandler {
    #[shaku(inject)]
    claim_service: Arc<dyn ClaimServicePort>,
}

#[async_trait]
impl CommandHandler<ClaimFundsCommand> for ClaimFundsHandler {
    type Output = ClaimResponse;
    type Error = ClaimServiceError;

    async fn handle(&self, command: ClaimFundsCommand) -> Result<Self::Output, Self::Error> {
        let request = ClaimRequest {
            address: command.address,
            network: command.network,
            captcha_token: command.captcha_token,
            ip_address: command.ip_address,
            payout_amount: command.payout_amount,
            idempotency_key: command.idempotency_key,
        };

        self.claim_service.process_claim(request).await
    }
}

impl ClaimFundsHandlerPort for ClaimFundsHandler {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_claim_funds_command_creation() {
        let cmd = ClaimFundsCommand::new(
            WalletAddress::new_unchecked("kaspa:test".to_string()),
            "testnet".to_string(),
            "captcha-token".to_string(),
            "127.0.0.1".parse().unwrap(),
            Amount::from_sompi(1_000_000_000),
            Some("idemp-key-123".to_string()),
        );

        assert_eq!(cmd.address.as_str(), "kaspa:test");
        assert_eq!(cmd.network, "testnet");
        assert_eq!(cmd.payout_amount.as_sompi(), 1_000_000_000);
        assert_eq!(cmd.idempotency_key, Some("idemp-key-123".to_string()));
    }
}
