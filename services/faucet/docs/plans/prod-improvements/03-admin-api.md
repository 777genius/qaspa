# Итерация 3: Admin API

## Цель

Создать защищённый API для администрирования faucet:
- Управление rate limits (сброс, просмотр)
- Просмотр статистики по кошелькам
- Ручной override ограничений
- Мониторинг состояния системы

## Текущее состояние

### Что есть
- Rate limiter с Redis backend (`RedisRateLimiter`)
- Claim history в PostgreSQL
- Аудит лог всех операций
- DI контейнер с доступом ко всем сервисам

### Чего нет
- Никаких admin endpoints
- Нет аутентификации для admin операций
- Нет механизма override rate limits
- Нет агрегированной статистики

## Требования

### Функциональные

1. **Rate Limit Management**
   - `POST /admin/rate-limits/{ip}/reset` - сброс лимита для IP
   - `POST /admin/rate-limits/{address}/reset` - сброс лимита для адреса
   - `GET /admin/rate-limits/{ip}` - текущее состояние лимита
   - `GET /admin/rate-limits/{address}` - текущее состояние лимита

2. **Statistics**
   - `GET /admin/stats` - общая статистика
   - `GET /admin/stats/claims` - статистика claims за период
   - `GET /admin/wallets/{network}/balance` - баланс faucet кошелька

3. **Override**
   - `POST /admin/override/whitelist` - добавить IP/адрес в whitelist
   - `DELETE /admin/override/whitelist/{entry}` - удалить из whitelist
   - `GET /admin/override/whitelist` - список whitelist

4. **System**
   - `GET /admin/config` - текущая конфигурация (без секретов)
   - `POST /admin/cache/clear` - очистка кешей

### Нефункциональные

- Bearer token аутентификация
- Rate limiting на admin endpoints (защита от brute-force)
- Audit logging всех admin операций
- Не экспонировать секреты в ответах

## Архитектура решения

### Структура модуля

```
src/features/admin/
├── mod.rs
├── domain/
│   ├── mod.rs
│   ├── admin_action.rs      # Enum действий для audit (value object)
│   ├── whitelist_entry.rs   # WhitelistEntry (value object)
│   └── events.rs            # AdminActionRecorded (domain event)
├── application/
│   ├── mod.rs
│   ├── ports/
│   │   ├── mod.rs
│   │   ├── whitelist_repository.rs  # WhitelistRepository trait
│   │   ├── stats_repository.rs      # StatsRepository trait
│   │   └── audit_logger.rs          # AuditLogger trait
│   ├── commands/
│   │   ├── mod.rs
│   │   ├── reset_rate_limit.rs      # ResetRateLimitCommand
│   │   ├── add_to_whitelist.rs      # AddToWhitelistCommand
│   │   ├── remove_from_whitelist.rs # RemoveFromWhitelistCommand
│   │   └── clear_cache.rs           # ClearCacheCommand
│   └── queries/
│       ├── mod.rs
│       ├── get_rate_limit_status.rs # GetRateLimitStatusQuery
│       ├── get_whitelist.rs         # GetWhitelistQuery
│       ├── get_stats.rs             # GetStatsQuery
│       └── get_claim_stats.rs       # GetClaimStatsQuery
├── infrastructure/
│   ├── mod.rs
│   ├── redis_whitelist_repository.rs  # WhitelistRepository impl
│   ├── seaorm_stats_repository.rs     # StatsRepository impl
│   └── db_audit_logger.rs             # AuditLogger impl
└── presentation/
    ├── mod.rs
    ├── handlers.rs          # HTTP handlers
    ├── dto.rs               # Request/Response DTOs
    ├── middleware.rs        # Auth middleware
    └── routes.rs            # Route definitions
```

> **Архитектурное соответствие:**
> - **CQRS**: Commands (`reset_rate_limit`, `add_to_whitelist`, etc.) и Queries (`get_stats`, `get_whitelist`, etc.) разделены
> - **Ports & Adapters**: Traits в `application/ports/`, implementations в `infrastructure/`
> - **Domain Events**: `AdminActionRecorded` для audit trail
> - **DI**: Shaku для всех компонентов

### Аутентификация

```rust
// src/features/admin/presentation/middleware.rs

use axum::{
    extract::Request,
    http::{header, StatusCode},
    middleware::Next,
    response::Response,
};
use secrecy::{ExposeSecret, SecretString};

/// Admin API authentication middleware.
/// Validates Bearer token against configured admin token.
pub async fn admin_auth(
    State(admin_token): State<SecretString>,
    request: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    let auth_header = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|h| h.to_str().ok());

    match auth_header {
        Some(auth) if auth.starts_with("Bearer ") => {
            let token = &auth[7..];

            // Constant-time comparison
            if constant_time_eq(token.as_bytes(), admin_token.expose_secret().as_bytes()) {
                Ok(next.run(request).await)
            } else {
                Err(StatusCode::UNAUTHORIZED)
            }
        }
        _ => Err(StatusCode::UNAUTHORIZED),
    }
}

/// Constant-time string comparison to prevent timing attacks.
fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }

    let mut result = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        result |= x ^ y;
    }
    result == 0
}
```

### Domain Types

```rust
// src/features/admin/domain/admin_action.rs

use serde::{Deserialize, Serialize};
use std::fmt;

/// Admin action types for audit logging.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdminAction {
    /// Reset rate limit for IP or address
    RateLimitReset { target: String, target_type: TargetType },
    /// Add entry to whitelist
    WhitelistAdd { entry: String, entry_type: TargetType },
    /// Remove entry from whitelist
    WhitelistRemove { entry: String },
    /// Clear cache
    CacheClear { cache_type: CacheType },
    /// View statistics (for audit trail)
    StatsView { stat_type: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TargetType {
    Ip,
    Address,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CacheType {
    RateLimits,
    UtxoLocks,
    All,
}

impl fmt::Display for AdminAction {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AdminAction::RateLimitReset { target, target_type } => {
                write!(f, "rate_limit_reset:{}:{}", target_type_str(target_type), target)
            }
            AdminAction::WhitelistAdd { entry, entry_type } => {
                write!(f, "whitelist_add:{}:{}", target_type_str(entry_type), entry)
            }
            AdminAction::WhitelistRemove { entry } => {
                write!(f, "whitelist_remove:{}", entry)
            }
            AdminAction::CacheClear { cache_type } => {
                write!(f, "cache_clear:{:?}", cache_type)
            }
            AdminAction::StatsView { stat_type } => {
                write!(f, "stats_view:{}", stat_type)
            }
        }
    }
}

fn target_type_str(t: &TargetType) -> &'static str {
    match t {
        TargetType::Ip => "ip",
        TargetType::Address => "address",
    }
}
```

