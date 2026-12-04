//! Test fixtures and constants
//!
//! Provides test data for E2E tests.

use rand::Rng;

/// Valid testnet address (p2sh format)
pub const VALID_TESTNET_ADDRESS: &str =
    "kaspatest:pqurku3scltvs66ludqnr4lvhzlqj7yanzustuh2n7vxhe8l5wtsv9srdy0l4";

/// Valid mainnet address
pub const VALID_MAINNET_ADDRESS: &str =
    "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";

/// Valid devnet address
pub const VALID_DEVNET_ADDRESS: &str =
    "kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";

/// Test CAPTCHA token that passes verification
pub const VALID_CAPTCHA_TOKEN: &str = "test-captcha-token-valid-12345";

/// Test CAPTCHA token that fails verification
pub const INVALID_CAPTCHA_TOKEN: &str = "invalid-token";

/// Test admin token for admin endpoints
pub const TEST_ADMIN_TOKEN: &str = "test-admin-token-secret-e2e-12345";

/// Default test IP address
pub const DEFAULT_TEST_IP: &str = "192.168.1.100";

/// Generate a random testnet address for testing
pub fn random_testnet_address() -> String {
    let mut rng = rand::thread_rng();
    let random_suffix: String = (0..50)
        .map(|_| {
            let idx = rng.gen_range(0..36);
            if idx < 10 {
                (b'0' + idx) as char
            } else {
                (b'a' + idx - 10) as char
            }
        })
        .collect();
    format!("kaspatest:q{}", random_suffix)
}

/// Generate a random devnet address for testing
pub fn random_devnet_address() -> String {
    let mut rng = rand::thread_rng();
    let random_suffix: String = (0..50)
        .map(|_| {
            let idx = rng.gen_range(0..36);
            if idx < 10 {
                (b'0' + idx) as char
            } else {
                (b'a' + idx - 10) as char
            }
        })
        .collect();
    format!("kaspadev:q{}", random_suffix)
}

/// Generate a random idempotency key
pub fn random_idempotency_key() -> String {
    uuid::Uuid::new_v4().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_random_testnet_address() {
        let addr = random_testnet_address();
        assert!(addr.starts_with("kaspatest:q"));
        assert!(addr.len() > 20);
    }

    #[test]
    fn test_random_devnet_address() {
        let addr = random_devnet_address();
        assert!(addr.starts_with("kaspadev:q"));
    }
}
