# Итерация 5: Cache Infrastructure (Redis)

## Цель

Настроить Redis для:
- Кэширования данных
- Rate limiting по IP и адресу
- Pub/Sub для Domain Events

## Результат

- Работающий Redis connection pool
- CachePort для кэширования
- EventPublisher для Domain Events
- RateLimiter на Redis

---

## Шаги

### 5.1 Создать shared Redis pool

**Файл:** `src/shared/infrastructure/redis/mod.rs`

```rust
//! Redis infrastructure

mod pool;
mod pubsub;

pub use pool::{RedisPool, create_redis_pool};
pub use pubsub::RedisPubSub;
```

**Файл:** `src/shared/infrastructure/redis/pool.rs`

```rust
//! Redis connection pool

use anyhow::Result;
use deadpool_redis::{Config, Pool, Runtime};
use shaku::Interface;

use crate::bootstrap::config::RedisConfig;

/// Redis pool interface for DI
pub trait RedisPool: Interface + Send + Sync {
    fn pool(&self) -> &Pool;
}

/// Deadpool Redis implementation
pub struct DeadpoolRedis {
    pool: Pool,
}

impl DeadpoolRedis {
    pub fn new(pool: Pool) -> Self {
        Self { pool }
    }
}

impl RedisPool for DeadpoolRedis {
    fn pool(&self) -> &Pool {
        &self.pool
    }
}

/// Create Redis connection pool
pub async fn create_redis_pool(config: &RedisConfig) -> Result<Pool> {
    let cfg = Config::from_url(&config.url);

    let pool = cfg
        .builder()
        .map_err(|e| anyhow::anyhow!("Redis config error: {}", e))?
        .max_size(config.max_connections as usize)
        .runtime(Runtime::Tokio1)
        .build()
        .map_err(|e| anyhow::anyhow!("Redis pool error: {}", e))?;

    // Test connection
    let mut conn = pool.get().await?;
    redis::cmd("PING")
        .query_async::<String>(&mut conn)
        .await?;

    Ok(pool)
}
```

**Файл:** `src/shared/infrastructure/redis/pubsub.rs`

```rust
//! Redis Pub/Sub for Domain Events

use std::sync::Arc;

use anyhow::Result;
use deadpool_redis::Pool;
use redis::AsyncCommands;
use tokio::sync::broadcast;
use tracing::{info, warn};

/// Redis Pub/Sub client
pub struct RedisPubSub {
    pool: Pool,
}

impl RedisPubSub {
    pub fn new(pool: Pool) -> Self {
        Self { pool }
    }

    /// Publish message to channel
    pub async fn publish(&self, channel: &str, message: &str) -> Result<()> {
        let mut conn = self.pool.get().await?;
        conn.publish::<_, _, ()>(channel, message).await?;
        Ok(())
    }

    /// Subscribe to channel (returns receiver)
    pub async fn subscribe(
        &self,
        channel: &str,
    ) -> Result<broadcast::Receiver<String>> {
        let (tx, rx) = broadcast::channel(100);

        let pool = self.pool.clone();
        let channel = channel.to_string();

        tokio::spawn(async move {
            let conn = match pool.get().await {
                Ok(c) => c,
                Err(e) => {
                    warn!("Failed to get Redis connection for subscription: {}", e);
                    return;
                }
            };

            let mut pubsub = conn.into_pubsub();

            if let Err(e) = pubsub.subscribe(&channel).await {
                warn!("Failed to subscribe to {}: {}", channel, e);
                return;
            }

            info!("Subscribed to Redis channel: {}", channel);

            let mut stream = pubsub.on_message();

            while let Some(msg) = stream.next().await {
                if let Ok(payload) = msg.get_payload::<String>() {
                    if tx.send(payload).is_err() {
                        break; // All receivers dropped
                    }
                }
            }
        });

        Ok(rx)
    }
}
```

---

### 5.2 Создать CachePort

**Файл:** `src/shared/application/ports/mod.rs`

```rust
//! Common application ports

mod cache;
mod events;

pub use cache::CachePort;
pub use events::EventPublisher;
```

**Файл:** `src/shared/application/ports/cache.rs`

