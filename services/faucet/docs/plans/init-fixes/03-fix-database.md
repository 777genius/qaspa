# Fix Plan: Iteration 3 - Database Infrastructure

## Обзор проблем

| Категория | CRITICAL | HIGH | MEDIUM | LOW |
|-----------|----------|------|--------|-----|
| Migrations | 1 | 2 | 2 | 1 |
| Repository | 2 | 3 | 1 | 0 |
| Connection | 1 | 1 | 1 | 1 |
| **ИТОГО** | **4** | **6** | **4** | **2** |

---

## CRITICAL Fixes

### FIX-3.1: Missing auto-update trigger for updated_at

**Проблема:** Поле updated_at не обновляется автоматически

**Файл:** `migration/src/m20240101_000001_create_claims_table.rs`

**Добавить триггер:**
```rust
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        // Создание таблицы...

        // Добавить триггер для updated_at
        let sql = r#"
            CREATE OR REPLACE FUNCTION update_updated_at_column()
            RETURNS TRIGGER AS $$
            BEGIN
                NEW.updated_at = CURRENT_TIMESTAMP;
                RETURN NEW;
            END;
            $$ language 'plpgsql';

            CREATE TRIGGER update_claims_updated_at
                BEFORE UPDATE ON claims
                FOR EACH ROW
                EXECUTE FUNCTION update_updated_at_column();
        "#;

        manager.get_connection().execute_unprepared(sql).await?;
        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let sql = r#"
            DROP TRIGGER IF EXISTS update_claims_updated_at ON claims;
            DROP FUNCTION IF EXISTS update_updated_at_column();
        "#;

        manager.get_connection().execute_unprepared(sql).await?;
        manager.drop_table(Table::drop().table(Claims::Table).to_owned()).await
    }
}
```

---

### FIX-3.2: wallet_address column too short

**Проблема:** VARCHAR(100) может быть недостаточно для некоторых адресов

**Файл:** `migration/src/m20240101_000001_create_claims_table.rs`

**ДО:**
```rust
.col(ColumnDef::new(Claims::WalletAddress).string_len(100).not_null())
```

**ПОСЛЕ:**
```rust
.col(ColumnDef::new(Claims::WalletAddress).string_len(128).not_null())
```

**Kaspa адреса:**
- Mainnet: `kaspa:` (6) + payload (61 max) = 67 chars
- С запасом на будущее: 128 chars

---

### FIX-3.3: transaction_id column too short

**Проблема:** Transaction ID может быть длиннее 100 символов

**Файл:** `migration/src/m20240101_000001_create_claims_table.rs`

**ДО:**
```rust
.col(ColumnDef::new(Claims::TransactionId).string_len(100))
```

**ПОСЛЕ:**
```rust
.col(ColumnDef::new(Claims::TransactionId).string_len(128))
```

**Kaspa TX ID:**
- Hex format: 64 characters (32 bytes)
- С префиксом и запасом: 128 chars

---

### FIX-3.4: Amount i64 to u64 casting unsafe

**Проблема:** Конвертация может вызвать overflow или underflow

**Файл:** `src/features/claim/infrastructure/persistence/repository.rs`

**ДО:**
```rust
// При чтении
let amount = Amount::from_sompi(model.amount as u64);

// При записи
amount: Set(claim.amount().as_sompi() as i64),
```

**ПОСЛЕ:**
```rust
use std::convert::TryFrom;

// При чтении - безопасная конвертация
fn model_to_domain(model: claims::Model) -> Result<Claim, DbError> {
    let amount_u64 = u64::try_from(model.amount)
        .map_err(|_| DbError::DataCorruption(
            format!("Invalid amount in DB: {} (negative)", model.amount)
        ))?;

    let amount = Amount::from_sompi(amount_u64);

    // ... rest of conversion
}

// При записи - проверка диапазона
fn domain_to_active_model(claim: &Claim) -> Result<claims::ActiveModel, DbError> {
    let amount_i64 = i64::try_from(claim.amount().as_sompi())
        .map_err(|_| DbError::AmountOverflow(
            format!("Amount too large for DB: {}", claim.amount().as_sompi())
        ))?;

    Ok(claims::ActiveModel {
        amount: Set(amount_i64),
        // ...
    })
}
```

