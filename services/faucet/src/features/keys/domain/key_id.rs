//! Key identifier value object

use serde::{Deserialize, Serialize};
use std::fmt;

/// Unique identifier for a key version.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct KeyId(String);

impl KeyId {
    /// Create a new key ID for a network and version.
    pub fn new(network: &str, version: u32) -> Self {
        Self(format!("{}_v{}", network, version))
    }

    /// Get the key ID as a string slice.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for KeyId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_key_id_creation() {
        let id = KeyId::new("testnet", 1);
        assert_eq!(id.as_str(), "testnet_v1");
        assert_eq!(id.to_string(), "testnet_v1");
    }

    #[test]
    fn test_key_id_equality() {
        let id1 = KeyId::new("testnet", 1);
        let id2 = KeyId::new("testnet", 1);
        let id3 = KeyId::new("testnet", 2);

        assert_eq!(id1, id2);
        assert_ne!(id1, id3);
    }
}
