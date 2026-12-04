//! Rate Limiter Port (Interface)
//!
//! Defines the interface for rate limiting operations.
//! Implementations are in the infrastructure layer.

use std::net::IpAddr;
use std::time::Duration;

use async_trait::async_trait;
use shaku::Interface;

use crate::features::rate_limit::domain::{RateLimitKey, RateLimitResult};
use crate::shared::domain::value_objects::WalletAddress;

/// Rate limiter port - interface for rate limiting.
///
/// This is a domain port - implementations are in infrastructure layer.
#[async_trait]
pub trait RateLimiter: Interface + Send + Sync {
    /// Check if a request is allowed under rate limits.
    ///
    /// Returns the result indicating if request is allowed and remaining quota.
    async fn check(&self, key: &RateLimitKey) -> Result<RateLimitResult, RateLimitError>;

    /// Check IP-based rate limit.
    async fn check_ip(&self, ip: IpAddr, network: &str) -> Result<RateLimitResult, RateLimitError>;

    /// Check address-based rate limit.
    async fn check_address(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<RateLimitResult, RateLimitError>;

    /// Get current count for a rate limit key.
    async fn get_count(&self, key: &RateLimitKey) -> Result<u32, RateLimitError>;

    /// Reset rate limit for a key (admin operation).
    async fn reset(&self, key: &RateLimitKey) -> Result<(), RateLimitError>;

    /// Check if rate limiter is healthy.
    async fn is_healthy(&self) -> bool;
}

/// Rate limiting configuration.
#[derive(Debug, Clone)]
pub struct RateLimitConfig {
    /// Maximum requests per IP per day.
    pub max_requests_per_ip: u32,
    /// Maximum requests per address per day.
    pub max_requests_per_address: u32,
    /// Window duration (typically 24 hours).
    pub window: Duration,
}

impl Default for RateLimitConfig {
    fn default() -> Self {
        Self {
            max_requests_per_ip: 10,
            max_requests_per_address: 5,
            window: Duration::from_secs(24 * 60 * 60), // 24 hours
        }
    }
}

/// Rate limiter errors.
#[derive(Debug, Clone, thiserror::Error)]
pub enum RateLimitError {
    /// Backend connection failed
    #[error("Connection failed: {0}")]
    ConnectionFailed(String),

    /// Backend operation failed
    #[error("Operation failed: {0}")]
    OperationFailed(String),

    /// Invalid key format
    #[error("Invalid key: {0}")]
    InvalidKey(String),
}

impl RateLimitError {
    pub fn connection_failed(msg: impl Into<String>) -> Self {
        Self::ConnectionFailed(msg.into())
    }

    pub fn operation_failed(msg: impl Into<String>) -> Self {
        Self::OperationFailed(msg.into())
    }

    pub fn invalid_key(msg: impl Into<String>) -> Self {
        Self::InvalidKey(msg.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_config() {
        let config = RateLimitConfig::default();
        assert_eq!(config.max_requests_per_ip, 10);
        assert_eq!(config.max_requests_per_address, 5);
        assert_eq!(config.window.as_secs(), 86400);
    }

    #[test]
    fn test_error_messages() {
        let err = RateLimitError::connection_failed("timeout");
        assert!(err.to_string().contains("timeout"));
    }
}
