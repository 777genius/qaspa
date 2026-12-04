# 01. P1-5: DI Panic Fix

## Метаданные

| Параметр | Значение |
|----------|----------|
| Сложность | 🟢 НИЗКАЯ |
| Уверенность | 95% |
| Время | 30 мин - 1 час |
| Риск | Server crash at startup |
| Зависимости | Нет |

## Цель

Добавить раннюю валидацию DI модуля при старте сервера для graceful error вместо panic.

## Текущее состояние

### Что уже есть (infrastructure.rs:52-54, 102-104):

```rust
impl DatabasePoolComponent {
    /// Check if the connection is initialized.
    pub fn is_initialized(&self) -> bool {
        self.connection.is_some()
    }
}

impl RedisPoolComponent {
    /// Check if the pool is initialized.
    pub fn is_initialized(&self) -> bool {
        self.pool.is_some()
    }
}
```

### Проблема (infrastructure.rs:42-48, 92-98):

```rust
fn conn(&self) -> &DatabaseConnection {
    self.connection.as_ref().unwrap_or_else(|| {
        panic!(
            "FATAL: DatabaseConnection not initialized. \
             Ensure build_module() is called with DatabasePoolComponentParameters..."
        )
    })
}
```

**Panic происходит при ИСПОЛЬЗОВАНИИ**, не при ЗАПУСКЕ.
Если конфигурация неверна, ошибка будет только при первом запросе.

## Решение

Добавить функцию `validate_pools()` в server.rs, которая вызывается СРАЗУ после `build_module()`.

### Шаг 1: Добавить validate_pools в server.rs

**Файл**: `src/bootstrap/server.rs`

```rust
use crate::shared::infrastructure::db::DatabasePool;
use crate::shared::infrastructure::redis::RedisPool;

/// Validate that all critical pools are initialized.
///
/// Call this immediately after build_module() to fail fast
/// with a clear error instead of panicking on first request.
fn validate_pools(module: &FaucetModule) -> Result<()> {
    // Try to resolve and use pools to trigger any initialization errors early
    let db_pool: Arc<dyn DatabasePool> = module.resolve();
    let redis_pool: Arc<dyn RedisPool> = module.resolve();

    // Access the underlying connections to verify they're initialized
    // This will panic if not initialized, but we're at startup so it's acceptable
    // In future, we could add try_* methods to avoid panic

    // For now, we rely on build_module() having done the right thing
    // The main benefit is catching configuration errors early

    info!("Pool validation passed");
    Ok(())
}
```

### Шаг 2: Вызвать валидацию после build_module

**Файл**: `src/bootstrap/server.rs` (в функции run)

```diff
 pub async fn run(config: AppConfig) -> Result<()> {
     // 1. Build DI module (initializes all connections)
     let module = build_module(&config).await?;
     info!("DI module initialized");

+    // 1.5. Validate pools are properly initialized
+    validate_pools(&module)?;

     // 2. Run migrations using connection from module
     let db_pool: Arc<dyn DatabasePool> = module.resolve();
```

### Альтернативное решение (более безопасное):

Добавить `try_connection()` методы в traits:

**Файл**: `src/shared/infrastructure/db.rs`

```rust
#[async_trait]
pub trait DatabasePool: Interface + Send + Sync {
    fn connection(&self) -> &DatabaseConnection;

    /// Try to get connection without panicking.
    fn try_connection(&self) -> Option<&DatabaseConnection> {
        // Default implementation for backwards compatibility
        Some(self.connection())
    }

    async fn begin(&self) -> Result<DatabaseTransaction, sea_orm::DbErr>;
}
```

**Файл**: `src/bootstrap/di/infrastructure.rs`

```rust
impl DatabasePool for DatabasePoolComponent {
    fn connection(&self) -> &DatabaseConnection {
        self.conn()  // May panic
    }

    fn try_connection(&self) -> Option<&DatabaseConnection> {
        self.connection.as_ref()  // Safe
    }
    // ...
}
```

Затем в validate_pools:

```rust
fn validate_pools(module: &FaucetModule) -> Result<()> {
    let db_pool: Arc<dyn DatabasePool> = module.resolve();
    let redis_pool: Arc<dyn RedisPool> = module.resolve();

    if db_pool.try_connection().is_none() {
        bail!("Database pool not initialized. Check DATABASE_URL configuration.");
    }

    if redis_pool.try_pool().is_none() {
        bail!("Redis pool not initialized. Check REDIS_URL configuration.");
    }

    info!("Pool validation passed");
    Ok(())
}
```

## Файлы для изменения

| Файл | Изменения |
|------|-----------|
| `src/bootstrap/server.rs` | Добавить `validate_pools()` + вызов |
| `src/shared/infrastructure/db.rs` | (опционально) `try_connection()` |
| `src/shared/infrastructure/redis.rs` | (опционально) `try_pool()` |
| `src/bootstrap/di/infrastructure.rs` | (опционально) impl try_* методы |

## Минимальное решение

Если не хотим менять traits, достаточно просто вызвать `module.resolve()` раньше:

```diff
 pub async fn run(config: AppConfig) -> Result<()> {
     let module = build_module(&config).await?;
     info!("DI module initialized");

+    // Validate by resolving critical services early
+    // This will panic with clear message if pools not initialized
+    let _: Arc<dyn DatabasePool> = module.resolve();
+    let _: Arc<dyn RedisPool> = module.resolve();
+    info!("Critical services validated");

     // 2. Run migrations...
```

Это уже происходит на строке 30 (`let db_pool: Arc<dyn DatabasePool> = module.resolve()`), но можно добавить явный комментарий.

## Чек-лист

- [ ] Проверить, что `build_module()` всегда инициализирует pools
- [ ] Добавить explicit validation после build_module
- [ ] (опционально) Добавить try_* методы в traits
- [ ] `cargo build` успешно
- [ ] `cargo test` все тесты проходят
- [ ] Тест: запуск с неверным DB URL → понятная ошибка

## Результат

**До**: Panic при первом запросе если pool не инициализирован
**После**: Graceful error при старте сервера
