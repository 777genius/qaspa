# 04. P1-3: Persistence Failure (Double-Spend Prevention)

## Метаданные

| Параметр | Значение |
|----------|----------|
| Сложность | 🔴 ВЫСОКАЯ |
| Уверенность | 85% |
| Время | 4-6 часов |
| Риск | **DOUBLE-SPEND** |
| Зависимости | Новая миграция |

## Цель

Предотвратить double-spend при сбое persistence после успешной транзакции.

## Проблема

### Сценарий double-spend

```
Time    Operation                           Result
─────────────────────────────────────────────────────────────────
T1      ClaimRequest(address=A, key=X)
T2      CAPTCHA verify                      → OK
T3      Rate limit check                    → OK
T4      Create claim record                 → OK (status=Processing)
T5      transaction_service.send_payout()   → OK (tx_id = ABC123)
        ↑ Транзакция ABC123 отправлена в блокчейн!
T6      claim.mark_completed(ABC123)
T7      claim_repository.save()             → ERROR (DB connection lost)
T8      Return PersistenceFailed error

        ⚠️ Claim остаётся в статусе Processing
        ⚠️ Транзакция ABC123 уже в блокчейне!

T9      Client retry: ClaimRequest(address=A, key=X)
T10     find_by_idempotency_key(X)          → Found (status=Processing)
T11     ... код продолжает обработку ...
T12     transaction_service.send_payout()   → OK (tx_id = DEF456)
        ↑ DOUBLE-SPEND!
```

### Текущий код (claim_service.rs:359-398):

```rust
// Transaction succeeds
let tx_result = self.transaction_service
    .send_payout(&request.address, request.payout_amount, &request.network)
    .await;

match tx_result {
    Ok(tx_id) => {
        claim.mark_submitted(tx_id.clone())?;
        claim.complete()?;

        // CRITICAL: What if this fails?
        let save_result = self.save_with_retry(&claim, CRITICAL_MAX_RETRIES).await;
        if let Err(e) = &save_result {
            error!("CRITICAL: Transaction {} succeeded but failed to persist", tx_id);
            // Returns error, but TX is already in blockchain!
            return Err(ClaimServiceError::PersistenceFailed { ... });
        }
    }
}
```

## Решение: WAL (Write-Ahead Log) Pattern

### Идея

1. **Построить TX** (не отправлять) → получить TX ID
2. **Записать pending_transaction** с TX ID в БД
3. **Отправить TX** в блокчейн
4. **Подтвердить** pending_transaction
5. **При retry**: сначала проверить pending_transactions

### Важное наблюдение из tx_builder.rs:272-275:

```rust
// TX ID вычисляется из содержимого транзакции
tx.finalize();
let tx_id = tx.id().to_string();  // ID доступен ДО отправки!
```

Мы можем получить TX ID после подписания, но ДО отправки.

### Шаг 1: Создать миграцию

**Файл**: `migration/src/m20240101_000004_create_pending_transactions.rs`

```rust
use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(PendingTransactions::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(PendingTransactions::Id)
                            .uuid()
                            .not_null()
                            .primary_key(),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::ClaimId)
                            .uuid()
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::TxId)
                            .string_len(64)
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::Status)
                            .string_len(20)
                            .not_null()
                            .default("pending"),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::CreatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        ColumnDef::new(PendingTransactions::ConfirmedAt)
                            .timestamp_with_time_zone(),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .from(PendingTransactions::Table, PendingTransactions::ClaimId)
                            .to(Claims::Table, Claims::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .to_owned(),
            )
            .await?;

        // Unique constraint on claim_id
        manager
            .create_index(
                Index::create()
                    .name("idx_pending_tx_claim_id")
                    .table(PendingTransactions::Table)
                    .col(PendingTransactions::ClaimId)
                    .unique()
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(PendingTransactions::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum PendingTransactions {
    Table,
    Id,
    ClaimId,
    TxId,
    Status,
    CreatedAt,
    ConfirmedAt,
}

#[derive(DeriveIden)]
enum Claims {
    Table,
    Id,
}
```

### Шаг 2: Обновить lib.rs миграций

**Файл**: `migration/src/lib.rs`

```diff
 mod m20240101_000001_create_claims_table;
 mod m20240101_000002_create_audit_log_table;
 mod m20240101_000003_add_idempotency_key;
+mod m20240101_000004_create_pending_transactions;

 pub struct Migrator;

 impl MigratorTrait for Migrator {
     fn migrations() -> Vec<Box<dyn MigrationTrait>> {
         vec![
             Box::new(m20240101_000001_create_claims_table::Migration),
             Box::new(m20240101_000002_create_audit_log_table::Migration),
             Box::new(m20240101_000003_add_idempotency_key::Migration),
+            Box::new(m20240101_000004_create_pending_transactions::Migration),
         ]
     }
 }
```

### Шаг 3: Создать SeaORM entity

