# Итерация 0: Анализ текущего состояния

## Цель

Понять текущую архитектуру и определить что нужно изменить для реализации DI.

---

## Текущие компоненты

### Уже имеют `#[derive(Component)]`

| Компонент | Interface | Файл |
|-----------|-----------|------|
| `ClaimService` | `ClaimServicePort` | `src/features/claim/application/services/claim_service.rs` |
| `RateLimitService` | `RateLimitServicePort` | `src/features/rate_limit/application/services/rate_limit_service.rs` |
| `GetFaucetStatusHandler` | `GetFaucetStatusHandlerPort` | `src/features/status/application/queries/faucet_status.rs` |
| `SeaOrmClaimRepository` | `ClaimRepository` | `src/features/claim/infrastructure/persistence/repository.rs` |
| `SeaOrmAuditRepository` | `AuditRepository` | `src/features/audit/infrastructure/repository.rs` |
| `TurnstileClient` | `CaptchaVerifierPort` | `src/features/captcha/infrastructure/turnstile.rs` |
| `RedisRateLimiter` | `RateLimiter` | `src/features/rate_limit/infrastructure/redis_limiter.rs` |
| `RedisCache` | `CachePort` | `src/shared/infrastructure/redis/cache.rs` |
| `RedisEventPublisher` | `EventPublisher` | `src/shared/infrastructure/redis/pubsub.rs` |

### НЕ имеют Component (требуют изменений)

| Компонент | Проблема | Решение |
|-----------|----------|---------|
| `SeaOrmPool` | async `create_pool()` | Wrapper component |
| `DeadpoolRedis` | async pool creation | Wrapper component |
| `KaspaNodeClient` | async `connect()`, per-network | KaspaRegistry |
| `TransactionService` | Зависит от KaspaNodeClient | Конвертировать в Component |
| `TransactionBuilder` | Per-network configuration | Часть KaspaRegistry |

---

## Текущий bootstrap

### `src/bootstrap/di.rs`

```rust
//! Dependency Injection module (shaku)
//!
//! This module will be populated in iteration 6 with full DI container setup.

// Placeholder - будет реализован в iteration 6
pub struct AppModule;
```

**Статус:** Пустой placeholder

### `src/bootstrap/server.rs`

```rust
pub async fn run(config: AppConfig) -> Result<()> {
    // 1. Create database pool
    let db_conn = db::create_pool(&config.database).await?;
    info!("Database connected");

    // 2. Run migrations
    migration::Migrator::up(&db_conn, None).await?;
    info!("Migrations applied");

    // 3. Build router (using dev router for now - full router needs DI setup)
    // TODO: Initialize Redis, Kaspa clients, services, and create AppState
    // let app_state = Arc::new(AppState::new(...));
    // let app = api::build_router(app_state);
    let app = api::build_dev_router();  // <-- ПРОБЛЕМА

    // ... serve
}
```

**Статус:** Использует `build_dev_router()` - сервер работает без реальных сервисов!

### `src/api/state.rs`

```rust
pub struct AppState {
    pub claim_service: Arc<dyn ClaimServicePort>,
    pub status_handler: Arc<dyn GetFaucetStatusHandlerPort>,
    default_payout_amounts: std::collections::HashMap<String, u64>,
}

impl AppState {
    pub fn new(
        claim_service: Arc<dyn ClaimServicePort>,
        status_handler: Arc<dyn GetFaucetStatusHandlerPort>,
    ) -> Self {
        // Hardcoded payout amounts - дублирует config
        let mut default_payout_amounts = std::collections::HashMap::new();
        default_payout_amounts.insert("mainnet".to_string(), 100_000_000);
        default_payout_amounts.insert("testnet".to_string(), 1_000_000_000);
        // ...
    }
}
```

**Статус:** Ручная сборка, hardcoded значения

---

## Что нужно сделать

### Новые файлы

```
src/bootstrap/di/
├── mod.rs              # Экспорты
├── module.rs           # FaucetModule definition
├── builder.rs          # async build_module()
├── infrastructure.rs   # Pool wrappers
└── kaspa_registry.rs   # Multi-network registry
```

### Изменения в существующих файлах

| Файл | Изменение |
|------|-----------|
| `src/bootstrap/mod.rs` | Обновить экспорты для `di` модуля |
| `src/bootstrap/server.rs` | Использовать DI вместо dev router |
| `src/api/state.rs` | Рефакторинг под DI module |
| `src/features/claim/application/services/transaction_service.rs` | Добавить Component |

### Удалить

- `src/bootstrap/di.rs` (заменяется на `di/` директорию)

---

## Зависимости Cargo.toml

Уже добавлены:
```toml
shaku = "0.6.2"
shaku_axum = "0.6.0"  # Не будем использовать
```

---

## Чек-лист проверки

- [ ] Прочитан и понят текущий код
- [ ] Определены все компоненты для DI
- [ ] Понятен граф зависимостей
- [ ] Готов к следующей итерации

---

## Следующая итерация

[01-di-module-structure.md](./01-di-module-structure.md) - Создание структуры модуля
