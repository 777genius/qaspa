//! Testcontainers infrastructure for real E2E tests
//!
//! Provides PostgreSQL and Redis containers for integration testing
//! with real database and cache operations.

use std::sync::Arc;
use std::time::Duration;

use deadpool_redis::{Config as RedisConfig, Pool as RedisPoolType, Runtime};
use sea_orm::{ConnectionTrait, Database, DatabaseConnection};
use sea_orm_migration::MigratorTrait;
use testcontainers::runners::AsyncRunner;
use testcontainers::ContainerAsync;
use testcontainers_modules::{postgres::Postgres, redis::Redis};

use qaspa_faucet::features::claim::domain::ClaimRepository;
use qaspa_faucet::features::claim::infrastructure::persistence::SeaOrmClaimRepository;
use qaspa_faucet::features::rate_limit::application::ports::{RateLimitConfig, RateLimiter};
use qaspa_faucet::features::rate_limit::infrastructure::RedisRateLimiter;
use qaspa_faucet::shared::infrastructure::db::{DatabasePool, SeaOrmPool};
use qaspa_faucet::shared::infrastructure::redis::{DeadpoolRedis, RedisPool};

/// Test environment with real PostgreSQL and Redis containers.
///
/// Automatically starts containers and runs migrations.
/// Containers are stopped when the environment is dropped.
pub struct RealTestEnv {
    /// PostgreSQL container
    _postgres: ContainerAsync<Postgres>,
    /// Redis container
    _redis: ContainerAsync<Redis>,
    /// Database connection pool
    pub db: DatabaseConnection,
    /// Database pool (for repository creation)
    pub db_pool: Arc<dyn DatabasePool>,
    /// Redis connection pool
    pub redis_pool: Arc<dyn RedisPool>,
    /// Rate limiter with real Redis
    pub rate_limiter: Arc<dyn RateLimiter>,
    /// Claim repository with real PostgreSQL
    pub claim_repository: Arc<dyn ClaimRepository>,
}

impl RealTestEnv {
    /// Create a new test environment with real containers.
    ///
    /// Starts PostgreSQL and Redis containers, runs migrations,
    /// and initializes connection pools.
    pub async fn new() -> Self {
        Self::with_rate_limit_config(RateLimitConfig::default()).await
    }

    /// Create a new test environment with custom rate limit config.
    pub async fn with_rate_limit_config(rate_config: RateLimitConfig) -> Self {
        // Start PostgreSQL container
        let postgres = Postgres::default()
            .start()
            .await
            .expect("Failed to start PostgreSQL container");

        let pg_port = postgres.get_host_port_ipv4(5432).await.expect("Failed to get PostgreSQL port");
        let pg_host = postgres.get_host().await.expect("Failed to get PostgreSQL host");

        // Build connection string
        let database_url = format!(
            "postgres://postgres:postgres@{}:{}/postgres",
            pg_host, pg_port
        );

        // Connect to database
        let db = Database::connect(&database_url)
            .await
            .expect("Failed to connect to PostgreSQL");

        // Run migrations
        migration::Migrator::up(&db, None)
            .await
            .expect("Failed to run migrations");

        // Create database pool wrapper
        // Need a second connection for the pool since SeaOrmPool takes ownership
        let db_for_pool = Database::connect(&database_url)
            .await
            .expect("Failed to create second database connection");
        let db_pool: Arc<dyn DatabasePool> = Arc::new(SeaOrmPool::new(db_for_pool));

        // Create claim repository with real PostgreSQL
        let claim_repository: Arc<dyn ClaimRepository> =
            Arc::new(SeaOrmClaimRepository::new(db_pool.clone()));

        // Start Redis container
        let redis = Redis::default()
            .start()
            .await
            .expect("Failed to start Redis container");

        let redis_port = redis.get_host_port_ipv4(6379).await.expect("Failed to get Redis port");
        let redis_host = redis.get_host().await.expect("Failed to get Redis host");

        // Build Redis connection URL
        let redis_url = format!("redis://{}:{}", redis_host, redis_port);

        // Create Redis pool
        let redis_cfg = RedisConfig::from_url(&redis_url);
        let pool = redis_cfg
            .create_pool(Some(Runtime::Tokio1))
            .expect("Failed to create Redis pool");

        let redis_pool: Arc<dyn RedisPool> = Arc::new(DeadpoolRedis::new(pool));

        // Create rate limiter with real Redis
        let rate_limiter: Arc<dyn RateLimiter> =
            Arc::new(RedisRateLimiter::with_config(redis_pool.clone(), rate_config));

        Self {
            _postgres: postgres,
            _redis: redis,
            db,
            db_pool,
            redis_pool,
            rate_limiter,
            claim_repository,
        }
    }

    /// Create environment with short rate limit window for testing.
    pub async fn with_fast_rate_limits() -> Self {
        let config = RateLimitConfig {
            max_requests_per_ip: 3,
            max_requests_per_address: 2,
            window: Duration::from_secs(5), // Short window for testing
        };
        Self::with_rate_limit_config(config).await
    }

    /// Get raw Redis pool for direct operations.
    pub fn redis_raw_pool(&self) -> &RedisPoolType {
        self.redis_pool.pool()
    }

    /// Clear all data in Redis.
    pub async fn clear_redis(&self) {
        use deadpool_redis::redis::AsyncCommands;

        let mut conn = self
            .redis_pool
            .pool()
            .get()
            .await
            .expect("Failed to get Redis connection");

        let _: () = deadpool_redis::redis::cmd("FLUSHALL")
            .query_async(&mut conn)
            .await
            .expect("Failed to flush Redis");
    }

    /// Clear all claims from database.
    pub async fn clear_claims(&self) {
        self.db
            .execute(sea_orm::Statement::from_string(
                sea_orm::DatabaseBackend::Postgres,
                "DELETE FROM claims".to_string(),
            ))
            .await
            .expect("Failed to clear claims");
    }
}

/// Helper to create test rate limit key.
pub fn test_rate_key(suffix: &str) -> String {
    format!("test:rate:{}", suffix)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_env_starts_containers() {
        let env = RealTestEnv::new().await;

        // Verify database is accessible
        let result = env
            .db
            .execute(sea_orm::Statement::from_string(
                sea_orm::DatabaseBackend::Postgres,
                "SELECT 1".to_string(),
            ))
            .await;
        assert!(result.is_ok(), "Database should be accessible");

        // Verify Redis is accessible
        assert!(
            env.rate_limiter.is_healthy().await,
            "Redis should be healthy"
        );
    }
}
