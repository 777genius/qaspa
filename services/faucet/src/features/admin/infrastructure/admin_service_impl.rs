//! Admin service implementation
//!
//! Implements the AdminService port using Redis and PostgreSQL.

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use chrono::{Duration, Utc};
use sea_orm::{
    ColumnTrait, ConnectionTrait, EntityTrait, PaginatorTrait, QueryFilter, QuerySelect, Statement,
};
use tracing::{info, warn};
use uuid::Uuid;

use crate::features::admin::application::{
    AdminError, AdminService, ClaimStats, FaucetStats, RateLimitStatus, StatsPeriod,
};
use crate::features::admin::domain::{AdminAction, CacheType, WhitelistEntry};
use crate::features::audit::infrastructure::entity as audit_entity;
use crate::features::claim::infrastructure::persistence::entity as claim_entity;
use crate::features::rate_limit::application::ports::RateLimiter;
use crate::features::rate_limit::domain::RateLimitKey;
use crate::shared::infrastructure::db::DatabasePool;
use crate::shared::infrastructure::redis::RedisPool;

/// Default rate limit if not configured.
const DEFAULT_RATE_LIMIT: u32 = 10;

/// Default TTL for rate limits (24 hours).
const DEFAULT_RATE_LIMIT_TTL_SECONDS: u64 = 86400;

/// Admin service implementation.
///
/// Provides admin operations using Redis for whitelist/rate limits
/// and PostgreSQL for statistics and audit logging.
pub struct AdminServiceImpl {
    rate_limiter: Arc<dyn RateLimiter>,
    db_pool: Arc<dyn DatabasePool>,
    redis_pool: Arc<dyn RedisPool>,
    /// Configured rate limit per period
    rate_limit: u32,
    /// Rate limit TTL in seconds
    rate_limit_ttl: u64,
}

impl AdminServiceImpl {
    /// Create a new admin service with default rate limit settings.
    pub fn new(
        rate_limiter: Arc<dyn RateLimiter>,
        db_pool: Arc<dyn DatabasePool>,
        redis_pool: Arc<dyn RedisPool>,
    ) -> Self {
        Self {
            rate_limiter,
            db_pool,
            redis_pool,
            rate_limit: DEFAULT_RATE_LIMIT,
            rate_limit_ttl: DEFAULT_RATE_LIMIT_TTL_SECONDS,
        }
    }

    /// Create admin service with custom rate limit settings.
    pub fn with_rate_limit(
        rate_limiter: Arc<dyn RateLimiter>,
        db_pool: Arc<dyn DatabasePool>,
        redis_pool: Arc<dyn RedisPool>,
        rate_limit: u32,
        rate_limit_ttl: u64,
    ) -> Self {
        Self {
            rate_limiter,
            db_pool,
            redis_pool,
            rate_limit,
            rate_limit_ttl,
        }
    }
}

#[async_trait]
impl AdminService for AdminServiceImpl {
    async fn reset_rate_limit_ip(&self, ip: IpAddr, network: &str) -> Result<(), AdminError> {
        let key = RateLimitKey::for_ip(network, ip);

        self.rate_limiter
            .reset(&key)
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        info!("Admin: Reset rate limit for IP {} on {}", ip, network);
        Ok(())
    }

    async fn reset_rate_limit_address(&self, address: &str, network: &str) -> Result<(), AdminError> {
        let key = RateLimitKey::for_address(network, address);

        self.rate_limiter
            .reset(&key)
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        info!("Admin: Reset rate limit for address {} on {}", address, network);
        Ok(())
    }

    async fn get_rate_limit_status(&self, key: &str) -> Result<RateLimitStatus, AdminError> {
        let rate_key = parse_rate_limit_key(key)?;

        let count = self
            .rate_limiter
            .get_count(&rate_key)
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        let is_whitelisted = self.is_whitelisted(key).await.unwrap_or(false);

        Ok(RateLimitStatus {
            key: key.to_string(),
            current_count: count,
            limit: self.rate_limit,
            ttl_seconds: self.rate_limit_ttl,
            is_whitelisted,
        })
    }

