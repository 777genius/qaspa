//! Rate Limit Service
//!
//! Provides business logic for rate limiting faucet requests.

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use shaku::{Component, Interface};
use tracing::{debug, info, warn};

use crate::features::rate_limit::application::ports::{RateLimitConfig, RateLimitError, RateLimiter};
use crate::features::rate_limit::domain::{RateLimitKey, RateLimitResult};
use crate::shared::domain::value_objects::WalletAddress;

/// Rate limit service port.
#[async_trait]
pub trait RateLimitServicePort: Interface + Send + Sync {
    /// Check if a claim request is allowed based on IP and address rate limits.
    ///
    /// This performs both IP-based and address-based rate limit checks.
    async fn check_claim_allowed(
        &self,
        ip: IpAddr,
        address: &WalletAddress,
        network: &str,
    ) -> Result<RateLimitCheckResult, RateLimitError>;

    /// Check only IP-based rate limit.
    async fn check_ip_limit(
        &self,
        ip: IpAddr,
        network: &str,
    ) -> Result<RateLimitResult, RateLimitError>;

    /// Check only address-based rate limit.
    async fn check_address_limit(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<RateLimitResult, RateLimitError>;

    /// Reset rate limits for an address (admin operation).
    async fn reset_address_limit(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<(), RateLimitError>;

    /// Get current rate limit configuration.
    fn get_config(&self) -> &RateLimitConfig;
}

/// Combined result of rate limit check.
#[derive(Debug, Clone)]
pub struct RateLimitCheckResult {
    /// Whether the request is allowed.
    pub allowed: bool,
    /// IP-based rate limit result.
    pub ip_result: RateLimitResult,
    /// Address-based rate limit result.
    pub address_result: RateLimitResult,
    /// Human-readable message if denied.
    pub message: Option<String>,
}

impl RateLimitCheckResult {
    /// Create an allowed result.
    pub fn allowed(ip_result: RateLimitResult, address_result: RateLimitResult) -> Self {
        Self {
            allowed: true,
            ip_result,
            address_result,
            message: None,
        }
    }

    /// Create a denied result due to IP limit.
    pub fn denied_ip(ip_result: RateLimitResult, address_result: RateLimitResult) -> Self {
        let message = format!(
            "Rate limit exceeded for your IP. {} requests used of {} allowed. Try again in {} seconds.",
            ip_result.current_count, ip_result.limit, ip_result.reset_in_seconds
        );
        Self {
            allowed: false,
            ip_result,
            address_result,
            message: Some(message),
        }
    }

    /// Create a denied result due to address limit.
    pub fn denied_address(ip_result: RateLimitResult, address_result: RateLimitResult) -> Self {
        let message = format!(
            "Rate limit exceeded for this address. {} requests used of {} allowed. Try again in {} seconds.",
            address_result.current_count, address_result.limit, address_result.reset_in_seconds
        );
        Self {
            allowed: false,
            ip_result,
            address_result,
            message: Some(message),
        }
    }

    /// Get remaining requests (minimum of IP and address limits).
    pub fn remaining(&self) -> u32 {
        std::cmp::min(self.ip_result.remaining(), self.address_result.remaining())
    }

    /// Get seconds until rate limit reset.
    pub fn reset_in_seconds(&self) -> u64 {
        std::cmp::max(
            self.ip_result.reset_in_seconds,
            self.address_result.reset_in_seconds,
        )
    }
}

/// Rate limit service implementation.
#[derive(Component)]
#[shaku(interface = RateLimitServicePort)]
pub struct RateLimitService {
    #[shaku(inject)]
    rate_limiter: Arc<dyn RateLimiter>,

    #[shaku(default)]
    config: RateLimitConfig,
}

#[async_trait]
impl RateLimitServicePort for RateLimitService {
    async fn check_claim_allowed(
        &self,
        ip: IpAddr,
        address: &WalletAddress,
        network: &str,
    ) -> Result<RateLimitCheckResult, RateLimitError> {
        debug!(
            "Checking rate limits for IP {} and address {} on network {}",
            ip,
            address.as_str(),
            network
        );

        // Check IP limit first
        let ip_result = self.rate_limiter.check_ip(ip, network).await?;

        // If IP limit exceeded, deny immediately (but still check address for full info)
        let address_result = self.rate_limiter.check_address(address, network).await?;

        // Determine overall result
        let result = if !ip_result.allowed {
            debug!(
                "IP rate limit exceeded for network {}",
                network
            );
            RateLimitCheckResult::denied_ip(ip_result, address_result)
        } else if !address_result.allowed {
            debug!(
                "Address rate limit exceeded for network {}",
                network
            );
            RateLimitCheckResult::denied_address(ip_result, address_result)
        } else {
            debug!(
                "Rate limits OK: IP {}/{}, Address {}/{} for network {}",
                ip_result.current_count,
                ip_result.limit,
                address_result.current_count,
                address_result.limit,
                network
            );
            RateLimitCheckResult::allowed(ip_result, address_result)
        };

        Ok(result)
    }

    async fn check_ip_limit(
        &self,
        ip: IpAddr,
        network: &str,
    ) -> Result<RateLimitResult, RateLimitError> {
        self.rate_limiter.check_ip(ip, network).await
    }

    async fn check_address_limit(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<RateLimitResult, RateLimitError> {
        self.rate_limiter.check_address(address, network).await
    }

    async fn reset_address_limit(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<(), RateLimitError> {
        let key = RateLimitKey::for_address(network, address.as_str());
        self.rate_limiter.reset(&key).await?;
        debug!("Reset rate limit for address on network {}", network);
        Ok(())
    }

    fn get_config(&self) -> &RateLimitConfig {
        &self.config
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rate_limit_check_result_remaining() {
        let ip_result = RateLimitResult::allowed(3, 10, 3600);
        let address_result = RateLimitResult::allowed(2, 5, 3600);

        let result = RateLimitCheckResult::allowed(ip_result, address_result);
        // Remaining should be min(7, 3) = 3
        assert_eq!(result.remaining(), 3);
    }

    #[test]
    fn test_rate_limit_check_result_denied_ip() {
        let ip_result = RateLimitResult::denied(11, 10, 1800);
        let address_result = RateLimitResult::allowed(1, 5, 3600);

        let result = RateLimitCheckResult::denied_ip(ip_result, address_result);
        assert!(!result.allowed);
        assert!(result.message.is_some());
        assert!(result.message.as_ref().unwrap().contains("IP"));
    }

    #[test]
    fn test_rate_limit_check_result_denied_address() {
        let ip_result = RateLimitResult::allowed(3, 10, 3600);
        let address_result = RateLimitResult::denied(6, 5, 1800);

        let result = RateLimitCheckResult::denied_address(ip_result, address_result);
        assert!(!result.allowed);
        assert!(result.message.is_some());
        assert!(result.message.as_ref().unwrap().contains("address"));
    }
}
