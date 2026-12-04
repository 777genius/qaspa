# Qaspa Faucet - Обзор проекта

## Цель

Создание production-ready Faucet API для раздачи тестовых монет Qaspa с современной архитектурой.

## Архитектурные принципы

- **DDD** (Domain-Driven Design)
- **Clean Architecture** (4 слоя)
- **SOLID** принципы
- **Dependency Injection** (shaku)
- **CQRS-lite** (commands/queries)

## Технологический стек

| Категория | Технология | Версия |
|-----------|------------|--------|
| Language | Rust | 2021 edition |
| Web | axum | 0.8.6 |
| Runtime | tokio | 1.48 |
| DI | shaku | 0.6 |
| ORM | SeaORM | 1.1.19 |
| Database | PostgreSQL | 16+ |
| Cache | Redis | 7+ |
| CAPTCHA | Cloudflare Turnstile | - |

## Слои архитектуры

```
┌─────────────────────────────────────┐
│         PRESENTATION                │  ← HTTP handlers, DTOs
├─────────────────────────────────────┤
│          APPLICATION                │  ← Services, Commands, Queries
├─────────────────────────────────────┤
│            DOMAIN                   │  ← Entities, Value Objects, Traits
├─────────────────────────────────────┤
│         INFRASTRUCTURE              │  ← DB, Redis, Kaspa, External APIs
└─────────────────────────────────────┘
```

## Roadmap итераций

| # | Итерация | Файл плана | Зависит от |
|---|----------|------------|------------|
| 1 | Project Setup | `01-project-setup.md` | - |
| 2 | Domain Layer | `02-domain-layer.md` | 1 |
| 3 | DB Infrastructure | `03-infrastructure-db.md` | 2 |
| 4 | Kaspa Infrastructure | `04-infrastructure-kaspa.md` | 2 |
| 5 | Cache Infrastructure | `05-infrastructure-cache.md` | 2 |
| 6 | Application Layer | `06-application-layer.md` | 3, 4, 5 |
| 7 | Presentation Layer | `07-presentation-layer.md` | 6 |
| 8 | Testing | `08-testing.md` | 7 |
| 9 | Deployment | `09-deployment.md` | 8 |

## Ключевые функции

1. **Claim API** - запрос монет на адрес
2. **Multi-network** - mainnet/testnet/devnet
3. **Rate limiting** - по IP и адресу кошелька
4. **CAPTCHA** - защита от ботов
5. **Audit log** - логирование всех операций
6. **Metrics** - Prometheus метрики

## API Endpoints (финал)

```
POST /api/v1/{network}/claim          # Запрос монет
GET  /api/v1/{network}/status         # Статус faucet
GET  /api/v1/{network}/claim/history  # История claims
GET  /health                          # Health check
GET  /metrics                         # Prometheus metrics
```

## Критерии готовности итерации

Каждая итерация считается завершённой когда:
- [ ] Код компилируется без ошибок
- [ ] Все тесты проходят
- [ ] Документация обновлена
- [ ] Code review пройден

## Следующий шаг

→ Перейти к `01-project-setup.md`
