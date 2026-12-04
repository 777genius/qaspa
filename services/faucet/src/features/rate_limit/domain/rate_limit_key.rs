//! Rate limit key value object

use std::fmt;
use std::net::IpAddr;

use serde::{Deserialize, Serialize};

/// Type of rate limit being applied.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum RateLimitType {
    /// Rate limit per IP address
    PerIp,
    /// Rate limit per wallet address
    PerAddress,
    /// Global rate limit
    Global,
}

impl RateLimitType {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::PerIp => "ip",
            Self::PerAddress => "address",
            Self::Global => "global",
        }
    }
}

impl fmt::Display for RateLimitType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.as_str())
    }
}

/// Rate limit key for Redis storage.
///
/// Represents a unique key for rate limiting based on
/// network, limit type, and identifier.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct RateLimitKey {
    /// Network identifier
    network: String,
    /// Type of rate limit
    limit_type: RateLimitType,
    /// Identifier (IP address string, wallet address, or "global")
    identifier: String,
}

impl RateLimitKey {
    /// Create a rate limit key for IP address.
    pub fn for_ip(network: impl Into<String>, ip: IpAddr) -> Self {
        Self {
            network: network.into(),
            limit_type: RateLimitType::PerIp,
            identifier: ip.to_string(),
        }
    }

    /// Create a rate limit key for wallet address.
    pub fn for_address(network: impl Into<String>, address: impl Into<String>) -> Self {
        Self {
            network: network.into(),
            limit_type: RateLimitType::PerAddress,
            identifier: address.into(),
        }
    }

    /// Create a global rate limit key.
    pub fn global(network: impl Into<String>) -> Self {
        Self {
            network: network.into(),
            limit_type: RateLimitType::Global,
            identifier: "global".to_string(),
        }
    }

    /// Get network.
    pub fn network(&self) -> &str {
        &self.network
    }

    /// Get limit type.
    pub fn limit_type(&self) -> RateLimitType {
        self.limit_type
    }

    /// Get identifier.
    pub fn identifier(&self) -> &str {
        &self.identifier
    }

    /// Get unique key identifier (without infrastructure prefix).
    ///
    /// Use this in domain layer. Infrastructure can add prefixes as needed.
    pub fn key_id(&self) -> String {
        format!(
            "{}:{}:{}",
            self.network,
            self.limit_type.as_str(),
            self.identifier
        )
    }

    /// Convert to Redis key string.
    ///
    /// Note: This includes infrastructure-specific prefix.
    /// Prefer `key_id()` for domain logic.
    pub fn to_redis_key(&self) -> String {
        format!("faucet:ratelimit:{}", self.key_id())
    }
}

impl fmt::Display for RateLimitKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.key_id())
    }
}

/// Rate limit check result.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RateLimitResult {
    /// Whether the action is allowed
    pub allowed: bool,
    /// Current count
    pub current_count: u32,
    /// Maximum allowed
    pub limit: u32,
    /// Seconds until reset
    pub reset_in_seconds: u64,
}

impl RateLimitResult {
    /// Create an allowed result.
    pub fn allowed(current_count: u32, limit: u32, reset_in_seconds: u64) -> Self {
        Self {
            allowed: true,
            current_count,
            limit,
            reset_in_seconds,
        }
    }

    /// Create a denied result.
    pub fn denied(current_count: u32, limit: u32, reset_in_seconds: u64) -> Self {
        Self {
            allowed: false,
            current_count,
            limit,
            reset_in_seconds,
        }
    }

    /// Check if limit was exceeded.
    pub fn is_exceeded(&self) -> bool {
        !self.allowed
    }

    /// Get remaining allowed requests.
    pub fn remaining(&self) -> u32 {
        self.limit.saturating_sub(self.current_count)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    #[test]
    fn test_rate_limit_key_for_ip() {
        let key = RateLimitKey::for_ip("testnet-10", IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)));
        assert_eq!(key.network(), "testnet-10");
        assert_eq!(key.limit_type(), RateLimitType::PerIp);
        assert_eq!(key.identifier(), "192.168.1.1");
        assert_eq!(
            key.to_redis_key(),
            "faucet:ratelimit:testnet-10:ip:192.168.1.1"
        );
    }

    #[test]
    fn test_rate_limit_key_for_address() {
        let key = RateLimitKey::for_address("mainnet", "kaspa:qqqqqq...");
        assert_eq!(key.limit_type(), RateLimitType::PerAddress);
        assert_eq!(
            key.to_redis_key(),
            "faucet:ratelimit:mainnet:address:kaspa:qqqqqq..."
        );
    }

    #[test]
    fn test_rate_limit_key_global() {
        let key = RateLimitKey::global("devnet");
        assert_eq!(key.limit_type(), RateLimitType::Global);
        assert_eq!(key.to_redis_key(), "faucet:ratelimit:devnet:global:global");
    }

    #[test]
    fn test_rate_limit_result_allowed() {
        let result = RateLimitResult::allowed(5, 10, 3600);
        assert!(result.allowed);
        assert!(!result.is_exceeded());
        assert_eq!(result.remaining(), 5);
    }

    #[test]
    fn test_rate_limit_result_denied() {
        let result = RateLimitResult::denied(10, 10, 1800);
        assert!(!result.allowed);
        assert!(result.is_exceeded());
        assert_eq!(result.remaining(), 0);
    }
}
