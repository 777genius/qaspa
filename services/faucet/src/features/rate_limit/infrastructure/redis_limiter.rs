//! Redis Rate Limiter Implementation
//!
//! Implements RateLimiter port using Redis for distributed rate limiting.

use std::net::IpAddr;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use deadpool_redis::redis::{self, AsyncCommands, Script};
use once_cell::sync::Lazy;
use shaku::Component;
use tokio::time::timeout;
use tracing::{debug, error, warn};

/// Timeout for Redis pool connection acquisition.
/// Prevents indefinite wait on pool exhaustion.
const POOL_TIMEOUT: Duration = Duration::from_secs(5);

/// Conservative in-memory fallback limit when Redis is unavailable.
/// This is per-second global limit to prevent abuse during Redis outage.
const FALLBACK_LIMIT_PER_SECOND: u32 = 50;

/// Fallback counter - used when Redis is slow/down.
/// Resets approximately every second via atomic compare-and-swap.
static FALLBACK_COUNTER: Lazy<FallbackCounter> = Lazy::new(FallbackCounter::new);

/// Simple in-memory fallback counter for Redis outage scenarios.
///
/// DESIGN NOTES:
/// - Uses approximate 1-second windows for rate limiting
/// - There's a small race condition during window transitions where a few extra
///   requests may be allowed. This is acceptable for a fallback limiter because:
///   1. It's only active when Redis is down (rare)
///   2. The window is very short (1 second)
///   3. Complexity of perfect synchronization isn't worth it for a fallback
/// - Uses SeqCst ordering for correctness over performance (fallback path is rare)
struct FallbackCounter {
    count: AtomicU32,
    window_start: AtomicU32,
}

impl FallbackCounter {
    fn new() -> Self {
        Self {
            count: AtomicU32::new(0),
            window_start: AtomicU32::new(0),
        }
    }

    /// Check if request is allowed under fallback limit.
    /// Uses approximate 1-second windows.
    fn check_and_increment(&self) -> bool {
        // Get current second as u32 (wraps every ~136 years, safe)
        let current_second = (std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs() % u32::MAX as u64) as u32;

        // Use SeqCst for correctness in fallback path
        let window = self.window_start.load(Ordering::SeqCst);

        // Reset counter if we're in a new window
        if current_second != window {
            // Try to update window start atomically
            // If we win the CAS, we "own" this window transition
            if self
                .window_start
                .compare_exchange(window, current_second, Ordering::SeqCst, Ordering::SeqCst)
                .is_ok()
            {
                // We won the race - reset count and allow this request
                // Use swap to get atomic reset (the returned old value is discarded)
                self.count.swap(1, Ordering::SeqCst);
                return true;
            }
            // Another thread won the race - fall through to increment
            // The other thread already reset the counter
        }

        // Increment and check against limit
        // fetch_add returns the OLD value, so we check if OLD < limit
        let old_count = self.count.fetch_add(1, Ordering::SeqCst);
        old_count < FALLBACK_LIMIT_PER_SECOND
    }
}

/// Lua script for atomic INCR + conditional EXPIRE.
/// Increments counter and sets TTL only if it doesn't exist (on first request).
/// Returns: [count, ttl]
const INCR_WITH_EXPIRE_SCRIPT: &str = r#"
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('TTL', KEYS[1])
if ttl == -1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
    ttl = tonumber(ARGV[1])
end
return {count, ttl}
"#;

use crate::features::rate_limit::application::ports::{RateLimitConfig, RateLimitError, RateLimiter};
use crate::features::rate_limit::domain::{RateLimitKey, RateLimitResult};
use crate::shared::domain::value_objects::WalletAddress;
use crate::shared::infrastructure::redis::RedisPool;

/// Redis-backed rate limiter implementation.
///
/// Uses Redis INCR with EXPIRE for sliding window rate limiting.
#[derive(Component)]
#[shaku(interface = RateLimiter)]
pub struct RedisRateLimiter {
    #[shaku(inject)]
    pool: Arc<dyn RedisPool>,

