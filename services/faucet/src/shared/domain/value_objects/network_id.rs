//! Network identifier value object

use std::fmt;

use serde::{Deserialize, Serialize};

/// Kaspa network identifier.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum NetworkId {
    /// Production mainnet
    Mainnet,
    /// Test network with version number (e.g., testnet-10)
    Testnet(u8),
    /// Development network
    Devnet,
    /// Simulation network
    Simnet,
}

impl NetworkId {
    /// Parse network ID from string.
    ///
    /// Supports: "mainnet", "devnet", "simnet", "testnet-N"
    pub fn from_string(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "mainnet" => Some(Self::Mainnet),
            "devnet" => Some(Self::Devnet),
            "simnet" => Some(Self::Simnet),
            s if s.starts_with("testnet-") => s
                .strip_prefix("testnet-")
                .and_then(|n| n.parse().ok())
                .map(Self::Testnet),
            _ => None,
        }
    }

    /// Get address prefix for this network.
    pub const fn address_prefix(&self) -> &'static str {
        match self {
            Self::Mainnet => "kaspa",
            Self::Testnet(_) => "kaspatest",
            Self::Devnet => "kaspadev",
            Self::Simnet => "kaspasim",
        }
    }

    /// Check if this is mainnet.
    pub const fn is_mainnet(&self) -> bool {
        matches!(self, Self::Mainnet)
    }

    /// Check if this is a test network (testnet, devnet, simnet).
    pub const fn is_test_network(&self) -> bool {
        !matches!(self, Self::Mainnet)
    }
}

impl fmt::Display for NetworkId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Mainnet => write!(f, "mainnet"),
            Self::Testnet(n) => write!(f, "testnet-{}", n),
            Self::Devnet => write!(f, "devnet"),
            Self::Simnet => write!(f, "simnet"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_from_string() {
        assert_eq!(NetworkId::from_string("mainnet"), Some(NetworkId::Mainnet));
        assert_eq!(NetworkId::from_string("devnet"), Some(NetworkId::Devnet));
        assert_eq!(
            NetworkId::from_string("testnet-10"),
            Some(NetworkId::Testnet(10))
        );
        assert_eq!(NetworkId::from_string("unknown"), None);
    }

    #[test]
    fn test_address_prefix() {
        assert_eq!(NetworkId::Mainnet.address_prefix(), "kaspa");
        assert_eq!(NetworkId::Testnet(10).address_prefix(), "kaspatest");
        assert_eq!(NetworkId::Devnet.address_prefix(), "kaspadev");
    }

    #[test]
    fn test_display() {
        assert_eq!(format!("{}", NetworkId::Mainnet), "mainnet");
        assert_eq!(format!("{}", NetworkId::Testnet(11)), "testnet-11");
    }
}