```rust
// src/features/admin/domain/whitelist_entry.rs

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Whitelist entry that bypasses rate limiting.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WhitelistEntry {
    /// IP address or wallet address
    pub value: String,
    /// Type of entry
    pub entry_type: WhitelistEntryType,
    /// When the entry was added
    pub created_at: DateTime<Utc>,
    /// Who added the entry (for audit)
    pub created_by: String,
    /// Optional expiration
    pub expires_at: Option<DateTime<Utc>>,
    /// Reason for whitelisting
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum WhitelistEntryType {
    Ip,
    Address,
}

impl WhitelistEntry {
    pub fn new_ip(ip: String, created_by: String, reason: Option<String>) -> Self {
        Self {
            value: ip,
            entry_type: WhitelistEntryType::Ip,
            created_at: Utc::now(),
            created_by,
            expires_at: None,
            reason,
        }
    }

    pub fn new_address(address: String, created_by: String, reason: Option<String>) -> Self {
        Self {
            value: address,
            entry_type: WhitelistEntryType::Address,
            created_at: Utc::now(),
            created_by,
            expires_at: None,
            reason,
        }
    }

    pub fn with_expiration(mut self, expires_at: DateTime<Utc>) -> Self {
        self.expires_at = Some(expires_at);
        self
    }

    pub fn is_expired(&self) -> bool {
        self.expires_at
            .map(|exp| exp < Utc::now())
            .unwrap_or(false)
    }

    /// Redis key for this entry
    pub fn redis_key(&self) -> String {
        match self.entry_type {
            WhitelistEntryType::Ip => format!("whitelist:ip:{}", self.value),
            WhitelistEntryType::Address => format!("whitelist:addr:{}", self.value),
        }
    }
}

### Domain Events

```rust
// src/features/admin/domain/events.rs

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use super::admin_action::AdminAction;

/// Domain event: Admin action was recorded
///
/// Emitted after any admin operation for audit trail.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdminActionRecorded {
    pub action: AdminAction,
    pub admin_id: String,
    pub timestamp: DateTime<Utc>,
    pub ip_address: Option<String>,
    pub success: bool,
    pub error_message: Option<String>,
}

impl AdminActionRecorded {
    pub fn success(action: AdminAction, admin_id: &str, ip: Option<String>) -> Self {
        Self {
            action,
            admin_id: admin_id.to_string(),
            timestamp: Utc::now(),
            ip_address: ip,
            success: true,
            error_message: None,
        }
    }

    pub fn failure(action: AdminAction, admin_id: &str, ip: Option<String>, error: &str) -> Self {
        Self {
            action,
            admin_id: admin_id.to_string(),
            timestamp: Utc::now(),
            ip_address: ip,
            success: false,
            error_message: Some(error.to_string()),
        }
    }
}
```

### Application Layer - Ports

```rust
// src/features/admin/application/ports/whitelist_repository.rs

use async_trait::async_trait;

use crate::features::admin::domain::WhitelistEntry;

/// Port: Whitelist storage abstraction
#[async_trait]
pub trait WhitelistRepository: shaku::Interface + Send + Sync {
    async fn add(&self, entry: WhitelistEntry) -> Result<(), AdminError>;
    async fn remove(&self, key: &str) -> Result<(), AdminError>;
    async fn get_all(&self) -> Result<Vec<WhitelistEntry>, AdminError>;
    async fn is_whitelisted(&self, value: &str) -> Result<bool, AdminError>;
}
```

```rust
// src/features/admin/application/ports/stats_repository.rs

use async_trait::async_trait;

use super::super::queries::{FaucetStats, ClaimStats, StatsPeriod};

/// Port: Statistics repository abstraction
#[async_trait]
pub trait StatsRepository: shaku::Interface + Send + Sync {
    async fn get_faucet_stats(&self) -> Result<FaucetStats, AdminError>;
    async fn get_claim_stats(&self, period: StatsPeriod) -> Result<ClaimStats, AdminError>;
}
```

```rust
// src/features/admin/application/ports/audit_logger.rs

use async_trait::async_trait;

use crate::features::admin::domain::events::AdminActionRecorded;

/// Port: Audit logging abstraction
#[async_trait]
pub trait AuditLogger: shaku::Interface + Send + Sync {
    async fn log(&self, event: AdminActionRecorded) -> Result<(), AdminError>;
}
```

### Application Layer - Commands (CQRS)

```rust
// src/features/admin/application/commands/reset_rate_limit.rs

use std::sync::Arc;
use std::net::IpAddr;

use shaku::Component;

use crate::features::admin::application::ports::AuditLogger;
use crate::features::admin::domain::{AdminAction, TargetType};
use crate::features::admin::domain::events::AdminActionRecorded;
use crate::features::rate_limit::application::ports::RateLimiter;

/// Command: Reset rate limit for IP or address
pub struct ResetRateLimitCommand {
    pub network: String,
    pub target: RateLimitTarget,
    pub admin_id: String,
}

pub enum RateLimitTarget {
    Ip(IpAddr),
    Address(String),
}

/// Command handler
#[derive(Component)]
#[shaku(interface = ResetRateLimitHandler)]
pub struct ResetRateLimitHandlerImpl {
    #[shaku(inject)]
    rate_limiter: Arc<dyn RateLimiter>,
    #[shaku(inject)]
    audit_logger: Arc<dyn AuditLogger>,
}

