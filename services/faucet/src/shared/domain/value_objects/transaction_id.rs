//! Transaction ID value object

use std::fmt;

use serde::{Deserialize, Serialize};

/// Kaspa transaction identifier.
///
/// Immutable value object representing a transaction hash.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct TransactionId(String);

impl TransactionId {
    /// Expected length of a transaction ID (64 hex characters).
    pub const EXPECTED_LENGTH: usize = 64;

    /// Create new transaction ID with validation.
    ///
    /// # Errors
    ///
    /// Returns error if transaction ID format is invalid.
    pub fn new(id: impl Into<String>) -> Result<Self, TransactionIdError> {
        let id = id.into();
        Self::validate(&id)?;
        Ok(Self(id))
    }

    /// Create without validation (for internal/test use only).
    ///
    /// # Safety
    ///
    /// Caller must ensure the transaction ID is valid.
    pub fn new_unchecked(id: impl Into<String>) -> Self {
        Self(id.into())
    }

    /// Validate transaction ID format.
    fn validate(id: &str) -> Result<(), TransactionIdError> {
        // Check length (64 hex characters)
        if id.len() != Self::EXPECTED_LENGTH {
            return Err(TransactionIdError::InvalidLength {
                expected: Self::EXPECTED_LENGTH,
                actual: id.len(),
            });
        }

        // Check for valid hex characters
        if !id.chars().all(|c| c.is_ascii_hexdigit()) {
            return Err(TransactionIdError::InvalidFormat);
        }

        Ok(())
    }

    /// Get transaction ID as string slice.
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Get shortened display form (first 8 + last 8 characters).
    pub fn short(&self) -> String {
        if self.0.len() >= 16 {
            format!("{}...{}", &self.0[..8], &self.0[self.0.len() - 8..])
        } else {
            self.0.clone()
        }
    }
}

impl fmt::Display for TransactionId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl AsRef<str> for TransactionId {
    fn as_ref(&self) -> &str {
        &self.0
    }
}

/// Transaction ID validation error.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum TransactionIdError {
    #[error("Invalid transaction ID length: expected {expected}, got {actual}")]
    InvalidLength { expected: usize, actual: usize },

    #[error("Invalid transaction ID format: must be hexadecimal")]
    InvalidFormat,
}

#[cfg(test)]
mod tests {
    use super::*;

    const VALID_TX_ID: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    #[test]
    fn test_valid_transaction_id() {
        let result = TransactionId::new(VALID_TX_ID);
        assert!(result.is_ok());
        let tx_id = result.unwrap();
        assert_eq!(tx_id.as_str(), VALID_TX_ID);
    }

    #[test]
    fn test_valid_uppercase() {
        let upper = "0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF";
        let result = TransactionId::new(upper);
        assert!(result.is_ok());
    }

    #[test]
    fn test_invalid_length_short() {
        let result = TransactionId::new("0123456789abcdef");
        assert!(matches!(
            result,
            Err(TransactionIdError::InvalidLength {
                expected: 64,
                actual: 16
            })
        ));
    }

    #[test]
    fn test_invalid_length_long() {
        let long = format!("{}0", VALID_TX_ID);
        let result = TransactionId::new(long);
        assert!(matches!(
            result,
            Err(TransactionIdError::InvalidLength {
                expected: 64,
                actual: 65
            })
        ));
    }

    #[test]
    fn test_invalid_characters() {
        // 64 characters with 'g' (not valid hex) in position 16
        let invalid = "0123456789abcdefg123456789abcdef0123456789abcdef0123456789abcdef";
        let result = TransactionId::new(invalid);
        assert!(matches!(result, Err(TransactionIdError::InvalidFormat)));
    }

    #[test]
    fn test_short_display() {
        let tx_id = TransactionId::new_unchecked(VALID_TX_ID);
        assert_eq!(tx_id.short(), "01234567...89abcdef");
    }

    #[test]
    fn test_display() {
        let tx_id = TransactionId::new_unchecked(VALID_TX_ID);
        assert_eq!(format!("{}", tx_id), VALID_TX_ID);
    }
}
