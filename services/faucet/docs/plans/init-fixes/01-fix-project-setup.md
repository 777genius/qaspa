# Fix Plan: Iteration 1 - Project Setup

## Обзор проблем

| Категория | CRITICAL | HIGH | MEDIUM | LOW |
|-----------|----------|------|--------|-----|
| Зависимости | 2 | 3 | 2 | 1 |
| Безопасность | 2 | 2 | 1 | 0 |
| Конфигурация | 1 | 2 | 3 | 2 |
| Код качество | 1 | 1 | 6 | 3 |
| **ИТОГО** | **6** | **8** | **12** | **6** |

---

## CRITICAL Fixes

### FIX-1.1: Исправить 32 clippy ошибки

**Проблема:** Код не проходит `cargo clippy --all-targets -- -D warnings`

**Файлы:**
- Множество файлов по всему проекту

**Типы ошибок:**
```
- redundant closure (22 раза)
- operation has no effect (2 раза)
- missing Default implementation (1 раз)
- consider using sort_by_key (1 раз)
```

**Решение:**

```bash
# Автоматическое исправление
cargo clippy --all-targets --fix --allow-dirty

# Ручная проверка оставшихся
cargo clippy --all-targets -- -D warnings
```

**Примеры ручных исправлений:**

```rust
// ДО: redundant closure
.map_err(|e| map_redis_error(e))

// ПОСЛЕ:
.map_err(map_redis_error)
```

```rust
// ДО: missing Default
pub struct AppModule;

// ПОСЛЕ:
#[derive(Default)]
pub struct AppModule;
```

---

### FIX-1.2: Исправить Rust 2024 incompatibility

**Проблема:** Never type fallback изменяется в Rust 2024

**Файл:** `src/shared/infrastructure/redis/cache.rs:44,49`

**ДО:**
```rust
conn.set_ex(key, value, ttl.as_secs())
    .await
    .map_err(|e| map_redis_error(e))?;
```

**ПОСЛЕ:**
```rust
conn.set_ex::<_, _, ()>(key, value, ttl.as_secs())
    .await
    .map_err(map_redis_error)?;
```

**Все места для исправления:**
```rust
// cache.rs - set_ex
conn.set_ex::<_, _, ()>(key, value, ttl.as_secs())

// cache.rs - set
conn.set::<_, _, ()>(key, value)

// cache.rs - del
conn.del::<_, ()>(key)

// cache.rs - incr
conn.incr::<_, _, i64>(key, 1)

// cache.rs - expire
conn.expire::<_, ()>(key, ttl.as_secs() as i64)
```

---

### FIX-1.3: Создать .gitignore

**Проблема:** Отсутствует .gitignore - риск коммита секретов

**Файл:** Создать `/Users/belief/dev/projects/qaspa/services/faucet/.gitignore`

**Содержимое:**
```gitignore
# Rust
/target
Cargo.lock

# Config with secrets
config/local.toml
config/production.toml
.env
.env.*
!.env.example

# IDE
.idea/
.vscode/
*.swp
*.swo
*~

# OS
.DS_Store
Thumbs.db

# Logs
*.log
logs/

# Database
*.db
*.sqlite

# Test artifacts
coverage/
*.profraw
*.profdata

# Build artifacts
*.so
*.dylib
*.dll
```

---

### FIX-1.4: Добавить валидацию конфигурации

**Проблема:** AppConfig::load() не валидирует критичные поля

**Файл:** `src/bootstrap/config.rs`

**Добавить метод validate():**