    async fn add_to_whitelist(&self, entry: WhitelistEntry) -> Result<(), AdminError> {
        let mut conn = self
            .redis_pool
            .pool()
            .get()
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        let key = entry.redis_key();
        let value =
            serde_json::to_string(&entry).map_err(|e| AdminError::Internal(e.to_string()))?;

        // Set with optional expiration
        if let Some(expires_at) = entry.expires_at {
            let ttl = (expires_at - Utc::now()).num_seconds();
            if ttl > 0 {
                redis::cmd("SETEX")
                    .arg(&key)
                    .arg(ttl)
                    .arg(&value)
                    .query_async::<()>(&mut conn)
                    .await
                    .map_err(|e| AdminError::Redis(e.to_string()))?;
            }
        } else {
            redis::cmd("SET")
                .arg(&key)
                .arg(&value)
                .query_async::<()>(&mut conn)
                .await
                .map_err(|e| AdminError::Redis(e.to_string()))?;
        }

        // Add to whitelist index for listing
        redis::cmd("SADD")
            .arg("whitelist:index")
            .arg(&key)
            .query_async::<()>(&mut conn)
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        info!("Admin: Added {} to whitelist", entry.value);
        Ok(())
    }

    async fn remove_from_whitelist(&self, key: &str) -> Result<(), AdminError> {
        let mut conn = self
            .redis_pool
            .pool()
            .get()
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        let deleted: i32 = redis::cmd("DEL")
            .arg(key)
            .query_async(&mut conn)
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        if deleted == 0 {
            return Err(AdminError::NotFound(format!(
                "Whitelist entry not found: {}",
                key
            )));
        }

        redis::cmd("SREM")
            .arg("whitelist:index")
            .arg(key)
            .query_async::<()>(&mut conn)
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        info!("Admin: Removed {} from whitelist", key);
        Ok(())
    }

    async fn get_whitelist(&self) -> Result<Vec<WhitelistEntry>, AdminError> {
        let mut conn = self
            .redis_pool
            .pool()
            .get()
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        let keys: Vec<String> = redis::cmd("SMEMBERS")
            .arg("whitelist:index")
            .query_async(&mut conn)
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        let mut entries = Vec::new();
        for key in keys {
            if let Ok(value) = redis::cmd("GET")
                .arg(&key)
                .query_async::<Option<String>>(&mut conn)
                .await
            {
                if let Some(json) = value {
                    if let Ok(entry) = serde_json::from_str::<WhitelistEntry>(&json) {
                        if !entry.is_expired() {
                            entries.push(entry);
                        }
                    }
                }
            }
        }

        Ok(entries)
    }

    async fn is_whitelisted(&self, value: &str) -> Result<bool, AdminError> {
        let mut conn = self
            .redis_pool
            .pool()
            .get()
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        let ip_key = format!("whitelist:ip:{}", value);
        let addr_key = format!("whitelist:addr:{}", value);

        let exists: i32 = redis::cmd("EXISTS")
            .arg(&ip_key)
            .arg(&addr_key)
            .query_async(&mut conn)
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        Ok(exists > 0)
    }

    async fn get_stats(&self) -> Result<FaucetStats, AdminError> {
        let db = self.db_pool.connection();

        // Total claims
        let total_claims = claim_entity::Entity::find()
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        // Total amount - use raw SQL for SUM
        let total_amount_result: Option<i64> = db
            .query_one(Statement::from_string(
                sea_orm::DatabaseBackend::Postgres,
                "SELECT COALESCE(SUM(amount), 0)::bigint FROM claims".to_string(),
            ))
            .await
            .map_err(|e| AdminError::Database(e.to_string()))?
            .and_then(|row| row.try_get_by_index(0).ok());

        // Unique addresses
        let unique_result: Option<i64> = db
            .query_one(Statement::from_string(
                sea_orm::DatabaseBackend::Postgres,
                "SELECT COUNT(DISTINCT wallet_address) FROM claims".to_string(),
            ))
            .await
            .map_err(|e| AdminError::Database(e.to_string()))?
            .and_then(|row| row.try_get_by_index(0).ok());

        let yesterday = Utc::now() - Duration::hours(24);

        // Claims in last 24h
        let claims_24h = claim_entity::Entity::find()
            .filter(claim_entity::Column::CreatedAt.gte(yesterday))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        // Amount in last 24h
        let amount_24h_result: Option<i64> = db
            .query_one(Statement::from_string(
                sea_orm::DatabaseBackend::Postgres,
                format!(
                    "SELECT COALESCE(SUM(amount), 0)::bigint FROM claims WHERE created_at >= '{}'",
                    yesterday.format("%Y-%m-%d %H:%M:%S")
                ),
            ))
            .await
            .map_err(|e| AdminError::Database(e.to_string()))?
            .and_then(|row| row.try_get_by_index(0).ok());

        // Pending claims
        let pending = claim_entity::Entity::find()
            .filter(claim_entity::Column::Status.eq("pending"))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        // Failed claims
        let failed = claim_entity::Entity::find()
            .filter(claim_entity::Column::Status.eq("failed"))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        Ok(FaucetStats {
            total_claims,
            total_amount_sompi: total_amount_result.unwrap_or(0) as u64,
            unique_addresses: unique_result.unwrap_or(0) as u64,
            claims_last_24h: claims_24h,
            amount_last_24h_sompi: amount_24h_result.unwrap_or(0) as u64,
            pending_claims: pending,
            failed_claims: failed,
        })
    }