**Также добавить в DomainError:**
```rust
#[derive(Debug, Error)]
pub enum DbError {
    #[error("Data corruption: {0}")]
    DataCorruption(String),

    #[error("Amount overflow: {0}")]
    AmountOverflow(String),

    // ... other errors
}
```

---

## HIGH Priority Fixes

### FIX-3.5: Missing composite indexes for rate limiting

**Проблема:** Нет индексов для частых запросов rate limiting

**Файл:** Создать новую миграцию `migration/src/m20240101_000003_add_rate_limit_indexes.rs`

```rust
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        // Composite index for IP + network + created_at (rate limiting by IP)
        manager
            .create_index(
                Index::create()
                    .name("idx_claims_ip_network_created")
                    .table(Claims::Table)
                    .col(Claims::IpAddress)
                    .col(Claims::Network)
                    .col(Claims::CreatedAt)
                    .to_owned(),
            )
            .await?;

        // Composite index for address + network + created_at (rate limiting by address)
        manager
            .create_index(
                Index::create()
                    .name("idx_claims_address_network_created")
                    .table(Claims::Table)
                    .col(Claims::WalletAddress)
                    .col(Claims::Network)
                    .col(Claims::CreatedAt)
                    .to_owned(),
            )
            .await?;

        // Index for status (finding pending claims)
        manager
            .create_index(
                Index::create()
                    .name("idx_claims_status")
                    .table(Claims::Table)
                    .col(Claims::Status)
                    .to_owned(),
            )
            .await?;

        // Partial index for pending claims only
        let partial_idx_sql = r#"
            CREATE INDEX idx_claims_pending
            ON claims (created_at)
            WHERE status = 'pending';
        "#;

        manager.get_connection().execute_unprepared(partial_idx_sql).await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .get_connection()
            .execute_unprepared("DROP INDEX IF EXISTS idx_claims_pending;")
            .await?;

        manager
            .drop_index(Index::drop().name("idx_claims_status").to_owned())
            .await?;

        manager
            .drop_index(Index::drop().name("idx_claims_address_network_created").to_owned())
            .await?;

        manager
            .drop_index(Index::drop().name("idx_claims_ip_network_created").to_owned())
            .await?;

        Ok(())
    }
}

#[derive(Iden)]
enum Claims {
    Table,
    IpAddress,
    Network,
    CreatedAt,
    WalletAddress,
    Status,
}
```

---

### FIX-3.6: No connection timeouts

**Проблема:** Нет таймаутов для подключения к БД

**Файл:** `src/shared/infrastructure/db/connection.rs`

**ДО:**
```rust
pub async fn create_pool(config: &DatabaseConfig) -> Result<DatabaseConnection> {
    let mut opt = ConnectOptions::new(&config.url);
    opt.max_connections(config.max_connections)
        .min_connections(config.min_connections);

    Database::connect(opt).await.map_err(Into::into)
}
```

**ПОСЛЕ:**
```rust
use std::time::Duration;

pub async fn create_pool(config: &DatabaseConfig) -> Result<DatabaseConnection> {
    let mut opt = ConnectOptions::new(&config.url);

    opt.max_connections(config.max_connections)
        .min_connections(config.min_connections)
        // Connection timeouts
        .connect_timeout(Duration::from_secs(config.connect_timeout_secs.unwrap_or(10)))
        .acquire_timeout(Duration::from_secs(config.acquire_timeout_secs.unwrap_or(30)))
        .idle_timeout(Duration::from_secs(config.idle_timeout_secs.unwrap_or(600)))
        .max_lifetime(Duration::from_secs(config.max_lifetime_secs.unwrap_or(1800)))
        // SQLx specific
        .sqlx_logging(config.sqlx_logging.unwrap_or(false))
        .sqlx_logging_level(log::LevelFilter::Debug);

    Database::connect(opt).await.map_err(Into::into)
}
```