```rust
//! Cache Port (Interface)

use std::time::Duration;

use async_trait::async_trait;
use shaku::Interface;

/// Cache port for key-value operations
#[async_trait]
pub trait CachePort: Interface + Send + Sync {
    /// Get value by key
    async fn get(&self, key: &str) -> Result<Option<String>, CacheError>;

    /// Set value with TTL
    async fn set(&self, key: &str, value: &str, ttl: Duration) -> Result<(), CacheError>;

    /// Delete key
    async fn delete(&self, key: &str) -> Result<(), CacheError>;

    /// Increment counter (atomic)
    async fn incr(&self, key: &str) -> Result<i64, CacheError>;

    /// Increment and set expiry if new key
    async fn incr_with_expiry(&self, key: &str, ttl: Duration) -> Result<i64, CacheError>;

    /// Check if key exists
    async fn exists(&self, key: &str) -> Result<bool, CacheError>;

    /// Get TTL remaining
    async fn ttl(&self, key: &str) -> Result<Option<Duration>, CacheError>;
}

#[derive(Debug, Clone, thiserror::Error)]
pub enum CacheError {
    #[error("Connection error: {0}")]
    Connection(String),

    #[error("Serialization error: {0}")]
    Serialization(String),

    #[error("Key not found: {0}")]
    NotFound(String),
}
```

**Файл:** `src/shared/infrastructure/redis/cache.rs`

```rust
//! Redis Cache implementation

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use deadpool_redis::Pool;
use redis::AsyncCommands;
use shaku::Component;

use crate::shared::application::ports::{CacheError, CachePort};
use crate::shared::infrastructure::redis::RedisPool;

/// Redis implementation of CachePort
#[derive(Component)]
#[shaku(interface = CachePort)]
pub struct RedisCache {
    #[shaku(inject)]
    redis: Arc<dyn RedisPool>,
}

#[async_trait]
impl CachePort for RedisCache {
    async fn get(&self, key: &str) -> Result<Option<String>, CacheError> {
        let mut conn = self
            .redis
            .pool()
            .get()
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        let value: Option<String> = conn
            .get(key)
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        Ok(value)
    }

    async fn set(&self, key: &str, value: &str, ttl: Duration) -> Result<(), CacheError> {
        let mut conn = self
            .redis
            .pool()
            .get()
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        conn.set_ex(key, value, ttl.as_secs())
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        Ok(())
    }

    async fn delete(&self, key: &str) -> Result<(), CacheError> {
        let mut conn = self
            .redis
            .pool()
            .get()
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        conn.del(key)
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        Ok(())
    }

    async fn incr(&self, key: &str) -> Result<i64, CacheError> {
        let mut conn = self
            .redis
            .pool()
            .get()
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        let value: i64 = conn
            .incr(key, 1i64)
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        Ok(value)
    }

    async fn incr_with_expiry(&self, key: &str, ttl: Duration) -> Result<i64, CacheError> {
        let mut conn = self
            .redis
            .pool()
            .get()
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        // Use MULTI/EXEC for atomicity
        let (value, _): (i64, bool) = redis::pipe()
            .atomic()
            .incr(key, 1i64)
            .expire(key, ttl.as_secs() as i64)
            .ignore()
            .query_async(&mut conn)
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        Ok(value)
    }

    async fn exists(&self, key: &str) -> Result<bool, CacheError> {
        let mut conn = self
            .redis
            .pool()
            .get()
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        let exists: bool = conn
            .exists(key)
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        Ok(exists)
    }

    async fn ttl(&self, key: &str) -> Result<Option<Duration>, CacheError> {
        let mut conn = self
            .redis
            .pool()
            .get()
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        let ttl: i64 = conn
            .ttl(key)
            .await
            .map_err(|e| CacheError::Connection(e.to_string()))?;

        if ttl < 0 {
            Ok(None)
        } else {
            Ok(Some(Duration::from_secs(ttl as u64)))
        }
    }
}
```

Обновить mod.rs:

**Файл:** `src/shared/infrastructure/redis/mod.rs` (обновление)

```rust
//! Redis infrastructure

mod pool;
mod pubsub;
mod cache;

pub use pool::{RedisPool, DeadpoolRedis, create_redis_pool};
pub use pubsub::RedisPubSub;
pub use cache::RedisCache;
```

---

### 5.3 Создать EventPublisher

**Файл:** `src/shared/application/ports/events.rs`

```rust
//! Event Publisher Port

use async_trait::async_trait;
use shaku::Interface;

use crate::shared::domain::events::DomainEvent;

/// Event publisher port
#[async_trait]
pub trait EventPublisher: Interface + Send + Sync {
    /// Publish single event
    async fn publish<E: DomainEvent + Send + 'static>(
        &self,
        event: E,
    ) -> Result<(), EventError>;

    /// Publish multiple events
    async fn publish_all<E: DomainEvent + Send + 'static>(
        &self,
        events: Vec<E>,
    ) -> Result<(), EventError>;
}

#[derive(Debug, Clone, thiserror::Error)]
pub enum EventError {
    #[error("Publish failed: {0}")]
    PublishFailed(String),

    #[error("Serialization error: {0}")]
    Serialization(String),
}
```

**Файл:** `src/shared/infrastructure/redis/event_publisher.rs`

