//! IP Intelligence Port
//!
//! Interface for IP reputation and VPN/Proxy detection services.

use std::net::IpAddr;

use async_trait::async_trait;
use shaku::Interface;

use crate::features::abuse_protection::domain::{IpInfo, IpReputationResult};

/// IP Intelligence port - interface for IP lookup services.
///
/// Implementations may use:
/// - MaxMind GeoIP2 + Anonymous IP databases
/// - IPQualityScore API
/// - Other IP reputation services
#[async_trait]
pub trait IpIntelligencePort: Interface + Send + Sync {
    /// Look up IP information including geo data and anonymity flags.
    async fn lookup(&self, ip: IpAddr) -> Result<IpInfo, IpIntelligenceError>;

    /// Check if IP is allowed based on configured rules.
    async fn check_reputation(&self, ip: IpAddr) -> Result<IpReputationResult, IpIntelligenceError>;

    /// Check if the service is healthy and databases are loaded.
    async fn is_healthy(&self) -> bool;
}

/// IP Intelligence configuration.
#[derive(Debug, Clone)]
pub struct IpIntelligenceConfig {
    /// Path to MaxMind GeoIP2 City database
    pub geoip_db_path: Option<String>,
    /// Path to MaxMind Anonymous IP database
    pub anonymous_ip_db_path: Option<String>,
    /// Block VPN connections
    pub block_vpn: bool,
    /// Block proxy connections
    pub block_proxy: bool,
    /// Block Tor exit nodes
    pub block_tor: bool,
    /// Block hosting/datacenter IPs
    pub block_hosting: bool,
    /// Risk score threshold for blocking (0-100)
    pub risk_threshold: u8,
    /// List of blocked country codes (ISO 3166-1 alpha-2)
    pub blocked_countries: Vec<String>,
    /// Whether to allow requests if lookup fails
    pub allow_on_error: bool,
}

impl Default for IpIntelligenceConfig {
    fn default() -> Self {
        Self {
            geoip_db_path: None,
            anonymous_ip_db_path: None,
            block_vpn: true,
            block_proxy: true,
            block_tor: true,
            block_hosting: false, // Many legitimate users use cloud services
            risk_threshold: 80,
            blocked_countries: vec![],
            allow_on_error: true, // Fail open to avoid blocking legitimate users
        }
    }
}

/// IP Intelligence errors.
#[derive(Debug, thiserror::Error)]
pub enum IpIntelligenceError {
    /// Database not found or failed to load
    #[error("Database error: {0}")]
    DatabaseError(String),

    /// IP lookup failed
    #[error("Lookup failed: {0}")]
    LookupFailed(String),

    /// Service unavailable
    #[error("Service unavailable: {0}")]
    ServiceUnavailable(String),
}

impl IpIntelligenceError {
    pub fn database_error(msg: impl Into<String>) -> Self {
        Self::DatabaseError(msg.into())
    }

    pub fn lookup_failed(msg: impl Into<String>) -> Self {
        Self::LookupFailed(msg.into())
    }
}
