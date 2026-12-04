# 02. P1-1: Idempotency Race Condition

## Метаданные

| Параметр | Значение |
|----------|----------|
| Сложность | 🟡 СРЕДНЯЯ |
| Уверенность | 90% |
| Время | 1-2 часа |
| Риск | Duplicate claims |
| Зависимости | Нет |

## Цель

Правильно обработать UNIQUE constraint violation на idempotency_key для предотвращения race condition.

## Текущее состояние

### UNIQUE constraint УЖЕ СУЩЕСТВУЕТ!

**Миграция** `m20240101_000003_add_idempotency_key.rs:15-19`:
```rust
.add_column(
    ColumnDef::new(Claims::IdempotencyKey)
        .string_len(100)
        .null()
        .unique_key(),  // ← UNIQUE constraint!
)
```

### Текущий save() (persistence/repository.rs:55-69):

```rust
Entity::insert(model)
    .on_conflict(
        OnConflict::column(Column::Id)  // ← На Id, не на IdempotencyKey!
            .update_columns([
                Column::TransactionId,
                Column::Status,
                // ...
            ])
            .to_owned(),
    )
    .exec_without_returning(self.db.connection())
```

**Проблема**: OnConflict на `Id` используется для UPDATE существующего claim.
При дублировании `idempotency_key` PostgreSQL вернёт ошибку UNIQUE violation,
но код её не обрабатывает - возвращает generic Query error.

### Race condition scenario:

```
Time    Thread 1                        Thread 2
─────────────────────────────────────────────────────────────────
T1      find_by_idempotency_key("X")
T2                                      find_by_idempotency_key("X")
T3      → None                          → None
T4      save(claim1) → OK
T5                                      save(claim2) → DbErr::Query("duplicate key")
                                        ↑ Но возвращается как generic error!
```

## Решение

Поймать PostgreSQL unique violation (code 23505) и вернуть специальную ошибку.

### Шаг 1: Добавить DuplicateIdempotencyKey error

**Файл**: `src/features/claim/domain/repository.rs`

```diff
 #[derive(Debug, thiserror::Error)]
 pub enum ClaimRepositoryError {
     #[error("Database connection error: {0}")]
     Connection(String),

     #[error("Query error: {0}")]
     Query(String),

     #[error("Serialization error: {0}")]
     Serialization(String),

     #[error("Claim not found: {0}")]
     NotFound(String),

+    /// Duplicate idempotency key - claim already exists with this key.
+    #[error("Duplicate idempotency key")]
+    DuplicateIdempotencyKey,
 }

 impl ClaimRepositoryError {
     // ... existing methods ...

+    pub fn is_duplicate_idempotency(&self) -> bool {
+        matches!(self, Self::DuplicateIdempotencyKey)
+    }
 }
```

### Шаг 2: Обработать unique violation в save()

**Файл**: `src/features/claim/infrastructure/persistence/repository.rs`

```rust
async fn save(&self, claim: &Claim) -> Result<(), ClaimRepositoryError> {
    let amount_i64 = i64::try_from(claim.amount().as_sompi()).map_err(|_| {
        ClaimRepositoryError::serialization(format!(
            "Amount {} exceeds maximum storable value",
            claim.amount().as_sompi()
        ))
    })?;

    let model = ActiveModel {
        // ... field mappings ...
    };

    let result = Entity::insert(model)
        .on_conflict(
            OnConflict::column(Column::Id)
                .update_columns([
                    Column::TransactionId,
                    Column::Status,
                    Column::StatusReason,
                    Column::UpdatedAt,
                    Column::CompletedAt,
                ])
                .to_owned(),
        )
        .exec_without_returning(self.db.connection())
        .await;

    match result {
        Ok(_) => Ok(()),
        Err(DbErr::Query(RuntimeErr::SqlxError(sqlx_err))) => {
            // Check for PostgreSQL unique violation (code 23505)
            if let Some(db_err) = sqlx_err.as_database_error() {
                if db_err.code().as_deref() == Some("23505") {
                    // Check if it's the idempotency_key constraint
                    if db_err.message().contains("idempotency_key") {
                        return Err(ClaimRepositoryError::DuplicateIdempotencyKey);
                    }
                }
            }
            Err(ClaimRepositoryError::query(sqlx_err.to_string()))
        }
        Err(e) => Err(ClaimRepositoryError::query(e.to_string())),
    }
}
```

