//! Kaspa wallet address value object

use std::fmt;

use serde::{Deserialize, Serialize};

/// Kaspa wallet address value object.
///
/// Validates address format on construction.
/// Addresses must have prefix: kaspa:, kaspatest:, kaspadev:, or kaspasim:
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct WalletAddress(String);

impl WalletAddress {
    /// Create new wallet address with validation.
    ///
    /// # Errors
    ///
    /// Returns error if address format is invalid.
    pub fn new(address: impl Into<String>) -> Result<Self, WalletAddressError> {
        let address = address.into();
        Self::validate(&address)?;
        Ok(Self(address))
    }

    /// Create without validation (for internal/test use only).
    ///
    /// # Safety
    ///
    /// Caller must ensure the address is valid.
    pub fn new_unchecked(address: impl Into<String>) -> Self {
        Self(address.into())
    }

    /// Validate address format.
    fn validate(address: &str) -> Result<(), WalletAddressError> {
        // Split by colon - address must have exactly one colon
        let (prefix, payload) = address
            .split_once(':')
            .ok_or(WalletAddressError::InvalidPrefix)?;

        // Check prefix
        if !matches!(prefix, "kaspa" | "kaspatest" | "kaspadev" | "kaspasim") {
            return Err(WalletAddressError::InvalidPrefix);
        }

        // Check length (Kaspa addresses are typically 61-70 chars)
        if address.len() < 60 || address.len() > 80 {
            return Err(WalletAddressError::InvalidLength);
        }

        // Check for valid characters in payload
        if payload.is_empty() || !payload.chars().all(|c| c.is_ascii_alphanumeric()) {
            return Err(WalletAddressError::InvalidFormat);
        }

        Ok(())
    }

    /// Get address as string slice.
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Get network prefix (kaspa, kaspatest, kaspadev, kaspasim).
    ///
    /// # Note
    ///
    /// Always returns a valid prefix since WalletAddress is validated on construction.
    pub fn network_prefix(&self) -> &str {
        // Safe: validated addresses always have a colon
        self.0.split_once(':').map(|(prefix, _)| prefix).unwrap_or("kaspa")
    }

    /// Check if address belongs to mainnet.
    pub fn is_mainnet(&self) -> bool {
        self.0.starts_with("kaspa:")
    }

    /// Check if address belongs to testnet.
    pub fn is_testnet(&self) -> bool {
        self.0.starts_with("kaspatest:")
    }

    /// Check if address belongs to devnet.
    pub fn is_devnet(&self) -> bool {
        self.0.starts_with("kaspadev:")
    }
}

impl fmt::Display for WalletAddress {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl AsRef<str> for WalletAddress {
    fn as_ref(&self) -> &str {
        &self.0
    }
}

/// Wallet address validation error.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum WalletAddressError {
    #[error("Invalid address prefix, expected kaspa:/kaspatest:/kaspadev:/kaspasim:")]
    InvalidPrefix,

    #[error("Invalid address length")]
    InvalidLength,

    #[error("Invalid address format")]
    InvalidFormat,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_valid_mainnet_address() {
        let result = WalletAddress::new(
            "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        );
        assert!(result.is_ok());
        let addr = result.unwrap();
        assert_eq!(addr.network_prefix(), "kaspa");
        assert!(addr.is_mainnet());
    }

    #[test]
    fn test_valid_testnet_address() {
        let result = WalletAddress::new(
            "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        );
        assert!(result.is_ok());
        assert_eq!(result.unwrap().network_prefix(), "kaspatest");
    }

    #[test]
    fn test_valid_devnet_address() {
        let result = WalletAddress::new(
            "kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        );
        assert!(result.is_ok());
        let addr = result.unwrap();
        assert!(addr.is_devnet());
    }

    #[test]
    fn test_invalid_prefix() {
        let result = WalletAddress::new("bitcoin:someaddress");
        assert!(matches!(result, Err(WalletAddressError::InvalidPrefix)));
    }

    #[test]
    fn test_too_short() {
        let result = WalletAddress::new("kaspa:short");
        assert!(matches!(result, Err(WalletAddressError::InvalidLength)));
    }
}
