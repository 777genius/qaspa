# Fix Plan: Iteration 5 - Cache & Redis Infrastructure

## Обзор проблем

| Категория | CRITICAL | HIGH | MEDIUM | LOW |
|-----------|----------|------|--------|-----|
| Race Conditions | 2 | 1 | 0 | 0 |
| Connection | 1 | 2 | 2 | 1 |
| Rate Limiting | 1 | 2 | 2 | 0 |
| Pub/Sub | 0 | 2 | 1 | 1 |
| **ИТОГО** | **4** | **7** | **5** | **2** |

---

## CRITICAL Fixes

### FIX-5.1: Race condition in incr_with_ttl - INCR and EXPIRE not atomic

**Проблема:** INCR и EXPIRE выполняются отдельно, что создаёт race condition

**Файл:** `src/shared/infrastructure/redis/cache.rs`

**ДО:**
```rust
async fn incr_with_ttl(&self, key: &str, ttl: Duration) -> Result<i64, CacheError> {
    let mut conn = self.pool.get().await?;

    let value: i64 = conn.incr(key, 1).await?;
    conn.expire(key, ttl.as_secs() as i64).await?; // NOT ATOMIC!

    Ok(value)
}
```

**ПОСЛЕ:**
```rust
async fn incr_with_ttl(&self, key: &str, ttl: Duration) -> Result<i64, CacheError> {
    let mut conn = self.pool.get().await?;

    // Use Lua script for atomic INCR + EXPIRE
    let script = redis::Script::new(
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
        .arg(ttl.as_secs())
        .invoke_async(&mut conn)
        .await
        .map_err(map_redis_error)?;

    Ok(value)
}

// Альтернатива без Lua (если INCR возвращает 1, значит ключ новый):
async fn incr_with_ttl_v2(&self, key: &str, ttl: Duration) -> Result<i64, CacheError> {
    let mut conn = self.pool.get().await?;

    // Use pipeline for better atomicity
    let (value,): (i64,) = redis::pipe()
        .atomic()
        .incr(key, 1)
        .expire(key, ttl.as_secs() as i64)
        .ignore() // Ignore EXPIRE result
        .query_async(&mut conn)
        .await
        .map_err(map_redis_error)?;

    Ok(value)
}
```

---

### FIX-5.2: Redis subscriber doesn't actually work (placeholder)

**Проблема:** Subscriber implementation - это placeholder, который ничего не делает

**Файл:** `src/shared/infrastructure/redis/pubsub.rs`

**ДО:**
```rust
pub struct RedisSubscriber {
    // Empty placeholder
}

impl RedisSubscriber {
    pub async fn subscribe(&self, _channel: &str) -> Result<(), RedisError> {
        // TODO: Implement
        Ok(())
    }
}
```

**ПОСЛЕ:**
```rust
use deadpool_redis::redis::{self, aio::PubSub, AsyncCommands};
use futures_util::StreamExt;
use tokio::sync::broadcast;

pub struct RedisSubscriber {
    pool: Arc<deadpool_redis::Pool>,
    shutdown: broadcast::Sender<()>,
}

impl RedisSubscriber {
    pub fn new(pool: Arc<deadpool_redis::Pool>) -> Self {
        let (shutdown, _) = broadcast::channel(1);
        Self { pool, shutdown }
    }

    /// Subscribe to a channel and return a stream of messages
    pub async fn subscribe(
        &self,
        channel: &str,
    ) -> Result<impl futures_util::Stream<Item = String>, RedisError> {
        let client = redis::Client::open(self.get_url()?)?;
        let mut pubsub = client.get_async_pubsub().await?;

        pubsub.subscribe(channel).await?;

        let stream = pubsub.on_message().filter_map(|msg| async move {
            msg.get_payload::<String>().ok()
        });

        Ok(stream)
    }

    /// Subscribe and process messages with a handler
    pub async fn subscribe_with_handler<F, Fut>(
        &self,
        channel: &str,
        handler: F,
    ) -> Result<(), RedisError>
    where
        F: Fn(String) -> Fut + Send + Sync + 'static,
        Fut: std::future::Future<Output = ()> + Send,
    {
        let client = redis::Client::open(self.get_url()?)?;
        let mut pubsub = client.get_async_pubsub().await?;

        pubsub.subscribe(channel).await?;

        let mut shutdown_rx = self.shutdown.subscribe();
        let mut stream = pubsub.on_message();

        loop {
            tokio::select! {
                Some(msg) = stream.next() => {
                    if let Ok(payload) = msg.get_payload::<String>() {
                        handler(payload).await;
                    }
                }
                _ = shutdown_rx.recv() => {
                    tracing::info!("Subscriber shutting down");
                    break;
                }
            }
        }

        Ok(())
    }

    /// Signal shutdown to all subscribers
    pub fn shutdown(&self) {
        let _ = self.shutdown.send(());
    }

    fn get_url(&self) -> Result<String, RedisError> {
        // Extract URL from pool config
        // This is a workaround since deadpool doesn't expose the URL directly
        Ok(std::env::var("REDIS_URL").unwrap_or_else(|_| "redis://localhost:6379".to_string()))
    }
}
```

