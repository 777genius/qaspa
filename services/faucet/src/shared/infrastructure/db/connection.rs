//! Database connection pool implementation

use anyhow::Result;
use sea_orm::{Database, DatabaseConnection, DatabaseTransaction, TransactionTrait};
use secrecy::ExposeSecret;
use shaku::Interface;

use crate::bootstrap::config::DatabaseConfig;

/// Database pool interface for DI.
#[async_trait::async_trait]
pub trait DatabasePool: Interface + Send + Sync {
    /// Get the underlying database connection.
    fn connection(&self) -> &DatabaseConnection;

    /// Try to get connection without panicking.
    ///
    /// Returns `None` if the connection is not initialized.
    /// Use this for validation at startup to provide graceful error messages.
    fn try_connection(&self) -> Option<&DatabaseConnection> {
        // Default implementation - assume connection exists
        Some(self.connection())
    }

    /// Begin a new database transaction.
    ///
    /// The caller is responsible for calling commit() or letting the
    /// transaction drop (which rolls back automatically).
    async fn begin(&self) -> Result<DatabaseTransaction, sea_orm::DbErr>;
}

/// SeaORM database pool implementation.
pub struct SeaOrmPool {
    conn: DatabaseConnection,
}

impl SeaOrmPool {
    /// Create a new pool wrapper.
    pub fn new(conn: DatabaseConnection) -> Self {
        Self { conn }
    }
}

#[async_trait::async_trait]
impl DatabasePool for SeaOrmPool {
    fn connection(&self) -> &DatabaseConnection {
        &self.conn
    }

    async fn begin(&self) -> Result<DatabaseTransaction, sea_orm::DbErr> {
        self.conn.begin().await
    }
}

use std::time::Duration;

/// Timeout for initial database connection.
const DB_CONNECT_TIMEOUT: Duration = Duration::from_secs(30);

/// Timeout for acquiring a connection from the pool.
const DB_ACQUIRE_TIMEOUT: Duration = Duration::from_secs(10);

/// Idle connection timeout before recycling.
const DB_IDLE_TIMEOUT: Duration = Duration::from_secs(300);

/// Create database connection pool from configuration.
pub async fn create_pool(config: &DatabaseConfig) -> Result<DatabaseConnection> {
    let mut opt = sea_orm::ConnectOptions::new(config.url.expose_secret());
    opt.max_connections(config.max_connections)
        .min_connections(1)
        // Timeouts to prevent hanging on unresponsive database
        .connect_timeout(DB_CONNECT_TIMEOUT)
        .acquire_timeout(DB_ACQUIRE_TIMEOUT)
        .idle_timeout(DB_IDLE_TIMEOUT)
        // SECURITY: Disable sqlx logging to prevent DB credentials exposure in logs.
        // Connection strings may contain passwords which would leak at DEBUG level.
        .sqlx_logging(false);

    let conn = Database::connect(opt).await?;
    Ok(conn)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_seaorm_pool_implements_interface() {
        fn assert_interface<T: Interface>() {}
        assert_interface::<SeaOrmPool>();
    }
}
