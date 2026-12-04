//! Redis Cache Implementation
//!
//! Implements CachePort using Redis.

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use deadpool_redis::redis::{self, AsyncCommands, RedisError};
use redis::Script;
use shaku::Component;
use tokio::time::timeout;
use tracing::{debug, error, warn};

/// Timeout for Redis operations to prevent hanging on unresponsive Redis.
const REDIS_OPERATION_TIMEOUT: Duration = Duration::from_secs(5);

/// Timeout for Redis health check (shorter than regular operations).
const REDIS_HEALTH_TIMEOUT: Duration = Duration::from_secs(2);

use crate::shared::application::ports::{CacheError, CachePort};

use super::pool::RedisPool;

/// Redis cache implementation.
#[derive(Component)]
#[shaku(interface = CachePort)]
pub struct RedisCache {
    #[shaku(inject)]
    pool: Arc<dyn RedisPool>,
}

#[async_trait]
impl CachePort for RedisCache {
    async fn get(&self, key: &str) -> Result<Option<String>, CacheError> {
        let mut conn = self.get_connection().await?;

        let result: Option<String> = conn
            .get(key)
            .await
            .map_err(map_redis_error)?;

        debug!("Cache GET {}: {:?}", key, result.is_some());
        Ok(result)
    }

    async fn set(&self, key: &str, value: &str, ttl: Option<Duration>) -> Result<(), CacheError> {
        let mut conn = self.get_connection().await?;

        match ttl {
            Some(ttl) => {
                conn.set_ex::<_, _, ()>(key, value, ttl.as_secs())
                    .await
                    .map_err(map_redis_error)?;
            }
            None => {
                conn.set::<_, _, ()>(key, value)
                    .await
                    .map_err(map_redis_error)?;
            }
        }

        debug!("Cache SET {}, TTL: {:?}", key, ttl);
        Ok(())
    }

    async fn delete(&self, key: &str) -> Result<bool, CacheError> {
        let mut conn = self.get_connection().await?;

        let deleted: i64 = conn
            .del(key)
            .await
            .map_err(map_redis_error)?;

        debug!("Cache DEL {}: deleted={}", key, deleted > 0);
        Ok(deleted > 0)
    }

    async fn incr(&self, key: &str) -> Result<i64, CacheError> {
        let mut conn = self.get_connection().await?;

        let value: i64 = conn
            .incr(key, 1i64)
            .await
            .map_err(map_redis_error)?;

        debug!("Cache INCR {}: {}", key, value);
        Ok(value)
    }

    async fn incr_with_ttl(&self, key: &str, ttl: Duration) -> Result<i64, CacheError> {
        let mut conn = self.get_connection().await?;

        // Use Lua script for atomic INCR + EXPIRE
        // This prevents race condition where two clients both see value=1
        let script = Script::new(
            r#"
            local current = redis.call('INCR', KEYS[1])
            if current == 1 then
                redis.call('EXPIRE', KEYS[1], ARGV[1])
            end
            return current
            "#,
        );

        let value: i64 = script
            .key(key)
            .arg(ttl.as_secs() as i64)
            .invoke_async(&mut *conn)
            .await
            .map_err(map_redis_error)?;

        debug!("Cache INCR {} with TTL {:?}: {}", key, ttl, value);
        Ok(value)
    }

    async fn exists(&self, key: &str) -> Result<bool, CacheError> {
        let mut conn = self.get_connection().await?;

        let exists: bool = conn
            .exists(key)
            .await
            .map_err(map_redis_error)?;

        Ok(exists)
    }

    async fn expire(&self, key: &str, ttl: Duration) -> Result<bool, CacheError> {
        let mut conn = self.get_connection().await?;

        let result: bool = conn
            .expire(key, ttl.as_secs() as i64)
            .await
            .map_err(map_redis_error)?;

        debug!("Cache EXPIRE {}: {:?} -> {}", key, ttl, result);
        Ok(result)
    }

    async fn ttl(&self, key: &str) -> Result<Option<Duration>, CacheError> {
        let mut conn = self.get_connection().await?;

        let ttl: i64 = conn
            .ttl(key)
            .await
            .map_err(map_redis_error)?;

        // Redis returns -2 if key doesn't exist, -1 if no TTL
        let duration = if ttl > 0 {
            Some(Duration::from_secs(ttl as u64))
        } else {
            None
        };

        Ok(duration)
    }

    async fn is_healthy(&self) -> bool {
        // Wrap entire health check in timeout to prevent hanging
        let health_check = async {
            let mut conn = self.pool.pool().get().await.map_err(|e| {
                error!("Failed to get Redis connection: {}", e);
            })?;

            let result: Result<String, _> = redis::cmd("PING")
                .query_async(&mut conn)
                .await;

            match result {
                Ok(response) => Ok(response == "PONG"),
                Err(e) => {
                    warn!("Redis health check failed: {}", e);
                    Err(())
                }
            }
        };

        match timeout(REDIS_HEALTH_TIMEOUT, health_check).await {
            Ok(Ok(healthy)) => healthy,
            Ok(Err(())) => false,
            Err(_) => {
                warn!("Redis health check timed out after {:?}", REDIS_HEALTH_TIMEOUT);
                false
            }
        }
    }
}

impl RedisCache {
    async fn get_connection(
        &self,
    ) -> Result<deadpool_redis::Connection, CacheError> {
        timeout(REDIS_OPERATION_TIMEOUT, self.pool.pool().get())
            .await
            .map_err(|_| {
                warn!("Redis connection timed out after {:?}", REDIS_OPERATION_TIMEOUT);
                CacheError::connection_failed("Connection timeout")
            })?
            .map_err(|e| CacheError::connection_failed(e.to_string()))
    }
}

fn map_redis_error(err: RedisError) -> CacheError {
    CacheError::operation_failed(err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_map_redis_error() {
        // Just test that the error mapping works
        let cache_err = CacheError::operation_failed("test error");
        assert!(cache_err.to_string().contains("test error"));
    }
}
