//! IP Information Value Objects

use serde::{Deserialize, Serialize};

/// Information about an IP address from GeoIP/Anonymous IP database.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct IpInfo {
    /// Country ISO code (e.g., "US", "DE")
    pub country_code: Option<String>,
    /// Country name
    pub country_name: Option<String>,
    /// City name
    pub city: Option<String>,
    /// Autonomous System Number
    pub asn: Option<u32>,
    /// ISP/Organization name
    pub organization: Option<String>,
    /// Whether this IP is from a VPN provider
    pub is_vpn: bool,
    /// Whether this IP is a proxy
    pub is_proxy: bool,
    /// Whether this IP is a Tor exit node
    pub is_tor: bool,
    /// Whether this IP is from a hosting provider (datacenter)
    pub is_hosting: bool,
    /// Whether this IP is anonymous (any of VPN/proxy/Tor/hosting)
    pub is_anonymous: bool,
    /// Risk score (0-100, higher = more suspicious)
    pub risk_score: u8,
}

impl IpInfo {
    /// Create empty IP info (when lookup fails or is disabled).
    pub fn unknown() -> Self {
        Self::default()
    }

    /// Check if this IP should be blocked.
    ///
    /// Returns true if:
    /// - IP is from VPN, Proxy, or Tor
    /// - Risk score is above threshold
    pub fn should_block(&self, block_anonymous: bool, risk_threshold: u8) -> bool {
        if block_anonymous && self.is_anonymous {
            return true;
        }
        self.risk_score >= risk_threshold
    }

    /// Get human-readable reason for blocking.
    pub fn block_reason(&self) -> Option<String> {
        if self.is_tor {
            Some("Tor exit nodes are not allowed".to_string())
        } else if self.is_vpn {
            Some("VPN connections are not allowed".to_string())
        } else if self.is_proxy {
            Some("Proxy connections are not allowed".to_string())
        } else if self.is_hosting {
            Some("Datacenter/hosting IPs are not allowed".to_string())
        } else if self.risk_score >= 80 {
            Some("IP has high risk score".to_string())
        } else {
            None
        }
    }
}

/// Result of IP reputation check.
#[derive(Debug, Clone)]
pub struct IpReputationResult {
    /// Full IP information
    pub info: IpInfo,
    /// Whether the IP is allowed to claim
    pub allowed: bool,
    /// Reason if not allowed
    pub denial_reason: Option<String>,
}

impl IpReputationResult {
    /// Create an allowed result.
    pub fn allowed(info: IpInfo) -> Self {
        Self {
            info,
            allowed: true,
            denial_reason: None,
        }
    }

    /// Create a denied result.
    pub fn denied(info: IpInfo, reason: String) -> Self {
        Self {
            info,
            allowed: false,
            denial_reason: Some(reason),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ip_info_unknown() {
        let info = IpInfo::unknown();
        assert!(!info.is_vpn);
        assert!(!info.is_anonymous);
        assert_eq!(info.risk_score, 0);
    }

    #[test]
    fn test_ip_info_should_block_vpn() {
        let info = IpInfo {
            is_vpn: true,
            is_anonymous: true,
            ..Default::default()
        };
        assert!(info.should_block(true, 80));
        assert!(!info.should_block(false, 80));
    }

    #[test]
    fn test_ip_info_should_block_high_risk() {
        let info = IpInfo {
            risk_score: 85,
            ..Default::default()
        };
        assert!(info.should_block(false, 80));
        assert!(!info.should_block(false, 90));
    }

    #[test]
    fn test_block_reason() {
        let tor_ip = IpInfo {
            is_tor: true,
            ..Default::default()
        };
        assert!(tor_ip.block_reason().unwrap().contains("Tor"));

        let vpn_ip = IpInfo {
            is_vpn: true,
            ..Default::default()
        };
        assert!(vpn_ip.block_reason().unwrap().contains("VPN"));
    }
}
