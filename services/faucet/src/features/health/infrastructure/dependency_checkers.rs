//! Individual dependency health checkers
//!
//! Each checker tests connectivity to a specific external service.

use std::time::{Duration, Instant};

use async_trait::async_trait;
use deadpool_redis::Pool as RedisPool;
use sea_orm::{ConnectionTrait, DatabaseConnection};
use tracing::{debug, warn};

use crate::features::claim::application::ports::KaspaNodePort;
use crate::features::health::domain::DependencyHealth;

/// Timeout for health check operations
const HEALTH_CHECK_TIMEOUT: Duration = Duration::from_secs(5);

/// Trait for individual dependency health checkers.
#[async_trait]
pub trait DependencyHealthChecker: Send + Sync {
    /// Get the name of this dependency.
    fn name(&self) -> &str;

    /// Check the health of this dependency.
    async fn check(&self) -> DependencyHealth;
}

/// Database health checker.
pub struct DatabaseHealthChecker {
    name: String,
    conn: DatabaseConnection,
}

impl DatabaseHealthChecker {
    /// Create a new database health checker.
    pub fn new(name: impl Into<String>, conn: DatabaseConnection) -> Self {
        Self {
            name: name.into(),
            conn,
        }
    }
}

#[async_trait]
impl DependencyHealthChecker for DatabaseHealthChecker {
    fn name(&self) -> &str {
        &self.name
    }

    async fn check(&self) -> DependencyHealth {
        let start = Instant::now();

        // Execute a simple query to check connectivity
        let result = tokio::time::timeout(
            HEALTH_CHECK_TIMEOUT,
            self.conn.execute_unprepared("SELECT 1"),
        )
        .await;

        let elapsed = start.elapsed();

        match result {
            Ok(Ok(_)) => {
                debug!(
                    "Database health check passed in {:?}",
                    elapsed
                );
                // Warn if response time is slow (>1s)
                if elapsed > Duration::from_secs(1) {
                    DependencyHealth::degraded(
                        &self.name,
                        format!("Slow response: {}ms", elapsed.as_millis()),
                        Some(elapsed),
                    )
                } else {
                    DependencyHealth::healthy(&self.name, Some(elapsed))
                }
            }
            Ok(Err(e)) => {
                warn!("Database health check failed: {}", e);
                DependencyHealth::unhealthy(&self.name, format!("Query failed: {}", e))
            }
            Err(_) => {
                warn!("Database health check timed out after {:?}", HEALTH_CHECK_TIMEOUT);
                DependencyHealth::unhealthy(&self.name, "Health check timed out")
            }
        }
    }
}

/// Redis health checker.
pub struct RedisHealthChecker {
    name: String,
    pool: RedisPool,
}

impl RedisHealthChecker {
    /// Create a new Redis health checker.
    pub fn new(name: impl Into<String>, pool: RedisPool) -> Self {
        Self {
            name: name.into(),
            pool,
        }
    }
}

#[async_trait]
impl DependencyHealthChecker for RedisHealthChecker {
    fn name(&self) -> &str {
        &self.name
    }

    async fn check(&self) -> DependencyHealth {
        let start = Instant::now();

        // Get connection and execute PING
        let result = tokio::time::timeout(HEALTH_CHECK_TIMEOUT, async {
            let mut conn = match self.pool.get().await {
                Ok(c) => c,
                Err(e) => return Err(format!("Pool error: {}", e)),
            };
            redis::cmd("PING")
                .query_async::<String>(&mut conn)
                .await
                .map_err(|e| format!("Redis error: {}", e))
        })
        .await;

        let elapsed = start.elapsed();

        match result {
            Ok(Ok(response)) if response == "PONG" => {
                debug!("Redis health check passed in {:?}", elapsed);
                if elapsed > Duration::from_secs(1) {
                    DependencyHealth::degraded(
                        &self.name,
                        format!("Slow response: {}ms", elapsed.as_millis()),
                        Some(elapsed),
                    )
                } else {
                    DependencyHealth::healthy(&self.name, Some(elapsed))
                }
            }
            Ok(Ok(response)) => {
                warn!("Redis returned unexpected response: {}", response);
                DependencyHealth::degraded(
                    &self.name,
                    format!("Unexpected response: {}", response),
                    Some(elapsed),
                )
            }
            Ok(Err(e)) => {
                warn!("Redis health check failed: {}", e);
                DependencyHealth::unhealthy(&self.name, format!("Connection failed: {}", e))
            }
            Err(_) => {
                warn!("Redis health check timed out after {:?}", HEALTH_CHECK_TIMEOUT);
                DependencyHealth::unhealthy(&self.name, "Health check timed out")
            }
        }
    }
}

/// Kaspa node health checker.
pub struct KaspaHealthChecker {
    name: String,
    node: std::sync::Arc<dyn KaspaNodePort>,
}

impl KaspaHealthChecker {
    /// Create a new Kaspa node health checker.
    pub fn new(name: impl Into<String>, node: std::sync::Arc<dyn KaspaNodePort>) -> Self {
        Self {
            name: name.into(),
            node,
        }
    }
}

#[async_trait]
impl DependencyHealthChecker for KaspaHealthChecker {
    fn name(&self) -> &str {
        &self.name
    }

    async fn check(&self) -> DependencyHealth {
        let start = Instant::now();

        // Use the is_healthy method from KaspaNodePort
        let result = tokio::time::timeout(HEALTH_CHECK_TIMEOUT, async {
            // First check basic connectivity
            let is_healthy = self.node.is_healthy().await;
            if !is_healthy {
                return Err("Node not healthy".to_string());
            }

            // Then try to get network info
            self.node
                .get_network_info()
                .await
                .map_err(|e| e.to_string())
        })
        .await;

        let elapsed = start.elapsed();

        match result {
            Ok(Ok(info)) => {
                debug!(
                    "Kaspa {} health check passed: synced={}, blocks={}",
                    self.name, info.is_synced, info.block_count
                );

                if !info.is_synced {
                    DependencyHealth::degraded(
                        &self.name,
                        format!("Node syncing: {} blocks", info.block_count),
                        Some(elapsed),
                    )
                } else if elapsed > Duration::from_secs(2) {
                    DependencyHealth::degraded(
                        &self.name,
                        format!("Slow response: {}ms", elapsed.as_millis()),
                        Some(elapsed),
                    )
                } else {
                    DependencyHealth::healthy(&self.name, Some(elapsed))
                }
            }
            Ok(Err(e)) => {
                warn!("Kaspa {} health check failed: {}", self.name, e);
                DependencyHealth::unhealthy(&self.name, e)
            }
            Err(_) => {
                warn!(
                    "Kaspa {} health check timed out after {:?}",
                    self.name, HEALTH_CHECK_TIMEOUT
                );
                DependencyHealth::unhealthy(&self.name, "Health check timed out")
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_database_health_checker_name() {
        // Can't easily test without a real connection,
        // but we can verify the name is stored correctly
        // This would need integration tests with actual DB
    }

    #[test]
    fn test_redis_health_checker_name() {
        // Same as above - needs integration test
    }
}