**Файл**: `src/features/claim/infrastructure/persistence/pending_tx_entity.rs`

```rust
use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "pending_transactions")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Uuid,
    pub claim_id: Uuid,
    pub tx_id: String,
    pub status: String,
    pub created_at: DateTimeWithTimeZone,
    pub confirmed_at: Option<DateTimeWithTimeZone>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
```

### Шаг 4: Создать PendingTxRepository

**Файл**: `src/features/claim/infrastructure/persistence/pending_tx_repository.rs`

```rust
use std::sync::Arc;
use async_trait::async_trait;
use sea_orm::*;
use shaku::{Component, Interface};
use uuid::Uuid;

use super::pending_tx_entity::{self, ActiveModel, Column, Entity};
use crate::shared::infrastructure::db::DatabasePool;

#[async_trait]
pub trait PendingTxRepository: Interface + Send + Sync {
    /// Log a pending transaction BEFORE submitting to blockchain
    async fn log_pending(
        &self,
        claim_id: Uuid,
        tx_id: &str,
    ) -> Result<(), PendingTxError>;

    /// Find pending transaction for a claim
    async fn find_by_claim_id(
        &self,
        claim_id: Uuid,
    ) -> Result<Option<PendingTx>, PendingTxError>;

    /// Confirm transaction was successful
    async fn confirm(&self, claim_id: Uuid) -> Result<(), PendingTxError>;
}

#[derive(Debug, Clone)]
pub struct PendingTx {
    pub id: Uuid,
    pub claim_id: Uuid,
    pub tx_id: String,
    pub status: String,
}

#[derive(Debug, thiserror::Error)]
pub enum PendingTxError {
    #[error("Database error: {0}")]
    Database(String),

    #[error("Transaction already exists for this claim")]
    AlreadyExists,
}

#[derive(Component)]
#[shaku(interface = PendingTxRepository)]
pub struct SeaOrmPendingTxRepository {
    #[shaku(inject)]
    db: Arc<dyn DatabasePool>,
}

#[async_trait]
impl PendingTxRepository for SeaOrmPendingTxRepository {
    async fn log_pending(&self, claim_id: Uuid, tx_id: &str) -> Result<(), PendingTxError> {
        let model = ActiveModel {
            id: Set(Uuid::new_v4()),
            claim_id: Set(claim_id),
            tx_id: Set(tx_id.to_string()),
            status: Set("pending".to_string()),
            created_at: Set(chrono::Utc::now().into()),
            confirmed_at: Set(None),
        };

        Entity::insert(model)
            .exec_without_returning(self.db.connection())
            .await
            .map_err(|e| {
                if e.to_string().contains("duplicate") || e.to_string().contains("unique") {
                    PendingTxError::AlreadyExists
                } else {
                    PendingTxError::Database(e.to_string())
                }
            })?;

        Ok(())
    }

    async fn find_by_claim_id(&self, claim_id: Uuid) -> Result<Option<PendingTx>, PendingTxError> {
        let result = Entity::find()
            .filter(Column::ClaimId.eq(claim_id))
            .one(self.db.connection())
            .await
            .map_err(|e| PendingTxError::Database(e.to_string()))?;

        Ok(result.map(|m| PendingTx {
            id: m.id,
            claim_id: m.claim_id,
            tx_id: m.tx_id,
            status: m.status,
        }))
    }

    async fn confirm(&self, claim_id: Uuid) -> Result<(), PendingTxError> {
        Entity::update_many()
            .filter(Column::ClaimId.eq(claim_id))
            .col_expr(Column::Status, Expr::value("confirmed"))
            .col_expr(Column::ConfirmedAt, Expr::current_timestamp())
            .exec_without_returning(self.db.connection())
            .await
            .map_err(|e| PendingTxError::Database(e.to_string()))?;

        Ok(())
    }
}
```

### Шаг 5: Добавить build_payout_tx в TransactionServicePort

**Файл**: `src/features/claim/application/services/transaction_service.rs`

```rust
/// Built but not submitted transaction
pub struct BuiltTransaction {
    pub tx_id: String,
    pub signed_tx: SignedTransaction,
}

#[async_trait]
pub trait TransactionServicePort: Interface + Send + Sync {
    // Existing
    async fn send_payout(...) -> Result<TransactionId, TransactionError>;

    /// Build transaction without submitting (for WAL pattern)
    async fn build_payout_tx(
        &self,
        recipient: &WalletAddress,
        amount: Amount,
        network: &str,
    ) -> Result<BuiltTransaction, TransactionError>;

    /// Submit a previously built transaction
    async fn submit_built_tx(
        &self,
        built: BuiltTransaction,
        network: &str,
    ) -> Result<TransactionId, TransactionError>;

    // ... other methods ...
}
```

### Шаг 6: Обновить claim_service.rs

**Файл**: `src/features/claim/application/services/claim_service.rs`

