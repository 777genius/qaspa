//! Cache Port (Interface)
//!
//! Defines the interface for caching operations.
//! Implementations are in the infrastructure layer.

use std::time::Duration;

use async_trait::async_trait;
use shaku::Interface;

/// Cache port - interface for caching operations.
///
/// This is a domain port - implementations are in infrastructure layer.
#[async_trait]
pub trait CachePort: Interface + Send + Sync {
    /// Get a value from cache.
    async fn get(&self, key: &str) -> Result<Option<String>, CacheError>;

    /// Set a value in cache with optional TTL.
    async fn set(&self, key: &str, value: &str, ttl: Option<Duration>) -> Result<(), CacheError>;

    /// Delete a key from cache.
    async fn delete(&self, key: &str) -> Result<bool, CacheError>;

    /// Increment a counter and return new value.
    async fn incr(&self, key: &str) -> Result<i64, CacheError>;

    /// Increment a counter with TTL (set TTL only if key is new).
    async fn incr_with_ttl(&self, key: &str, ttl: Duration) -> Result<i64, CacheError>;

    /// Check if key exists.
    async fn exists(&self, key: &str) -> Result<bool, CacheError>;

    /// Set TTL on existing key.
    async fn expire(&self, key: &str, ttl: Duration) -> Result<bool, CacheError>;

    /// Get remaining TTL.
    async fn ttl(&self, key: &str) -> Result<Option<Duration>, CacheError>;

    /// Check if cache is healthy.
    async fn is_healthy(&self) -> bool;
}

/// Cache operation errors.
#[derive(Debug, Clone, thiserror::Error)]
pub enum CacheError {
    /// Connection to cache failed
    #[error("Connection failed: {0}")]
    ConnectionFailed(String),

    /// Cache operation failed
    #[error("Operation failed: {0}")]
    OperationFailed(String),

    /// Serialization/deserialization error
    #[error("Serialization error: {0}")]
    SerializationError(String),

    /// Key not found (for operations that require existing key)
    #[error("Key not found: {0}")]
    KeyNotFound(String),
}

impl CacheError {
    pub fn connection_failed(msg: impl Into<String>) -> Self {
        Self::ConnectionFailed(msg.into())
    }

    pub fn operation_failed(msg: impl Into<String>) -> Self {
        Self::OperationFailed(msg.into())
    }

    pub fn serialization_error(msg: impl Into<String>) -> Self {
        Self::SerializationError(msg.into())
    }

    pub fn key_not_found(key: impl Into<String>) -> Self {
        Self::KeyNotFound(key.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_messages() {
        let err = CacheError::connection_failed("timeout");
        assert!(err.to_string().contains("timeout"));

        let err = CacheError::key_not_found("mykey");
        assert!(err.to_string().contains("mykey"));
    }
}