---

### FIX-5.3: Connection leak in subscriber

**Проблема:** Подключения не освобождаются при ошибках

**Решение:** Включено в FIX-5.2 с proper shutdown handling

---

### FIX-5.4: Connection pool config not used

**Проблема:** max_connections из конфига не применяется

**Файл:** `src/shared/infrastructure/redis/pool.rs`

**ДО:**
```rust
pub async fn create_pool(config: &RedisConfig) -> Result<Pool, RedisError> {
    let cfg = deadpool_redis::Config::from_url(&config.url);
    cfg.create_pool(Some(Runtime::Tokio1))
}
```

**ПОСЛЕ:**
```rust
pub async fn create_pool(config: &RedisConfig) -> Result<Pool, RedisError> {
    let mut cfg = deadpool_redis::Config::from_url(&config.url);

    // Apply pool configuration
    cfg.pool = Some(deadpool_redis::PoolConfig {
        max_size: config.max_connections.unwrap_or(10) as usize,
        timeouts: deadpool_redis::Timeouts {
            wait: Some(Duration::from_secs(config.wait_timeout_secs.unwrap_or(5))),
            create: Some(Duration::from_secs(config.create_timeout_secs.unwrap_or(5))),
            recycle: Some(Duration::from_secs(config.recycle_timeout_secs.unwrap_or(5))),
        },
        ..Default::default()
    });

    cfg.create_pool(Some(Runtime::Tokio1))
        .map_err(|e| RedisError::PoolCreation(e.to_string()))
}
```

**Обновить RedisConfig:**
```rust
#[derive(Debug, Clone, Deserialize)]
pub struct RedisConfig {
    pub url: String,
    pub max_connections: Option<u32>,
    pub wait_timeout_secs: Option<u64>,
    pub create_timeout_secs: Option<u64>,
    pub recycle_timeout_secs: Option<u64>,
    pub key_prefix: Option<String>,
}
```

---

## HIGH Priority Fixes

### FIX-5.5: TTL precision loss

**Проблема:** Duration конвертируется в секунды, теряя миллисекунды

**Файл:** `src/shared/infrastructure/redis/cache.rs`

**ДО:**
```rust
conn.expire(key, ttl.as_secs() as i64).await?;
```

**ПОСЛЕ:**
```rust
// Use PEXPIRE for millisecond precision
conn.pexpire::<_, ()>(key, ttl.as_millis() as i64).await?;

// Or use SET with PX option for set operations
conn.set_ex::<_, _, ()>(key, value, ttl.as_secs()).await?;
// Better:
redis::cmd("SET")
    .arg(key)
    .arg(value)
    .arg("PX")
    .arg(ttl.as_millis())
    .query_async::<_, ()>(&mut conn)
    .await?;
```

---

### FIX-5.6: Missing namespace isolation

**Проблема:** Ключи без префикса могут конфликтовать с другими приложениями

**Файл:** `src/shared/infrastructure/redis/cache.rs`

**Добавить prefix:**
```rust
pub struct RedisCache {
    pool: Arc<Pool>,
    key_prefix: String,
}

impl RedisCache {
    pub fn new(pool: Arc<Pool>, key_prefix: Option<String>) -> Self {
        Self {
            pool,
            key_prefix: key_prefix.unwrap_or_else(|| "faucet".to_string()),
        }
    }

    fn make_key(&self, key: &str) -> String {
        format!("{}:{}", self.key_prefix, key)
    }
}

#[async_trait]
impl CachePort for RedisCache {
    async fn get(&self, key: &str) -> Result<Option<String>, CacheError> {
        let prefixed_key = self.make_key(key);
        let mut conn = self.pool.get().await?;
        // ...
    }

    async fn set(&self, key: &str, value: &str, ttl: Duration) -> Result<(), CacheError> {
        let prefixed_key = self.make_key(key);
        // ...
    }
}
```

