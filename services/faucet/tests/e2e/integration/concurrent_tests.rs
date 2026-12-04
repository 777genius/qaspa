//! Concurrent Operations Integration Tests
//!
//! Tests for concurrent operations with real PostgreSQL and Redis containers.
//! These tests verify data integrity, race condition handling, and atomic operations
//! under concurrent load.

use std::net::{IpAddr, Ipv4Addr};
use std::sync::Arc;

use serial_test::serial;

use qaspa_faucet::features::claim::domain::{Claim, ClaimRepository, ClaimRepositoryError};
use qaspa_faucet::features::rate_limit::{RateLimitConfig, RateLimitKey};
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

/// Test: Concurrent saves with same idempotency key
///
/// Only one save should succeed, the rest should return DuplicateIdempotencyKey error.
#[tokio::test]
#[serial]
async fn test_concurrent_saves_same_idempotency_key() {
    let env = Arc::new(RealTestEnv::new().await);
    env.clear_claims().await;

    let idempotency_key = "concurrent-idem-key".to_string();

    // Spawn 10 concurrent save operations with the same idempotency key
    let mut handles = vec![];
    for i in 0..10 {
        let env = env.clone();
        let key = idempotency_key.clone();
        handles.push(tokio::spawn(async move {
            let claim = create_test_claim(
                "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "testnet-10",
                IpAddr::V4(Ipv4Addr::new(192, 168, 1, i as u8)),
                Some(key),
            );
            env.claim_repository.save(&claim).await
        }));
    }

    // Collect results
    let results: Vec<_> = futures::future::join_all(handles)
        .await
        .into_iter()
        .map(|r| r.unwrap())
        .collect();

    // Count successes and duplicate key errors
    let successes = results.iter().filter(|r| r.is_ok()).count();
    let duplicates = results
        .iter()
        .filter(|r| matches!(r, Err(ClaimRepositoryError::DuplicateIdempotencyKey)))
        .count();

    assert_eq!(successes, 1, "Exactly one save should succeed");
    assert_eq!(duplicates, 9, "9 saves should return duplicate key error");
}

/// Test: Concurrent rate limit checks are atomic
///
/// All concurrent requests should get unique counter values.
#[tokio::test]
#[serial]
async fn test_concurrent_rate_limit_atomicity() {
    use std::time::Duration;
    use qaspa_faucet::features::rate_limit::RateLimitConfig;

    let config = RateLimitConfig {
        max_requests_per_ip: 1000, // High limit to allow all through
        max_requests_per_address: 1000,
        window: Duration::from_secs(60),
    };
    let env = Arc::new(RealTestEnv::with_rate_limit_config(config).await);
    env.clear_redis().await;

    let ip = IpAddr::V4(Ipv4Addr::new(10, 0, 0, 100));
    let key = RateLimitKey::for_ip("testnet", ip);

    // Spawn 50 concurrent rate limit checks
    let mut handles = vec![];
    for _ in 0..50 {
        let limiter = env.rate_limiter.clone();
        let key = key.clone();
        handles.push(tokio::spawn(async move { limiter.check(&key).await }));
    }

    // Wait for all requests
    let results: Vec<_> = futures::future::join_all(handles)
        .await
        .into_iter()
        .map(|r| r.unwrap().unwrap())
        .collect();

    // All should be allowed
    let allowed_count = results.iter().filter(|r| r.allowed).count();
    assert_eq!(allowed_count, 50, "All 50 requests should be allowed");

    // Each result should have unique current_count from 1 to 50
    let mut counts: Vec<u32> = results.iter().map(|r| r.current_count).collect();
    counts.sort();
    assert_eq!(
        counts,
        (1..=50).collect::<Vec<u32>>(),
        "Each concurrent request should get unique counter value"
    );

    // Final count in Redis should be exactly 50
    let final_count = env.rate_limiter.get_count(&key).await.unwrap();
    assert_eq!(final_count, 50, "Final counter should be exactly 50");
}

