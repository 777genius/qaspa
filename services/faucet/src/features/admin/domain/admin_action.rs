//! Admin action value object
//!
//! Represents different types of admin operations for audit logging.

use serde::{Deserialize, Serialize};
use std::fmt;

/// Admin action types for audit logging.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdminAction {
    /// Reset rate limit for IP or address
    RateLimitReset {
        target: String,
        target_type: TargetType,
    },
    /// Add entry to whitelist
    WhitelistAdd {
        entry: String,
        entry_type: TargetType,
    },
    /// Remove entry from whitelist
    WhitelistRemove { entry: String },
    /// Clear cache
    CacheClear { cache_type: CacheType },
    /// View statistics (for audit trail)
    StatsView { stat_type: String },
}

/// Target type for rate limits and whitelist.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TargetType {
    /// IP address
    Ip,
    /// Wallet address
    Address,
}

impl fmt::Display for TargetType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            TargetType::Ip => write!(f, "ip"),
            TargetType::Address => write!(f, "address"),
        }
    }
}

/// Cache type for clearing operations.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CacheType {
    /// Rate limit cache only
    RateLimits,
    /// UTXO locks only
    UtxoLocks,
    /// All caches
    All,
}

impl fmt::Display for CacheType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            CacheType::RateLimits => write!(f, "rate_limits"),
            CacheType::UtxoLocks => write!(f, "utxo_locks"),
            CacheType::All => write!(f, "all"),
        }
    }
}

impl fmt::Display for AdminAction {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AdminAction::RateLimitReset { target, target_type } => {
                write!(f, "rate_limit_reset:{}:{}", target_type, target)
            }
            AdminAction::WhitelistAdd { entry, entry_type } => {
                write!(f, "whitelist_add:{}:{}", entry_type, entry)
            }
            AdminAction::WhitelistRemove { entry } => {
                write!(f, "whitelist_remove:{}", entry)
            }
            AdminAction::CacheClear { cache_type } => {
                write!(f, "cache_clear:{}", cache_type)
            }
            AdminAction::StatsView { stat_type } => {
                write!(f, "stats_view:{}", stat_type)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_admin_action_display() {
        let action = AdminAction::RateLimitReset {
            target: "127.0.0.1".to_string(),
            target_type: TargetType::Ip,
        };
        assert_eq!(action.to_string(), "rate_limit_reset:ip:127.0.0.1");
    }

    #[test]
    fn test_cache_type_display() {
        assert_eq!(CacheType::RateLimits.to_string(), "rate_limits");
        assert_eq!(CacheType::All.to_string(), "all");
    }

    #[test]
    fn test_target_type_display() {
        assert_eq!(TargetType::Ip.to_string(), "ip");
        assert_eq!(TargetType::Address.to_string(), "address");
    }
}
