//! Rate Limiting Integration Tests
//!
//! Tests for rate limiting with real Redis container.
//! These tests verify the actual Redis-based rate limiting behavior.

use std::net::{IpAddr, Ipv4Addr};
use std::time::Duration;

use serial_test::serial;

use qaspa_faucet::features::rate_limit::{RateLimitConfig, RateLimitKey, RateLimiter};

use crate::common::RealTestEnv;

/// Test: Rate limiter correctly increments counter in Redis
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_counter_increment() {
    let env = RealTestEnv::new().await;
    env.clear_redis().await;

    let key = RateLimitKey::for_ip("testnet", IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)));

    // First request
    let result = env.rate_limiter.check(&key).await.unwrap();
    assert!(result.allowed, "First request should be allowed");
    assert_eq!(result.current_count, 1, "Counter should be 1");

    // Second request
    let result = env.rate_limiter.check(&key).await.unwrap();
    assert!(result.allowed, "Second request should be allowed");
    assert_eq!(result.current_count, 2, "Counter should be 2");

    // Third request
    let result = env.rate_limiter.check(&key).await.unwrap();
    assert!(result.allowed, "Third request should be allowed");
    assert_eq!(result.current_count, 3, "Counter should be 3");
}

/// Test: Rate limiter blocks when limit is exceeded
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_exceeded() {
    let config = RateLimitConfig {
        max_requests_per_ip: 3,
        max_requests_per_address: 2,
        window: Duration::from_secs(60),
    };
    let env = RealTestEnv::with_rate_limit_config(config).await;
    env.clear_redis().await;

    let ip = IpAddr::V4(Ipv4Addr::new(10, 0, 0, 1));
    let key = RateLimitKey::for_ip("testnet", ip);

    // Make 3 requests (at limit)
    for i in 1..=3 {
        let result = env.rate_limiter.check(&key).await.unwrap();
        assert!(result.allowed, "Request {} should be allowed", i);
    }

    // 4th request should be denied
    let result = env.rate_limiter.check(&key).await.unwrap();
    assert!(!result.allowed, "4th request should be denied");
    assert!(result.is_exceeded(), "Should indicate limit exceeded");
}

/// Test: Different IPs have separate rate limits
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_separate_ips() {
    let config = RateLimitConfig {
        max_requests_per_ip: 2,
        max_requests_per_address: 2,
        window: Duration::from_secs(60),
    };
    let env = RealTestEnv::with_rate_limit_config(config).await;
    env.clear_redis().await;

    let ip1 = IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1));
    let ip2 = IpAddr::V4(Ipv4Addr::new(192, 168, 1, 2));

    let key1 = RateLimitKey::for_ip("testnet", ip1);
    let key2 = RateLimitKey::for_ip("testnet", ip2);

    // Exhaust IP1 limit
    for _ in 0..2 {
        env.rate_limiter.check(&key1).await.unwrap();
    }

    // IP1 should be blocked
    let result = env.rate_limiter.check(&key1).await.unwrap();
    assert!(!result.allowed, "IP1 should be blocked");

    // IP2 should still be allowed
    let result = env.rate_limiter.check(&key2).await.unwrap();
    assert!(result.allowed, "IP2 should still be allowed");
}

/// Test: Address-based rate limiting
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_by_address() {
    let config = RateLimitConfig {
        max_requests_per_ip: 10,
        max_requests_per_address: 2,
        window: Duration::from_secs(60),
    };
    let env = RealTestEnv::with_rate_limit_config(config).await;
    env.clear_redis().await;

    let address = "kaspatest:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e";
    let key = RateLimitKey::for_address("testnet", address);

    // Make 2 requests (at limit)
    for i in 1..=2 {
        let result = env.rate_limiter.check(&key).await.unwrap();
        assert!(result.allowed, "Request {} should be allowed", i);
    }

    // 3rd request should be denied
    let result = env.rate_limiter.check(&key).await.unwrap();
    assert!(!result.allowed, "3rd request should be denied");
}

/// Test: Different networks have separate rate limits
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_separate_networks() {
    let config = RateLimitConfig {
        max_requests_per_ip: 2,
        max_requests_per_address: 2,
        window: Duration::from_secs(60),
    };
    let env = RealTestEnv::with_rate_limit_config(config).await;
    env.clear_redis().await;

    let ip = IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1));

    let testnet_key = RateLimitKey::for_ip("testnet", ip);
    let mainnet_key = RateLimitKey::for_ip("mainnet", ip);

    // Exhaust testnet limit
    for _ in 0..2 {
        env.rate_limiter.check(&testnet_key).await.unwrap();
    }

    // Testnet should be blocked
    let result = env.rate_limiter.check(&testnet_key).await.unwrap();
    assert!(!result.allowed, "Testnet should be blocked");

    // Mainnet should still be allowed (different network)
    let result = env.rate_limiter.check(&mainnet_key).await.unwrap();
    assert!(result.allowed, "Mainnet should still be allowed");
}

