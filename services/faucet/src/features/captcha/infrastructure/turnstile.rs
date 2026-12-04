//! Cloudflare Turnstile Client
//!
//! Implements CaptchaVerifierPort using Cloudflare Turnstile.

use std::net::IpAddr;
use std::time::Duration;

use async_trait::async_trait;
use reqwest::Client;
use tokio::time::timeout;
use serde::{Deserialize, Serialize};
use shaku::Component;
use tracing::{debug, error, info, warn};

use crate::features::captcha::application::ports::{
    CaptchaConfig, CaptchaError, CaptchaVerifierPort, CaptchaVerifyResult,
};

/// Cloudflare Turnstile verification endpoint.
const TURNSTILE_VERIFY_URL: &str = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/// Timeout for Turnstile API calls (HTTP client level).
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

/// Explicit timeout wrapper for captcha verification.
/// SECURITY: Ensures we never hang indefinitely even if HTTP client timeout fails.
const VERIFY_TIMEOUT: Duration = Duration::from_secs(15);

/// Turnstile client implementation.
#[derive(Component)]
#[shaku(interface = CaptchaVerifierPort)]
pub struct TurnstileClient {
    /// HTTP client for API calls.
    #[shaku(default)]
    client: Client,

    /// Turnstile configuration.
    #[shaku(default)]
    config: CaptchaConfig,
}

impl TurnstileClient {
    /// Create a new Turnstile client with configuration.
    ///
    /// # Errors
    ///
    /// Returns error if HTTP client cannot be built with timeout configuration.
    pub fn new(config: CaptchaConfig) -> Result<Self, CaptchaError> {
        let client = Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .build()
            .map_err(|e| {
                CaptchaError::service_error(format!(
                    "Failed to build HTTP client for CAPTCHA verification: {}",
                    e
                ))
            })?;

        Ok(Self { client, config })
    }

    /// Create a new Turnstile client with a pre-built HTTP client.
    /// Useful for testing or when sharing a client.
    pub fn with_client(client: Client, config: CaptchaConfig) -> Self {
        Self { client, config }
    }
}

/// Turnstile verification request.
#[derive(Debug, Serialize)]
struct TurnstileRequest<'a> {
    /// The secret key for the site.
    secret: &'a str,
    /// The token from the client widget.
    response: &'a str,
    /// The user's IP address (optional).
    #[serde(skip_serializing_if = "Option::is_none")]
    remoteip: Option<String>,
}

/// Turnstile verification response.
#[derive(Debug, Deserialize)]
struct TurnstileResponse {
    /// Whether the verification was successful.
    success: bool,
    /// Error codes if verification failed.
    #[serde(default, rename = "error-codes")]
    error_codes: Vec<String>,
    /// Challenge timestamp.
    #[serde(rename = "challenge_ts")]
    challenge_ts: Option<String>,
    /// The hostname of the site where the challenge was solved.
    hostname: Option<String>,
}

#[async_trait]
impl CaptchaVerifierPort for TurnstileClient {
    async fn verify(
        &self,
        token: &str,
        remote_ip: Option<IpAddr>,
    ) -> Result<CaptchaVerifyResult, CaptchaError> {
        // Check if CAPTCHA is disabled
        if !self.config.enabled {
            debug!("CAPTCHA verification is disabled, allowing request");
            return Ok(CaptchaVerifyResult::success());
        }

        // Validate token
        if token.is_empty() {
            return Err(CaptchaError::MissingToken);
        }

        if token.len() > 2048 {
            return Err(CaptchaError::invalid_token("Token too long"));
        }

        // SECURITY: Wrap entire verification in explicit timeout
        // This is defense-in-depth in case HTTP client timeout fails
        timeout(VERIFY_TIMEOUT, self.verify_internal(token, remote_ip))
            .await
            .map_err(|_| {
                error!("CAPTCHA verification timed out after {:?}", VERIFY_TIMEOUT);
                CaptchaError::timeout("Verification timed out")
            })?
    }

    async fn is_healthy(&self) -> bool {
        if !self.config.enabled {
            return true;
        }

        // Simple health check - just verify we can reach the API
        match self.client.get(TURNSTILE_VERIFY_URL).send().await {
            Ok(response) => {
                // Any response (even 405 Method Not Allowed) means the service is reachable
                debug!("Turnstile health check response: {}", response.status());
                true
            }
            Err(e) => {
                warn!("Turnstile health check failed: {}", e);
                false
            }
        }
    }
}