### Шаг 3: Обработать в claim_service.rs

**Файл**: `src/features/claim/application/services/claim_service.rs`

В методе `process_claim`, после создания claim:

```rust
// Create claim record
let mut claim = Claim::new(...);
claim.start_processing()?;

// Save with idempotency race handling
match self.claim_repository.save(&claim).await {
    Ok(()) => {
        // Success - claim saved, continue
    }
    Err(ClaimRepositoryError::DuplicateIdempotencyKey) => {
        // Race condition: another request already created claim with this key
        if let Some(ref key) = request.idempotency_key {
            debug!(
                "Idempotency race detected for key {}, fetching existing claim",
                key
            );
            if let Some(existing) = self.claim_repository
                .find_by_idempotency_key(key)
                .await?
            {
                // Return response based on existing claim's status
                return match existing.status() {
                    ClaimStatus::Completed => {
                        if let Some(tx_id) = existing.transaction_id() {
                            Ok(ClaimResponse::success(&existing, tx_id.as_str()))
                        } else {
                            Ok(ClaimResponse::failed(&existing, "Completed without tx_id"))
                        }
                    }
                    ClaimStatus::Failed => {
                        Ok(ClaimResponse::failed(
                            &existing,
                            existing.failure_reason().unwrap_or("Unknown error"),
                        ))
                    }
                    _ => {
                        // Still processing
                        Ok(ClaimResponse {
                            claim_id: *existing.id(),
                            tx_id: None,
                            amount: existing.amount(),
                            status: existing.status(),
                            message: "Claim is being processed".to_string(),
                        })
                    }
                };
            }
        }
        // Shouldn't happen, but handle gracefully
        return Err(ClaimServiceError::Internal(
            "Idempotency conflict but existing claim not found".into()
        ));
    }
    Err(e) => return Err(e.into()),
}

// Continue with transaction...
```

## Файлы для изменения

| Файл | Изменения |
|------|-----------|
| `src/features/claim/domain/repository.rs` | `DuplicateIdempotencyKey` error |
| `src/features/claim/infrastructure/persistence/repository.rs` | Catch PostgreSQL 23505 |
| `src/features/claim/application/services/claim_service.rs` | Handle race, return existing |

## Важно: НЕ менять OnConflict!

Текущий `OnConflict::column(Column::Id)` правильный - он используется для UPDATE
существующего claim по ID (например, при изменении статуса).

UNIQUE constraint на idempotency_key работает отдельно на уровне БД.

## Тесты

### Unit test для DuplicateIdempotencyKey

```rust
#[tokio::test]
async fn test_save_duplicate_idempotency_key() {
    let repo = create_test_repository().await;

    let claim1 = Claim::new(
        WalletAddress::new_unchecked("kaspatest:addr1".to_string()),
        Amount::from_sompi(1000),
        NetworkId::Devnet,
        "127.0.0.1".parse().unwrap(),
        Some("unique-key-123".to_string()),
    );

    let claim2 = Claim::new(
        WalletAddress::new_unchecked("kaspatest:addr2".to_string()),
        Amount::from_sompi(2000),
        NetworkId::Devnet,
        "127.0.0.2".parse().unwrap(),
        Some("unique-key-123".to_string()),  // Same key!
    );

    // First save succeeds
    assert!(repo.save(&claim1).await.is_ok());

    // Second save fails with DuplicateIdempotencyKey
    let result = repo.save(&claim2).await;
    assert!(matches!(result, Err(ClaimRepositoryError::DuplicateIdempotencyKey)));
}
```

## Чек-лист

- [ ] Добавить `DuplicateIdempotencyKey` в ClaimRepositoryError
- [ ] Поймать PostgreSQL error 23505 в save()
- [ ] Проверить constraint name содержит "idempotency"
- [ ] Handle error в claim_service.rs
- [ ] `cargo build` успешно
- [ ] `cargo test` все тесты проходят
- [ ] Тест: concurrent requests с одинаковым key → только один успешен

## Точка отката

```bash
git checkout src/features/claim/domain/repository.rs
git checkout src/features/claim/infrastructure/persistence/repository.rs
git checkout src/features/claim/application/services/claim_service.rs
```

## Результат

**До**: Два concurrent запроса с одинаковым idempotency key → generic error, возможно оба сохраняются
**После**: Второй запрос получает DuplicateIdempotencyKey → возвращается существующий claim
