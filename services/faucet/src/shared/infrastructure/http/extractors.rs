//! Custom Axum extractors

use std::net::IpAddr;
use std::sync::Arc;

use axum::{
    extract::{ConnectInfo, FromRequestParts},
    http::{request::Parts, HeaderMap},
};
use ipnetwork::IpNetwork;
use tracing::warn;

/// Configuration for trusted proxies
///
/// When the request comes from a trusted proxy, we trust X-Forwarded-For header.
/// Otherwise, we use the direct connection IP.
///
/// Supports:
/// - CIDR notation: "10.0.0.0/8", "192.168.0.0/16", "2001:db8::/32"
/// - Single IP: "192.168.1.1"
/// - Wildcard: "*" (trust all - DANGEROUS, use only in development)
#[derive(Debug, Clone, Default)]
pub struct TrustedProxies {
    /// Parsed network ranges
    networks: Vec<IpNetwork>,
    /// Trust all IPs (wildcard)
    trust_all: bool,
}

impl TrustedProxies {
    /// Create TrustedProxies from a list of CIDR ranges or IP addresses.
    ///
    /// Invalid entries are logged as warnings and skipped.
    pub fn new(ranges: Vec<String>) -> Self {
        let mut networks = Vec::new();
        let mut trust_all = false;

        for range in ranges {
            let range = range.trim();
            if range == "*" {
                // DEPRECATION: Wildcard support will be removed in v2.0
                // Configure explicit proxy CIDRs instead (e.g., "10.0.0.0/8", "172.16.0.0/12")
                warn!(
                    "TrustedProxies: Wildcard '*' configured - trusting ALL IPs. \
                     SECURITY WARNING: This is INSECURE and DEPRECATED! \
                     Wildcard support will be REMOVED in v2.0. \
                     Configure explicit trusted_proxies CIDRs instead."
                );
                trust_all = true;
                continue;
            }

            // Try to parse as CIDR or single IP
            match range.parse::<IpNetwork>() {
                Ok(network) => networks.push(network),
                Err(_) => {
                    // Try parsing as plain IP and convert to /32 or /128
                    match range.parse::<IpAddr>() {
                        Ok(ip) => {
                            let network = IpNetwork::from(ip);
                            networks.push(network);
                        }
                        Err(e) => {
                            warn!(
                                "TrustedProxies: Failed to parse '{}' as CIDR or IP: {}",
                                range, e
                            );
                        }
                    }
                }
            }
        }

        Self { networks, trust_all }
    }

    /// Check if an IP is in the trusted proxy list.
    pub fn is_trusted(&self, ip: &IpAddr) -> bool {
        if self.trust_all {
            return true;
        }
        if self.networks.is_empty() {
            return false;
        }
        self.networks.iter().any(|network| network.contains(*ip))
    }
}

/// Extract client IP from request
///
/// SECURITY: Only trusts X-Forwarded-For when request comes from trusted proxy.
///
/// Order of checking:
/// 1. If connection is from trusted proxy: X-Forwarded-For, X-Real-IP, CF-Connecting-IP
/// 2. Connection info (socket address)
/// 3. Fallback to 127.0.0.1
#[derive(Debug, Clone, Copy)]
pub struct ClientIp(pub IpAddr);

impl<S> FromRequestParts<S> for ClientIp
where
    S: Send + Sync,
{
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        // Get connection IP
        let connection_ip = parts
            .extensions
            .get::<ConnectInfo<std::net::SocketAddr>>()
            .map(|ci| ci.0.ip())
            .unwrap_or(IpAddr::from([127, 0, 0, 1]));

        // Get trusted proxies from extensions (set by middleware)
        let trusted_proxies = parts
            .extensions
            .get::<Arc<TrustedProxies>>()
            .cloned()
            .unwrap_or_default();

        // Only trust headers if connection is from trusted proxy
        let ip = if trusted_proxies.is_trusted(&connection_ip) {
            extract_client_ip(&parts.headers).unwrap_or(connection_ip)
        } else {
            // Not from trusted proxy - use connection IP directly
            connection_ip
        };

        Ok(ClientIp(ip))
    }
}