/// Test: Rate limit reset works
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_reset() {
    let config = RateLimitConfig {
        max_requests_per_ip: 2,
        max_requests_per_address: 2,
        window: Duration::from_secs(60),
    };
    let env = RealTestEnv::with_rate_limit_config(config).await;
    env.clear_redis().await;

    let ip = IpAddr::V4(Ipv4Addr::new(192, 168, 1, 100));
    let key = RateLimitKey::for_ip("testnet", ip);

    // Exhaust limit
    for _ in 0..2 {
        env.rate_limiter.check(&key).await.unwrap();
    }

    // Should be blocked
    let result = env.rate_limiter.check(&key).await.unwrap();
    assert!(!result.allowed);

    // Reset
    env.rate_limiter.reset(&key).await.unwrap();

    // Should be allowed again
    let result = env.rate_limiter.check(&key).await.unwrap();
    assert!(result.allowed, "Should be allowed after reset");
    assert_eq!(result.current_count, 1, "Counter should be reset to 1");
}

/// Test: Get count returns correct value
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_get_count() {
    let env = RealTestEnv::new().await;
    env.clear_redis().await;

    let ip = IpAddr::V4(Ipv4Addr::new(192, 168, 2, 1));
    let key = RateLimitKey::for_ip("testnet", ip);

    // Initial count should be 0
    let count = env.rate_limiter.get_count(&key).await.unwrap();
    assert_eq!(count, 0, "Initial count should be 0");

    // Make some requests
    for _ in 0..5 {
        env.rate_limiter.check(&key).await.unwrap();
    }

    // Count should be 5
    let count = env.rate_limiter.get_count(&key).await.unwrap();
    assert_eq!(count, 5, "Count should be 5 after 5 requests");
}

/// Test: Rate limiter health check
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_health_check() {
    let env = RealTestEnv::new().await;

    // Should be healthy with running Redis
    assert!(
        env.rate_limiter.is_healthy().await,
        "Rate limiter should be healthy"
    );
}

/// Test: Concurrent rate limiting is atomic
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_concurrent_requests() {
    let config = RateLimitConfig {
        max_requests_per_ip: 100, // Higher limit to ensure all concurrent pass
        max_requests_per_address: 100,
        window: Duration::from_secs(60),
    };
    let env = RealTestEnv::with_rate_limit_config(config).await;
    env.clear_redis().await;

    let ip = IpAddr::V4(Ipv4Addr::new(192, 168, 3, 1));
    let key = RateLimitKey::for_ip("testnet", ip);

    // Spawn multiple concurrent requests
    let mut handles = vec![];
    for _ in 0..20 {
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

    // All 20 should be allowed (limit is 100)
    let allowed_count = results.iter().filter(|r| r.allowed).count();
    assert_eq!(allowed_count, 20, "All 20 requests should be allowed");

    // Final count should be exactly 20 (atomic operations)
    let count = env.rate_limiter.get_count(&key).await.unwrap();
    assert_eq!(count, 20, "Counter should be exactly 20 (atomic)");

    // Each result should have unique current_count from 1 to 20
    let mut counts: Vec<u32> = results.iter().map(|r| r.current_count).collect();
    counts.sort();
    assert_eq!(
        counts,
        (1..=20).collect::<Vec<u32>>(),
        "Each concurrent request should get unique count"
    );
}

/// Test: TTL is set correctly
#[tokio::test]
#[serial]
async fn test_redis_rate_limit_ttl() {
    let config = RateLimitConfig {
        max_requests_per_ip: 10,
        max_requests_per_address: 10,
        window: Duration::from_secs(30), // 30 second window
    };
    let env = RealTestEnv::with_rate_limit_config(config).await;
    env.clear_redis().await;

    let ip = IpAddr::V4(Ipv4Addr::new(192, 168, 4, 1));
    let key = RateLimitKey::for_ip("testnet", ip);

    // Make a request
    let result = env.rate_limiter.check(&key).await.unwrap();
    assert!(result.allowed);

    // Reset time should be around 30 seconds
    assert!(
        result.reset_in_seconds > 0 && result.reset_in_seconds <= 30,
        "Reset time should be within window: got {} seconds",
        result.reset_in_seconds
    );
}