impl TurnstileClient {
    /// Internal verification logic (called with timeout wrapper).
    async fn verify_internal(
        &self,
        token: &str,
        remote_ip: Option<IpAddr>,
    ) -> Result<CaptchaVerifyResult, CaptchaError> {
        debug!("Verifying Turnstile token (length: {})", token.len());

        // Build request
        let request = TurnstileRequest {
            secret: &self.config.secret_key,
            response: token,
            remoteip: remote_ip.map(|ip| ip.to_string()),
        };

        // Send verification request
        let response = self
            .client
            .post(TURNSTILE_VERIFY_URL)
            .form(&request)
            .send()
            .await
            .map_err(|e| {
                error!("Turnstile API request failed: {}", e);
                CaptchaError::network_error(e.to_string())
            })?;

        // Check HTTP status
        if !response.status().is_success() {
            let status = response.status();
            let body = match response.text().await {
                Ok(text) => text,
                Err(e) => {
                    warn!("Failed to read error response body: {}", e);
                    format!("<failed to read body: {}>", e)
                }
            };
            // Truncate body to prevent log flooding and potential sensitive data exposure
            const MAX_LOG_BODY_LEN: usize = 200;
            let truncated_body = if body.len() > MAX_LOG_BODY_LEN {
                format!("{}...[truncated]", &body[..MAX_LOG_BODY_LEN])
            } else {
                body
            };
            error!("Turnstile API returned error status: {} - {}", status, truncated_body);
            return Err(CaptchaError::service_error(format!(
                "HTTP {}: verification failed",
                status
            )));
        }

        // Parse response
        let turnstile_response: TurnstileResponse = response.json().await.map_err(|e| {
            error!("Failed to parse Turnstile response: {}", e);
            CaptchaError::service_error(e.to_string())
        })?;

        // Build result
        let result = CaptchaVerifyResult {
            success: turnstile_response.success,
            error_codes: turnstile_response.error_codes.clone(),
            challenge_ts: turnstile_response.challenge_ts,
            hostname: turnstile_response.hostname,
        };

        if result.success {
            info!("Turnstile verification successful");
        } else {
            warn!(
                "Turnstile verification failed: {:?}",
                turnstile_response.error_codes
            );
        }

        Ok(result)
    }
}

/// Mock CAPTCHA verifier for testing.
#[cfg(test)]
pub mod test_support {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};

    /// Mock CAPTCHA verifier that always succeeds or fails based on configuration.
    pub struct MockCaptchaVerifier {
        should_succeed: AtomicBool,
        is_enabled: bool,
    }

    impl MockCaptchaVerifier {
        pub fn always_succeed() -> Self {
            Self {
                should_succeed: AtomicBool::new(true),
                is_enabled: true,
            }
        }

        pub fn always_fail() -> Self {
            Self {
                should_succeed: AtomicBool::new(false),
                is_enabled: true,
            }
        }

        pub fn disabled() -> Self {
            Self {
                should_succeed: AtomicBool::new(true),
                is_enabled: false,
            }
        }

        pub fn set_success(&self, success: bool) {
            self.should_succeed.store(success, Ordering::SeqCst);
        }
    }

    #[async_trait]
    impl CaptchaVerifierPort for MockCaptchaVerifier {
        async fn verify(
            &self,
            token: &str,
            _remote_ip: Option<IpAddr>,
        ) -> Result<CaptchaVerifyResult, CaptchaError> {
            if !self.is_enabled {
                return Ok(CaptchaVerifyResult::success());
            }

            if token.is_empty() {
                return Err(CaptchaError::MissingToken);
            }

            if self.should_succeed.load(Ordering::SeqCst) {
                Ok(CaptchaVerifyResult::success())
            } else {
                Ok(CaptchaVerifyResult::failure(vec![
                    "invalid-input-response".to_string(),
                ]))
            }
        }

        async fn is_healthy(&self) -> bool {
            true
        }
    }
}

#[cfg(test)]
mod tests {
    use super::test_support::MockCaptchaVerifier;
    use super::*;

    #[tokio::test]
    async fn test_mock_captcha_success() {
        let verifier = MockCaptchaVerifier::always_succeed();
        let result = verifier.verify("test-token", None).await.unwrap();
        assert!(result.is_valid());
    }

    #[tokio::test]
    async fn test_mock_captcha_failure() {
        let verifier = MockCaptchaVerifier::always_fail();
        let result = verifier.verify("test-token", None).await.unwrap();
        assert!(!result.is_valid());
    }

    #[tokio::test]
    async fn test_mock_captcha_missing_token() {
        let verifier = MockCaptchaVerifier::always_succeed();
        let result = verifier.verify("", None).await;
        assert!(matches!(result, Err(CaptchaError::MissingToken)));
    }

    #[tokio::test]
    async fn test_mock_captcha_disabled() {
        let verifier = MockCaptchaVerifier::disabled();
        let result = verifier.verify("", None).await.unwrap();
        assert!(result.is_valid());
    }
}