    async fn get_claim_stats(&self, period: StatsPeriod) -> Result<ClaimStats, AdminError> {
        let db = self.db_pool.connection();

        let since = match period {
            StatsPeriod::Hour => Utc::now() - Duration::hours(1),
            StatsPeriod::Day => Utc::now() - Duration::days(1),
            StatsPeriod::Week => Utc::now() - Duration::weeks(1),
            StatsPeriod::Month => Utc::now() - Duration::days(30),
        };

        // Claims count
        let claims_count = claim_entity::Entity::find()
            .filter(claim_entity::Column::CreatedAt.gte(since))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        // Total amount
        let total_result: Option<i64> = db
            .query_one(Statement::from_string(
                sea_orm::DatabaseBackend::Postgres,
                format!(
                    "SELECT COALESCE(SUM(amount), 0)::bigint FROM claims WHERE created_at >= '{}'",
                    since.format("%Y-%m-%d %H:%M:%S")
                ),
            ))
            .await
            .map_err(|e| AdminError::Database(e.to_string()))?
            .and_then(|row| row.try_get_by_index(0).ok());

        // Unique addresses
        let unique_result: Option<i64> = db
            .query_one(Statement::from_string(
                sea_orm::DatabaseBackend::Postgres,
                format!(
                    "SELECT COUNT(DISTINCT wallet_address) FROM claims WHERE created_at >= '{}'",
                    since.format("%Y-%m-%d %H:%M:%S")
                ),
            ))
            .await
            .map_err(|e| AdminError::Database(e.to_string()))?
            .and_then(|row| row.try_get_by_index(0).ok());

        // Successful claims
        let successful = claim_entity::Entity::find()
            .filter(claim_entity::Column::CreatedAt.gte(since))
            .filter(claim_entity::Column::Status.eq("confirmed"))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        let total_amount = total_result.unwrap_or(0) as u64;
        let unique_addresses = unique_result.unwrap_or(0) as u64;

        let avg = if claims_count > 0 {
            total_amount / claims_count
        } else {
            0
        };

        let success_rate = if claims_count > 0 {
            successful as f64 / claims_count as f64
        } else {
            0.0
        };

        Ok(ClaimStats {
            period,
            claims_count,
            total_amount_sompi: total_amount,
            unique_addresses,
            avg_amount_sompi: avg,
            success_rate,
        })
    }