    /// Configuration for rate limits
    #[shaku(default)]
    config: RateLimitConfig,
}

impl RedisRateLimiter {
    /// Create a new Redis rate limiter with custom config.
    pub fn with_config(pool: Arc<dyn RedisPool>, config: RateLimitConfig) -> Self {
        Self { pool, config }
    }

    /// Get connection from pool with timeout.
    ///
    /// Prevents indefinite wait on pool exhaustion.
    async fn get_connection(&self) -> Result<deadpool_redis::Connection, RateLimitError> {
        timeout(POOL_TIMEOUT, self.pool.pool().get())
            .await
            .map_err(|_| RateLimitError::connection_failed("Pool connection timeout"))?
            .map_err(|e| RateLimitError::connection_failed(e.to_string()))
    }

    /// Get limit for a key type.
    fn get_limit(&self, key: &RateLimitKey) -> u32 {
        match key.limit_type() {
            crate::features::rate_limit::domain::RateLimitType::PerIp => {
                self.config.max_requests_per_ip
            }
            crate::features::rate_limit::domain::RateLimitType::PerAddress => {
                self.config.max_requests_per_address
            }
            crate::features::rate_limit::domain::RateLimitType::Global => {
                u32::MAX // No limit for global
            }
        }
    }

    /// Check rate limit and increment counter atomically.
    ///
    /// Uses a Lua script to atomically:
    /// 1. Increment the counter
    /// 2. Set TTL if not already set (on first request)
    /// 3. Return both count and TTL
    async fn check_and_increment(
        &self,
        key: &RateLimitKey,
    ) -> Result<RateLimitResult, RateLimitError> {
        let redis_key = key.to_redis_key();
        let limit = self.get_limit(key);
        let window_secs = self.config.window.as_secs();

        let mut conn = self.get_connection().await?;

        // Execute atomic INCR + EXPIRE script
        let script = Script::new(INCR_WITH_EXPIRE_SCRIPT);
        let result: Vec<i64> = script
            .key(&redis_key)
            .arg(window_secs as i64)
            .invoke_async(&mut conn)
            .await
            .map_err(|e| RateLimitError::operation_failed(e.to_string()))?;

        let count = result.first().copied().unwrap_or(1);
        let ttl = result.get(1).copied().unwrap_or(window_secs as i64);

        let reset_in_seconds = if ttl > 0 { ttl as u64 } else { window_secs };
        let current_count = count as u32;

        debug!(
            "Rate limit check: key={}, count={}, limit={}, ttl={}",
            redis_key, current_count, limit, reset_in_seconds
        );

        if current_count <= limit {
            Ok(RateLimitResult::allowed(
                current_count,
                limit,
                reset_in_seconds,
            ))
        } else {
            debug!(
                "Rate limit exceeded: key={}, count={}, limit={}",
                redis_key, current_count, limit
            );
            Ok(RateLimitResult::denied(
                current_count,
                limit,
                reset_in_seconds,
            ))
        }
    }

    /// Check with in-memory fallback for Redis failures.
    ///
    /// When Redis is unavailable (timeout, connection error), falls back to
    /// a conservative in-memory rate limiter to prevent abuse while maintaining
    /// availability.
    async fn check_with_fallback(
        &self,
        key: &RateLimitKey,
    ) -> Result<RateLimitResult, RateLimitError> {
        match self.check_and_increment(key).await {
            Ok(result) => Ok(result),
            Err(e) => {
                // Redis failed - use in-memory fallback
                warn!(
                    "Redis rate limit failed, using fallback limiter: {}",
                    e
                );

                // Check fallback limit
                if FALLBACK_COUNTER.check_and_increment() {
                    // Allow request but with conservative limits
                    Ok(RateLimitResult::allowed(
                        1,
                        FALLBACK_LIMIT_PER_SECOND,
                        1, // 1 second window
                    ))
                } else {
                    // Fallback limit exceeded
                    warn!("Fallback rate limit exceeded during Redis outage");
                    Ok(RateLimitResult::denied(
                        FALLBACK_LIMIT_PER_SECOND + 1,
                        FALLBACK_LIMIT_PER_SECOND,
                        1,
                    ))
                }
            }
        }
    }
}