---

### FIX-5.7: Weak captcha token validation in cache

**Проблема:** Токен не валидируется перед использованием

**Файл:** `src/features/captcha/infrastructure/turnstile.rs`

**Добавить валидацию:**
```rust
impl TurnstileClient {
    /// Validate token format before API call
    fn validate_token_format(token: &str) -> Result<(), CaptchaError> {
        // Turnstile tokens are base64-like strings
        if token.is_empty() {
            return Err(CaptchaError::MissingToken);
        }

        if token.len() < 20 || token.len() > 2048 {
            return Err(CaptchaError::InvalidToken(
                "Token length out of range".to_string()
            ));
        }

        // Basic character validation
        if !token.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_' || c == '.') {
            return Err(CaptchaError::InvalidToken(
                "Token contains invalid characters".to_string()
            ));
        }

        Ok(())
    }

    pub async fn verify(&self, token: &str, remote_ip: Option<IpAddr>) -> Result<CaptchaVerifyResult, CaptchaError> {
        // Validate format first
        Self::validate_token_format(token)?;

        // Then call API
        // ...
    }
}
```

---

### FIX-5.8: Add rate limiter with sliding window

**Проблема:** Текущий rate limiter использует fixed window

**Файл:** `src/features/rate_limit/infrastructure/redis_limiter.rs`

**Реализация sliding window:**
```rust
use redis::Script;

impl RedisRateLimiter {
    /// Check rate limit using sliding window algorithm
    pub async fn check_sliding_window(
        &self,
        key: &RateLimitKey,
        limit: u32,
        window: Duration,
    ) -> Result<RateLimitResult, RateLimitError> {
        let redis_key = self.make_redis_key(key);
        let now = Utc::now().timestamp_millis();
        let window_ms = window.as_millis() as i64;
        let window_start = now - window_ms;

        let mut conn = self.pool.get().await?;

        // Sliding window using sorted set
        let script = Script::new(
            r#"
            local key = KEYS[1]
            local now = tonumber(ARGV[1])
            local window_start = tonumber(ARGV[2])
            local limit = tonumber(ARGV[3])
            local window_ms = tonumber(ARGV[4])

            -- Remove old entries
            redis.call('ZREMRANGEBYSCORE', key, '-inf', window_start)

            -- Count current entries
            local count = redis.call('ZCARD', key)

            if count >= limit then
                -- Get oldest entry to calculate retry time
                local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
                local retry_after = 0
                if #oldest > 0 then
                    retry_after = oldest[2] + window_ms - now
                end
                return {0, count, retry_after}
            end

            -- Add new entry
            redis.call('ZADD', key, now, now .. '-' .. math.random())
            redis.call('PEXPIRE', key, window_ms)

            return {1, count + 1, 0}
            "#,
        );

        let result: (i32, i64, i64) = script
            .key(&redis_key)
            .arg(now)
            .arg(window_start)
            .arg(limit)
            .arg(window_ms)
            .invoke_async(&mut conn)
            .await
            .map_err(|e| RateLimitError::Redis(e.to_string()))?;

        Ok(RateLimitResult {
            allowed: result.0 == 1,
            current_count: result.1 as u32,
            retry_after: if result.2 > 0 {
                Some(Duration::from_millis(result.2 as u64))
            } else {
                None
            },
        })
    }
}

#[derive(Debug, Clone)]
pub struct RateLimitResult {
    pub allowed: bool,
    pub current_count: u32,
    pub retry_after: Option<Duration>,
}
```

---

### FIX-5.9: Add Redis health check

**Файл:** `src/shared/infrastructure/redis/pool.rs`

```rust
/// Check Redis connectivity
pub async fn check_health(pool: &Pool) -> Result<bool, RedisError> {
    let mut conn = pool.get().await.map_err(|e| RedisError::Connection(e.to_string()))?;

    let pong: String = redis::cmd("PING")
        .query_async(&mut conn)
        .await
        .map_err(|e| RedisError::Command(e.to_string()))?;

    Ok(pong == "PONG")
}

/// Get Redis info
pub async fn get_info(pool: &Pool) -> Result<RedisInfo, RedisError> {
    let mut conn = pool.get().await?;

    let info: String = redis::cmd("INFO")
        .arg("server")
        .query_async(&mut conn)
        .await?;

    Ok(RedisInfo::parse(&info))
}

#[derive(Debug)]
pub struct RedisInfo {
    pub redis_version: String,
    pub connected_clients: u32,
    pub used_memory: u64,
}
```