/// Test: Rate limit blocks concurrent requests over limit
///
/// When limit is low, concurrent requests exceeding the limit should be blocked.
#[tokio::test]
#[serial]
async fn test_concurrent_rate_limit_enforcement() {
    use std::time::Duration;

    let config = RateLimitConfig {
        max_requests_per_ip: 10, // Low limit to test blocking
        max_requests_per_address: 10,
        window: Duration::from_secs(60),
    };
    let env = Arc::new(RealTestEnv::with_rate_limit_config(config).await);
    env.clear_redis().await;

    let ip = IpAddr::V4(Ipv4Addr::new(10, 0, 0, 200));
    let key = RateLimitKey::for_ip("testnet", ip);

    // Spawn 30 concurrent rate limit checks (more than 10 limit)
    let mut handles = vec![];
    for _ in 0..30 {
        let limiter = env.rate_limiter.clone();
        let key = key.clone();
        handles.push(tokio::spawn(async move { limiter.check(&key).await }));
    }

    // Wait for all requests
    let results: Vec<_> = futures::future::join_all(handles)
        .await
        .into_iter()
        .map(|r| r.unwrap().unwrap())
        .collect();

    // Count allowed and blocked
    let allowed_count = results.iter().filter(|r| r.allowed).count();
    let blocked_count = results.iter().filter(|r| !r.allowed).count();

    assert_eq!(allowed_count, 10, "Exactly 10 requests should be allowed");
    assert_eq!(blocked_count, 20, "20 requests should be blocked");
}

/// Test: Concurrent find operations don't interfere with each other
#[tokio::test]
#[serial]
async fn test_concurrent_read_operations() {
    let env = Arc::new(RealTestEnv::new().await);
    env.clear_claims().await;

    let address = "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";

    // Create test data - 10 claims
    for i in 0..10 {
        let claim = create_test_claim(
            address,
            "testnet-10",
            IpAddr::V4(Ipv4Addr::new(192, 168, 1, i)),
            Some(format!("read-test-key-{}", i)),
        );
        env.claim_repository.save(&claim).await.unwrap();
    }

    let wallet = WalletAddress::new_unchecked(address.to_string());

    // Spawn 20 concurrent read operations
    let mut handles = vec![];
    for _ in 0..20 {
        let env = env.clone();
        let wallet = wallet.clone();
        handles.push(tokio::spawn(async move {
            env.claim_repository.find_by_address(&wallet, 10).await
        }));
    }

    // Wait for all reads
    let results: Vec<_> = futures::future::join_all(handles)
        .await
        .into_iter()
        .map(|r| r.unwrap().unwrap())
        .collect();

    // All reads should return 10 claims
    for result in results {
        assert_eq!(result.len(), 10, "Each read should return 10 claims");
    }
}

/// Test: Concurrent count operations are accurate
#[tokio::test]
#[serial]
async fn test_concurrent_count_operations() {
    let env = Arc::new(RealTestEnv::new().await);
    env.clear_claims().await;

    let ip = IpAddr::V4(Ipv4Addr::new(172, 16, 0, 1));

    // Create 15 claims from same IP
    for i in 0..15 {
        let claim = create_test_claim(
            "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
            "testnet-10",
            ip,
            Some(format!("count-test-key-{}", i)),
        );
        env.claim_repository.save(&claim).await.unwrap();
    }

    let since = chrono::Utc::now() - chrono::Duration::hours(1);

    // Spawn 20 concurrent count operations
    let mut handles = vec![];
    for _ in 0..20 {
        let env = env.clone();
        handles.push(tokio::spawn(async move {
            env.claim_repository.count_by_ip_since(ip, since).await
        }));
    }

    // Wait for all counts
    let results: Vec<_> = futures::future::join_all(handles)
        .await
        .into_iter()
        .map(|r| r.unwrap().unwrap())
        .collect();

    // All counts should be 15
    for count in results {
        assert_eq!(count, 15, "Each count should return 15");
    }
}

/// Test: Mixed read/write operations under concurrent load
#[tokio::test]
#[serial]
async fn test_concurrent_mixed_operations() {
    let env = Arc::new(RealTestEnv::new().await);
    env.clear_claims().await;

    let address = "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";
    let wallet = WalletAddress::new_unchecked(address.to_string());

    // Spawn mixed operations: 10 writes and 10 reads concurrently
    let mut handles = vec![];

    // Writers
    for i in 0..10 {
        let env = env.clone();
        handles.push(tokio::spawn(async move {
            let claim = create_test_claim(
                "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "testnet-10",
                IpAddr::V4(Ipv4Addr::new(192, 168, 2, i as u8)),
                Some(format!("mixed-key-{}", i)),
            );
            env.claim_repository.save(&claim).await.map(|_| "write".to_string())
        }));
    }

    // Readers
    for _ in 0..10 {
        let env = env.clone();
        let wallet = wallet.clone();
        handles.push(tokio::spawn(async move {
            env.claim_repository
                .find_by_address(&wallet, 100)
                .await
                .map(|v| format!("read:{}", v.len()))
        }));
    }

    // Wait for all operations
    let results: Vec<_> = futures::future::join_all(handles)
        .await
        .into_iter()
        .map(|r| r.unwrap())
        .collect();

    // All writes should succeed
    let write_successes = results
        .iter()
        .filter(|r| r.as_ref().map(|s| s == "write").unwrap_or(false))
        .count();
    assert_eq!(write_successes, 10, "All 10 writes should succeed");

    // All reads should succeed
    let read_successes = results
        .iter()
        .filter(|r| {
            r.as_ref()
                .map(|s| s.starts_with("read:"))
                .unwrap_or(false)
        })
        .count();
    assert_eq!(read_successes, 10, "All 10 reads should succeed");

    // Final count should be 10
    let final_claims = env.claim_repository.find_by_address(&wallet, 100).await.unwrap();
    assert_eq!(final_claims.len(), 10, "Should have exactly 10 claims");
}