#[async_trait]
impl RateLimiter for RedisRateLimiter {
    async fn check(&self, key: &RateLimitKey) -> Result<RateLimitResult, RateLimitError> {
        self.check_with_fallback(key).await
    }

    async fn check_ip(&self, ip: IpAddr, network: &str) -> Result<RateLimitResult, RateLimitError> {
        let key = RateLimitKey::for_ip(network, ip);
        self.check_with_fallback(&key).await
    }

    async fn check_address(
        &self,
        address: &WalletAddress,
        network: &str,
    ) -> Result<RateLimitResult, RateLimitError> {
        let key = RateLimitKey::for_address(network, address.as_str());
        self.check_with_fallback(&key).await
    }

    async fn get_count(&self, key: &RateLimitKey) -> Result<u32, RateLimitError> {
        let redis_key = key.to_redis_key();
        let mut conn = self.get_connection().await?;

        let count: Option<i64> = conn
            .get(&redis_key)
            .await
            .map_err(|e| RateLimitError::operation_failed(e.to_string()))?;

        Ok(count.unwrap_or(0) as u32)
    }

    async fn reset(&self, key: &RateLimitKey) -> Result<(), RateLimitError> {
        let redis_key = key.to_redis_key();
        let mut conn = self.get_connection().await?;

        let _: () = conn
            .del(&redis_key)
            .await
            .map_err(|e| RateLimitError::operation_failed(e.to_string()))?;

        debug!("Rate limit reset: key={}", redis_key);
        Ok(())
    }

    async fn is_healthy(&self) -> bool {
        match self.pool.pool().get().await {
            Ok(mut conn) => {
                let result: Result<String, _> = redis::cmd("PING").query_async(&mut conn).await;

                match result {
                    Ok(response) => response == "PONG",
                    Err(e) => {
                        warn!("Redis rate limiter health check failed: {}", e);
                        false
                    }
                }
            }
            Err(e) => {
                error!("Failed to get Redis connection for rate limiter: {}", e);
                false
            }
        }
    }
}

/// In-memory rate limiter for testing.
#[cfg(test)]
pub mod test_support {
    use super::*;
    use std::collections::HashMap;
    use tokio::sync::RwLock;

    /// Mock rate limiter for testing.
    pub struct MockRateLimiter {
        counts: RwLock<HashMap<String, u32>>,
        config: RateLimitConfig,
        should_fail: bool,
    }

    impl Default for MockRateLimiter {
        fn default() -> Self {
            Self {
                counts: RwLock::new(HashMap::new()),
                config: RateLimitConfig::default(),
                should_fail: false,
            }
        }
    }

    impl MockRateLimiter {
        pub fn new() -> Self {
            Self::default()
        }

        pub fn with_config(config: RateLimitConfig) -> Self {
            Self {
                counts: RwLock::new(HashMap::new()),
                config,
                should_fail: false,
            }
        }

        pub fn failing() -> Self {
            Self {
                counts: RwLock::new(HashMap::new()),
                config: RateLimitConfig::default(),
                should_fail: true,
            }
        }
    }

    #[async_trait]
    impl RateLimiter for MockRateLimiter {
        async fn check(&self, key: &RateLimitKey) -> Result<RateLimitResult, RateLimitError> {
            if self.should_fail {
                return Err(RateLimitError::connection_failed("Mock failure"));
            }

            let redis_key = key.to_redis_key();
            let mut counts = self.counts.write().await;
            let count = counts.entry(redis_key).or_insert(0);
            *count += 1;

            let limit = match key.limit_type() {
                crate::features::rate_limit::domain::RateLimitType::PerIp => {
                    self.config.max_requests_per_ip
                }
                crate::features::rate_limit::domain::RateLimitType::PerAddress => {
                    self.config.max_requests_per_address
                }
                crate::features::rate_limit::domain::RateLimitType::Global => u32::MAX,
            };

            if *count <= limit {
                Ok(RateLimitResult::allowed(*count, limit, 3600))
            } else {
                Ok(RateLimitResult::denied(*count, limit, 3600))
            }
        }

