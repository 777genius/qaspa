//! No-Op IP Intelligence Implementation
//!
//! Fallback implementation that allows all IPs.
//! Used when IP intelligence is disabled or databases aren't available.

use std::net::IpAddr;

use async_trait::async_trait;
use shaku::Component;

use crate::features::abuse_protection::application::ports::{
    IpIntelligenceConfig, IpIntelligenceError, IpIntelligencePort,
};
use crate::features::abuse_protection::domain::{IpInfo, IpReputationResult};

/// No-op IP intelligence - allows all IPs.
///
/// Use this when:
/// - IP intelligence is disabled
/// - MaxMind databases are not available
/// - Testing
#[derive(Component, Default)]
#[shaku(interface = IpIntelligencePort)]
pub struct NoOpIpIntelligence;

impl NoOpIpIntelligence {
    pub fn new() -> Self {
        Self
    }
}

#[async_trait]
impl IpIntelligencePort for NoOpIpIntelligence {
    async fn lookup(&self, _ip: IpAddr) -> Result<IpInfo, IpIntelligenceError> {
        Ok(IpInfo::unknown())
    }

    async fn check_reputation(&self, _ip: IpAddr) -> Result<IpReputationResult, IpIntelligenceError> {
        Ok(IpReputationResult::allowed(IpInfo::unknown()))
    }

    async fn is_healthy(&self) -> bool {
        true // Always healthy, just doesn't do anything
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    #[tokio::test]
    async fn test_noop_allows_all() {
        let intel = NoOpIpIntelligence::new();
        let ip = IpAddr::V4(Ipv4Addr::new(1, 2, 3, 4));

        let result = intel.check_reputation(ip).await.unwrap();
        assert!(result.allowed);
    }

    #[tokio::test]
    async fn test_noop_lookup_returns_unknown() {
        let intel = NoOpIpIntelligence::new();
        let ip = IpAddr::V4(Ipv4Addr::new(1, 2, 3, 4));

        let info = intel.lookup(ip).await.unwrap();
        assert!(!info.is_vpn);
        assert!(!info.is_tor);
        assert_eq!(info.risk_score, 0);
    }

    #[tokio::test]
    async fn test_noop_always_healthy() {
        let intel = NoOpIpIntelligence::new();
        assert!(intel.is_healthy().await);
    }
}