```rust
impl AppConfig {
    pub fn load() -> Result<Self> {
        let config = config::Config::builder()
            .add_source(config::File::with_name("config/default"))
            .add_source(config::File::with_name("config/local").required(false))
            .add_source(
                config::Environment::with_prefix("FAUCET")
                    .separator("__")
                    .try_parsing(true),
            )
            .build()?;

        let app_config: AppConfig = config.try_deserialize()?;

        // Валидация
        app_config.validate()?;

        Ok(app_config)
    }

    pub fn validate(&self) -> Result<()> {
        // 1. Проверка captcha
        self.captcha.validate()?;

        // 2. Проверка хотя бы одной активной сети
        let enabled_count = self.enabled_networks().count();
        if enabled_count == 0 {
            return Err(anyhow::anyhow!("No enabled networks configured"));
        }

        // 3. Проверка каждой сети
        for (name, network) in self.enabled_networks() {
            network.validate()
                .with_context(|| format!("Network '{}' validation failed", name))?;
        }

        // 4. Проверка database URL
        if self.database.url.is_empty() {
            return Err(anyhow::anyhow!("Database URL is required"));
        }

        // 5. Проверка Redis URL
        if self.redis.url.is_empty() {
            return Err(anyhow::anyhow!("Redis URL is required"));
        }

        Ok(())
    }
}

impl CaptchaConfig {
    pub fn validate(&self) -> Result<()> {
        if self.enabled {
            let secret = self.turnstile_secret.expose_secret();
            if secret.is_empty() {
                return Err(anyhow::anyhow!(
                    "Captcha enabled but turnstile_secret is empty"
                ));
            }
            if self.turnstile_site_key.is_empty() {
                return Err(anyhow::anyhow!(
                    "Captcha enabled but turnstile_site_key is empty"
                ));
            }
        }
        Ok(())
    }
}

impl NetworkSettings {
    pub fn validate(&self) -> Result<()> {
        // 1. Проверка RPC URL
        if !self.rpc_url.starts_with("ws://") && !self.rpc_url.starts_with("wss://") {
            return Err(anyhow::anyhow!(
                "rpc_url must start with ws:// or wss://, got: {}",
                self.rpc_url
            ));
        }

        // 2. Проверка private key
        let pk = self.private_key.expose_secret();
        if pk.is_empty() {
            return Err(anyhow::anyhow!("private_key is required"));
        }

        // Проверка hex формата
        if hex::decode(pk).is_err() {
            return Err(anyhow::anyhow!("private_key must be valid hex"));
        }

        // 3. Проверка faucet_address
        if self.faucet_address.is_empty() {
            return Err(anyhow::anyhow!("faucet_address is required"));
        }

        // 4. Проверка payout_amount
        if self.payout_amount == 0 {
            return Err(anyhow::anyhow!("payout_amount must be > 0"));
        }

        Ok(())
    }
}
```

---

### FIX-1.5: Убрать небезопасные default для секретов

**Проблема:** Пустые секреты по умолчанию

**Файл:** `src/bootstrap/config.rs`

**ДО:**
```rust
fn default_secret_string() -> SecretString {
    SecretString::from(String::new())
}
```

**ПОСЛЕ:**
```rust
// Удалить функцию default_secret_string()

// Изменить структуры - убрать default для секретных полей:
#[derive(Debug, Clone, Deserialize)]
pub struct NetworkSettings {
    #[serde(default)]
    pub enabled: bool,
    pub rpc_url: String,
    pub faucet_address: String,
    pub private_key: SecretString,  // БЕЗ default!
    #[serde(default = "default_payout_amount")]
    pub payout_amount: u64,
    // ...
}

#[derive(Debug, Clone, Deserialize)]
pub struct CaptchaConfig {
    #[serde(default)]
    pub enabled: bool,
    pub turnstile_secret: SecretString,  // БЕЗ default!
    pub turnstile_site_key: String,      // БЕЗ default!
}
```

---

### FIX-1.6: Обновить sea-orm до 2.0

**Проблема:** sea-orm 1.1 устарела, отсутствуют важные фичи

**Файл:** `Cargo.toml`

**ДО:**
```toml
sea-orm = { version = "1.1", features = ["sqlx-postgres", "runtime-tokio-rustls", "macros"] }
sea-orm-migration = "1.1"
```

**ПОСЛЕ:**
```toml
sea-orm = { version = "1.1", features = ["sqlx-postgres", "runtime-tokio-rustls", "macros"] }
sea-orm-migration = "1.1"
```

