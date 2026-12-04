//! Infrastructure pool wrappers
//!
//! Shaku components for pre-initialized async resources.
//!
//! # Safety
//!
//! These components require explicit initialization via `with_component_parameters`.
//! If not initialized, accessing the pool will panic with a descriptive error.
//! Always call `validate_pools()` after module build to catch misconfigurations early.

use async_trait::async_trait;
use sea_orm::{DatabaseConnection, DatabaseTransaction, TransactionTrait};
use shaku::Component;

use crate::shared::infrastructure::db::DatabasePool;
use crate::shared::infrastructure::redis::RedisPool;

// ============================================================================
// DATABASE POOL COMPONENT
// ============================================================================

/// Shaku component wrapper for DatabasePool.
///
/// # Panics
///
/// Panics if accessed before initialization. Always use `with_component_parameters`
/// when building the module and call `validate_pools()` after build.
#[derive(Component)]
#[shaku(interface = DatabasePool)]
pub struct DatabasePoolComponent {
    #[shaku(default)]
    connection: Option<DatabaseConnection>,
}

impl DatabasePoolComponent {
    /// Get the database connection.
    ///
    /// # Panics
    ///
    /// Panics if connection was not initialized via module parameters.
    fn conn(&self) -> &DatabaseConnection {
        self.connection.as_ref().unwrap_or_else(|| {
            panic!(
                "FATAL: DatabaseConnection not initialized. \
                 Ensure build_module() is called with DatabasePoolComponentParameters. \
                 This is a configuration bug - the application cannot continue."
            )
        })
    }

    /// Check if the connection is initialized.
    pub fn is_initialized(&self) -> bool {
        self.connection.is_some()
    }
}

#[async_trait]
impl DatabasePool for DatabasePoolComponent {
    fn connection(&self) -> &DatabaseConnection {
        self.conn()
    }

    fn try_connection(&self) -> Option<&DatabaseConnection> {
        self.connection.as_ref()
    }

    async fn begin(&self) -> Result<DatabaseTransaction, sea_orm::DbErr> {
        self.conn().begin().await
    }
}

// ============================================================================
// REDIS POOL COMPONENT
// ============================================================================

/// Shaku component wrapper for RedisPool.
///
/// # Panics
///
/// Panics if accessed before initialization. Always use `with_component_parameters`
/// when building the module and call `validate_pools()` after build.
#[derive(Component)]
#[shaku(interface = RedisPool)]
pub struct RedisPoolComponent {
    #[shaku(default)]
    pool: Option<deadpool_redis::Pool>,
}

impl RedisPoolComponent {
    /// Get the Redis pool.
    ///
    /// # Panics
    ///
    /// Panics if pool was not initialized via module parameters.
    fn inner_pool(&self) -> &deadpool_redis::Pool {
        self.pool.as_ref().unwrap_or_else(|| {
            panic!(
                "FATAL: Redis pool not initialized. \
                 Ensure build_module() is called with RedisPoolComponentParameters. \
                 This is a configuration bug - the application cannot continue."
            )
        })
    }

    /// Check if the pool is initialized.
    pub fn is_initialized(&self) -> bool {
        self.pool.is_some()
    }
}

impl RedisPool for RedisPoolComponent {
    fn pool(&self) -> &deadpool_redis::Pool {
        self.inner_pool()
    }

    fn try_pool(&self) -> Option<&deadpool_redis::Pool> {
        self.pool.as_ref()
    }
}

// Shaku auto-generates: DatabasePoolComponentParameters, RedisPoolComponentParameters
