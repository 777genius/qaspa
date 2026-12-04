//! MaxMind IP Intelligence Implementation
//!
//! Uses MaxMind GeoIP2 and Anonymous IP databases for:
//! - Geographic location lookup
//! - VPN/Proxy/Tor detection
//! - Hosting provider detection

use std::collections::BTreeMap;
use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use maxminddb::Reader;
use serde::Deserialize;
use tracing::{debug, info, warn};

use crate::features::abuse_protection::application::ports::{
    IpIntelligenceConfig, IpIntelligenceError, IpIntelligencePort,
};
use crate::features::abuse_protection::domain::{IpInfo, IpReputationResult};

/// MaxMind GeoIP2 City record structure
#[derive(Debug, Deserialize)]
struct CityRecord {
    country: Option<CountryData>,
    city: Option<CityData>,
}

#[derive(Debug, Deserialize)]
struct CountryData {
    iso_code: Option<String>,
    names: Option<BTreeMap<String, String>>,
}

#[derive(Debug, Deserialize)]
struct CityData {
    names: Option<BTreeMap<String, String>>,
}

/// MaxMind Anonymous IP record structure
#[derive(Debug, Deserialize)]
struct AnonymousIpRecord {
    is_anonymous: Option<bool>,
    is_anonymous_vpn: Option<bool>,
    is_hosting_provider: Option<bool>,
    is_public_proxy: Option<bool>,
    is_tor_exit_node: Option<bool>,
    is_residential_proxy: Option<bool>,
}

/// MaxMind-based IP intelligence implementation.
///
/// Uses two optional databases:
/// - GeoIP2-City: Geographic location data
/// - GeoIP2-Anonymous-IP: VPN/Proxy/Tor detection
pub struct MaxMindIpIntelligence {
    /// GeoIP2-City reader
    city_reader: Option<Arc<Reader<Vec<u8>>>>,
    /// GeoIP2-Anonymous-IP reader
    anonymous_reader: Option<Arc<Reader<Vec<u8>>>>,
    /// Configuration
    config: IpIntelligenceConfig,
}

impl MaxMindIpIntelligence {
    /// Create a new MaxMind IP intelligence service.
    ///
    /// # Arguments
    ///
    /// * `config` - Configuration including database paths
    ///
    /// # Returns
    ///
    /// Returns Ok if at least one database loads successfully, or if no databases are configured.
    pub fn new(config: IpIntelligenceConfig) -> Result<Self, IpIntelligenceError> {
        let city_reader = config.geoip_db_path.as_ref().and_then(|path| {
            match Reader::open_readfile(path) {
                Ok(reader) => {
                    info!("Loaded GeoIP2 City database from {}", path);
                    Some(Arc::new(reader))
                }
                Err(e) => {
                    warn!("Failed to load GeoIP2 City database from {}: {}", path, e);
                    None
                }
            }
        });

        let anonymous_reader = config.anonymous_ip_db_path.as_ref().and_then(|path| {
            match Reader::open_readfile(path) {
                Ok(reader) => {
                    info!("Loaded GeoIP2 Anonymous IP database from {}", path);
                    Some(Arc::new(reader))
                }
                Err(e) => {
                    warn!("Failed to load GeoIP2 Anonymous IP database from {}: {}", path, e);
                    None
                }
            }
        });

        Ok(Self {
            city_reader,
            anonymous_reader,
            config,
        })
    }

    /// Look up city/country information.
    fn lookup_city(&self, ip: IpAddr) -> Option<CityLookup> {
        let reader = self.city_reader.as_ref()?;

        match reader.lookup(ip) {
            Ok(result) => {
                if !result.has_data() {
                    return None;
                }

                match result.decode::<CityRecord>() {
                    Ok(Some(city)) => {
                        let country_code = city.country
                            .as_ref()
                            .and_then(|c| c.iso_code.clone());
                        let country_name = city.country
                            .as_ref()
                            .and_then(|c| c.names.as_ref())
                            .and_then(|n| n.get("en").cloned());
                        let city_name = city.city
                            .as_ref()
                            .and_then(|c| c.names.as_ref())
                            .and_then(|n| n.get("en").cloned());

                        Some(CityLookup {
                            country_code,
                            country_name,
                            city: city_name,
                        })
                    }
                    Ok(None) => None,
                    Err(e) => {
                        debug!("City decode failed for {}: {}", ip, e);
                        None
                    }
                }
            }
            Err(e) => {
                debug!("City lookup failed for {}: {}", ip, e);
                None
            }
        }
    }