**Примечание:** Оставляем 1.1, так как 2.0 все еще в RC. Обновление на 2.0 планируется после стабильного релиза.

---

## HIGH Priority Fixes

### FIX-1.7: Обновить validator до 0.20

**Файл:** `Cargo.toml:63`

**ДО:**
```toml
validator = { version = "0.19", features = ["derive"] }
```

**ПОСЛЕ:**
```toml
validator = { version = "0.20", features = ["derive"] }
```

---

### FIX-1.8: Исправить async-std/tokio конфликт в миграциях

**Файл:** `migration/Cargo.toml`

**ДО:**
```toml
[dependencies]
async-std = { version = "1", features = ["attributes", "tokio1"] }

[dependencies.sea-orm-migration]
version = "1.1"
features = ["sqlx-postgres", "runtime-tokio-rustls"]
```

**ПОСЛЕ:**
```toml
[dependencies]
tokio = { version = "1.48", features = ["rt-multi-thread"] }

[dependencies.sea-orm-migration]
version = "1.1"
features = ["sqlx-postgres", "runtime-tokio-rustls"]
```

---

### FIX-1.9: Добавить release профили оптимизации

**Файл:** `Cargo.toml` (в конец файла)

**Добавить:**
```toml
[profile.release]
opt-level = 3
lto = "thin"
codegen-units = 1
strip = true
panic = "abort"

[profile.dev]
opt-level = 0
debug = true

[profile.dev.package."*"]
opt-level = 2  # Ускорить компиляцию зависимостей в dev
```

---

### FIX-1.10: Использовать payout_amount из конфига

**Проблема:** AppState хардкодит payout amounts

**Файл:** `src/api/state.rs`

**ДО:**
```rust
impl AppState {
    pub fn new(
        claim_service: Arc<dyn ClaimServicePort>,
        status_handler: Arc<dyn GetFaucetStatusHandlerPort>,
    ) -> Self {
        let mut default_payout_amounts = std::collections::HashMap::new();
        default_payout_amounts.insert("mainnet".to_string(), 100_000_000);
        // ... хардкод
    }
}
```

**ПОСЛЕ:**
```rust
impl AppState {
    pub fn new(
        claim_service: Arc<dyn ClaimServicePort>,
        status_handler: Arc<dyn GetFaucetStatusHandlerPort>,
        config: &AppConfig,
    ) -> Self {
        // Берём из конфига
        let default_payout_amounts = config.networks.iter()
            .filter(|(_, settings)| settings.enabled)
            .map(|(name, settings)| (name.clone(), settings.payout_amount))
            .collect();

        Self {
            claim_service,
            status_handler,
            default_payout_amounts,
        }
    }
}
```

---

## MEDIUM Priority Fixes

### FIX-1.11: Добавить MSRV в Cargo.toml

**Файл:** `Cargo.toml`

**Добавить в [package]:**
```toml
[package]
name = "qaspa-faucet"
version = "0.1.0"
edition = "2021"
rust-version = "1.80"  # Minimum Supported Rust Version
```

---

### FIX-1.12: Удалить дублирование модулей в main.rs

**Файл:** `src/main.rs`

**ДО:**
```rust
mod api;
mod bootstrap;
mod features;
mod shared;
```

**ПОСЛЕ:**
```rust
use qaspa_faucet::{api, bootstrap};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    bootstrap::init_tracing();

    let config = bootstrap::config::AppConfig::load()?;
    bootstrap::server::run(config).await?;

    Ok(())
}
```

---

### FIX-1.13: Улучшить tracing с поддержкой JSON

**Файл:** `src/bootstrap/tracing.rs`

**ПОСЛЕ:**
```rust
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

pub fn init_tracing() {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| "info,tower_http=debug,sea_orm=warn".into());

    let subscriber = tracing_subscriber::registry().with(filter);

    // JSON для production (когда установлена переменная)
    if std::env::var("RUST_LOG_JSON").is_ok() {
        subscriber
            .with(tracing_subscriber::fmt::layer().json())
            .init();
    } else {
        subscriber
            .with(tracing_subscriber::fmt::layer().pretty())
            .init();
    }
}
```