#[async_trait::async_trait]
pub trait ResetRateLimitHandler: shaku::Interface + Send + Sync {
    async fn handle(&self, command: ResetRateLimitCommand) -> Result<(), AdminError>;
}

#[async_trait::async_trait]
impl ResetRateLimitHandler for ResetRateLimitHandlerImpl {
    async fn handle(&self, command: ResetRateLimitCommand) -> Result<(), AdminError> {
        let (target_str, target_type) = match &command.target {
            RateLimitTarget::Ip(ip) => (ip.to_string(), TargetType::Ip),
            RateLimitTarget::Address(addr) => (addr.clone(), TargetType::Address),
        };

        // Execute command
        let key = match &command.target {
            RateLimitTarget::Ip(ip) => RateLimitKey::for_ip(&command.network, *ip),
            RateLimitTarget::Address(addr) => RateLimitKey::for_address(&command.network, addr),
        };

        self.rate_limiter.reset(&key).await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        // Emit audit event
        let action = AdminAction::RateLimitReset {
            target: target_str,
            target_type,
        };
        let event = AdminActionRecorded::success(action, &command.admin_id, None);
        self.audit_logger.log(event).await?;

        Ok(())
    }
}
```

```rust
// src/features/admin/application/commands/add_to_whitelist.rs

use std::sync::Arc;

use shaku::Component;

use crate::features::admin::application::ports::{AuditLogger, WhitelistRepository};
use crate::features::admin::domain::{AdminAction, TargetType, WhitelistEntry, WhitelistEntryType};
use crate::features::admin::domain::events::AdminActionRecorded;

/// Command: Add entry to whitelist
pub struct AddToWhitelistCommand {
    pub entry: WhitelistEntry,
    pub admin_id: String,
}

#[derive(Component)]
#[shaku(interface = AddToWhitelistHandler)]
pub struct AddToWhitelistHandlerImpl {
    #[shaku(inject)]
    whitelist_repo: Arc<dyn WhitelistRepository>,
    #[shaku(inject)]
    audit_logger: Arc<dyn AuditLogger>,
}

#[async_trait::async_trait]
pub trait AddToWhitelistHandler: shaku::Interface + Send + Sync {
    async fn handle(&self, command: AddToWhitelistCommand) -> Result<(), AdminError>;
}

#[async_trait::async_trait]
impl AddToWhitelistHandler for AddToWhitelistHandlerImpl {
    async fn handle(&self, command: AddToWhitelistCommand) -> Result<(), AdminError> {
        let entry_type = match command.entry.entry_type {
            WhitelistEntryType::Ip => TargetType::Ip,
            WhitelistEntryType::Address => TargetType::Address,
        };

        // Execute command
        self.whitelist_repo.add(command.entry.clone()).await?;

        // Emit audit event
        let action = AdminAction::WhitelistAdd {
            entry: command.entry.value,
            entry_type,
        };
        let event = AdminActionRecorded::success(action, &command.admin_id, None);
        self.audit_logger.log(event).await?;

        Ok(())
    }
}
```

### Application Layer - Queries (CQRS)

```rust
// src/features/admin/application/queries/get_stats.rs

use std::sync::Arc;

use shaku::Component;

use crate::features::admin::application::ports::StatsRepository;

/// Query: Get overall faucet statistics
pub struct GetStatsQuery;

/// Query result
#[derive(Debug, Clone)]
pub struct FaucetStats {
    pub total_claims: u64,
    pub total_amount_sompi: u64,
    pub unique_addresses: u64,
    pub claims_last_24h: u64,
    pub amount_last_24h_sompi: u64,
    pub pending_claims: u64,
    pub failed_claims: u64,
}

#[derive(Component)]
#[shaku(interface = GetStatsHandler)]
pub struct GetStatsHandlerImpl {
    #[shaku(inject)]
    stats_repo: Arc<dyn StatsRepository>,
}

#[async_trait::async_trait]
pub trait GetStatsHandler: shaku::Interface + Send + Sync {
    async fn handle(&self, query: GetStatsQuery) -> Result<FaucetStats, AdminError>;
}

#[async_trait::async_trait]
impl GetStatsHandler for GetStatsHandlerImpl {
    async fn handle(&self, _query: GetStatsQuery) -> Result<FaucetStats, AdminError> {
        self.stats_repo.get_faucet_stats().await
    }
}
```

```rust
// src/features/admin/application/queries/get_whitelist.rs

use std::sync::Arc;

use shaku::Component;

use crate::features::admin::application::ports::WhitelistRepository;
use crate::features::admin::domain::WhitelistEntry;

/// Query: Get all whitelist entries
pub struct GetWhitelistQuery;

#[derive(Component)]
#[shaku(interface = GetWhitelistHandler)]
pub struct GetWhitelistHandlerImpl {
    #[shaku(inject)]
    whitelist_repo: Arc<dyn WhitelistRepository>,
}

#[async_trait::async_trait]
pub trait GetWhitelistHandler: shaku::Interface + Send + Sync {
    async fn handle(&self, query: GetWhitelistQuery) -> Result<Vec<WhitelistEntry>, AdminError>;
}

#[async_trait::async_trait]
impl GetWhitelistHandler for GetWhitelistHandlerImpl {
    async fn handle(&self, _query: GetWhitelistQuery) -> Result<Vec<WhitelistEntry>, AdminError> {
        self.whitelist_repo.get_all().await
    }
}
```

### Application Layer (legacy - удалить после рефакторинга)

```rust
// src/features/admin/application/ports.rs

use async_trait::async_trait;
use std::net::IpAddr;

use crate::features::admin::domain::{AdminAction, WhitelistEntry};

