# 00. Overview - Текущее состояние

## Матрица рисков

| Проблема | Риск | Вероятность | Воздействие |
|----------|------|-------------|-------------|
| **P1-3: Persistence Failure** | Double-spend | ВЫСОКАЯ | КРИТИЧЕСКОЕ |
| **P1-2: UTXO Lock Race** | Double-spend | СРЕДНЯЯ* | КРИТИЧЕСКОЕ |
| **P1-1: Idempotency Race** | Duplicate claims | ВЫСОКАЯ | ВЫСОКОЕ |
| **P1-5: DI Panic** | Server crash | НИЗКАЯ | СРЕДНЕЕ |

*P1-2 частично защищён через UTXO lock manager

## Архитектура проблем

```
                     ┌─────────────────────────────────────┐
                     │           ClaimService               │
                     │         (claim_service.rs)           │
                     └───────────────┬─────────────────────┘
                                     │
        ┌────────────────────────────┼────────────────────────────┐
        │                            │                            │
        ▼                            ▼                            ▼
┌───────────────────┐    ┌───────────────────┐    ┌───────────────────┐
│ P1-1: Idempotency │    │ P1-3: Persistence │    │  TransactionSvc   │
│   Race Condition  │    │     Failure       │    │                   │
│   (lines 284-310) │    │   (lines 369-397) │    └─────────┬─────────┘
│                   │    │                   │              │
│ check → create    │    │ TX OK → DB fail   │              ▼
│ TOCTOU window     │    │ retry = double $  │    ┌───────────────────┐
└───────────────────┘    └───────────────────┘    │ P1-2: UTXO Lock   │
                                                  │   Race Condition  │
                                                  │   (lines 147-186) │
                                                  │                   │
┌───────────────────┐                             │ fetch → lock      │
│ P1-5: DI Panic    │                             │ TOCTOU window     │
│ (infrastructure.rs│                             └───────────────────┘
│   lines 42-48)    │
│                   │
│ unwrap_or(panic!) │
└───────────────────┘
```

## Граф зависимостей исправлений

```
                    P1-5 (DI Panic)
                         │
                         │ независим
                         ▼
┌─────────────────────────────────────────────────┐
│                                                 │
│   P1-1 (Idempotency) ◄─────► P1-3 (Persistence) │
│         │                         │             │
│         │ связаны через           │             │
│         │ ClaimRepository         │             │
│         └─────────┬───────────────┘             │
│                   │                             │
│                   ▼                             │
│            P1-2 (UTXO Lock)                     │
│                                                 │
└─────────────────────────────────────────────────┘
```

## Критические файлы

### Для изменения:

```
src/
├── bootstrap/
│   ├── di/infrastructure.rs     # P1-5: unwrap_or_else(panic!)
│   └── server.rs                # P1-5: validation
├── features/
│   └── claim/
│       ├── application/services/
│       │   ├── claim_service.rs      # P1-1, P1-3
│       │   └── transaction_service.rs # P1-2
│       ├── domain/
│       │   └── repository.rs         # P1-1: new error type
│       └── infrastructure/
│           ├── database/repository.rs # P1-1: OnConflict fix
│           └── utxo_lock.rs          # P1-2: address lock
migration/
└── src/
    └── m20250101_000001_...          # P1-3: pending_transactions
```

### Новые файлы (P1-3):

```
src/features/claim/
├── domain/
│   └── pending_transaction.rs
└── infrastructure/database/
    └── pending_tx_repository.rs

migration/src/
└── m20250101_000001_create_pending_transactions.rs
```

## Тесты для проверки

После каждого исправления:

```bash
# Unit tests
cargo test

# Integration tests
cargo test --features integration

# Clippy
cargo clippy -- -D warnings
```

## Точки отката

Каждое исправление независимо и может быть откачено:

1. **P1-5**: Удалить `is_initialized()` и `validate_di_module()`
2. **P1-1**: Вернуть `OnConflict::column(Id)`, удалить error type
3. **P1-2**: Удалить `lock_address()` из utxo_lock.rs
4. **P1-3**: Удалить миграцию и pending_tx_repository

## Метрики успеха

| Метрика | До | После |
|---------|----|----|
| Double-spend возможен | Да (P1-2, P1-3) | Нет |
| Duplicate claims возможны | Да (P1-1) | Нет |
| Panic при старте | Возможен (P1-5) | Graceful error |
| Тесты | 302 pass | 302+ pass |
