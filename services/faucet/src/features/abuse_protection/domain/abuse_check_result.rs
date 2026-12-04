//! Abuse Check Result Value Object

use std::fmt;

use serde::{Deserialize, Serialize};

use super::{CooldownInfo, IpReputationResult};

/// Result of comprehensive abuse check.
#[derive(Debug, Clone)]
pub struct AbuseCheckResult {
    /// Whether the request is allowed
    pub allowed: bool,
    /// IP reputation result
    pub ip_reputation: Option<IpReputationResult>,
    /// Cooldown information
    pub cooldown: Option<CooldownInfo>,
    /// Daily claims count
    pub daily_claims: u32,
    /// Weekly claims count
    pub weekly_claims: u32,
    /// Daily limit
    pub daily_limit: u32,
    /// Weekly limit
    pub weekly_limit: u32,
    /// Denial reason if not allowed
    pub denial_reason: Option<AbuseCheckDenialReason>,
}

/// Reason for abuse check denial.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AbuseCheckDenialReason {
    /// Daily claim limit exceeded
    DailyLimitExceeded {
        current: u32,
        limit: u32,
    },
    /// Weekly claim limit exceeded
    WeeklyLimitExceeded {
        current: u32,
        limit: u32,
    },
    /// Progressive cooldown active
    CooldownActive {
        remaining_seconds: u64,
    },
    /// IP is from VPN/Proxy/Tor
    AnonymousIp {
        reason: String,
    },
    /// IP has high risk score
    HighRiskIp {
        score: u8,
    },
    /// IP is from blocked country
    BlockedCountry {
        country: String,
    },
}

impl AbuseCheckDenialReason {
    /// Get user-friendly error message.
    pub fn message(&self) -> String {
        match self {
            Self::DailyLimitExceeded { current, limit } => {
                format!(
                    "Daily claim limit reached ({}/{}). Please try again tomorrow.",
                    current, limit
                )
            }
            Self::WeeklyLimitExceeded { current, limit } => {
                format!(
                    "Weekly claim limit reached ({}/{}). Please try again next week.",
                    current, limit
                )
            }
            Self::CooldownActive { remaining_seconds } => {
                let hours = remaining_seconds / 3600;
                let minutes = (remaining_seconds % 3600) / 60;
                if hours > 0 {
                    format!(
                        "Please wait {} hours and {} minutes before your next claim.",
                        hours, minutes
                    )
                } else {
                    format!("Please wait {} minutes before your next claim.", minutes)
                }
            }
            Self::AnonymousIp { reason } => {
                format!("Request blocked: {}", reason)
            }
            Self::HighRiskIp { score } => {
                format!("Request blocked due to suspicious IP activity (score: {})", score)
            }
            Self::BlockedCountry { country } => {
                format!("Claims are not available in {}", country)
            }
        }
    }

    /// Get error code for API response.
    pub fn error_code(&self) -> &'static str {
        match self {
            Self::DailyLimitExceeded { .. } => "DAILY_LIMIT_EXCEEDED",
            Self::WeeklyLimitExceeded { .. } => "WEEKLY_LIMIT_EXCEEDED",
            Self::CooldownActive { .. } => "COOLDOWN_ACTIVE",
            Self::AnonymousIp { .. } => "ANONYMOUS_IP_BLOCKED",
            Self::HighRiskIp { .. } => "HIGH_RISK_IP",
            Self::BlockedCountry { .. } => "BLOCKED_COUNTRY",
        }
    }
}

impl fmt::Display for AbuseCheckDenialReason {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.message())
    }
}

impl AbuseCheckResult {
    /// Create an allowed result.
    pub fn allowed(
        ip_reputation: Option<IpReputationResult>,
        cooldown: Option<CooldownInfo>,
        daily_claims: u32,
        weekly_claims: u32,
        daily_limit: u32,
        weekly_limit: u32,
    ) -> Self {
        Self {
            allowed: true,
            ip_reputation,
            cooldown,
            daily_claims,
            weekly_claims,
            daily_limit,
            weekly_limit,
            denial_reason: None,
        }
    }

    /// Create a denied result.
    pub fn denied(
        reason: AbuseCheckDenialReason,
        ip_reputation: Option<IpReputationResult>,
        cooldown: Option<CooldownInfo>,
        daily_claims: u32,
        weekly_claims: u32,
        daily_limit: u32,
        weekly_limit: u32,
    ) -> Self {
        Self {
            allowed: false,
            ip_reputation,
            cooldown,
            daily_claims,
            weekly_claims,
            daily_limit,
            weekly_limit,
            denial_reason: Some(reason),
        }
    }

    /// Get remaining daily claims.
    pub fn remaining_daily(&self) -> u32 {
        self.daily_limit.saturating_sub(self.daily_claims)
    }

    /// Get remaining weekly claims.
    pub fn remaining_weekly(&self) -> u32 {
        self.weekly_limit.saturating_sub(self.weekly_claims)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_abuse_check_result_allowed() {
        let result = AbuseCheckResult::allowed(None, None, 2, 5, 10, 20);
        assert!(result.allowed);
        assert!(result.denial_reason.is_none());
        assert_eq!(result.remaining_daily(), 8);
        assert_eq!(result.remaining_weekly(), 15);
    }

    #[test]
    fn test_abuse_check_result_denied() {
        let reason = AbuseCheckDenialReason::DailyLimitExceeded {
            current: 10,
            limit: 10,
        };
        let result = AbuseCheckResult::denied(reason, None, None, 10, 15, 10, 20);
        assert!(!result.allowed);
        assert!(result.denial_reason.is_some());
        assert_eq!(result.remaining_daily(), 0);
    }

    #[test]
    fn test_denial_reason_messages() {
        let daily = AbuseCheckDenialReason::DailyLimitExceeded {
            current: 5,
            limit: 5,
        };
        assert!(daily.message().contains("Daily"));
        assert_eq!(daily.error_code(), "DAILY_LIMIT_EXCEEDED");

        let cooldown = AbuseCheckDenialReason::CooldownActive {
            remaining_seconds: 3700,
        };
        assert!(cooldown.message().contains("1 hours"));
        assert_eq!(cooldown.error_code(), "COOLDOWN_ACTIVE");

        let vpn = AbuseCheckDenialReason::AnonymousIp {
            reason: "VPN detected".to_string(),
        };
        assert!(vpn.message().contains("VPN"));
    }
}
