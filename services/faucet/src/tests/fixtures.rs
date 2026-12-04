//! Test fixtures and helpers
//!
//! Provides common test data and utilities.

use std::net::IpAddr;

use crate::shared::domain::value_objects::{Amount, NetworkId, WalletAddress};

/// Create a test wallet address for given network
pub fn test_address(network: &str) -> WalletAddress {
    let prefix = match network {
        "mainnet" => "kaspa",
        "testnet" | "testnet-10" | "testnet-11" => "kaspatest",
        "devnet" => "kaspadev",
        "simnet" => "kaspasim",
        _ => "kaspadev",
    };

    // Valid Kaspa address format
    let address = format!(
        "{}:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        prefix
    );

    WalletAddress::new_unchecked(address)
}

/// Create a test amount
pub fn test_amount(sompi: u64) -> Amount {
    Amount::from_sompi(sompi)
}

/// Create a default test amount (1 KAS)
#[allow(dead_code)]
pub fn default_amount() -> Amount {
    Amount::from_sompi(100_000_000)
}

/// Create a test IP address
pub fn test_ip() -> IpAddr {
    "192.168.1.100".parse().unwrap()
}

/// Create a test IP address from string
#[allow(dead_code)]
pub fn ip_from_str(ip: &str) -> IpAddr {
    ip.parse().unwrap()
}

/// Create a test network ID
#[allow(dead_code)]
pub fn test_network_id() -> NetworkId {
    NetworkId::Devnet
}

/// Create a test network ID for testnet
#[allow(dead_code)]
pub fn testnet_network_id() -> NetworkId {
    NetworkId::Testnet(10)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_address_mainnet() {
        let addr = test_address("mainnet");
        assert!(addr.as_str().starts_with("kaspa:"));
    }

    #[test]
    fn test_address_testnet() {
        let addr = test_address("testnet");
        assert!(addr.as_str().starts_with("kaspatest:"));
    }

    #[test]
    fn test_address_devnet() {
        let addr = test_address("devnet");
        assert!(addr.as_str().starts_with("kaspadev:"));
    }

    #[test]
    fn test_amount_sompi() {
        let amount = test_amount(100_000_000);
        assert_eq!(amount.as_sompi(), 100_000_000);
    }

    #[test]
    fn test_default_ip() {
        let ip = test_ip();
        assert_eq!(ip.to_string(), "192.168.1.100");
    }
}
