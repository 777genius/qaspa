//! Key management errors

use thiserror::Error;

/// Errors that can occur during key management operations.
#[derive(Debug, Error)]
pub enum KeyError {
    /// Network not found
    #[error("Network not found: {0}")]
    NetworkNotFound(String),

    /// Key not found
    #[error("Key not found: {0}")]
    KeyNotFound(String),

    /// Invalid key format
    #[error("Invalid key format: {0}")]
    InvalidKey(String),

    /// Rotation not ready (no secondary key)
    #[error("Rotation not ready: {0}")]
    RotationNotReady(String),

    /// Key provider error
    #[error("Provider error: {0}")]
    Provider(String),

    /// Internal lock error (should never happen in normal operation)
    #[error("Internal error: lock poisoned")]
    LockPoisoned,

    /// Too many networks registered (DoS protection)
    #[error("Too many networks registered (max: {0})")]
    TooManyNetworks(usize),
}
