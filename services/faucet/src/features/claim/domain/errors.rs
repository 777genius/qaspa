//! Claim domain errors

use thiserror::Error;

use super::claim_status::ClaimStatus;

/// Claim-specific domain errors.
#[derive(Debug, Error)]
pub enum ClaimError {
    /// Invalid state transition attempted
    #[error("Invalid status transition: cannot go from {from} to {to}")]
    InvalidTransition { from: ClaimStatus, to: ClaimStatus },

    /// Rate limit exceeded
    #[error("Rate limit exceeded: {0}")]
    RateLimitExceeded(String),

    /// Invalid wallet address
    #[error("Invalid wallet address: {0}")]
    InvalidAddress(String),

    /// Invalid amount
    #[error("Invalid amount: {0}")]
    InvalidAmount(String),

    /// Network not supported or disabled
    #[error("Network not available: {0}")]
    NetworkNotAvailable(String),

    /// Captcha verification failed
    #[error("Captcha verification failed: {0}")]
    CaptchaFailed(String),

    /// Insufficient faucet balance
    #[error("Insufficient faucet balance")]
    InsufficientBalance,

    /// Transaction failed
    #[error("Transaction failed: {0}")]
    TransactionFailed(String),

    /// Invariant violation (programming error)
    #[error("Invariant violation: {0}")]
    Invariant(String),
}

impl ClaimError {
    /// Create an invalid transition error.
    pub fn invalid_transition(from: ClaimStatus, to: ClaimStatus) -> Self {
        Self::InvalidTransition { from, to }
    }

    /// Create a rate limit error.
    pub fn rate_limit_exceeded(message: impl Into<String>) -> Self {
        Self::RateLimitExceeded(message.into())
    }

    /// Create an invalid address error.
    pub fn invalid_address(message: impl Into<String>) -> Self {
        Self::InvalidAddress(message.into())
    }

    /// Create an invalid amount error.
    pub fn invalid_amount(message: impl Into<String>) -> Self {
        Self::InvalidAmount(message.into())
    }

    /// Create a network not available error.
    pub fn network_not_available(network: impl Into<String>) -> Self {
        Self::NetworkNotAvailable(network.into())
    }

    /// Create a captcha failed error.
    pub fn captcha_failed(message: impl Into<String>) -> Self {
        Self::CaptchaFailed(message.into())
    }

    /// Create a transaction failed error.
    pub fn transaction_failed(message: impl Into<String>) -> Self {
        Self::TransactionFailed(message.into())
    }

    /// Create an invariant error.
    pub fn invariant(message: impl Into<String>) -> Self {
        Self::Invariant(message.into())
    }

    /// Check if this is a client error (4xx).
    pub fn is_client_error(&self) -> bool {
        matches!(
            self,
            Self::RateLimitExceeded(_)
                | Self::InvalidAddress(_)
                | Self::InvalidAmount(_)
                | Self::NetworkNotAvailable(_)
                | Self::CaptchaFailed(_)
        )
    }

    /// Check if this is a server error (5xx).
    pub fn is_server_error(&self) -> bool {
        matches!(
            self,
            Self::InsufficientBalance | Self::TransactionFailed(_) | Self::Invariant(_)
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_invalid_transition_error() {
        let err = ClaimError::invalid_transition(ClaimStatus::Pending, ClaimStatus::Completed);
        assert!(err.to_string().contains("pending"));
        assert!(err.to_string().contains("completed"));
    }

    #[test]
    fn test_client_errors() {
        assert!(ClaimError::rate_limit_exceeded("test").is_client_error());
        assert!(ClaimError::invalid_address("test").is_client_error());
        assert!(ClaimError::captcha_failed("test").is_client_error());
        assert!(!ClaimError::InsufficientBalance.is_client_error());
    }

    #[test]
    fn test_server_errors() {
        assert!(ClaimError::InsufficientBalance.is_server_error());
        assert!(ClaimError::transaction_failed("test").is_server_error());
        assert!(!ClaimError::rate_limit_exceeded("test").is_server_error());
    }
}
