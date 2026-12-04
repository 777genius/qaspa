//! Admin API DTOs
//!
//! Request and response data transfer objects for admin endpoints.

use serde::{Deserialize, Serialize};

use crate::features::admin::application::{ClaimStats, FaucetStats, RateLimitStatus, StatsPeriod};
use crate::features::admin::domain::WhitelistEntry;

// ============ Rate Limit DTOs ============

/// Rate limit status response
#[derive(Debug, Serialize)]
pub struct RateLimitStatusResponse {
    pub key: String,
    pub current_count: u32,
    pub limit: u32,
    pub ttl_seconds: u64,
    pub remaining: u32,
    pub is_whitelisted: bool,
}

impl From<RateLimitStatus> for RateLimitStatusResponse {
    fn from(s: RateLimitStatus) -> Self {
        Self {
            key: s.key,
            current_count: s.current_count,
            limit: s.limit,
            ttl_seconds: s.ttl_seconds,
            remaining: s.limit.saturating_sub(s.current_count),
            is_whitelisted: s.is_whitelisted,
        }
    }
}

// ============ Whitelist DTOs ============

/// Request to add entry to whitelist
#[derive(Debug, Deserialize)]
pub struct AddWhitelistRequest {
    /// IP address or wallet address
    pub value: String,
    /// Type: "ip" or "address"
    #[serde(rename = "type")]
    pub entry_type: String,
    /// Optional reason for whitelisting
    pub reason: Option<String>,
    /// Optional expiration in hours
    pub expires_in_hours: Option<u32>,
}

/// Whitelist entry response
#[derive(Debug, Serialize)]
pub struct WhitelistEntryResponse {
    pub key: String,
    pub value: String,
    pub entry_type: String,
    pub created_at: String,
    pub created_by: String,
    pub expires_at: Option<String>,
    pub reason: Option<String>,
}

impl From<WhitelistEntry> for WhitelistEntryResponse {
    fn from(e: WhitelistEntry) -> Self {
        Self {
            key: e.redis_key(),
            value: e.value,
            entry_type: format!("{:?}", e.entry_type).to_lowercase(),
            created_at: e.created_at.to_rfc3339(),
            created_by: e.created_by,
            expires_at: e.expires_at.map(|t| t.to_rfc3339()),
            reason: e.reason,
        }
    }
}

// ============ Stats DTOs ============

/// Faucet statistics response
#[derive(Debug, Serialize)]
pub struct FaucetStatsResponse {
    pub total_claims: u64,
    pub total_amount_kas: String,
    pub unique_addresses: u64,
    pub claims_last_24h: u64,
    pub amount_last_24h_kas: String,
    pub pending_claims: u64,
    pub failed_claims: u64,
}

impl From<FaucetStats> for FaucetStatsResponse {
    fn from(s: FaucetStats) -> Self {
        Self {
            total_claims: s.total_claims,
            total_amount_kas: format_kas(s.total_amount_sompi),
            unique_addresses: s.unique_addresses,
            claims_last_24h: s.claims_last_24h,
            amount_last_24h_kas: format_kas(s.amount_last_24h_sompi),
            pending_claims: s.pending_claims,
            failed_claims: s.failed_claims,
        }
    }
}

/// Query parameters for claim stats
#[derive(Debug, Deserialize)]
pub struct ClaimStatsQuery {
    /// Period: "hour", "day", "week", "month"
    pub period: Option<String>,
}

impl ClaimStatsQuery {
    /// Parse period string to StatsPeriod
    pub fn parse_period(&self) -> StatsPeriod {
        match self.period.as_deref() {
            Some("hour") => StatsPeriod::Hour,
            Some("week") => StatsPeriod::Week,
            Some("month") => StatsPeriod::Month,
            _ => StatsPeriod::Day,
        }
    }
}

/// Claim statistics response
#[derive(Debug, Serialize)]
pub struct ClaimStatsResponse {
    pub period: String,
    pub claims_count: u64,
    pub total_amount_kas: String,
    pub unique_addresses: u64,
    pub avg_amount_kas: String,
    pub success_rate_percent: f64,
}

impl From<ClaimStats> for ClaimStatsResponse {
    fn from(s: ClaimStats) -> Self {
        Self {
            period: s.period.to_string(),
            claims_count: s.claims_count,
            total_amount_kas: format_kas(s.total_amount_sompi),
            unique_addresses: s.unique_addresses,
            avg_amount_kas: format_kas(s.avg_amount_sompi),
            success_rate_percent: (s.success_rate * 100.0).round(),
        }
    }
}

// ============ Cache DTOs ============

/// Request to clear cache
#[derive(Debug, Deserialize)]
pub struct ClearCacheRequest {
    /// Cache type: "rate_limits", "utxo_locks", "all"
    pub cache_type: String,
}

// ============ Helpers ============

/// Format sompi amount as KAS string
fn format_kas(sompi: u64) -> String {
    let whole = sompi / 100_000_000;
    let frac = sompi % 100_000_000;
    format!("{}.{:08}", whole, frac)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_format_kas() {
        assert_eq!(format_kas(100_000_000), "1.00000000");
        assert_eq!(format_kas(1_234_567_890), "12.34567890");
        assert_eq!(format_kas(0), "0.00000000");
        assert_eq!(format_kas(50_000_000), "0.50000000");
    }

    #[test]
    fn test_claim_stats_query_parse_period() {
        let query = ClaimStatsQuery { period: Some("hour".to_string()) };
        assert!(matches!(query.parse_period(), StatsPeriod::Hour));

        let query = ClaimStatsQuery { period: Some("week".to_string()) };
        assert!(matches!(query.parse_period(), StatsPeriod::Week));

        let query = ClaimStatsQuery { period: None };
        assert!(matches!(query.parse_period(), StatsPeriod::Day));
    }
}