fn extract_client_ip(headers: &HeaderMap) -> Option<IpAddr> {
    // Try X-Forwarded-For first (may contain multiple IPs)
    if let Some(forwarded) = headers.get("x-forwarded-for") {
        if let Ok(value) = forwarded.to_str() {
            if let Some(first_ip) = value.split(',').next() {
                if let Ok(ip) = first_ip.trim().parse() {
                    return Some(ip);
                }
            }
        }
    }

    // Try X-Real-IP
    if let Some(real_ip) = headers.get("x-real-ip") {
        if let Ok(value) = real_ip.to_str() {
            if let Ok(ip) = value.parse() {
                return Some(ip);
            }
        }
    }

    // Try CF-Connecting-IP (Cloudflare)
    if let Some(cf_ip) = headers.get("cf-connecting-ip") {
        if let Ok(value) = cf_ip.to_str() {
            if let Ok(ip) = value.parse() {
                return Some(ip);
            }
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    #[test]
    fn test_extract_from_x_forwarded_for() {
        let mut headers = HeaderMap::new();
        headers.insert("x-forwarded-for", HeaderValue::from_static("203.0.113.195"));

        let ip = extract_client_ip(&headers);
        assert_eq!(ip, Some("203.0.113.195".parse().unwrap()));
    }

    #[test]
    fn test_extract_from_x_forwarded_for_multiple() {
        let mut headers = HeaderMap::new();
        headers.insert(
            "x-forwarded-for",
            HeaderValue::from_static("203.0.113.195, 70.41.3.18, 150.172.238.178"),
        );

        let ip = extract_client_ip(&headers);
        assert_eq!(ip, Some("203.0.113.195".parse().unwrap()));
    }

    #[test]
    fn test_extract_from_x_real_ip() {
        let mut headers = HeaderMap::new();
        headers.insert("x-real-ip", HeaderValue::from_static("192.168.1.1"));

        let ip = extract_client_ip(&headers);
        assert_eq!(ip, Some("192.168.1.1".parse().unwrap()));
    }

    #[test]
    fn test_extract_from_cf_connecting_ip() {
        let mut headers = HeaderMap::new();
        headers.insert("cf-connecting-ip", HeaderValue::from_static("10.0.0.1"));

        let ip = extract_client_ip(&headers);
        assert_eq!(ip, Some("10.0.0.1".parse().unwrap()));
    }

    #[test]
    fn test_extract_empty_headers() {
        let headers = HeaderMap::new();
        let ip = extract_client_ip(&headers);
        assert!(ip.is_none());
    }

    #[test]
    fn test_trusted_proxies_cidr() {
        let proxies = TrustedProxies::new(vec!["10.0.0.0/8".to_string()]);

        assert!(proxies.is_trusted(&"10.0.0.1".parse().unwrap()));
        assert!(proxies.is_trusted(&"10.255.255.255".parse().unwrap()));
        assert!(!proxies.is_trusted(&"11.0.0.1".parse().unwrap()));
        assert!(!proxies.is_trusted(&"192.168.1.1".parse().unwrap()));
    }

    #[test]
    fn test_trusted_proxies_single_ip() {
        let proxies = TrustedProxies::new(vec!["192.168.1.100".to_string()]);

        assert!(proxies.is_trusted(&"192.168.1.100".parse().unwrap()));
        assert!(!proxies.is_trusted(&"192.168.1.101".parse().unwrap()));
    }

    #[test]
    fn test_trusted_proxies_multiple_ranges() {
        let proxies = TrustedProxies::new(vec![
            "10.0.0.0/8".to_string(),
            "172.16.0.0/12".to_string(),
            "192.168.0.0/16".to_string(),
        ]);

        assert!(proxies.is_trusted(&"10.1.2.3".parse().unwrap()));
        assert!(proxies.is_trusted(&"172.16.0.1".parse().unwrap()));
        assert!(proxies.is_trusted(&"192.168.100.50".parse().unwrap()));
        assert!(!proxies.is_trusted(&"8.8.8.8".parse().unwrap()));
    }

    #[test]
    fn test_trusted_proxies_empty() {
        let proxies = TrustedProxies::new(vec![]);
        assert!(!proxies.is_trusted(&"10.0.0.1".parse().unwrap()));
    }

    #[test]
    fn test_trusted_proxies_wildcard() {
        let proxies = TrustedProxies::new(vec!["*".to_string()]);
        assert!(proxies.is_trusted(&"1.2.3.4".parse().unwrap()));
        assert!(proxies.is_trusted(&"192.168.1.1".parse().unwrap()));
    }

    #[test]
    fn test_trusted_proxies_ipv6() {
        let proxies = TrustedProxies::new(vec!["2001:db8::/32".to_string()]);

        assert!(proxies.is_trusted(&"2001:db8::1".parse().unwrap()));
        assert!(proxies.is_trusted(&"2001:db8:ffff::1".parse().unwrap()));
        assert!(!proxies.is_trusted(&"2001:db9::1".parse().unwrap()));
    }
}
