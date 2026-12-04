//! Captcha Verifier Port
//!
//! Defines the interface for CAPTCHA verification.

use std::net::IpAddr;

use async_trait::async_trait;
use shaku::Interface;
use thiserror::Error;

/// CAPTCHA verification port.
#[async_trait]
pub trait CaptchaVerifierPort: Interface + Send + Sync {
    /// Verify a CAPTCHA token.
    ///
    /// # Arguments
    /// * `token` - The CAPTCHA response token from the client
    /// * `remote_ip` - Optional client IP address for additional verification
    ///
    /// # Returns
    /// * `Ok(true)` - Token is valid
    /// * `Ok(false)` - Token is invalid
    /// * `Err(_)` - Verification failed due to error
    async fn verify(
        &self,
        token: &str,
        remote_ip: Option<IpAddr>,
    ) -> Result<CaptchaVerifyResult, CaptchaError>;

    /// Check if the CAPTCHA service is healthy.
    async fn is_healthy(&self) -> bool;
}

/// Result of CAPTCHA verification.
#[derive(Debug, Clone)]
pub struct CaptchaVerifyResult {
    /// Whether the token is valid.
    pub success: bool,
    /// Error codes if verification failed.
    pub error_codes: Vec<String>,
    /// Challenge timestamp (if provided by service).
    pub challenge_ts: Option<String>,
    /// Hostname where the challenge was solved.
    pub hostname: Option<String>,
}

impl CaptchaVerifyResult {
    /// Create a successful result.
    pub fn success() -> Self {
        Self {
            success: true,
            error_codes: vec![],
            challenge_ts: None,
            hostname: None,
        }
    }

    /// Create a failed result.
    pub fn failure(error_codes: Vec<String>) -> Self {
        Self {
            success: false,
            error_codes,
            challenge_ts: None,
            hostname: None,
        }
    }

    /// Check if verification was successful.
    pub fn is_valid(&self) -> bool {
        self.success
    }
}

/// CAPTCHA verification errors.
#[derive(Debug, Clone, Error)]
pub enum CaptchaError {
    /// Token is missing or empty.
    #[error("Missing CAPTCHA token")]
    MissingToken,

    /// Token format is invalid.
    #[error("Invalid token format: {0}")]
    InvalidToken(String),

    /// Network error during verification.
    #[error("Network error: {0}")]
    NetworkError(String),

    /// Service returned an error response.
    #[error("Service error: {0}")]
    ServiceError(String),

    /// CAPTCHA is disabled in configuration.
    #[error("CAPTCHA verification is disabled")]
    Disabled,

    /// Verification timed out.
    #[error("Verification timeout: {0}")]
    Timeout(String),
}

impl CaptchaError {
    pub fn network_error(msg: impl Into<String>) -> Self {
        Self::NetworkError(msg.into())
    }

    pub fn service_error(msg: impl Into<String>) -> Self {
        Self::ServiceError(msg.into())
    }

    pub fn invalid_token(msg: impl Into<String>) -> Self {
        Self::InvalidToken(msg.into())
    }

    pub fn timeout(msg: impl Into<String>) -> Self {
        Self::Timeout(msg.into())
    }
}

/// CAPTCHA configuration.
#[derive(Debug, Clone)]
pub struct CaptchaConfig {
    /// Whether CAPTCHA verification is enabled.
    pub enabled: bool,
    /// Turnstile secret key.
    pub secret_key: String,
    /// Turnstile site key (for client-side).
    pub site_key: String,
}

impl Default for CaptchaConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            secret_key: String::new(),
            site_key: String::new(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_verify_result_success() {
        let result = CaptchaVerifyResult::success();
        assert!(result.is_valid());
        assert!(result.error_codes.is_empty());
    }

    #[test]
    fn test_verify_result_failure() {
        let result = CaptchaVerifyResult::failure(vec!["invalid-input-response".to_string()]);
        assert!(!result.is_valid());
        assert!(!result.error_codes.is_empty());
    }

    #[test]
    fn test_error_messages() {
        let err = CaptchaError::network_error("timeout");
        assert!(err.to_string().contains("timeout"));

        let err = CaptchaError::MissingToken;
        assert!(err.to_string().contains("Missing"));
    }
}
