//! Base domain errors
//!
//! Common error types shared across domain features.

use thiserror::Error;

/// Base domain error type.
#[derive(Debug, Error)]
pub enum DomainError {
    /// Entity not found
    #[error("Entity not found: {entity_type} with id {id}")]
    NotFound {
        entity_type: &'static str,
        id: String,
    },

    /// Validation error
    #[error("Validation error: {0}")]
    Validation(String),

    /// Business rule violation
    #[error("Business rule violation: {0}")]
    BusinessRule(String),

    /// Invariant violation (programming error)
    #[error("Invariant violation: {0}")]
    Invariant(String),

    /// Concurrent modification detected
    #[error("Concurrent modification detected for {entity_type}")]
    ConcurrentModification { entity_type: &'static str },
}

impl DomainError {
    /// Create a not found error.
    pub fn not_found(entity_type: &'static str, id: impl Into<String>) -> Self {
        Self::NotFound {
            entity_type,
            id: id.into(),
        }
    }

    /// Create a validation error.
    pub fn validation(message: impl Into<String>) -> Self {
        Self::Validation(message.into())
    }

    /// Create a business rule violation error.
    pub fn business_rule(message: impl Into<String>) -> Self {
        Self::BusinessRule(message.into())
    }

    /// Create an invariant violation error.
    pub fn invariant(message: impl Into<String>) -> Self {
        Self::Invariant(message.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_not_found_error() {
        let err = DomainError::not_found("Claim", "claim-123");
        assert!(err.to_string().contains("Claim"));
        assert!(err.to_string().contains("claim-123"));
    }

    #[test]
    fn test_validation_error() {
        let err = DomainError::validation("Invalid amount");
        assert!(err.to_string().contains("Invalid amount"));
    }

    #[test]
    fn test_business_rule_error() {
        let err = DomainError::business_rule("Daily limit exceeded");
        assert!(err.to_string().contains("Daily limit exceeded"));
    }
}