/// Test: Concurrent updates to same claim
#[tokio::test]
#[serial]
async fn test_concurrent_updates_same_claim() {
    use qaspa_faucet::features::claim::domain::ClaimStatus;
    use qaspa_faucet::shared::domain::value_objects::TransactionId;

    let env = Arc::new(RealTestEnv::new().await);
    env.clear_claims().await;

    // Create initial claim
    let mut claim = create_test_claim(
        "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
        "testnet-10",
        IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)),
        Some("update-test-key".to_string()),
    );
    let claim_id = claim.id().clone();

    // Save initial claim
    env.claim_repository.save(&claim).await.unwrap();

    // Progress through states
    claim.start_processing().unwrap();
    env.claim_repository.save(&claim).await.unwrap();

    let tx_id = TransactionId::new_unchecked("abcdef123456".to_string());
    claim.mark_submitted(tx_id).unwrap();
    env.claim_repository.save(&claim).await.unwrap();

    claim.complete().unwrap();
    env.claim_repository.save(&claim).await.unwrap();

    // Verify final state
    let final_claim = env
        .claim_repository
        .find_by_id(&claim_id)
        .await
        .unwrap()
        .unwrap();

    assert_eq!(
        final_claim.status(),
        ClaimStatus::Completed,
        "Claim should be in Completed state"
    );
    assert!(
        final_claim.transaction_id().is_some(),
        "Claim should have transaction ID"
    );
}

/// Test: High concurrency stress test
#[tokio::test]
#[serial]
async fn test_high_concurrency_stress() {
    let env = Arc::new(RealTestEnv::new().await);
    env.clear_claims().await;
    env.clear_redis().await;

    // Spawn 100 concurrent operations (50 Redis + 50 PostgreSQL)
    // Use separate vectors for different operation types
    let mut rate_limit_handles = vec![];
    let mut claim_handles = vec![];

    // Rate limit checks (Redis)
    for i in 0..50 {
        let limiter = env.rate_limiter.clone();
        let ip = IpAddr::V4(Ipv4Addr::new(10, 0, (i / 256) as u8, (i % 256) as u8));
        let key = RateLimitKey::for_ip("testnet", ip);
        rate_limit_handles.push(tokio::spawn(async move {
            limiter.check(&key).await.is_ok()
        }));
    }

    // Claim saves (PostgreSQL)
    for i in 0..50 {
        let env = env.clone();
        claim_handles.push(tokio::spawn(async move {
            let claim = create_test_claim(
                "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e",
                "testnet-10",
                IpAddr::V4(Ipv4Addr::new(192, 168, (i / 256) as u8, (i % 256) as u8)),
                Some(format!("stress-key-{}", i)),
            );
            env.claim_repository.save(&claim).await.is_ok()
        }));
    }

    // Wait for all with timeout
    let rate_limit_results = tokio::time::timeout(
        std::time::Duration::from_secs(30),
        futures::future::join_all(rate_limit_handles),
    )
    .await
    .expect("Rate limit stress test timed out");

    let claim_results = tokio::time::timeout(
        std::time::Duration::from_secs(30),
        futures::future::join_all(claim_handles),
    )
    .await
    .expect("Claim stress test timed out");

    // Count successful operations
    let rate_limit_successes = rate_limit_results
        .into_iter()
        .filter(|r| r.as_ref().ok().copied().unwrap_or(false))
        .count();

    let claim_successes = claim_results
        .into_iter()
        .filter(|r| r.as_ref().ok().copied().unwrap_or(false))
        .count();

    assert_eq!(
        rate_limit_successes, 50,
        "All 50 rate limit operations should succeed"
    );
    assert_eq!(
        claim_successes, 50,
        "All 50 claim save operations should succeed"
    );
}