    /// Look up anonymous IP information (VPN/Proxy/Tor).
    fn lookup_anonymous(&self, ip: IpAddr) -> Option<AnonymousLookup> {
        let reader = self.anonymous_reader.as_ref()?;

        match reader.lookup(ip) {
            Ok(result) => {
                if !result.has_data() {
                    return None;
                }

                match result.decode::<AnonymousIpRecord>() {
                    Ok(Some(anon)) => Some(AnonymousLookup {
                        is_anonymous: anon.is_anonymous.unwrap_or(false),
                        is_anonymous_vpn: anon.is_anonymous_vpn.unwrap_or(false),
                        is_hosting_provider: anon.is_hosting_provider.unwrap_or(false),
                        is_public_proxy: anon.is_public_proxy.unwrap_or(false),
                        is_tor_exit_node: anon.is_tor_exit_node.unwrap_or(false),
                        is_residential_proxy: anon.is_residential_proxy.unwrap_or(false),
                    }),
                    Ok(None) => None,
                    Err(e) => {
                        debug!("Anonymous IP decode failed for {}: {}", ip, e);
                        None
                    }
                }
            }
            Err(e) => {
                debug!("Anonymous IP lookup failed for {}: {}", ip, e);
                None
            }
        }
    }

    /// Calculate risk score based on IP characteristics.
    fn calculate_risk_score(&self, anon: &Option<AnonymousLookup>) -> u8 {
        let Some(anon) = anon else {
            return 0; // Unknown = low risk
        };

        let mut score: u8 = 0;

        // Tor exit nodes are highest risk
        if anon.is_tor_exit_node {
            score = score.saturating_add(50);
        }

        // VPNs are high risk for faucets
        if anon.is_anonymous_vpn {
            score = score.saturating_add(40);
        }

        // Public proxies are high risk
        if anon.is_public_proxy {
            score = score.saturating_add(45);
        }

        // Residential proxies are medium risk
        if anon.is_residential_proxy {
            score = score.saturating_add(30);
        }

        // Hosting providers are lower risk (many legitimate uses)
        if anon.is_hosting_provider {
            score = score.saturating_add(15);
        }

        // Generic "anonymous" flag
        if anon.is_anonymous && score < 20 {
            score = score.saturating_add(20);
        }

        score.min(100)
    }
}

#[async_trait]
impl IpIntelligencePort for MaxMindIpIntelligence {
    async fn lookup(&self, ip: IpAddr) -> Result<IpInfo, IpIntelligenceError> {
        let city = self.lookup_city(ip);
        let anon = self.lookup_anonymous(ip);

        let mut info = IpInfo {
            country_code: city.as_ref().and_then(|c| c.country_code.clone()),
            country_name: city.as_ref().and_then(|c| c.country_name.clone()),
            city: city.as_ref().and_then(|c| c.city.clone()),
            asn: None,
            organization: None,
            is_vpn: anon.as_ref().map(|a| a.is_anonymous_vpn).unwrap_or(false),
            is_proxy: anon.as_ref().map(|a| a.is_public_proxy || a.is_residential_proxy).unwrap_or(false),
            is_tor: anon.as_ref().map(|a| a.is_tor_exit_node).unwrap_or(false),
            is_hosting: anon.as_ref().map(|a| a.is_hosting_provider).unwrap_or(false),
            is_anonymous: anon.as_ref().map(|a| a.is_anonymous).unwrap_or(false),
            risk_score: self.calculate_risk_score(&anon),
        };

        // Set is_anonymous if any anonymizing technology detected
        if info.is_vpn || info.is_proxy || info.is_tor {
            info.is_anonymous = true;
        }

        Ok(info)
    }

