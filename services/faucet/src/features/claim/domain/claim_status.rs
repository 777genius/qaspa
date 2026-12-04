//! Claim status enumeration

use std::fmt;

use serde::{Deserialize, Serialize};

/// Status of a faucet claim.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ClaimStatus {
    /// Claim is pending processing
    Pending,
    /// Claim is being processed
    Processing,
    /// Transaction has been submitted
    Submitted,
    /// Claim completed successfully
    Completed,
    /// Claim has failed
    Failed,
    /// Claim was rejected (rate limit, validation, etc.)
    Rejected,
}

impl ClaimStatus {
    /// Check if claim is in a terminal state.
    pub fn is_terminal(&self) -> bool {
        matches!(self, Self::Completed | Self::Failed | Self::Rejected)
    }

    /// Check if claim is still being processed.
    pub fn is_processing(&self) -> bool {
        matches!(self, Self::Pending | Self::Processing | Self::Submitted)
    }

    /// Check if claim was successful.
    pub fn is_success(&self) -> bool {
        matches!(self, Self::Completed)
    }

    /// Check if transition to another status is valid.
    pub fn can_transition_to(&self, next: ClaimStatus) -> bool {
        match self {
            Self::Pending => matches!(next, Self::Processing | Self::Rejected | Self::Failed),
            Self::Processing => matches!(next, Self::Submitted | Self::Failed),
            Self::Submitted => matches!(next, Self::Completed | Self::Failed),
            Self::Completed | Self::Failed | Self::Rejected => false,
        }
    }

    /// Get database string representation.
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Processing => "processing",
            Self::Submitted => "submitted",
            Self::Completed => "completed",
            Self::Failed => "failed",
            Self::Rejected => "rejected",
        }
    }

    /// Parse from database string.
    pub fn parse(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "pending" => Some(Self::Pending),
            "processing" => Some(Self::Processing),
            "submitted" => Some(Self::Submitted),
            "completed" => Some(Self::Completed),
            "failed" => Some(Self::Failed),
            "rejected" => Some(Self::Rejected),
            _ => None,
        }
    }
}

impl Default for ClaimStatus {
    fn default() -> Self {
        Self::Pending
    }
}

impl fmt::Display for ClaimStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.as_str())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_terminal_states() {
        assert!(!ClaimStatus::Pending.is_terminal());
        assert!(!ClaimStatus::Processing.is_terminal());
        assert!(!ClaimStatus::Submitted.is_terminal());
        assert!(ClaimStatus::Completed.is_terminal());
        assert!(ClaimStatus::Failed.is_terminal());
        assert!(ClaimStatus::Rejected.is_terminal());
    }

    #[test]
    fn test_valid_transitions() {
        assert!(ClaimStatus::Pending.can_transition_to(ClaimStatus::Processing));
        assert!(ClaimStatus::Pending.can_transition_to(ClaimStatus::Rejected));
        assert!(ClaimStatus::Processing.can_transition_to(ClaimStatus::Submitted));
        assert!(ClaimStatus::Submitted.can_transition_to(ClaimStatus::Completed));
        assert!(ClaimStatus::Submitted.can_transition_to(ClaimStatus::Failed));
    }

    #[test]
    fn test_invalid_transitions() {
        assert!(!ClaimStatus::Pending.can_transition_to(ClaimStatus::Completed));
        assert!(!ClaimStatus::Completed.can_transition_to(ClaimStatus::Failed));
        assert!(!ClaimStatus::Failed.can_transition_to(ClaimStatus::Pending));
    }

    #[test]
    fn test_string_roundtrip() {
        for status in [
            ClaimStatus::Pending,
            ClaimStatus::Processing,
            ClaimStatus::Submitted,
            ClaimStatus::Completed,
            ClaimStatus::Failed,
            ClaimStatus::Rejected,
        ] {
            let s = status.as_str();
            assert_eq!(ClaimStatus::parse(s), Some(status));
        }
    }

    #[test]
    fn test_display() {
        assert_eq!(format!("{}", ClaimStatus::Pending), "pending");
        assert_eq!(format!("{}", ClaimStatus::Completed), "completed");
    }
}
