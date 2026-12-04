# Security Fixes - Round 3

## Цель

Устранение критических P1 уязвимостей, ведущих к double-spend и потере средств.

## Статус

| # | Проблема | Сложность | Уверенность | Время | Статус |
|---|----------|-----------|-------------|-------|--------|
| P1-5 | DI Panic | 🟢 НИЗКАЯ | 95% | 1-2ч | ⏳ |
| P1-1 | Idempotency Race | 🟡 СРЕДНЯЯ | 90% | 2-3ч | ⏳ |
| P1-2 | UTXO Lock Race | 🟡 СРЕДНЯЯ | 75% | 3-4ч | ⏳ |
| P1-3 | Persistence Failure | 🔴 ВЫСОКАЯ | 85% | 4-6ч | ⏳ |

**Общее время**: ~12-15 часов

## Итерации

| # | Файл | Описание |
|---|------|----------|
| 0 | [00-overview.md](./00-overview.md) | Текущее состояние + матрица рисков |
| 1 | [01-di-panic.md](./01-di-panic.md) | P1-5: DI Panic Fix |
| 2 | [02-idempotency.md](./02-idempotency.md) | P1-1: Idempotency Race |
| 3 | [03-utxo-lock.md](./03-utxo-lock.md) | P1-2: UTXO Lock Race |
| 4 | [04-persistence.md](./04-persistence.md) | P1-3: Persistence Failure |

## Как использовать

1. Читать итерации по порядку
2. После каждой итерации: `cargo build && cargo test`
3. Каждая итерация независима (можно делать частично)

## Порядок имплементации

```
P1-5 (DI Panic)          [===========] 1-2ч
         ↓
P1-1 (Idempotency)       [=================] 2-3ч
         ↓
P1-2 (UTXO Lock)         [======================] 3-4ч
         ↓
P1-3 (Persistence)       [==============================] 4-6ч
```

## Что уже исправлено (Раунд 3)

- ✅ P1-4: Captcha timeout (turnstile.rs)
- ✅ P2-6: Retry jitter (claim_service.rs)
- ✅ P2-7: Redis pool timeout (redis_limiter.rs)
- ✅ P2-8: Production validations (config.rs)
- ✅ P2-9: Health check timeout (client.rs)

**302 теста прошли.**