    async fn check_reputation(&self, ip: IpAddr) -> Result<IpReputationResult, IpIntelligenceError> {
        let info = self.lookup(ip).await?;

        // Check blocked countries
        if let Some(ref country_code) = info.country_code {
            if self.config.blocked_countries.contains(country_code) {
                return Ok(IpReputationResult::denied(
                    info.clone(),
                    format!("Claims are not available from {}",
                        info.country_name.as_deref().unwrap_or(country_code)),
                ));
            }
        }

        // Check VPN
        if self.config.block_vpn && info.is_vpn {
            return Ok(IpReputationResult::denied(
                info,
                "VPN connections are not allowed for faucet claims".to_string(),
            ));
        }

        // Check Tor
        if self.config.block_tor && info.is_tor {
            return Ok(IpReputationResult::denied(
                info,
                "Tor exit nodes are not allowed for faucet claims".to_string(),
            ));
        }

        // Check Proxy
        if self.config.block_proxy && info.is_proxy {
            return Ok(IpReputationResult::denied(
                info,
                "Proxy connections are not allowed for faucet claims".to_string(),
            ));
        }

        // Check hosting (if enabled)
        if self.config.block_hosting && info.is_hosting {
            return Ok(IpReputationResult::denied(
                info,
                "Datacenter/hosting IPs are not allowed for faucet claims".to_string(),
            ));
        }

        // Check risk score
        if info.risk_score >= self.config.risk_threshold {
            let score = info.risk_score;
            return Ok(IpReputationResult::denied(
                info,
                format!("IP has suspicious activity score ({})", score),
            ));
        }

        Ok(IpReputationResult::allowed(info))
    }

    async fn is_healthy(&self) -> bool {
        // At least one database should be loaded for meaningful checks
        self.city_reader.is_some() || self.anonymous_reader.is_some()
    }
}

/// City lookup result.
struct CityLookup {
    country_code: Option<String>,
    country_name: Option<String>,
    city: Option<String>,
}

/// Anonymous IP lookup result.
struct AnonymousLookup {
    is_anonymous: bool,
    is_anonymous_vpn: bool,
    is_hosting_provider: bool,
    is_public_proxy: bool,
    is_tor_exit_node: bool,
    is_residential_proxy: bool,
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    #[test]
    fn test_risk_score_calculation() {
        let config = IpIntelligenceConfig::default();
        let intel = MaxMindIpIntelligence::new(config).unwrap();

        // Tor = highest risk
        let tor = Some(AnonymousLookup {
            is_anonymous: true,
            is_anonymous_vpn: false,
            is_hosting_provider: false,
            is_public_proxy: false,
            is_tor_exit_node: true,
            is_residential_proxy: false,
        });
        assert!(intel.calculate_risk_score(&tor) >= 50);

        // VPN = high risk
        let vpn = Some(AnonymousLookup {
            is_anonymous: true,
            is_anonymous_vpn: true,
            is_hosting_provider: false,
            is_public_proxy: false,
            is_tor_exit_node: false,
            is_residential_proxy: false,
        });
        assert!(intel.calculate_risk_score(&vpn) >= 40);

        // Hosting only = lower risk
        let hosting = Some(AnonymousLookup {
            is_anonymous: false,
            is_anonymous_vpn: false,
            is_hosting_provider: true,
            is_public_proxy: false,
            is_tor_exit_node: false,
            is_residential_proxy: false,
        });
        assert!(intel.calculate_risk_score(&hosting) < 30);

        // Clean = no risk
        assert_eq!(intel.calculate_risk_score(&None), 0);
    }

    #[tokio::test]
    async fn test_health_check_without_databases() {
        let config = IpIntelligenceConfig::default();
        let intel = MaxMindIpIntelligence::new(config).unwrap();

        // Without databases, should still be "healthy" (fail-open design)
        // But is_healthy returns false because no databases are loaded
        assert!(!intel.is_healthy().await);
    }
}
