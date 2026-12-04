//! Claim DTOs
//!
//! Request and response types for claim HTTP endpoints.

use serde::{Deserialize, Serialize};
use validator::Validate;

use crate::features::claim::application::services::ClaimResponse as ServiceResponse;

/// Request to claim funds from faucet
#[derive(Debug, Clone, Deserialize, Validate)]
pub struct ClaimRequest {
    /// Wallet address to send funds to
    #[validate(length(min = 60, max = 80, message = "Invalid address length"))]
    pub address: String,

    /// CAPTCHA token for verification
    /// SECURITY: Uses custom validator to prevent bypass via omitted field (#[serde(default)])
    #[serde(default)]
    #[validate(custom(function = "validate_captcha_token"))]
    pub captcha_token: String,

    /// Optional idempotency key to prevent duplicate claims
    /// Must be alphanumeric with hyphens/underscores, max 128 chars
    #[serde(default)]
    #[validate(custom(function = "validate_idempotency_key"))]
    pub idempotency_key: Option<String>,
}

/// Validate CAPTCHA token: must be non-empty and max 4096 chars
/// SECURITY: Explicit check prevents bypass when field is omitted in JSON request
fn validate_captcha_token(token: &str) -> Result<(), validator::ValidationError> {
    if token.is_empty() {
        return Err(validator::ValidationError::new("captcha_token_required"));
    }
    if token.len() > 4096 {
        return Err(validator::ValidationError::new("captcha_token_too_long"));
    }
    Ok(())
}

/// Validate idempotency key format: alphanumeric, hyphens, underscores only, max 128 chars
fn validate_idempotency_key(key: &str) -> Result<(), validator::ValidationError> {
    if key.len() > 128 {
        return Err(validator::ValidationError::new("idempotency_key_too_long"));
    }
    if key.is_empty() {
        return Err(validator::ValidationError::new("idempotency_key_empty"));
    }
    // Only allow alphanumeric, hyphens, and underscores
    for c in key.chars() {
        if !c.is_ascii_alphanumeric() && c != '-' && c != '_' {
            return Err(validator::ValidationError::new("idempotency_key_invalid_char"));
        }
    }
    Ok(())
}

/// Response for successful claim
#[derive(Debug, Clone, Serialize)]
pub struct ClaimResponseDto {
    /// Unique claim ID
    pub claim_id: String,
    /// Transaction ID (if completed)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub transaction_id: Option<String>,
    /// Amount in sompi
    pub amount: u64,
    /// Formatted amount (e.g., "1.00 KAS")
    pub amount_formatted: String,
    /// Claim status
    pub status: String,
    /// Human-readable message
    pub message: String,
}

impl ClaimResponseDto {
    /// Create from service response
    pub fn from_service(response: ServiceResponse) -> Self {
        let amount_kas = response.amount.as_sompi() as f64 / 100_000_000.0;
        Self {
            claim_id: response.claim_id.to_string(),
            transaction_id: response.tx_id,
            amount: response.amount.as_sompi(),
            amount_formatted: format!("{:.8} KAS", amount_kas),
            status: format!("{:?}", response.status).to_lowercase(),
            message: response.message,
        }
    }
}

/// Claim history item
#[derive(Debug, Clone, Serialize)]
pub struct ClaimHistoryItem {
    /// Unique claim ID
    pub claim_id: String,
    /// Transaction ID (if completed)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub transaction_id: Option<String>,
    /// Amount in sompi
    pub amount: u64,
    /// Formatted amount
    pub amount_formatted: String,
    /// Claim status
    pub status: String,
    /// Creation timestamp (ISO 8601)
    pub created_at: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_claim_request_validation_valid() {
        let request = ClaimRequest {
            address: "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq".to_string(),
            captcha_token: "token".to_string(),
            idempotency_key: None,
        };
        assert!(request.validate().is_ok());
    }

    #[test]
    fn test_claim_request_validation_too_short() {
        let request = ClaimRequest {
            address: "kaspa:short".to_string(),
            captcha_token: "token".to_string(),
            idempotency_key: None,
        };
        assert!(request.validate().is_err());
    }

    #[test]
    fn test_idempotency_key_valid() {
        let request = ClaimRequest {
            address: "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq".to_string(),
            captcha_token: "token".to_string(),
            idempotency_key: Some("abc-123_XYZ".to_string()),
        };
        assert!(request.validate().is_ok());
    }

    #[test]
    fn test_idempotency_key_too_long() {
        let long_key = "a".repeat(129);
        let request = ClaimRequest {
            address: "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq".to_string(),
            captcha_token: "token".to_string(),
            idempotency_key: Some(long_key),
        };
        assert!(request.validate().is_err());
    }

    #[test]
    fn test_idempotency_key_invalid_chars() {
        let request = ClaimRequest {
            address: "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq".to_string(),
            captcha_token: "token".to_string(),
            idempotency_key: Some("key with spaces!@#".to_string()),
        };
        assert!(request.validate().is_err());
    }

    #[test]
    fn test_captcha_token_empty_fails() {
        let request = ClaimRequest {
            address: "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq".to_string(),
            captcha_token: "".to_string(),
            idempotency_key: None,
        };
        assert!(request.validate().is_err());
    }
}