---

### FIX-1.14: Документировать секреты в конфиге

**Файл:** `config/default.toml`

**Добавить комментарии:**
```toml
[networks.devnet]
enabled = true
rpc_url = "ws://localhost:16210"
# IMPORTANT: Set via environment variable FAUCET__NETWORKS__DEVNET__PRIVATE_KEY
# Generate: kaspa-cli wallet create-address --network devnet
# Format: 64 character hex string (32 bytes)
private_key = ""
faucet_address = "kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkx9awp4e"
```

---

### FIX-1.15: Удалить бесполезный тест

**Файл:** `src/api/router.rs`

**ДО:**
```rust
#[test]
fn test_build_dev_router() {
    let router = build_dev_router();
    assert!(true);  // Бесполезно
}
```

**ПОСЛЕ:**
```rust
#[test]
fn test_build_dev_router_compiles() {
    // Проверка что роутер создаётся без паники
    let _ = build_dev_router();
}
```

---

## LOW Priority Fixes

### FIX-1.16: Перевести комментарии на английский

**Файлы:** Множество файлов

**Пример:**
```rust
// ДО:
// Placeholder - будет реализован в iteration 6

// ПОСЛЕ:
// Placeholder - will be implemented in iteration 6
```

---

### FIX-1.17: Создать docker-compose.yml для dev

**Файл:** Создать `docker-compose.yml`

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: faucet-postgres
    environment:
      POSTGRES_DB: faucet
      POSTGRES_USER: faucet
      POSTGRES_PASSWORD: faucet_dev_password
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U faucet"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: faucet-redis
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
  redis_data:
```

---

### FIX-1.18: Создать .env.example

**Файл:** Создать `.env.example`

```env
# Database
FAUCET__DATABASE__URL=postgres://faucet:password@localhost:5432/faucet

# Redis
FAUCET__REDIS__URL=redis://localhost:6379

# Captcha (Cloudflare Turnstile)
FAUCET__CAPTCHA__ENABLED=true
FAUCET__CAPTCHA__TURNSTILE_SECRET=your-turnstile-secret-key
FAUCET__CAPTCHA__TURNSTILE_SITE_KEY=your-turnstile-site-key

# Networks
FAUCET__NETWORKS__DEVNET__ENABLED=true
FAUCET__NETWORKS__DEVNET__PRIVATE_KEY=your-64-char-hex-private-key
FAUCET__NETWORKS__DEVNET__RPC_URL=ws://localhost:16210

# Logging
RUST_LOG=info,tower_http=debug
# RUST_LOG_JSON=1  # Uncomment for JSON logs
```

---

## Чек-лист выполнения

- [ ] FIX-1.1: cargo clippy --fix
- [ ] FIX-1.2: Rust 2024 type annotations
- [ ] FIX-1.3: .gitignore создан
- [ ] FIX-1.4: AppConfig::validate() добавлен
- [ ] FIX-1.5: default секреты убраны
- [ ] FIX-1.6: sea-orm версия проверена
- [ ] FIX-1.7: validator обновлён
- [ ] FIX-1.8: async-std убран из migrations
- [ ] FIX-1.9: release профили добавлены
- [ ] FIX-1.10: payout amounts из конфига
- [ ] FIX-1.11: MSRV добавлен
- [ ] FIX-1.12: main.rs использует lib
- [ ] FIX-1.13: JSON logging поддержка
- [ ] FIX-1.14: Документация секретов
- [ ] FIX-1.15: Бесполезный тест удалён
- [ ] FIX-1.16: Комментарии на английском
- [ ] FIX-1.17: docker-compose создан
- [ ] FIX-1.18: .env.example создан

## Верификация

После всех исправлений:

```bash
# 1. Clippy должен проходить
cargo clippy --all-targets -- -D warnings

# 2. Тесты должны проходить
cargo test

# 3. Build должен работать
cargo build --release

# 4. Конфиг должен загружаться
RUST_LOG=debug cargo run
```
