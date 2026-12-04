//! Claim Persistence Integration Tests
//!
//! Tests for claim persistence with real PostgreSQL container.
//! These tests verify database operations, idempotency, and query behavior.

use std::net::{IpAddr, Ipv4Addr};

use chrono::{Duration, Utc};
use serial_test::serial;

use qaspa_faucet::features::claim::domain::{Claim, ClaimRepository, ClaimRepositoryError};
use qaspa_faucet::shared::domain::value_objects::{Amount, NetworkId, WalletAddress};

use crate::common::RealTestEnv;

/// Helper to create a test claim
fn create_test_claim(
    address: &str,
    network: &str,
    ip: IpAddr,
    idempotency_key: Option<String>,
) -> Claim {
    let wallet = WalletAddress::new_unchecked(address.to_string());
    let network_id = NetworkId::from_string(network).expect("Invalid network");
    let amount = Amount::from_sompi(100_000_000); // 1 KAS

    Claim::new(wallet, amount, network_id, ip, idempotency_key)
}

/// Test: Save and retrieve claim by ID
#[tokio::test]
#[serial]
async fn test_save_and_find_by_id() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let claim = create_test_claim(
        "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        "testnet-10",
        IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)),
        None,
    );

    let claim_id = claim.id().clone();

    // Save claim
    env.claim_repository.save(&claim).await.unwrap();

    // Find by ID
    let found = env
        .claim_repository
        .find_by_id(&claim_id)
        .await
        .unwrap();

    assert!(found.is_some(), "Claim should be found");
    let found = found.unwrap();
    assert_eq!(found.id(), &claim_id);
    assert_eq!(found.wallet_address().as_str(), claim.wallet_address().as_str());
}

/// Test: Find by idempotency key
#[tokio::test]
#[serial]
async fn test_find_by_idempotency_key() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let idempotency_key = "test-idem-key-12345";
    let claim = create_test_claim(
        "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        "testnet-10",
        IpAddr::V4(Ipv4Addr::new(192, 168, 1, 2)),
        Some(idempotency_key.to_string()),
    );

    env.claim_repository.save(&claim).await.unwrap();

    // Find by idempotency key
    let found = env
        .claim_repository
        .find_by_idempotency_key(idempotency_key)
        .await
        .unwrap();

    assert!(found.is_some(), "Claim should be found by idempotency key");
    assert_eq!(found.unwrap().id(), claim.id());
}

/// Test: Duplicate idempotency key returns error
#[tokio::test]
#[serial]
async fn test_duplicate_idempotency_key_error() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let idempotency_key = "duplicate-key-test";

    // Create and save first claim
    let claim1 = create_test_claim(
        "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        "testnet-10",
        IpAddr::V4(Ipv4Addr::new(192, 168, 1, 10)),
        Some(idempotency_key.to_string()),
    );
    env.claim_repository.save(&claim1).await.unwrap();

    // Create second claim with same idempotency key
    let claim2 = create_test_claim(
        "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        "testnet-10",
        IpAddr::V4(Ipv4Addr::new(192, 168, 1, 11)),
        Some(idempotency_key.to_string()),
    );

    // Should return duplicate error
    let result = env.claim_repository.save(&claim2).await;

    assert!(result.is_err(), "Should fail with duplicate key");
    assert!(
        matches!(result.unwrap_err(), ClaimRepositoryError::DuplicateIdempotencyKey),
        "Should be DuplicateIdempotencyKey error"
    );
}

/// Test: Find claims by address
#[tokio::test]
#[serial]
async fn test_find_by_address() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let address = "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";
    let wallet = WalletAddress::new_unchecked(address.to_string());

    // Create multiple claims for same address
    for i in 0..5 {
        let claim = create_test_claim(
            address,
            "testnet-10",
            IpAddr::V4(Ipv4Addr::new(192, 168, 1, i)),
            Some(format!("key-{}", i)),
        );
        env.claim_repository.save(&claim).await.unwrap();
    }

    // Find by address
    let found = env
        .claim_repository
        .find_by_address(&wallet, 10)
        .await
        .unwrap();

    assert_eq!(found.len(), 5, "Should find 5 claims");

    // Test limit
    let found = env
        .claim_repository
        .find_by_address(&wallet, 3)
        .await
        .unwrap();

    assert_eq!(found.len(), 3, "Should respect limit of 3");
}

/// Test: Count claims by IP since timestamp
#[tokio::test]
#[serial]
async fn test_count_by_ip_since() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let ip = IpAddr::V4(Ipv4Addr::new(10, 0, 0, 1));

    // Create claims from this IP
    for i in 0..3 {
        let claim = create_test_claim(
            "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
            "testnet-10",
            ip,
            Some(format!("ip-key-{}", i)),
        );
        env.claim_repository.save(&claim).await.unwrap();
    }

    // Count claims in last hour
    let since = Utc::now() - Duration::hours(1);
    let count = env.claim_repository.count_by_ip_since(ip, since).await.unwrap();

    assert_eq!(count, 3, "Should count 3 claims from IP");

    // Count with future timestamp should be 0
    let future = Utc::now() + Duration::hours(1);
    let count = env.claim_repository.count_by_ip_since(ip, future).await.unwrap();

    assert_eq!(count, 0, "Should count 0 claims in future");
}

