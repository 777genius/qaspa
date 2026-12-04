//! Redis connection pool
//!
//! Provides Redis connection pooling using deadpool-redis.

use anyhow::Result;
use deadpool_redis::{Config, Pool, Runtime};
use shaku::Interface;

use crate::bootstrap::config::RedisConfig;

/// Redis pool interface for DI.
pub trait RedisPool: Interface + Send + Sync {
    /// Get the underlying connection pool.
    fn pool(&self) -> &Pool;

    /// Try to get pool without panicking.
    ///
    /// Returns `None` if the pool is not initialized.
    /// Use this for validation at startup to provide graceful error messages.
    fn try_pool(&self) -> Option<&Pool> {
        // Default implementation - assume pool exists
        Some(self.pool())
    }
}

/// deadpool-redis pool implementation.
pub struct DeadpoolRedis {
    pool: Pool,
}

impl DeadpoolRedis {
    /// Create a new pool wrapper.
    pub fn new(pool: Pool) -> Self {
        Self { pool }
    }
}

impl RedisPool for DeadpoolRedis {
    fn pool(&self) -> &Pool {
        &self.pool
    }
}

/// Create Redis connection pool from configuration.
pub fn create_pool(config: &RedisConfig) -> Result<Pool> {
    let cfg = Config::from_url(&config.url);
    let pool = cfg.create_pool(Some(Runtime::Tokio1))?;
    Ok(pool)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_deadpool_redis_implements_interface() {
        fn assert_interface<T: Interface>() {}
        assert_interface::<DeadpoolRedis>();
    }
}
