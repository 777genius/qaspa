//! Abuse Protection Service Port
//!
//! Main interface for comprehensive abuse checking.

use std::net::IpAddr;
use std::time::Duration;

use async_trait::async_trait;
use shaku::Interface;

use crate::features::abuse_protection::domain::{AbuseCheckResult, CooldownInfo};
use crate::shared::domain::value_objects::WalletAddress;

/// Abuse protection service port - comprehensive abuse checking.
#[async_trait]
pub trait AbuseProtectionServicePort: Interface + Send + Sync {
    /// Perform comprehensive abuse check for a claim request.
    ///
    /// This checks:
    /// 1. Daily/weekly claim caps
    /// 2. Progressive cooldown
    /// 3. IP reputation (VPN/Proxy/Tor detection)
    async fn check_claim_allowed(
        &self,
        ip: IpAddr,
        address: &WalletAddress,
        network: &str,
    ) -> Result<AbuseCheckResult, AbuseProtectionError>;

    /// Get cooldown information for an address.
    async fn get_cooldown_info(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<CooldownInfo, AbuseProtectionError>;

    /// Record a successful claim (updates cooldown state).
    async fn record_claim(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<(), AbuseProtectionError>;

    /// Reset abuse state for an address (admin operation).
    async fn reset_address(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<(), AbuseProtectionError>;
}

/// Abuse protection configuration.
#[derive(Debug, Clone)]
pub struct AbuseProtectionConfig {
    /// Maximum claims per address per day
    pub daily_limit_per_address: u32,
    /// Maximum claims per IP per day
    pub daily_limit_per_ip: u32,
    /// Maximum claims per address per week
    pub weekly_limit_per_address: u32,
    /// Base cooldown duration after first claim
    pub base_cooldown: Duration,
    /// Maximum cooldown duration
    pub max_cooldown: Duration,
    /// Cooldown multiplier (exponential growth factor)
    pub cooldown_multiplier: f64,
    /// Maximum exponent for cooldown calculation
    pub cooldown_max_exponent: u32,
    /// Enable IP intelligence checks
    pub enable_ip_intelligence: bool,
}

impl Default for AbuseProtectionConfig {
    fn default() -> Self {
        Self {
            daily_limit_per_address: 5,
            daily_limit_per_ip: 10,
            weekly_limit_per_address: 15,
            base_cooldown: Duration::from_secs(3600), // 1 hour
            max_cooldown: Duration::from_secs(86400), // 24 hours
            cooldown_multiplier: 2.0,
            cooldown_max_exponent: 5,
            enable_ip_intelligence: true,
        }
    }
}

/// Abuse protection errors.
#[derive(Debug, thiserror::Error)]
pub enum AbuseProtectionError {
    /// Storage error
    #[error("Storage error: {0}")]
    StorageError(String),

    /// IP intelligence error
    #[error("IP intelligence error: {0}")]
    IpIntelligenceError(String),

    /// Configuration error
    #[error("Configuration error: {0}")]
    ConfigError(String),

    /// Internal error
    #[error("Internal error: {0}")]
    Internal(String),
}

impl AbuseProtectionError {
    pub fn storage_error(msg: impl Into<String>) -> Self {
        Self::StorageError(msg.into())
    }

    pub fn ip_intelligence_error(msg: impl Into<String>) -> Self {
        Self::IpIntelligenceError(msg.into())
    }
}