**Обновить DatabaseConfig:**
```rust
#[derive(Debug, Clone, Deserialize)]
pub struct DatabaseConfig {
    pub url: String,
    #[serde(default = "default_max_connections")]
    pub max_connections: u32,
    #[serde(default = "default_min_connections")]
    pub min_connections: u32,
    // New timeout fields
    pub connect_timeout_secs: Option<u64>,
    pub acquire_timeout_secs: Option<u64>,
    pub idle_timeout_secs: Option<u64>,
    pub max_lifetime_secs: Option<u64>,
    pub sqlx_logging: Option<bool>,
}
```

---

### FIX-3.7: Repository doesn't handle concurrent updates

**Проблема:** Нет оптимистичной блокировки

**Файл:** `src/features/claim/infrastructure/persistence/repository.rs`

**Добавить проверку версии:**
```rust
impl ClaimRepository for SeaOrmClaimRepository {
    async fn update(&self, claim: &Claim) -> Result<(), RepositoryError> {
        let active_model = domain_to_active_model(claim)?;

        // Оптимистичная блокировка по версии
        let result = claims::Entity::update_many()
            .set(active_model)
            .filter(claims::Column::Id.eq(claim.id().as_uuid()))
            .filter(claims::Column::Version.eq(claim.version() - 1)) // Предыдущая версия
            .exec_with_returning(&*self.db)
            .await?;

        if result.rows_affected == 0 {
            // Либо запись не найдена, либо версия изменилась
            let exists = claims::Entity::find_by_id(claim.id().as_uuid())
                .one(&*self.db)
                .await?;

            return Err(match exists {
                Some(_) => RepositoryError::ConcurrentModification(
                    format!("Claim {} was modified by another process", claim.id())
                ),
                None => RepositoryError::NotFound(
                    format!("Claim {} not found", claim.id())
                ),
            });
        }

        Ok(())
    }
}
```

**Добавить ошибку:**
```rust
#[derive(Debug, Error)]
pub enum RepositoryError {
    #[error("Concurrent modification: {0}")]
    ConcurrentModification(String),

    #[error("Not found: {0}")]
    NotFound(String),

    // ... other errors
}
```

---

### FIX-3.8: Add version column to claims table

**Проблема:** Нет поля version для оптимистичной блокировки

**Файл:** Создать миграцию `migration/src/m20240101_000004_add_version_column.rs`

```rust
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(Claims::Table)
                    .add_column(
                        ColumnDef::new(Claims::Version)
                            .integer()
                            .not_null()
                            .default(1),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(Claims::Table)
                    .drop_column(Claims::Version)
                    .to_owned(),
            )
            .await
    }
}

#[derive(Iden)]
enum Claims {
    Table,
    Version,
}
```

---

### FIX-3.9: Add network column index

**Проблема:** Запросы по network без индекса

**Файл:** Включить в миграцию FIX-3.5

```rust
// В m20240101_000003_add_rate_limit_indexes.rs добавить:
manager
    .create_index(
        Index::create()
            .name("idx_claims_network")
            .table(Claims::Table)
            .col(Claims::Network)
            .to_owned(),
    )
    .await?;
```

---

## MEDIUM Priority Fixes

### FIX-3.10: Add health check for database

**Файл:** `src/shared/infrastructure/db/connection.rs`

**Добавить:**
```rust
/// Check database connectivity
pub async fn check_health(db: &DatabaseConnection) -> Result<bool, DbErr> {
    db.execute_unprepared("SELECT 1").await?;
    Ok(true)
}

/// Get database statistics
pub async fn get_stats(db: &DatabaseConnection) -> DbStats {
    DbStats {
        connected: true,
    }
}

#[derive(Debug, Clone)]
pub struct DbStats {
    pub connected: bool,
}
```

---

### FIX-3.11: Add transaction support to repository

**Файл:** `src/features/claim/infrastructure/persistence/repository.rs`