/// Admin service port.
#[async_trait]
pub trait AdminService: Send + Sync {
    // Rate limit management
    async fn reset_rate_limit_ip(&self, ip: IpAddr, network: &str) -> Result<(), AdminError>;
    async fn reset_rate_limit_address(&self, address: &str, network: &str) -> Result<(), AdminError>;
    async fn get_rate_limit_status(&self, key: &str) -> Result<RateLimitStatus, AdminError>;

    // Whitelist management
    async fn add_to_whitelist(&self, entry: WhitelistEntry) -> Result<(), AdminError>;
    async fn remove_from_whitelist(&self, key: &str) -> Result<(), AdminError>;
    async fn get_whitelist(&self) -> Result<Vec<WhitelistEntry>, AdminError>;
    async fn is_whitelisted(&self, value: &str) -> Result<bool, AdminError>;

    // Statistics
    async fn get_stats(&self) -> Result<FaucetStats, AdminError>;
    async fn get_claim_stats(&self, period: StatsPeriod) -> Result<ClaimStats, AdminError>;

    // Cache management
    async fn clear_cache(&self, cache_type: CacheType) -> Result<(), AdminError>;

    // Audit
    async fn log_action(&self, action: AdminAction, admin_id: &str) -> Result<(), AdminError>;
}

#[derive(Debug, Clone)]
pub struct RateLimitStatus {
    pub key: String,
    pub current_count: u32,
    pub limit: u32,
    pub ttl_seconds: u64,
    pub is_whitelisted: bool,
}

#[derive(Debug, Clone)]
pub struct FaucetStats {
    pub total_claims: u64,
    pub total_amount_sompi: u64,
    pub unique_addresses: u64,
    pub claims_last_24h: u64,
    pub amount_last_24h_sompi: u64,
    pub pending_claims: u64,
    pub failed_claims: u64,
}

#[derive(Debug, Clone)]
pub struct ClaimStats {
    pub period: StatsPeriod,
    pub claims_count: u64,
    pub total_amount_sompi: u64,
    pub unique_addresses: u64,
    pub avg_amount_sompi: u64,
    pub success_rate: f64,
}

#[derive(Debug, Clone, Copy)]
pub enum StatsPeriod {
    Hour,
    Day,
    Week,
    Month,
}

use crate::features::admin::domain::CacheType;

#[derive(Debug, thiserror::Error)]
pub enum AdminError {
    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Invalid input: {0}")]
    InvalidInput(String),

    #[error("Database error: {0}")]
    Database(String),

    #[error("Redis error: {0}")]
    Redis(String),

    #[error("Internal error: {0}")]
    Internal(String),
}
```

### Service Implementation

```rust
// src/features/admin/application/services.rs

use std::net::IpAddr;
use std::sync::Arc;

use async_trait::async_trait;
use sea_orm::{EntityTrait, QueryFilter, ColumnTrait, QuerySelect};
use shaku::Component;
use tracing::{info, warn};

use super::ports::*;
use crate::features::admin::domain::{AdminAction, CacheType, WhitelistEntry};
use crate::features::rate_limit::application::ports::RateLimiter;
use crate::features::rate_limit::domain::RateLimitKey;
use crate::shared::infrastructure::db::DatabasePool;
use crate::shared::infrastructure::redis::RedisPool;

#[derive(Component)]
#[shaku(interface = AdminService)]
pub struct AdminServiceImpl {
    #[shaku(inject)]
    rate_limiter: Arc<dyn RateLimiter>,

    #[shaku(inject)]
    db_pool: Arc<dyn DatabasePool>,

    #[shaku(inject)]
    redis_pool: Arc<dyn RedisPool>,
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

        let count = self.rate_limiter
            .get_count(&rate_key)
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        let is_whitelisted = self.is_whitelisted(key).await.unwrap_or(false);

