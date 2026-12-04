# Qaspa Pool - План разработки

## Обзор

Этот план описывает создание майнинг-пула для Qaspa (форк Kaspa) на базе [Katpool](https://github.com/argonmining/katpool-app).

## Ключевые особенности

- **Stealth addresses** - приватные выплаты с первой версии
- **Crescendo support** - поддержка 10 BPS и поля mass
- **TypeScript/Node.js** - современный стек (npm + esbuild)
- **PostgreSQL + Redis** - надёжное хранение
- **Variable difficulty** - автоподстройка для майнеров

## Итерации

| # | Итерация | Описание | Статус |
|---|----------|----------|--------|
| 0 | [Setup](./iteration-0-setup.md) | Инициализация проекта | ✅ |
| 1 | [WASM SDK](./iteration-1-wasm-sdk.md) | Сборка rusty-qaspa WASM | ✅ |
| 2 | [Katpool Fork](./iteration-2-katpool-fork.md) | Форк и абстракции | ✅ |
| 3 | [RPC Integration](./iteration-3-rpc-integration.md) | Подключение к ноде | ✅ |
| 4 | [Stratum](./iteration-4-stratum.md) | Stratum сервер | ✅ |
| 5 | [Stealth](./iteration-5-stealth.md) | Stealth addresses | ✅ |
| 6 | [Docker](./iteration-6-docker.md) | Контейнеризация | ✅ |
| 7 | [Testing](./iteration-7-testing.md) | Тестирование | ✅ |

## Архитектура

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│ Qaspa Node  │◄───►│ qaspa-pool  │◄───►│   Miners    │
│ gRPC/wRPC   │     │ Stratum     │     │ ASIC/GPU    │
└─────────────┘     └──────┬──────┘     └─────────────┘
                           │
                    ┌──────┴──────┐
                    │  PostgreSQL │
                    │    Redis    │
                    └─────────────┘
```

## Критические требования

### Crescendo (10 BPS)
**КРИТИЧНО**: Сохранять поле `mass` во всех транзакциях!
```typescript
// ПРАВИЛЬНО
transactions.map(tx => ({ ...tx, mass: tx.mass }))

// НЕПРАВИЛЬНО - потеря mass
transactions.map(tx => ({ ...tx })) // mass может потеряться!
```

### Stealth Addresses
Формат: `qs1...` (mainnet) или `qstest1...` (testnet)
- 64 bytes: scan_pubkey (32) + spend_pubkey (32)
- Bech32m encoding

## Quick Start

```bash
# После завершения всех итераций:
cd services/pool
make build
make start
```

## Sources

- [Katpool](https://github.com/argonmining/katpool-app) - база
- [rdugan/stratum-bridge](https://github.com/rdugan/kaspa-stratum-bridge) - stratum reference
- Qaspa: `/crypto/stealth/` - stealth implementation
- Qaspa: `/rpc/core/src/api/rpc.rs` - RPC API
