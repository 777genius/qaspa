//! Whitelist entry value object
//!
//! Represents an entry in the rate limit whitelist.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Whitelist entry that bypasses rate limiting.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WhitelistEntry {
    /// IP address or wallet address
    pub value: String,
    /// Type of entry
    pub entry_type: WhitelistEntryType,
    /// When the entry was added
    pub created_at: DateTime<Utc>,
    /// Who added the entry (for audit)
    pub created_by: String,
    /// Optional expiration
    pub expires_at: Option<DateTime<Utc>>,
    /// Reason for whitelisting
    pub reason: Option<String>,
}

/// Type of whitelist entry.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum WhitelistEntryType {
    /// IP address
    Ip,
    /// Wallet address
    Address,
}

impl WhitelistEntry {
    /// Create a new IP whitelist entry.
    pub fn new_ip(ip: String, created_by: String, reason: Option<String>) -> Self {
        Self {
            value: ip,
            entry_type: WhitelistEntryType::Ip,
            created_at: Utc::now(),
            created_by,
            expires_at: None,
            reason,
        }
    }

    /// Create a new address whitelist entry.
    pub fn new_address(address: String, created_by: String, reason: Option<String>) -> Self {
        Self {
            value: address,
            entry_type: WhitelistEntryType::Address,
            created_at: Utc::now(),
            created_by,
            expires_at: None,
            reason,
        }
    }

    /// Set expiration time.
    pub fn with_expiration(mut self, expires_at: DateTime<Utc>) -> Self {
        self.expires_at = Some(expires_at);
        self
    }

    /// Check if the entry is expired.
    pub fn is_expired(&self) -> bool {
        self.expires_at
            .map(|exp| exp < Utc::now())
            .unwrap_or(false)
    }

    /// Get Redis key for this entry.
    pub fn redis_key(&self) -> String {
        match self.entry_type {
            WhitelistEntryType::Ip => format!("whitelist:ip:{}", self.value),
            WhitelistEntryType::Address => format!("whitelist:addr:{}", self.value),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Duration;

    #[test]
    fn test_new_ip_entry() {
        let entry = WhitelistEntry::new_ip(
            "127.0.0.1".to_string(),
            "admin".to_string(),
            Some("Testing".to_string()),
        );

        assert_eq!(entry.value, "127.0.0.1");
        assert_eq!(entry.entry_type, WhitelistEntryType::Ip);
        assert_eq!(entry.created_by, "admin");
        assert_eq!(entry.reason, Some("Testing".to_string()));
        assert!(!entry.is_expired());
    }

    #[test]
    fn test_new_address_entry() {
        let entry = WhitelistEntry::new_address(
            "kaspa:abc123".to_string(),
            "admin".to_string(),
            None,
        );

        assert_eq!(entry.entry_type, WhitelistEntryType::Address);
        assert!(entry.reason.is_none());
    }

    #[test]
    fn test_expiration() {
        let entry = WhitelistEntry::new_ip("1.2.3.4".to_string(), "admin".to_string(), None);
        assert!(!entry.is_expired());

        let expired = entry.with_expiration(Utc::now() - Duration::hours(1));
        assert!(expired.is_expired());
    }

    #[test]
    fn test_redis_key() {
        let ip_entry = WhitelistEntry::new_ip("1.2.3.4".to_string(), "admin".to_string(), None);
        assert_eq!(ip_entry.redis_key(), "whitelist:ip:1.2.3.4");

        let addr_entry = WhitelistEntry::new_address("kaspa:abc".to_string(), "admin".to_string(), None);
        assert_eq!(addr_entry.redis_key(), "whitelist:addr:kaspa:abc");
    }
}
