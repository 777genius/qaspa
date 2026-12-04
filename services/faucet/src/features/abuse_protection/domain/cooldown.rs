//! Progressive Cooldown Value Objects

use std::time::Duration;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Cooldown calculation result.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CooldownInfo {
    /// Whether user is currently in cooldown
    pub in_cooldown: bool,
    /// When the cooldown expires (if in cooldown)
    pub cooldown_until: Option<DateTime<Utc>>,
    /// Remaining cooldown duration
    pub remaining: Duration,
    /// Number of claims in current period
    pub claim_count: u32,
    /// Next cooldown duration (after next claim)
    pub next_cooldown: Duration,
}

impl CooldownInfo {
    /// Create info when not in cooldown.
    pub fn not_in_cooldown(claim_count: u32, next_cooldown: Duration) -> Self {
        Self {
            in_cooldown: false,
            cooldown_until: None,
            remaining: Duration::ZERO,
            claim_count,
            next_cooldown,
        }
    }

    /// Create info when in cooldown.
    pub fn in_cooldown(until: DateTime<Utc>, claim_count: u32, next_cooldown: Duration) -> Self {
        let now = Utc::now();
        let remaining = if until > now {
            (until - now).to_std().unwrap_or(Duration::ZERO)
        } else {
            Duration::ZERO
        };

        Self {
            in_cooldown: remaining > Duration::ZERO,
            cooldown_until: Some(until),
            remaining,
            claim_count,
            next_cooldown,
        }
    }
}

/// Progressive cooldown calculator.
///
/// Calculates cooldown duration based on number of claims.
/// Uses exponential backoff: base_duration * 2^(claim_count - 1)
#[derive(Debug, Clone)]
pub struct CooldownCalculator {
    /// Base cooldown duration (for first claim)
    base_duration: Duration,
    /// Maximum cooldown duration
    max_duration: Duration,
    /// Multiplier for exponential growth
    multiplier: f64,
    /// Maximum exponent (limits growth)
    max_exponent: u32,
}

impl CooldownCalculator {
    /// Create a new cooldown calculator.
    pub fn new(
        base_duration: Duration,
        max_duration: Duration,
        multiplier: f64,
        max_exponent: u32,
    ) -> Self {
        Self {
            base_duration,
            max_duration,
            multiplier,
            max_exponent,
        }
    }

    /// Calculate cooldown duration for given claim count.
    ///
    /// # Formula
    ///
    /// `cooldown = base_duration * multiplier^min(claim_count - 1, max_exponent)`
    ///
    /// # Examples
    ///
    /// With base=1h, multiplier=2, max_exponent=5:
    /// - 1st claim: 1 hour
    /// - 2nd claim: 2 hours
    /// - 3rd claim: 4 hours
    /// - 4th claim: 8 hours
    /// - 5th claim: 16 hours
    /// - 6th+ claim: 32 hours (capped)
    pub fn calculate(&self, claim_count: u32) -> Duration {
        if claim_count == 0 {
            return Duration::ZERO;
        }

        let exponent = (claim_count.saturating_sub(1)).min(self.max_exponent);
        let multiplied = self.multiplier.powi(exponent as i32);
        let cooldown_secs = (self.base_duration.as_secs_f64() * multiplied).min(
            self.max_duration.as_secs_f64()
        );

        Duration::from_secs_f64(cooldown_secs)
    }

    /// Get base duration.
    pub fn base_duration(&self) -> Duration {
        self.base_duration
    }

    /// Get max duration.
    pub fn max_duration(&self) -> Duration {
        self.max_duration
    }
}

impl Default for CooldownCalculator {
    fn default() -> Self {
        Self {
            base_duration: Duration::from_secs(3600), // 1 hour
            max_duration: Duration::from_secs(86400), // 24 hours
            multiplier: 2.0,
            max_exponent: 5,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cooldown_calculator_default() {
        let calc = CooldownCalculator::default();

        // 0 claims = no cooldown
        assert_eq!(calc.calculate(0), Duration::ZERO);

        // 1st claim = 1 hour
        assert_eq!(calc.calculate(1), Duration::from_secs(3600));

        // 2nd claim = 2 hours
        assert_eq!(calc.calculate(2), Duration::from_secs(7200));

        // 3rd claim = 4 hours
        assert_eq!(calc.calculate(3), Duration::from_secs(14400));

        // 4th claim = 8 hours
        assert_eq!(calc.calculate(4), Duration::from_secs(28800));

        // 5th claim = 16 hours
        assert_eq!(calc.calculate(5), Duration::from_secs(57600));

        // 6th claim = 32 hours, but capped at 24 hours
        assert_eq!(calc.calculate(6), Duration::from_secs(86400));

        // 100th claim = still capped at 24 hours
        assert_eq!(calc.calculate(100), Duration::from_secs(86400));
    }

    #[test]
    fn test_cooldown_info_not_in_cooldown() {
        let info = CooldownInfo::not_in_cooldown(3, Duration::from_secs(3600));
        assert!(!info.in_cooldown);
        assert!(info.cooldown_until.is_none());
        assert_eq!(info.remaining, Duration::ZERO);
        assert_eq!(info.claim_count, 3);
    }

    #[test]
    fn test_cooldown_info_in_cooldown() {
        let until = Utc::now() + chrono::Duration::hours(1);
        let info = CooldownInfo::in_cooldown(until, 2, Duration::from_secs(7200));
        assert!(info.in_cooldown);
        assert!(info.cooldown_until.is_some());
        assert!(info.remaining.as_secs() > 3500); // ~1 hour
        assert_eq!(info.claim_count, 2);
    }
}