---

## MEDIUM Priority Fixes

### FIX-5.10: Add cache metrics

**Файл:** `src/shared/infrastructure/redis/cache.rs`

```rust
use metrics::{counter, histogram};

#[async_trait]
impl CachePort for RedisCache {
    async fn get(&self, key: &str) -> Result<Option<String>, CacheError> {
        let start = std::time::Instant::now();
        let result = self.inner_get(key).await;

        histogram!("redis_operation_duration_seconds", "operation" => "get")
            .record(start.elapsed().as_secs_f64());

        match &result {
            Ok(Some(_)) => counter!("redis_cache_hits_total").increment(1),
            Ok(None) => counter!("redis_cache_misses_total").increment(1),
            Err(_) => counter!("redis_errors_total", "operation" => "get").increment(1),
        }

        result
    }
}
```

---

### FIX-5.11: Add connection pool monitoring

**Файл:** `src/shared/infrastructure/redis/pool.rs`

```rust
pub fn record_pool_metrics(pool: &Pool) {
    let status = pool.status();

    metrics::gauge!("redis_pool_size").set(status.size as f64);
    metrics::gauge!("redis_pool_available").set(status.available as f64);
    metrics::gauge!("redis_pool_waiting").set(status.waiting as f64);
}
```

---

### FIX-5.12: Add RateLimiter Interface trait

**Файл:** `src/features/rate_limit/application/ports/rate_limiter.rs`

**ДО:**
```rust
#[async_trait]
pub trait RateLimiter: Send + Sync {
    // ...
}
```

**ПОСЛЕ:**
```rust
use shaku::Interface;

#[async_trait]
pub trait RateLimiter: Interface + Send + Sync {
    async fn check(&self, key: &RateLimitKey, limit: u32, window: Duration) -> Result<RateLimitResult, RateLimitError>;
    async fn reset(&self, key: &RateLimitKey) -> Result<(), RateLimitError>;
    async fn get_remaining(&self, key: &RateLimitKey, limit: u32) -> Result<u32, RateLimitError>;
}
```

---

## LOW Priority Fixes

### FIX-5.13: Add cache key documentation

**Файл:** `src/shared/infrastructure/redis/cache.rs`

```rust
/// Redis cache implementation.
///
/// # Key Format
///
/// All keys are prefixed with the configured prefix (default: "faucet"):
///
/// - Rate limits by IP: `{prefix}:ratelimit:ip:{network}:{ip}`
/// - Rate limits by address: `{prefix}:ratelimit:addr:{network}:{address}`
/// - Claim cache: `{prefix}:claim:{claim_id}`
/// - Status cache: `{prefix}:status:{network}`
///
/// # TTL Strategy
///
/// - Rate limit keys: 24 hours (configurable)
/// - Claim cache: 5 minutes
/// - Status cache: 30 seconds
```

---

### FIX-5.14: Add graceful shutdown for Redis

**Файл:** `src/bootstrap/server.rs`

```rust
pub async fn shutdown_redis(redis_pool: &Pool, subscriber: &RedisSubscriber) {
    tracing::info!("Shutting down Redis connections");

    // Signal subscriber to stop
    subscriber.shutdown();

    // Wait for pool to drain
    // Note: deadpool-redis doesn't have explicit close, connections are dropped
    tokio::time::sleep(Duration::from_millis(100)).await;

    tracing::info!("Redis shutdown complete");
}
```

---

## Чек-лист выполнения

- [ ] FIX-5.1: Atomic INCR + EXPIRE
- [ ] FIX-5.2: Working Redis subscriber
- [ ] FIX-5.3: Connection leak fix
- [ ] FIX-5.4: Pool config applied
- [ ] FIX-5.5: TTL precision (PEXPIRE)
- [ ] FIX-5.6: Key namespace prefix
- [ ] FIX-5.7: Captcha token validation
- [ ] FIX-5.8: Sliding window rate limiter
- [ ] FIX-5.9: Redis health check
- [ ] FIX-5.10: Cache metrics
- [ ] FIX-5.11: Pool monitoring
- [ ] FIX-5.12: RateLimiter Interface
- [ ] FIX-5.13: Key documentation
- [ ] FIX-5.14: Graceful shutdown

## Верификация

```bash
# Тесты Redis
cargo test --lib -- infrastructure::redis

# Тест rate limiter
cargo test --lib -- rate_limit

# Интеграционный тест с Redis
docker compose up -d redis
cargo test -- redis_integration --ignored
```
