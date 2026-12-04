//! Audit action enumeration

use std::fmt;

use serde::{Deserialize, Serialize};

/// Type of audited action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AuditAction {
    /// Claim was requested
    ClaimRequested,
    /// Claim was approved
    ClaimApproved,
    /// Claim was completed
    ClaimCompleted,
    /// Claim failed
    ClaimFailed,
    /// Claim was rejected
    ClaimRejected,
    /// Rate limit check
    RateLimitCheck,
    /// Rate limit exceeded
    RateLimitExceeded,
    /// Captcha verified
    CaptchaVerified,
    /// Captcha failed
    CaptchaFailed,
    /// Transaction submitted
    TransactionSubmitted,
    /// System error
    SystemError,
}

impl AuditAction {
    /// Get string representation.
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::ClaimRequested => "claim_requested",
            Self::ClaimApproved => "claim_approved",
            Self::ClaimCompleted => "claim_completed",
            Self::ClaimFailed => "claim_failed",
            Self::ClaimRejected => "claim_rejected",
            Self::RateLimitCheck => "rate_limit_check",
            Self::RateLimitExceeded => "rate_limit_exceeded",
            Self::CaptchaVerified => "captcha_verified",
            Self::CaptchaFailed => "captcha_failed",
            Self::TransactionSubmitted => "transaction_submitted",
            Self::SystemError => "system_error",
        }
    }

    /// Parse from string.
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "claim_requested" => Some(Self::ClaimRequested),
            "claim_approved" => Some(Self::ClaimApproved),
            "claim_completed" => Some(Self::ClaimCompleted),
            "claim_failed" => Some(Self::ClaimFailed),
            "claim_rejected" => Some(Self::ClaimRejected),
            "rate_limit_check" => Some(Self::RateLimitCheck),
            "rate_limit_exceeded" => Some(Self::RateLimitExceeded),
            "captcha_verified" => Some(Self::CaptchaVerified),
            "captcha_failed" => Some(Self::CaptchaFailed),
            "transaction_submitted" => Some(Self::TransactionSubmitted),
            "system_error" => Some(Self::SystemError),
            _ => None,
        }
    }

    /// Check if this is a success action.
    pub fn is_success(&self) -> bool {
        matches!(
            self,
            Self::ClaimApproved
                | Self::ClaimCompleted
                | Self::CaptchaVerified
                | Self::TransactionSubmitted
                | Self::RateLimitCheck
        )
    }

    /// Check if this is a failure action.
    pub fn is_failure(&self) -> bool {
        matches!(
            self,
            Self::ClaimFailed
                | Self::ClaimRejected
                | Self::RateLimitExceeded
                | Self::CaptchaFailed
                | Self::SystemError
        )
    }
}

impl fmt::Display for AuditAction {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.as_str())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_string_roundtrip() {
        for action in [
            AuditAction::ClaimRequested,
            AuditAction::ClaimCompleted,
            AuditAction::RateLimitExceeded,
        ] {
            let s = action.as_str();
            assert_eq!(AuditAction::parse(s), Some(action));
        }
    }

    #[test]
    fn test_success_failure_flags() {
        assert!(AuditAction::ClaimCompleted.is_success());
        assert!(!AuditAction::ClaimCompleted.is_failure());

        assert!(AuditAction::ClaimFailed.is_failure());
        assert!(!AuditAction::ClaimFailed.is_success());
    }
}
