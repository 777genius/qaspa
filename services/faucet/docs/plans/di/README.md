# Dependency Injection Implementation Plan

## Обзор

Пошаговый план реализации DI контейнера на Shaku для qaspa-faucet.

## Цель

Заменить текущий `build_dev_router()` на полноценный production router с инжектированными зависимостями через Shaku.

## Итерации

| # | Файл | Описание | Статус |
|---|------|----------|--------|
| 0 | [00-current-state.md](./00-current-state.md) | Анализ текущего состояния | |
| 1 | [01-di-module-structure.md](./01-di-module-structure.md) | Создание структуры `src/bootstrap/di/` | |
| 2 | [02-infrastructure-pools.md](./02-infrastructure-pools.md) | Pool wrapper components | |
| 3 | [03-kaspa-registry.md](./03-kaspa-registry.md) | Multi-network Kaspa registry | |
| 4 | [04-transaction-service.md](./04-transaction-service.md) | Конвертация TransactionService | |
| 5 | [05-module-definition.md](./05-module-definition.md) | Определение FaucetModule | |
| 6 | [06-async-builder.md](./06-async-builder.md) | Async build_module() | |
| 7 | [07-server-integration.md](./07-server-integration.md) | Интеграция в server.rs | |
| 8 | [08-appstate-refactor.md](./08-appstate-refactor.md) | Рефакторинг AppState | |
| 9 | [09-testing-verification.md](./09-testing-verification.md) | Тестирование и верификация | |

## Архитектура

```
                    ┌─────────────────────────┐
                    │      FaucetModule       │
                    │   (shaku::module!)      │
                    └───────────┬─────────────┘
                                │
    ┌───────────────────────────┼───────────────────────────┐
    │                           │                           │
    ▼                           ▼                           ▼
┌──────────────┐      ┌──────────────────┐      ┌──────────────────┐
│ Infrastructure│      │   Application    │      │  Pre-initialized │
│   Services    │      │    Services      │      │     Pools        │
├──────────────┤      ├──────────────────┤      ├──────────────────┤
│ Repository   │      │ ClaimService     │      │ DatabasePool     │
│ RateLimiter  │      │ RateLimitService │      │ RedisPool        │
│ Turnstile    │      │ StatusHandler    │      │ KaspaRegistry    │
│ EventPublisher│      │ TransactionSvc   │      │                  │
└──────────────┘      └──────────────────┘      └──────────────────┘
```

## Граф зависимостей

```
AppState
├── ClaimService
│   ├── ClaimRepository ← DatabasePool
│   ├── CaptchaVerifierPort (TurnstileClient)
│   ├── RateLimitServicePort ← RateLimiter ← RedisPool
│   ├── TransactionServicePort ← KaspaRegistry
│   └── EventPublisher ← RedisPool
└── GetFaucetStatusHandler
    └── TransactionServicePort
```

## Как использовать

1. Читать итерации по порядку
2. Каждая итерация содержит:
   - Цель
   - Входные зависимости
   - Файлы для изменения
   - Код с комментариями
   - Чек-лист проверки
3. После каждой итерации запускать `cargo build && cargo test`

## Ключевые решения

- **Shaku module** вместо ручной сборки
- **Pre-initialized pools** для async ресурсов
- **KaspaRegistry** для multi-network поддержки
- **Сохраняем AppState** паттерн (не shaku_axum)