```rust
//! Redis Event Publisher implementation

use std::sync::Arc;

use async_trait::async_trait;
use shaku::Component;

use crate::shared::application::ports::{EventError, EventPublisher};
use crate::shared::domain::events::DomainEvent;
use crate::shared::infrastructure::redis::RedisPool;

use super::RedisPubSub;

/// Redis implementation of EventPublisher
#[derive(Component)]
#[shaku(interface = EventPublisher)]
pub struct RedisEventPublisher {
    #[shaku(inject)]
    redis: Arc<dyn RedisPool>,
}

impl RedisEventPublisher {
    fn pubsub(&self) -> RedisPubSub {
        RedisPubSub::new(self.redis.pool().clone())
    }
}

#[async_trait]
impl EventPublisher for RedisEventPublisher {
    async fn publish<E: DomainEvent + Send + 'static>(
        &self,
        event: E,
    ) -> Result<(), EventError> {
        let channel = event.channel();
        let payload = serde_json::to_string(&event)
            .map_err(|e| EventError::Serialization(e.to_string()))?;

        self.pubsub()
            .publish(&channel, &payload)
            .await
            .map_err(|e| EventError::PublishFailed(e.to_string()))?;

        Ok(())
    }

    async fn publish_all<E: DomainEvent + Send + 'static>(
        &self,
        events: Vec<E>,
    ) -> Result<(), EventError> {
        for event in events {
            self.publish(event).await?;
        }
        Ok(())
    }
}
```

Обновить mod.rs:

**Файл:** `src/shared/infrastructure/redis/mod.rs` (финал)

```rust
//! Redis infrastructure

mod pool;
mod pubsub;
mod cache;
mod event_publisher;

pub use pool::{RedisPool, DeadpoolRedis, create_redis_pool};
pub use pubsub::RedisPubSub;
pub use cache::RedisCache;
pub use event_publisher::RedisEventPublisher;
```

---

### 5.4 Создать Rate Limiter

**Файл:** `src/features/rate_limit/infrastructure/mod.rs`

```rust
//! Rate limit infrastructure

mod redis_limiter;

pub use redis_limiter::RedisRateLimiter;
```

**Файл:** `src/features/rate_limit/infrastructure/redis_limiter.rs`

```rust
//! Redis-based Rate Limiter

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use shaku::{Component, Interface};

use crate::features::rate_limit::domain::RateLimitKey;
use crate::shared::application::ports::CachePort;

/// Rate limit result
#[derive(Debug, Clone)]
pub struct RateLimitResult {
    pub allowed: bool,
    pub current_count: i64,
    pub limit: i64,
    pub remaining: i64,
    pub reset_at: Duration,
}

/// Rate limiter port
#[async_trait]
pub trait RateLimiter: Interface + Send + Sync {
    /// Check if request is allowed
    async fn check(&self, key: &RateLimitKey, limit: i64, window: Duration) -> RateLimitResult;

    /// Get current count for key
    async fn get_count(&self, key: &RateLimitKey) -> i64;
}

/// Redis implementation of rate limiter
#[derive(Component)]
#[shaku(interface = RateLimiter)]
pub struct RedisRateLimiter {
    #[shaku(inject)]
    cache: Arc<dyn CachePort>,
}

#[async_trait]
impl RateLimiter for RedisRateLimiter {
    async fn check(&self, key: &RateLimitKey, limit: i64, window: Duration) -> RateLimitResult {
        let redis_key = key.redis_key();

        // Increment with expiry
        let current = match self.cache.incr_with_expiry(&redis_key, window).await {
            Ok(count) => count,
            Err(_) => {
                // On error, allow request but log warning
                return RateLimitResult {
                    allowed: true,
                    current_count: 0,
                    limit,
                    remaining: limit,
                    reset_at: window,
                };
            }
        };

        let remaining = (limit - current).max(0);
        let allowed = current <= limit;

        // Get TTL for reset time
        let reset_at = self
            .cache
            .ttl(&redis_key)
            .await
            .ok()
            .flatten()
            .unwrap_or(window);

        RateLimitResult {
            allowed,
            current_count: current,
            limit,
            remaining,
            reset_at,
        }
    }

    async fn get_count(&self, key: &RateLimitKey) -> i64 {
        let redis_key = key.redis_key();

        match self.cache.get(&redis_key).await {
            Ok(Some(value)) => value.parse().unwrap_or(0),
            _ => 0,
        }
    }
}
```

---

### 5.5 Создать Rate Limit Service

**Файл:** `src/features/rate_limit/application/services/mod.rs`

```rust
//! Rate limit services

mod rate_limit_service;

pub use rate_limit_service::RateLimitService;
```

**Файл:** `src/features/rate_limit/application/services/rate_limit_service.rs`