```rust
// Добавить зависимость
#[shaku(inject)]
pending_tx_repo: Arc<dyn PendingTxRepository>,

// В process_claim():
async fn process_claim(&self, request: ClaimRequest) -> Result<ClaimResponse, ClaimServiceError> {
    // ... CAPTCHA, rate limit, create claim ...

    // STEP 1: Check for existing pending transaction (recovery)
    if let Some(pending) = self.pending_tx_repo
        .find_by_claim_id(*claim.id().as_uuid())
        .await
        .ok()
        .flatten()
    {
        info!(
            "Found pending TX {} for claim {}, recovering",
            pending.tx_id, claim.id()
        );

        // Transaction already sent - just update claim status
        if let Err(e) = claim.complete_with_tx(&pending.tx_id) {
            warn!("Failed to mark claim completed: {}", e);
        }
        if let Err(e) = self.claim_repository.save(&claim).await {
            warn!("Failed to save recovered claim: {}", e);
        }
        let _ = self.pending_tx_repo.confirm(*claim.id().as_uuid()).await;

        return Ok(ClaimResponse::success(&claim, &pending.tx_id));
    }

    // STEP 2: Build transaction (get TX ID without submitting)
    let built_tx = self.transaction_service
        .build_payout_tx(&request.address, request.payout_amount, &request.network)
        .await?;

    info!("Built TX {} for claim {}", built_tx.tx_id, claim.id());

    // STEP 3: Log pending TX (WAL - Write-Ahead Log)
    self.pending_tx_repo
        .log_pending(*claim.id().as_uuid(), &built_tx.tx_id)
        .await
        .map_err(|e| ClaimServiceError::Internal(format!("Failed to log pending TX: {}", e)))?;

    // STEP 4: Submit transaction (safe - we have the TX ID logged)
    let tx_id = self.transaction_service
        .submit_built_tx(built_tx, &request.network)
        .await?;

    // STEP 5: Update claim and confirm pending
    if let Err(e) = claim.complete_with_tx(tx_id.as_str()) {
        warn!("Failed to mark completed: {}", e);
    }
    // These can fail - TX is safe
    let _ = self.claim_repository.save(&claim).await;
    let _ = self.pending_tx_repo.confirm(*claim.id().as_uuid()).await;

    Ok(ClaimResponse::success(&claim, tx_id.as_str()))
}
```

## Recovery Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                     Request arrives                              │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
                    ┌────────────────────────┐
                    │  Check pending_tx for  │
                    │      this claim_id     │
                    └───────────┬────────────┘
                                │
                   ┌────────────┴────────────┐
                   │                         │
                   ▼                         ▼
           ┌──────────────┐         ┌──────────────┐
           │ Found: TX    │         │ Not found:   │
           │ already sent │         │ Normal flow  │
           └──────┬───────┘         └──────┬───────┘
                  │                        │
                  ▼                        ▼
         ┌────────────────┐       ┌────────────────┐
         │ Update claim   │       │ 1. Build TX    │
         │ Return tx_id   │       │ 2. Log pending │
         │                │       │ 3. Submit TX   │
         └────────────────┘       │ 4. Confirm     │
                                  └────────────────┘
```

## Файлы для создания/изменения

### Новые файлы:

| Файл | Описание |
|------|----------|
| `migration/src/m20240101_000004_create_pending_transactions.rs` | Миграция |
| `src/features/claim/infrastructure/persistence/pending_tx_entity.rs` | SeaORM entity |
| `src/features/claim/infrastructure/persistence/pending_tx_repository.rs` | Repository |

### Изменения:

| Файл | Изменения |
|------|-----------|
| `migration/src/lib.rs` | Добавить миграцию |
| `src/features/claim/infrastructure/persistence/mod.rs` | Export new modules |
| `src/features/claim/application/services/transaction_service.rs` | `build_payout_tx`, `submit_built_tx` |
| `src/features/claim/application/services/claim_service.rs` | WAL pattern |
| `src/bootstrap/di/module.rs` | Register PendingTxRepository |

## Чек-лист

- [ ] Создать миграцию m20240101_000004_create_pending_transactions
- [ ] Обновить migration/src/lib.rs
- [ ] Создать pending_tx_entity.rs
- [ ] Создать pending_tx_repository.rs
- [ ] Добавить build_payout_tx в TransactionServicePort
- [ ] Реализовать build_payout_tx и submit_built_tx
- [ ] Обновить claim_service.rs с WAL pattern
- [ ] Зарегистрировать в DI module
- [ ] Запустить миграцию
- [ ] `cargo build` успешно
- [ ] `cargo test` все тесты проходят
- [ ] Тест: симулировать DB failure после TX → recovery работает

## Точка отката

```bash
# Откатить миграцию (migration down)
# Откатить код через git checkout
```

## Результат

**До**: DB failure после TX → retry создаёт новую TX = **DOUBLE-SPEND**
**После**: DB failure после TX → retry находит pending TX → возвращает существующий tx_id
