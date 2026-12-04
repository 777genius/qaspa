//! Admin service port
//!
//! Defines the interface for admin operations.

use std::net::IpAddr;

use async_trait::async_trait;
use shaku::Interface;

use crate::features::admin::domain::{AdminAction, CacheType, WhitelistEntry};

/// Port: Admin service abstraction
///
/// Provides administrative operations for the faucet.
#[async_trait]
pub trait AdminService: Interface + Send + Sync {
    // Rate limit management
    /// Reset rate limit for an IP address.
    async fn reset_rate_limit_ip(&self, ip: IpAddr, network: &str) -> Result<(), AdminError>;
    /// Reset rate limit for a wallet address.
    async fn reset_rate_limit_address(&self, address: &str, network: &str) -> Result<(), AdminError>;
    /// Get rate limit status for a key.
    async fn get_rate_limit_status(&self, key: &str) -> Result<RateLimitStatus, AdminError>;

    // Whitelist management
    /// Add an entry to the whitelist.
    async fn add_to_whitelist(&self, entry: WhitelistEntry) -> Result<(), AdminError>;
    /// Remove an entry from the whitelist.
    async fn remove_from_whitelist(&self, key: &str) -> Result<(), AdminError>;
    /// Get all whitelist entries.
    async fn get_whitelist(&self) -> Result<Vec<WhitelistEntry>, AdminError>;
    /// Check if a value is whitelisted.
    async fn is_whitelisted(&self, value: &str) -> Result<bool, AdminError>;

    // Statistics
    /// Get overall faucet statistics.
    async fn get_stats(&self) -> Result<FaucetStats, AdminError>;
    /// Get claim statistics for a period.
    async fn get_claim_stats(&self, period: StatsPeriod) -> Result<ClaimStats, AdminError>;

    // Cache management
    /// Clear cache of specified type.
    async fn clear_cache(&self, cache_type: CacheType) -> Result<(), AdminError>;

    // Audit
    /// Log an admin action for audit purposes.
    async fn log_action(&self, action: AdminAction, admin_id: &str) -> Result<(), AdminError>;
}

/// Rate limit status information.
#[derive(Debug, Clone)]
pub struct RateLimitStatus {
    /// The rate limit key
    pub key: String,
    /// Current count of requests
    pub current_count: u32,
    /// Maximum allowed requests
    pub limit: u32,
    /// Time until reset in seconds
    pub ttl_seconds: u64,
    /// Whether the key is whitelisted
    pub is_whitelisted: bool,
}

/// Overall faucet statistics.
#[derive(Debug, Clone)]
pub struct FaucetStats {
    /// Total number of claims
    pub total_claims: u64,
    /// Total amount distributed in sompi
    pub total_amount_sompi: u64,
    /// Number of unique addresses
    pub unique_addresses: u64,
    /// Claims in the last 24 hours
    pub claims_last_24h: u64,
    /// Amount distributed in last 24 hours
    pub amount_last_24h_sompi: u64,
    /// Number of pending claims
    pub pending_claims: u64,
    /// Number of failed claims
    pub failed_claims: u64,
}

/// Claim statistics for a period.
#[derive(Debug, Clone)]
pub struct ClaimStats {
    /// The period for these stats
    pub period: StatsPeriod,
    /// Number of claims
    pub claims_count: u64,
    /// Total amount in sompi
    pub total_amount_sompi: u64,
    /// Number of unique addresses
    pub unique_addresses: u64,
    /// Average amount per claim
    pub avg_amount_sompi: u64,
    /// Success rate (0.0 - 1.0)
    pub success_rate: f64,
}

/// Time period for statistics.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StatsPeriod {
    /// Last hour
    Hour,
    /// Last day
    Day,
    /// Last week
    Week,
    /// Last month
    Month,
}

impl std::fmt::Display for StatsPeriod {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            StatsPeriod::Hour => write!(f, "hour"),
            StatsPeriod::Day => write!(f, "day"),
            StatsPeriod::Week => write!(f, "week"),
            StatsPeriod::Month => write!(f, "month"),
        }
    }
}

/// Admin operation error.
#[derive(Debug, thiserror::Error)]
pub enum AdminError {
    /// Resource not found
    #[error("Not found: {0}")]
    NotFound(String),

    /// Invalid input provided
    #[error("Invalid input: {0}")]
    InvalidInput(String),

    /// Database error
    #[error("Database error: {0}")]
    Database(String),

    /// Redis error
    #[error("Redis error: {0}")]
    Redis(String),

    /// Internal error
    #[error("Internal error: {0}")]
    Internal(String),
}