        Ok(RateLimitStatus {
            key: key.to_string(),
            current_count: count,
            limit: 10, // TODO: Get from config
            ttl_seconds: 3600, // TODO: Get actual TTL from Redis
            is_whitelisted,
        })
    }

    async fn add_to_whitelist(&self, entry: WhitelistEntry) -> Result<(), AdminError> {
        let mut conn = self.redis_pool
            .pool()
            .get()
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        let key = entry.redis_key();
        let value = serde_json::to_string(&entry)
            .map_err(|e| AdminError::Internal(e.to_string()))?;

        // Set with optional expiration
        if let Some(expires_at) = entry.expires_at {
            let ttl = (expires_at - chrono::Utc::now()).num_seconds();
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
        let mut conn = self.redis_pool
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
            return Err(AdminError::NotFound(format!("Whitelist entry not found: {}", key)));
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
        let mut conn = self.redis_pool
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
        let mut conn = self.redis_pool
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

        // Use SeaORM queries for all statistics
        let total_claims = entity::claims::Entity::find()
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        let total_amount: Option<i64> = entity::claims::Entity::find()
            .select_only()
            .column_as(entity::claims::Column::Amount.sum(), "total")
            .into_tuple()
            .one(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))?;

        let unique_addresses = entity::claims::Entity::find()
            .select_only()
            .column(entity::claims::Column::Address)
            .distinct()
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        let yesterday = chrono::Utc::now() - chrono::Duration::hours(24);

        let claims_24h = entity::claims::Entity::find()
            .filter(entity::claims::Column::CreatedAt.gte(yesterday))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        let amount_24h: Option<i64> = entity::claims::Entity::find()
            .filter(entity::claims::Column::CreatedAt.gte(yesterday))
            .select_only()
            .column_as(entity::claims::Column::Amount.sum(), "total")
            .into_tuple()
            .one(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))?;

        let pending = entity::claims::Entity::find()
            .filter(entity::claims::Column::Status.eq("pending"))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        let failed = entity::claims::Entity::find()
            .filter(entity::claims::Column::Status.eq("failed"))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        Ok(FaucetStats {
            total_claims,
            total_amount_sompi: total_amount.unwrap_or(0) as u64,
            unique_addresses,
            claims_last_24h: claims_24h,
            amount_last_24h_sompi: amount_24h.unwrap_or(0) as u64,
            pending_claims: pending,
            failed_claims: failed,
        })
    }

    async fn get_claim_stats(&self, period: StatsPeriod) -> Result<ClaimStats, AdminError> {
        let db = self.db_pool.connection();

        let since = match period {
            StatsPeriod::Hour => chrono::Utc::now() - chrono::Duration::hours(1),
            StatsPeriod::Day => chrono::Utc::now() - chrono::Duration::days(1),
            StatsPeriod::Week => chrono::Utc::now() - chrono::Duration::weeks(1),
            StatsPeriod::Month => chrono::Utc::now() - chrono::Duration::days(30),
        };

        let claims_count = entity::claims::Entity::find()
            .filter(entity::claims::Column::CreatedAt.gte(since))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        let total_amount: Option<i64> = entity::claims::Entity::find()
            .filter(entity::claims::Column::CreatedAt.gte(since))
            .select_only()
            .column_as(entity::claims::Column::Amount.sum(), "total")
            .into_tuple()
            .one(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))?;

        let unique_addresses = entity::claims::Entity::find()
            .filter(entity::claims::Column::CreatedAt.gte(since))
            .select_only()
            .column(entity::claims::Column::Address)
            .distinct()
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        let successful = entity::claims::Entity::find()
            .filter(entity::claims::Column::CreatedAt.gte(since))
            .filter(entity::claims::Column::Status.eq("confirmed"))
            .count(db)
            .await
            .map_err(|e| AdminError::Database(e.to_string()))? as u64;

        let avg = if claims_count > 0 {
            total_amount.unwrap_or(0) as u64 / claims_count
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
            total_amount_sompi: total_amount.unwrap_or(0) as u64,
            unique_addresses,
            avg_amount_sompi: avg,
            success_rate,
        })
    }

    async fn clear_cache(&self, cache_type: CacheType) -> Result<(), AdminError> {
        let mut conn = self.redis_pool
            .pool()
            .get()
            .await
            .map_err(|e| AdminError::Redis(e.to_string()))?;

        match cache_type {
            CacheType::RateLimits => {
                // Use SCAN instead of KEYS for production safety
                let keys = scan_keys_pattern(&mut conn, "rate_limit:*").await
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
                warn!("UTXO lock clearing not implemented via Redis");
            }
            CacheType::All => {
                redis::cmd("FLUSHDB")
                    .query_async::<()>(&mut conn)
                    .await
                    .map_err(|e| AdminError::Redis(e.to_string()))?;

                warn!("Admin: Flushed entire Redis database");
            }
        }

        Ok(())
    }

    async fn log_action(&self, action: AdminAction, admin_id: &str) -> Result<(), AdminError> {
        let db = self.db_pool.connection();

        let log_entry = entity::audit_log::ActiveModel {
            id: sea_orm::ActiveValue::NotSet,
            action: sea_orm::ActiveValue::Set(action.to_string()),
            actor: sea_orm::ActiveValue::Set(admin_id.to_string()),
            details: sea_orm::ActiveValue::Set(Some(
                serde_json::to_string(&action).unwrap_or_default()
            )),
            created_at: sea_orm::ActiveValue::Set(chrono::Utc::now()),
            ..Default::default()
        };

        entity::audit_log::Entity::insert(log_entry)
            .one(db)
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

fn parse_rate_limit_key(key: &str) -> Result<RateLimitKey, AdminError> {
    let parts: Vec<&str> = key.splitn(3, ':').collect();
    if parts.len() < 3 {
        return Err(AdminError::InvalidInput(format!("Invalid key format: {}", key)));
    }

    let network = parts[0];
    let key_type = parts[1];
    let value = parts[2];

    match key_type {
        "ip" => {
            let ip: std::net::IpAddr = value.parse()
                .map_err(|_| AdminError::InvalidInput(format!("Invalid IP: {}", value)))?;
            Ok(RateLimitKey::for_ip(network, ip))
        }
        "addr" => Ok(RateLimitKey::for_address(network, value)),
        _ => Err(AdminError::InvalidInput(format!("Unknown key type: {}", key_type))),
    }
}
```

### HTTP Handlers

```rust
// src/features/admin/presentation/handlers.rs

use std::net::IpAddr;
use std::sync::Arc;

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::{Deserialize, Serialize};

use crate::api::AppState;
use crate::features::admin::application::ports::{AdminService, StatsPeriod};
use crate::features::admin::domain::{AdminAction, CacheType, TargetType, WhitelistEntry};
use crate::shared::infrastructure::http::{ApiError, ApiResponse};

// ============ Rate Limit Handlers ============

/// POST /admin/{network}/rate-limits/ip/{ip}/reset
pub async fn reset_ip_rate_limit(
    Path((network, ip)): Path<(String, String)>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    let ip_addr: IpAddr = ip.parse()
        .map_err(|_| ApiError::bad_request(format!("Invalid IP address: {}", ip)))?;

    state.admin_service
        .reset_rate_limit_ip(ip_addr, &network)
        .await
        .map_err(admin_error_to_api)?;

    let action = AdminAction::RateLimitReset {
        target: ip.clone(),
        target_type: TargetType::Ip,
    };
    let _ = state.admin_service.log_action(action, "admin").await;

    Ok(ApiResponse::ok(()))
}

/// POST /admin/{network}/rate-limits/address/{address}/reset
pub async fn reset_address_rate_limit(
    Path((network, address)): Path<(String, String)>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    state.admin_service
        .reset_rate_limit_address(&address, &network)
        .await
        .map_err(admin_error_to_api)?;

    let action = AdminAction::RateLimitReset {
        target: address.clone(),
        target_type: TargetType::Address,
    };
    let _ = state.admin_service.log_action(action, "admin").await;

    Ok(ApiResponse::ok(()))
}

/// GET /admin/rate-limits/{key}
pub async fn get_rate_limit_status(
    Path(key): Path<String>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<RateLimitStatusDto>>, (StatusCode, Json<ApiError>)> {
    let status = state.admin_service
        .get_rate_limit_status(&key)
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(RateLimitStatusDto::from(status)))
}

#[derive(Debug, Serialize)]
pub struct RateLimitStatusDto {
    pub key: String,
    pub current_count: u32,
    pub limit: u32,
    pub ttl_seconds: u64,
    pub remaining: u32,
    pub is_whitelisted: bool,
}

impl From<crate::features::admin::application::ports::RateLimitStatus> for RateLimitStatusDto {
    fn from(s: crate::features::admin::application::ports::RateLimitStatus) -> Self {
        Self {
            key: s.key,
            current_count: s.current_count,
            limit: s.limit,
            ttl_seconds: s.ttl_seconds,
            remaining: s.limit.saturating_sub(s.current_count),
            is_whitelisted: s.is_whitelisted,
        }
    }
}

// ============ Whitelist Handlers ============

#[derive(Debug, Deserialize)]
pub struct AddWhitelistRequest {
    pub value: String,
    #[serde(rename = "type")]
    pub entry_type: String,
    pub reason: Option<String>,
    pub expires_in_hours: Option<u32>,
}

/// POST /admin/whitelist
pub async fn add_to_whitelist(
    State(state): State<Arc<AppState>>,
    Json(request): Json<AddWhitelistRequest>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    let entry = match request.entry_type.as_str() {
        "ip" => {
            let _: IpAddr = request.value.parse()
                .map_err(|_| ApiError::bad_request("Invalid IP address"))?;
            WhitelistEntry::new_ip(request.value.clone(), "admin".to_string(), request.reason)
        }
        "address" => {
            WhitelistEntry::new_address(request.value.clone(), "admin".to_string(), request.reason)
        }
        _ => return Err(ApiError::bad_request("Invalid type. Use 'ip' or 'address'")),
    };

    let entry = if let Some(hours) = request.expires_in_hours {
        entry.with_expiration(chrono::Utc::now() + chrono::Duration::hours(hours as i64))
    } else {
        entry
    };

    state.admin_service
        .add_to_whitelist(entry)
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(()))
}