/// Test: Count claims by address since timestamp
#[tokio::test]
#[serial]
async fn test_count_by_address_since() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let address = "kaspatest:qpv0v5eggkdhq3j8vqcjx9jm7dh7n0znzxlg8q4jn8qpnl0nqvqwq5s2luvz";
    let wallet = WalletAddress::new_unchecked(address.to_string());

    // Create claims for this address
    for i in 0..4 {
        let claim = create_test_claim(
            address,
            "testnet-10",
            IpAddr::V4(Ipv4Addr::new(192, 168, i, 1)),
            Some(format!("addr-key-{}", i)),
        );
        env.claim_repository.save(&claim).await.unwrap();
    }

    // Count claims in last hour
    let since = Utc::now() - Duration::hours(1);
    let count = env
        .claim_repository
        .count_by_address_since(&wallet, since)
        .await
        .unwrap();

    assert_eq!(count, 4, "Should count 4 claims for address");
}

/// Test: Get recent claims for network
#[tokio::test]
#[serial]
async fn test_get_recent_claims() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    // Create claims for testnet-10
    for i in 0..5 {
        let claim = create_test_claim(
            "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
            "testnet-10",
            IpAddr::V4(Ipv4Addr::new(192, 168, 1, i)),
            Some(format!("recent-key-{}", i)),
        );
        env.claim_repository.save(&claim).await.unwrap();
    }

    // Create claims for mainnet
    for i in 0..3 {
        let claim = create_test_claim(
            "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
            "mainnet",
            IpAddr::V4(Ipv4Addr::new(10, 0, 0, i)),
            Some(format!("mainnet-key-{}", i)),
        );
        env.claim_repository.save(&claim).await.unwrap();
    }

    // Get recent testnet-10 claims
    let testnet_claims = env
        .claim_repository
        .get_recent_claims("testnet-10", 10)
        .await
        .unwrap();

    assert_eq!(testnet_claims.len(), 5, "Should get 5 testnet-10 claims");

    // Get recent mainnet claims
    let mainnet_claims = env
        .claim_repository
        .get_recent_claims("mainnet", 10)
        .await
        .unwrap();

    assert_eq!(mainnet_claims.len(), 3, "Should get 3 mainnet claims");
}

/// Test: Count claims today
#[tokio::test]
#[serial]
async fn test_count_claims_today() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    // Create claims for testnet-10
    for i in 0..7 {
        let claim = create_test_claim(
            "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
            "testnet-10",
            IpAddr::V4(Ipv4Addr::new(192, 168, 1, i)),
            Some(format!("today-key-{}", i)),
        );
        env.claim_repository.save(&claim).await.unwrap();
    }

    // Count today's claims
    let count = env.claim_repository.count_claims_today("testnet-10").await.unwrap();

    assert_eq!(count, 7, "Should count 7 claims today");
}

/// Test: Update existing claim (upsert)
#[tokio::test]
#[serial]
async fn test_update_claim() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let mut claim = create_test_claim(
        "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        "testnet-10",
        IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)),
        Some("update-test-key".to_string()),
    );

    let claim_id = claim.id().clone();

    // Save initial claim
    env.claim_repository.save(&claim).await.unwrap();

    // Update claim status (using domain methods)
    // First mark as processing
    claim.start_processing().unwrap();
    env.claim_repository.save(&claim).await.unwrap();

    // Then mark as submitted with transaction ID
    let tx_id = qaspa_faucet::shared::domain::value_objects::TransactionId::new_unchecked(
        "1234567890abcdef".to_string(),
    );
    claim.mark_submitted(tx_id).unwrap();
    env.claim_repository.save(&claim).await.unwrap();

    // Finally complete
    claim.complete().unwrap();
    env.claim_repository.save(&claim).await.unwrap();

    // Verify update
    let found = env
        .claim_repository
        .find_by_id(&claim_id)
        .await
        .unwrap()
        .unwrap();

    assert!(found.transaction_id().is_some(), "Should have transaction ID");
    assert_eq!(
        found.status(),
        qaspa_faucet::features::claim::domain::ClaimStatus::Completed,
        "Should be completed"
    );
}

/// Test: Find non-existent claim returns None
#[tokio::test]
#[serial]
async fn test_find_non_existent_claim() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let fake_id = qaspa_faucet::features::claim::domain::ClaimId::new();

    let found = env.claim_repository.find_by_id(&fake_id).await.unwrap();

    assert!(found.is_none(), "Should not find non-existent claim");
}

/// Test: Find by non-existent idempotency key returns None
#[tokio::test]
#[serial]
async fn test_find_by_nonexistent_idempotency_key() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let found = env
        .claim_repository
        .find_by_idempotency_key("nonexistent-key")
        .await
        .unwrap();

    assert!(found.is_none(), "Should not find claim with non-existent key");
}

/// Test: Claims without idempotency key can be saved
#[tokio::test]
#[serial]
async fn test_save_claim_without_idempotency_key() {
    let env = RealTestEnv::new().await;
    env.clear_claims().await;

    let claim = create_test_claim(
        "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        "testnet-10",
        IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)),
        None, // No idempotency key
    );

    // Should save successfully
    let result = env.claim_repository.save(&claim).await;
    assert!(result.is_ok(), "Should save claim without idempotency key");

    // Should be findable by ID
    let found = env.claim_repository.find_by_id(claim.id()).await.unwrap();
    assert!(found.is_some());
}