```rust
//! Rate Limit Service

use std::net::IpAddr;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use shaku::{Component, Interface};

use crate::bootstrap::config::NetworkSettings;
use crate::features::rate_limit::domain::{RateLimitKey, RateLimitKeyType};
use crate::features::rate_limit::infrastructure::{RateLimiter, RateLimitResult};
use crate::shared::domain::value_objects::WalletAddress;

/// Rate limit check result
#[derive(Debug, Clone)]
pub struct RateLimitCheck {
    pub allowed: bool,
    pub ip_result: RateLimitResult,
    pub address_result: Option<RateLimitResult>,
}

/// Rate limit service port
#[async_trait]
pub trait RateLimitServicePort: Interface + Send + Sync {
    /// Check rate limits for claim request
    async fn check_claim_limits(
        &self,
        ip: IpAddr,
        address: &WalletAddress,
        network: &str,
        settings: &NetworkSettings,
    ) -> RateLimitCheck;
}

/// Rate limit service implementation
#[derive(Component)]
#[shaku(interface = RateLimitServicePort)]
pub struct RateLimitService {
    #[shaku(inject)]
    limiter: Arc<dyn RateLimiter>,
}

#[async_trait]
impl RateLimitServicePort for RateLimitService {
    async fn check_claim_limits(
        &self,
        ip: IpAddr,
        address: &WalletAddress,
        network: &str,
        settings: &NetworkSettings,
    ) -> RateLimitCheck {
        let window = Duration::from_secs(24 * 60 * 60); // 24 hours

        // Check IP limit
        let ip_key = RateLimitKey::for_ip(ip, network);
        let ip_result = self
            .limiter
            .check(&ip_key, settings.daily_limit_per_ip as i64, window)
            .await;

        if !ip_result.allowed {
            return RateLimitCheck {
                allowed: false,
                ip_result,
                address_result: None,
            };
        }

        // Check address limit
        let addr_key = RateLimitKey::for_address(address.as_str(), network);
        let address_result = self
            .limiter
            .check(&addr_key, settings.daily_limit_per_address as i64, window)
            .await;

        RateLimitCheck {
            allowed: address_result.allowed,
            ip_result,
            address_result: Some(address_result),
        }
    }
}
```

---

### 5.6 Обновить bootstrap для Redis

**Файл:** `src/bootstrap/redis.rs`

```rust
//! Redis initialization

use anyhow::Result;
use tracing::info;

use crate::bootstrap::config::RedisConfig;
use crate::shared::infrastructure::redis::{create_redis_pool, DeadpoolRedis};

/// Initialize Redis pool
pub async fn init_redis(config: &RedisConfig) -> Result<DeadpoolRedis> {
    let pool = create_redis_pool(config).await?;
    info!("Redis connected");
    Ok(DeadpoolRedis::new(pool))
}
```

Обновить bootstrap/mod.rs:

**Файл:** `src/bootstrap/mod.rs` (обновление)

```rust
//! Application bootstrap - initialization and configuration

pub mod config;
pub mod di;
pub mod server;
pub mod kaspa;
pub mod redis;
mod tracing;

pub use self::tracing::init_tracing;
```

---

## Проверка

```bash
# 1. Запустить Redis
docker run -d \
  --name faucet-redis \
  -p 6379:6379 \
  redis:7-alpine

# 2. Проверить подключение
redis-cli PING
# Ожидаемый ответ: PONG

# 3. Сборка
cargo build

# 4. Тест rate limiting вручную
redis-cli SET "faucet:rate_limit:devnet:ip:127.0.0.1" 5 EX 86400
redis-cli GET "faucet:rate_limit:devnet:ip:127.0.0.1"
redis-cli INCR "faucet:rate_limit:devnet:ip:127.0.0.1"
```

---

## Redis Key Schema

```
# Rate limiting
faucet:rate_limit:{network}:ip:{ip_address}
faucet:rate_limit:{network}:addr:{wallet_address}

# Events (Pub/Sub channels)
faucet:events:claim.requested
faucet:events:claim.completed
faucet:events:claim.failed
faucet:events:claim.rejected
faucet:events:transaction.submitted

# Cache (optional)
faucet:cache:balance:{network}:{address}
faucet:cache:status:{network}
```

---

## Checklist

- [ ] Redis pool создан (deadpool-redis)
- [ ] CachePort trait и RedisCache созданы
- [ ] EventPublisher trait и RedisEventPublisher созданы
- [ ] RedisPubSub для Pub/Sub
- [ ] RateLimiter trait и RedisRateLimiter созданы
- [ ] RateLimitService для проверки лимитов
- [ ] Bootstrap инициализирует Redis
- [ ] `cargo build` проходит

---

## Следующий шаг

→ Перейти к `06-application-layer.md`