/// DELETE /admin/whitelist/{key}
pub async fn remove_from_whitelist(
    Path(key): Path<String>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    state.admin_service
        .remove_from_whitelist(&key)
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(()))
}

/// GET /admin/whitelist
pub async fn list_whitelist(
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<Vec<WhitelistEntryDto>>>, (StatusCode, Json<ApiError>)> {
    let entries = state.admin_service
        .get_whitelist()
        .await
        .map_err(admin_error_to_api)?;

    let dtos: Vec<WhitelistEntryDto> = entries.into_iter().map(WhitelistEntryDto::from).collect();
    Ok(ApiResponse::ok(dtos))
}

#[derive(Debug, Serialize)]
pub struct WhitelistEntryDto {
    pub key: String,
    pub value: String,
    pub entry_type: String,
    pub created_at: String,
    pub expires_at: Option<String>,
    pub reason: Option<String>,
}

impl From<WhitelistEntry> for WhitelistEntryDto {
    fn from(e: WhitelistEntry) -> Self {
        Self {
            key: e.redis_key(),
            value: e.value,
            entry_type: format!("{:?}", e.entry_type).to_lowercase(),
            created_at: e.created_at.to_rfc3339(),
            expires_at: e.expires_at.map(|t| t.to_rfc3339()),
            reason: e.reason,
        }
    }
}

// ============ Stats Handlers ============

/// GET /admin/stats
pub async fn get_stats(
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<FaucetStatsDto>>, (StatusCode, Json<ApiError>)> {
    let stats = state.admin_service
        .get_stats()
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(FaucetStatsDto::from(stats)))
}

#[derive(Debug, Serialize)]
pub struct FaucetStatsDto {
    pub total_claims: u64,
    pub total_amount_kas: String,
    pub unique_addresses: u64,
    pub claims_last_24h: u64,
    pub amount_last_24h_kas: String,
    pub pending_claims: u64,
    pub failed_claims: u64,
}

impl From<crate::features::admin::application::ports::FaucetStats> for FaucetStatsDto {
    fn from(s: crate::features::admin::application::ports::FaucetStats) -> Self {
        Self {
            total_claims: s.total_claims,
            total_amount_kas: format_kas(s.total_amount_sompi),
            unique_addresses: s.unique_addresses,
            claims_last_24h: s.claims_last_24h,
            amount_last_24h_kas: format_kas(s.amount_last_24h_sompi),
            pending_claims: s.pending_claims,
            failed_claims: s.failed_claims,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct ClaimStatsQuery {
    pub period: Option<String>,
}

/// GET /admin/stats/claims
pub async fn get_claim_stats(
    Query(query): Query<ClaimStatsQuery>,
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<ClaimStatsDto>>, (StatusCode, Json<ApiError>)> {
    let period = match query.period.as_deref() {
        Some("hour") => StatsPeriod::Hour,
        Some("week") => StatsPeriod::Week,
        Some("month") => StatsPeriod::Month,
        _ => StatsPeriod::Day,
    };

    let stats = state.admin_service
        .get_claim_stats(period)
        .await
        .map_err(admin_error_to_api)?;

    Ok(ApiResponse::ok(ClaimStatsDto::from(stats)))
}

#[derive(Debug, Serialize)]
pub struct ClaimStatsDto {
    pub period: String,
    pub claims_count: u64,
    pub total_amount_kas: String,
    pub unique_addresses: u64,
    pub avg_amount_kas: String,
    pub success_rate_percent: f64,
}

impl From<crate::features::admin::application::ports::ClaimStats> for ClaimStatsDto {
    fn from(s: crate::features::admin::application::ports::ClaimStats) -> Self {
        Self {
            period: format!("{:?}", s.period).to_lowercase(),
            claims_count: s.claims_count,
            total_amount_kas: format_kas(s.total_amount_sompi),
            unique_addresses: s.unique_addresses,
            avg_amount_kas: format_kas(s.avg_amount_sompi),
            success_rate_percent: (s.success_rate * 100.0).round(),
        }
    }
}

// ============ Cache Handlers ============

#[derive(Debug, Deserialize)]
pub struct ClearCacheRequest {
    pub cache_type: String,
}

/// POST /admin/cache/clear
pub async fn clear_cache(
    State(state): State<Arc<AppState>>,
    Json(request): Json<ClearCacheRequest>,
) -> Result<Json<ApiResponse<()>>, (StatusCode, Json<ApiError>)> {
    let cache_type = match request.cache_type.as_str() {
        "rate_limits" => CacheType::RateLimits,
        "utxo_locks" => CacheType::UtxoLocks,
        "all" => CacheType::All,
        _ => return Err(ApiError::bad_request("Invalid cache_type")),
    };

    state.admin_service
        .clear_cache(cache_type.clone())
        .await
        .map_err(admin_error_to_api)?;

    let action = AdminAction::CacheClear { cache_type };
    let _ = state.admin_service.log_action(action, "admin").await;

    Ok(ApiResponse::ok(()))
}

// ============ Helpers ============

fn format_kas(sompi: u64) -> String {
    let whole = sompi / 100_000_000;
    let frac = sompi % 100_000_000;
    format!("{}.{:08}", whole, frac)
}

fn admin_error_to_api(e: crate::features::admin::application::ports::AdminError) -> (StatusCode, Json<ApiError>) {
    use crate::features::admin::application::ports::AdminError;

    match e {
        AdminError::NotFound(msg) => ApiError::not_found(msg),
        AdminError::InvalidInput(msg) => ApiError::bad_request(msg),
        AdminError::Database(msg) => {
            tracing::error!("Admin database error: {}", msg);
            ApiError::internal_error()
        }
        AdminError::Redis(msg) => {
            tracing::error!("Admin redis error: {}", msg);
            ApiError::internal_error()
        }
        AdminError::Internal(msg) => {
            tracing::error!("Admin internal error: {}", msg);
            ApiError::internal_error()
        }
    }
}
```

### Router Configuration

```rust
// src/features/admin/presentation/routes.rs

use std::sync::Arc;

use axum::{
    middleware,
    routing::{delete, get, post},
    Router,
};
use secrecy::SecretString;

use crate::api::AppState;
use super::handlers::*;
use super::middleware::admin_auth;

pub fn admin_routes(admin_token: SecretString) -> Router<Arc<AppState>> {
    Router::new()
        // Rate limits
        .route("/:network/rate-limits/ip/:ip/reset", post(reset_ip_rate_limit))
        .route("/:network/rate-limits/address/:address/reset", post(reset_address_rate_limit))
        .route("/rate-limits/:key", get(get_rate_limit_status))

        // Whitelist
        .route("/whitelist", post(add_to_whitelist))
        .route("/whitelist", get(list_whitelist))
        .route("/whitelist/:key", delete(remove_from_whitelist))

        // Stats
        .route("/stats", get(get_stats))
        .route("/stats/claims", get(get_claim_stats))

        // Cache
        .route("/cache/clear", post(clear_cache))

        // Apply auth middleware to all admin routes
        .layer(middleware::from_fn_with_state(admin_token, admin_auth))
}
```

## Файлы для изменения

### Domain Layer
| # | Файл | Описание |
|---|------|----------|
| 1 | `src/features/admin/mod.rs` | Feature exports |
| 2 | `src/features/admin/domain/mod.rs` | Domain layer exports |
| 3 | `src/features/admin/domain/admin_action.rs` | AdminAction (value object) |
| 4 | `src/features/admin/domain/whitelist_entry.rs` | WhitelistEntry (value object) |
| 5 | `src/features/admin/domain/events.rs` | AdminActionRecorded (domain event) |

### Application Layer - Ports
| # | Файл | Описание |
|---|------|----------|
| 6 | `src/features/admin/application/mod.rs` | Application layer exports |
| 7 | `src/features/admin/application/ports/mod.rs` | Ports exports |
| 8 | `src/features/admin/application/ports/whitelist_repository.rs` | WhitelistRepository trait |
| 9 | `src/features/admin/application/ports/stats_repository.rs` | StatsRepository trait |
| 10 | `src/features/admin/application/ports/audit_logger.rs` | AuditLogger trait |

### Application Layer - Commands (CQRS)
| # | Файл | Описание |
|---|------|----------|
| 11 | `src/features/admin/application/commands/mod.rs` | Commands exports |
| 12 | `src/features/admin/application/commands/reset_rate_limit.rs` | ResetRateLimitCommand |
| 13 | `src/features/admin/application/commands/add_to_whitelist.rs` | AddToWhitelistCommand |
| 14 | `src/features/admin/application/commands/remove_from_whitelist.rs` | RemoveFromWhitelistCommand |
| 15 | `src/features/admin/application/commands/clear_cache.rs` | ClearCacheCommand |

### Application Layer - Queries (CQRS)
| # | Файл | Описание |
|---|------|----------|
| 16 | `src/features/admin/application/queries/mod.rs` | Queries exports |
| 17 | `src/features/admin/application/queries/get_rate_limit_status.rs` | GetRateLimitStatusQuery |
| 18 | `src/features/admin/application/queries/get_whitelist.rs` | GetWhitelistQuery |
| 19 | `src/features/admin/application/queries/get_stats.rs` | GetStatsQuery |
| 20 | `src/features/admin/application/queries/get_claim_stats.rs` | GetClaimStatsQuery |

### Infrastructure Layer (Adapters)
| # | Файл | Описание |
|---|------|----------|
| 21 | `src/features/admin/infrastructure/mod.rs` | Infrastructure exports |
| 22 | `src/features/admin/infrastructure/redis_whitelist_repository.rs` | WhitelistRepository impl |
| 23 | `src/features/admin/infrastructure/seaorm_stats_repository.rs` | StatsRepository impl |
| 24 | `src/features/admin/infrastructure/db_audit_logger.rs` | AuditLogger impl |

### Presentation Layer
| # | Файл | Описание |
|---|------|----------|
| 25 | `src/features/admin/presentation/mod.rs` | Presentation exports |
| 26 | `src/features/admin/presentation/handlers.rs` | HTTP handlers |
| 27 | `src/features/admin/presentation/dto.rs` | Request/Response DTOs |
| 28 | `src/features/admin/presentation/middleware.rs` | Auth middleware |
| 29 | `src/features/admin/presentation/routes.rs` | Route definitions |

### Модификации
| # | Файл | Изменения |
|---|------|-----------|
| 30 | `src/features/mod.rs` | Add `pub mod admin;` |
| 31 | `src/api/router.rs` | Add admin routes |
| 32 | `src/api/state.rs` | Add command/query handlers |
| 33 | `src/bootstrap/di/module.rs` | Register all handlers and repositories |
| 34 | `src/bootstrap/config.rs` | Add `admin_token: SecretString` |
| 35 | `.env.example` | Add `ADMIN_TOKEN=` |

## Тонкие моменты и edge cases

### 1. Constant-Time Token Comparison

```rust
// НЕПРАВИЛЬНО: уязвимо к timing attack
if token == admin_token { ... }

// ПРАВИЛЬНО: constant-time comparison
fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut result = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        result |= x ^ y;
    }
    result == 0
}
```

### 2. Token в памяти

```rust
// Используем SecretString для auto-zeroize при drop
use secrecy::{SecretString, ExposeSecret};

pub struct AdminConfig {
    pub token: SecretString,  // НЕ String!
}
```

### 3. Rate limiting на admin endpoints

```rust
// Защита от brute-force на токен
const ADMIN_AUTH_LIMIT: u32 = 10;
const ADMIN_AUTH_WINDOW: Duration = Duration::from_secs(3600);

async fn admin_auth(...) -> ... {
    // Check auth rate limit BEFORE token validation
    if !check_admin_auth_rate(ip).await {
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    // ...
}
```

### 4. SCAN вместо KEYS в production

```rust
// ПРОБЛЕМА: KEYS блокирует Redis
// РЕШЕНИЕ: Использовать SCAN

async fn scan_keys_pattern(conn: &mut Connection, pattern: &str) -> Vec<String> {
    let mut cursor = 0;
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

        if cursor == 0 { break; }
    }
    all_keys
}
```

### 5. Whitelist expiration cleanup

```rust
// Периодическая очистка expired entries
async fn cleanup_expired_whitelist(redis: &RedisPool) {
    let mut interval = tokio::time::interval(Duration::from_secs(300));

    loop {
        interval.tick().await;
        let entries = get_whitelist().await;
        for entry in entries {
            if entry.is_expired() {
                remove_from_whitelist(&entry.redis_key()).await;
            }
        }
    }
}
```

### 6. Audit log rotation

```sql
-- Индекс для cleanup
CREATE INDEX idx_audit_log_created_at ON audit_log(created_at);

-- Cleanup query (запускать периодически)
DELETE FROM audit_log WHERE created_at < NOW() - INTERVAL '90 days';
```

### 7. FLUSHDB опасен

```rust
// Если Redis shared - использовать key prefix
async fn clear_rate_limits_safe(conn: &mut Connection) -> Result<u64> {
    let keys = scan_keys_pattern(conn, "faucet:rate_limit:*").await?;
    if !keys.is_empty() {
        let mut pipe = redis::pipe();
        for key in &keys {
            pipe.del(key);
        }
        pipe.query_async(conn).await?;
    }
    Ok(keys.len() as u64)
}
```

### 8. Address validation в whitelist

```rust
pub async fn add_to_whitelist(...) -> ... {
    match request.entry_type.as_str() {
        "address" => {
            // Валидировать Kaspa адрес
            WalletAddress::new(&request.value)
                .map_err(|_| ApiError::bad_request("Invalid Kaspa address"))?;
        }
        "ip" => {
            request.value.parse::<IpAddr>()
                .map_err(|_| ApiError::bad_request("Invalid IP address"))?;
        }
        _ => return Err(ApiError::bad_request("Invalid type")),
    }
}
```

## Тестирование

### Unit Tests

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_constant_time_eq() {
        assert!(constant_time_eq(b"secret", b"secret"));
        assert!(!constant_time_eq(b"secret", b"secre"));
        assert!(!constant_time_eq(b"secret", b"Secret"));
    }

    #[test]
    fn test_whitelist_entry_expiration() {
        let entry = WhitelistEntry::new_ip("1.2.3.4".to_string(), "admin".to_string(), None);
        assert!(!entry.is_expired());

        let expired = entry.with_expiration(
            chrono::Utc::now() - chrono::Duration::hours(1)
        );
        assert!(expired.is_expired());
    }
}
```

### Integration Tests

```rust
#[tokio::test]
async fn test_admin_auth_rejects_invalid_token() {
    let app = create_test_app().await;

    let response = app
        .oneshot(
            Request::builder()
                .uri("/admin/stats")
                .header("Authorization", "Bearer invalid")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn test_reset_rate_limit() {
    let app = create_test_app().await;

    // Exhaust rate limit
    for _ in 0..11 {
        make_claim_request(&app).await;
    }

    // Verify rate limited
    let response = make_claim_request(&app).await;
    assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS);

    // Reset via admin API
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/admin/testnet/rate-limits/ip/127.0.0.1/reset")
                .header("Authorization", "Bearer test_admin_token")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);

    // Can claim again
    let response = make_claim_request(&app).await;
    assert_eq!(response.status(), StatusCode::OK);
}
```

## Критерии готовности

- [ ] Auth middleware с constant-time comparison
- [ ] Все endpoints защищены токеном
- [ ] Rate limiting на auth failures
- [ ] Whitelist CRUD работает
- [ ] Stats aggregation из PostgreSQL
- [ ] Audit logging всех действий
- [ ] Unit tests > 80% coverage
- [ ] Integration tests для всех endpoints
- [ ] Документация API (OpenAPI spec)
- [ ] ADMIN_TOKEN в secrets management