    async fn clear_cache(&self, cache_type: CacheType) -> Result<(), AdminError> {
        let mut conn = self
            .redis_pool
            .pool()
            .get()
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        match cache_type {
            CacheType::RateLimits => {
                // Use SCAN instead of KEYS for production safety
                let keys = scan_keys_pattern(&mut conn, "faucet:ratelimit:*")
                    .await
                    .map_err(|e| AdminError::Redis(e.to_string()))?;

                if !keys.is_empty() {
                    redis::cmd("DEL")
                        .arg(&keys)
                        .query_async::<()>(&mut conn)
                        .await
                        .map_err(|e| AdminError::Redis(e.to_string()))?;
                }

                info!("Admin: Cleared {} rate limit keys", keys.len());
            }
            CacheType::UtxoLocks => {
                warn!("UTXO lock clearing not implemented via Redis - locks are in-memory");
            }
            CacheType::All => {
                // Clear rate limits only - don't flush entire DB
                let keys = scan_keys_pattern(&mut conn, "faucet:*")
                    .await
                    .map_err(|e| AdminError::Redis(e.to_string()))?;

                if !keys.is_empty() {
                    redis::cmd("DEL")
                        .arg(&keys)
                        .query_async::<()>(&mut conn)
                        .await
                        .map_err(|e| AdminError::Redis(e.to_string()))?;
                }

                warn!("Admin: Cleared {} faucet cache keys", keys.len());
            }
        }

        Ok(())
    }

    async fn log_action(&self, action: AdminAction, admin_id: &str) -> Result<(), AdminError> {
        let db = self.db_pool.connection();

        let log_entry = audit_entity::ActiveModel {
            id: sea_orm::ActiveValue::Set(Uuid::new_v4()),
            action: sea_orm::ActiveValue::Set(format!("admin:{}", action)),
            entity_type: sea_orm::ActiveValue::Set("admin".to_string()),
            entity_id: sea_orm::ActiveValue::Set(Some(admin_id.to_string())),
            ip_address: sea_orm::ActiveValue::Set(None),
            metadata: sea_orm::ActiveValue::Set(Some(
                serde_json::to_value(&action).unwrap_or_default().into(),
            )),
            created_at: sea_orm::ActiveValue::Set(Utc::now().into()),
        };

        audit_entity::Entity::insert(log_entry)
            .exec(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))?;

        Ok(())
    }
}

/// SCAN keys matching pattern (production-safe alternative to KEYS)
async fn scan_keys_pattern(
    conn: &mut deadpool_redis::Connection,
    pattern: &str,
) -> Result<Vec<String>, redis::RedisError> {
    let mut cursor = 0u64;
    let mut all_keys = Vec::new();

    loop {
        let (next_cursor, keys): (u64, Vec<String>) = redis::cmd("SCAN")
            .arg(cursor)
            .arg("MATCH")
            .arg(pattern)
            .arg("COUNT")
            .arg(100)
            .query_async(conn)
            .await?;

        all_keys.extend(keys);
        cursor = next_cursor;

        if cursor == 0 {
            break;
        }
    }

    Ok(all_keys)
}

/// Parse rate limit key from string format
fn parse_rate_limit_key(key: &str) -> Result<RateLimitKey, AdminError> {
    // Expected format: network:type:identifier (e.g., "testnet-10:ip:192.168.1.1")
    let parts: Vec<&str> = key.splitn(3, ':').collect();
    if parts.len() < 3 {
        return Err(AdminError::InvalidInput(format!(
            "Invalid key format: {}. Expected: network:type:identifier",
            key
        )));
    }

    let network = parts[0];
    let key_type = parts[1];
    let value = parts[2];

    match key_type {
        "ip" => {
            let ip: IpAddr = value.parse().map_err(|_| {
                AdminError::InvalidInput(format!("Invalid IP address: {}", value))
            })?;
            Ok(RateLimitKey::for_ip(network, ip))
        }
        "address" | "addr" => Ok(RateLimitKey::for_address(network, value)),
        _ => Err(AdminError::InvalidInput(format!(
            "Unknown key type: {}. Expected: ip or address",
            key_type
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_rate_limit_key_ip() {
        let key = parse_rate_limit_key("testnet-10:ip:192.168.1.1").unwrap();
        assert_eq!(key.network(), "testnet-10");
        assert_eq!(key.identifier(), "192.168.1.1");
    }

    #[test]
    fn test_parse_rate_limit_key_address() {
        let key = parse_rate_limit_key("mainnet:address:kaspa:qqqqqq").unwrap();
        assert_eq!(key.network(), "mainnet");
        assert_eq!(key.identifier(), "kaspa:qqqqqq");
    }

    #[test]
    fn test_parse_rate_limit_key_invalid() {
        assert!(parse_rate_limit_key("invalid").is_err());
        assert!(parse_rate_limit_key("only:two").is_err());
    }
}