        async fn check_ip(
            &self,
            ip: IpAddr,
            network: &str,
        ) -> Result<RateLimitResult, RateLimitError> {
            let key = RateLimitKey::for_ip(network, ip);
            self.check(&key).await
        }

        async fn check_address(
            &self,
            address: &WalletAddress,
            network: &str,
        ) -> Result<RateLimitResult, RateLimitError> {
            let key = RateLimitKey::for_address(network, address.as_str());
            self.check(&key).await
        }

        async fn get_count(&self, key: &RateLimitKey) -> Result<u32, RateLimitError> {
            if self.should_fail {
                return Err(RateLimitError::connection_failed("Mock failure"));
            }

            let counts = self.counts.read().await;
            Ok(*counts.get(&key.to_redis_key()).unwrap_or(&0))
        }

        async fn reset(&self, key: &RateLimitKey) -> Result<(), RateLimitError> {
            if self.should_fail {
                return Err(RateLimitError::connection_failed("Mock failure"));
            }

            let mut counts = self.counts.write().await;
            counts.remove(&key.to_redis_key());
            Ok(())
        }

        async fn is_healthy(&self) -> bool {
            !self.should_fail
        }
    }
}

#[cfg(test)]
mod tests {
    use super::test_support::MockRateLimiter;
    use super::*;
    use std::net::Ipv4Addr;
    use std::time::Duration;

    #[tokio::test]
    async fn test_mock_rate_limiter_allows_under_limit() {
        let limiter = MockRateLimiter::new();
        let key = RateLimitKey::for_ip("testnet", IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)));

        // First 10 requests should be allowed (default limit)
        for i in 1..=10 {
            let result = limiter.check(&key).await.unwrap();
            assert!(result.allowed, "Request {} should be allowed", i);
            assert_eq!(result.current_count, i);
        }

        // 11th request should be denied
        let result = limiter.check(&key).await.unwrap();
        assert!(!result.allowed);
        assert!(result.is_exceeded());
    }

    #[tokio::test]
    async fn test_mock_rate_limiter_address_limit() {
        let config = RateLimitConfig {
            max_requests_per_ip: 10,
            max_requests_per_address: 3,
            window: Duration::from_secs(3600),
        };
        let limiter = MockRateLimiter::with_config(config);

        let address = WalletAddress::new_unchecked("kaspa:test".to_string());

        // First 3 requests allowed
        for i in 1..=3 {
            let result = limiter.check_address(&address, "testnet").await.unwrap();
            assert!(result.allowed, "Request {} should be allowed", i);
        }

        // 4th request denied
        let result = limiter.check_address(&address, "testnet").await.unwrap();
        assert!(!result.allowed);
    }

    #[tokio::test]
    async fn test_mock_rate_limiter_reset() {
        let limiter = MockRateLimiter::new();
        let key = RateLimitKey::for_ip("testnet", IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)));

        // Make some requests
        for _ in 0..5 {
            limiter.check(&key).await.unwrap();
        }

        assert_eq!(limiter.get_count(&key).await.unwrap(), 5);

        // Reset
        limiter.reset(&key).await.unwrap();
        assert_eq!(limiter.get_count(&key).await.unwrap(), 0);
    }

    #[tokio::test]
    async fn test_mock_rate_limiter_failing() {
        let limiter = MockRateLimiter::failing();
        let key = RateLimitKey::for_ip("testnet", IpAddr::V4(Ipv4Addr::new(192, 168, 1, 1)));

        let result = limiter.check(&key).await;
        assert!(result.is_err());

        assert!(!limiter.is_healthy().await);
    }
}