**Добавить метод с транзакцией:**
```rust
impl SeaOrmClaimRepository {
    /// Run operation within a transaction
    pub async fn with_transaction<F, T>(&self, f: F) -> Result<T, RepositoryError>
    where
        F: for<'c> FnOnce(&'c DatabaseTransaction) -> BoxFuture<'c, Result<T, RepositoryError>>,
    {
        let txn = self.db.begin().await?;
        let result = f(&txn).await;

        match result {
            Ok(value) => {
                txn.commit().await?;
                Ok(value)
            }
            Err(e) => {
                txn.rollback().await?;
                Err(e)
            }
        }
    }
}
```

---

### FIX-3.12: Audit log missing entity type constraint

**Проблема:** audit_log.entity_type не ограничен

**Решение:** Добавить constraint check:

```rust
// В миграции audit_log:
let sql = r#"
    COMMENT ON COLUMN audit_log.entity_id IS
        'Reference to the entity (claims.id, etc.). No FK due to polymorphic nature.';

    -- Добавить check что entity_type валиден
    ALTER TABLE audit_log
        ADD CONSTRAINT chk_entity_type
        CHECK (entity_type IN ('claim', 'transaction', 'rate_limit'));
"#;

manager.get_connection().execute_unprepared(sql).await?;
```

---

## LOW Priority Fixes

### FIX-3.13: Add table comments

**Файл:** В миграциях добавить:

```rust
let sql = r#"
    COMMENT ON TABLE claims IS 'Faucet claim requests';
    COMMENT ON COLUMN claims.id IS 'Unique claim identifier (UUID)';
    COMMENT ON COLUMN claims.wallet_address IS 'Recipient Kaspa address';
    COMMENT ON COLUMN claims.amount IS 'Amount in sompi (1 KAS = 100_000_000 sompi)';
    COMMENT ON COLUMN claims.network IS 'Network identifier (mainnet, testnet, devnet)';
"#;

manager.get_connection().execute_unprepared(sql).await?;
```

---

### FIX-3.14: Add database connection retry

**Файл:** `src/shared/infrastructure/db/connection.rs`

```rust
use tokio::time::{sleep, Duration};

pub async fn create_pool_with_retry(
    config: &DatabaseConfig,
    max_retries: u32,
) -> Result<DatabaseConnection> {
    let mut last_error = None;

    for attempt in 1..=max_retries {
        match create_pool(config).await {
            Ok(pool) => {
                tracing::info!("Database connected on attempt {}", attempt);
                return Ok(pool);
            }
            Err(e) => {
                tracing::warn!(
                    "Database connection attempt {} failed: {}",
                    attempt, e
                );
                last_error = Some(e);

                if attempt < max_retries {
                    let delay = Duration::from_secs(2u64.pow(attempt.min(5)));
                    sleep(delay).await;
                }
            }
        }
    }

    Err(last_error.unwrap_or_else(|| anyhow::anyhow!("Unknown connection error")))
}
```

---

## Чек-лист выполнения

- [ ] FIX-3.1: Триггер updated_at
- [ ] FIX-3.2: wallet_address VARCHAR(128)
- [ ] FIX-3.3: transaction_id VARCHAR(128)
- [ ] FIX-3.4: Безопасный Amount casting
- [ ] FIX-3.5: Composite indexes
- [ ] FIX-3.6: Connection timeouts
- [ ] FIX-3.7: Оптимистичная блокировка
- [ ] FIX-3.8: Version column
- [ ] FIX-3.9: Network index
- [ ] FIX-3.10: Health check
- [ ] FIX-3.11: Transaction support
- [ ] FIX-3.12: Audit log constraints
- [ ] FIX-3.13: Table comments
- [ ] FIX-3.14: Connection retry

## Верификация

```bash
# Применить миграции
cd migration && cargo run -- up

# Проверить индексы
psql -U faucet -d faucet -c "\di"

# Проверить триггеры
psql -U faucet -d faucet -c "\df update_updated_at_column"

# Тест репозитория
cargo test --lib -- infrastructure::persistence
```
