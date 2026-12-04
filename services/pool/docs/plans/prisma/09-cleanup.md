# Iteration 9: Cleanup

## Цель
Удалить старый код и финализировать миграцию на Prisma ORM.

**ВАЖНО:** Выполнять только после успешного прохождения всех тестов на новой инфраструктуре.

## Задачи

### 9.1 Удалить старые репозитории (raw SQL)

**Файлы для удаления:**

```
src/features/blocks/infrastructure/block.repository.ts
src/features/rewards/infrastructure/postgres-share.repository.ts
src/features/rewards/infrastructure/postgres-reward.repository.ts
```

### 9.2 Удалить прямое использование pg

**Файлы для проверки и очистки:**

```bash
# Найти все импорты pg
grep -r "from 'pg'" src/
grep -r "import.*Pool" src/
grep -r "query(" src/
```

**Удалить:**
- `src/db/` — старый database module (если есть)
- `src/utils/db.ts` — старые database helpers

### 9.3 Обновить package.json

```json
{
  "dependencies": {
    // УДАЛИТЬ:
    // "pg": "^8.13.1",

    // ОСТАВИТЬ:
    "@prisma/client": "^5.x.x"
  },
  "devDependencies": {
    // УДАЛИТЬ:
    // "@types/pg": "^8.x.x",

    // ОСТАВИТЬ:
    "prisma": "^5.x.x"
  }
}
```

### 9.4 Обновить конфигурацию

**Файл:** `src/config/schema.ts`

```typescript
// УДАЛИТЬ:
// database: z.object({
//   host: z.string(),
//   port: z.number(),
//   name: z.string(),
//   user: z.string(),
//   password: z.string(),
//   poolSize: z.number().default(10),
// }),

// Prisma использует DATABASE_URL из .env
```

**Файл:** `.env.example`

```bash
# Database (Prisma)
DATABASE_URL="postgresql://user:password@localhost:5432/qaspa_pool?schema=public"

# Test Database
TEST_DATABASE_URL="postgresql://user:password@localhost:5432/qaspa_pool_test?schema=public"
```

### 9.5 Удалить неиспользуемые типы

**Проверить и удалить:**
- Старые SQL query типы
- Дублирующиеся интерфейсы
- Неиспользуемые helper функции

### 9.6 Обновить импорты

**Заменить везде:**

```typescript
// БЫЛО:
import { query } from '../../../db';
import type { Pool } from 'pg';

// СТАЛО:
import { prisma } from '../../../core/infrastructure/prisma/prisma.client';
```

### 9.7 Удалить старые тесты

**Файлы для обновления/удаления:**
- Тесты, использующие прямые SQL запросы
- Mock-и для pg Pool

### 9.8 Финальная проверка

```bash
# 1. Проверить что pg не используется
grep -r "from 'pg'" src/
grep -r "Pool" src/ --include="*.ts"

# 2. Запустить все тесты
npm test

# 3. Запустить линтер
npm run lint

# 4. Запустить type check
npm run typecheck

# 5. Проверить build
npm run build
```

### 9.9 Документация

**Обновить:**
- `README.md` — инструкции по установке
- `docs/DEVELOPMENT.md` — development setup
- `docs/DATABASE.md` — database schema documentation

**Добавить в README:**

```markdown
## Database Setup

This project uses Prisma ORM with PostgreSQL.

### Development

1. Create database:
   ```bash
   createdb qaspa_pool
   ```

2. Run migrations:
   ```bash
   npx prisma migrate dev
   ```

3. Generate Prisma Client:
   ```bash
   npx prisma generate
   ```

### Useful Commands

- `npx prisma studio` — Open database GUI
- `npx prisma db push` — Push schema changes (dev only)
- `npx prisma migrate deploy` — Deploy migrations (production)
- `npx prisma generate` — Regenerate client
```

## Чек-лист финальной проверки

### Код
- [ ] Все `import { Pool } from 'pg'` удалены
- [ ] Все `query(...)` заменены на Prisma
- [ ] Старые repository файлы удалены
- [ ] Неиспользуемые типы удалены

### Зависимости
- [ ] `pg` удалён из dependencies
- [ ] `@types/pg` удалён из devDependencies
- [ ] `prisma` и `@prisma/client` добавлены

### Конфигурация
- [ ] DATABASE_URL в .env
- [ ] Старые database config параметры удалены
- [ ] .env.example обновлён

### Тесты
- [ ] Все 66+ тестов проходят
- [ ] Нет тестов, использующих pg напрямую
- [ ] E2E тесты работают с Prisma

### Документация
- [ ] README обновлён
- [ ] DEVELOPMENT.md обновлён
- [ ] Prisma команды документированы

### CI/CD
- [ ] GitHub Actions обновлены
- [ ] DATABASE_URL в secrets
- [ ] Migrations запускаются в CI

## Финальная структура проекта

```
src/
├── core/
│   ├── domain/
│   │   ├── entity.base.ts
│   │   └── value-object.base.ts
│   ├── events/
│   │   └── event-emitter.ts
│   └── infrastructure/
│       ├── prisma/
│       │   ├── prisma.client.ts
│       │   ├── base.repository.ts
│       │   ├── transaction.ts
│       │   └── decimal-utils.ts     # BigInt/Decimal конвертация
│       └── mappers/
│           └── mapper.interface.ts
│
├── features/
│   ├── blocks/
│   │   ├── domain/
│   │   │   ├── entities/
│   │   │   ├── value-objects/
│   │   │   ├── repositories/
│   │   │   ├── services/
│   │   │   └── events/
│   │   ├── application/
│   │   │   ├── jobs/
│   │   │   └── handlers/
│   │   └── infrastructure/
│   │       ├── repositories/
│   │       └── mappers/
│   │
│   ├── miners/
│   │   └── ... (same structure)
│   │
│   ├── rewards/
│   │   └── ... (same structure)
│   │
│   ├── payouts/
│   │   └── ... (same structure)
│   │
│   └── stats/
│       └── ... (same structure)
│
├── api/
│   ├── container.ts
│   ├── setup.ts
│   ├── controllers/
│   ├── routes/
│   └── middleware/
│
├── config/
│   └── schema.ts
│
└── utils/
    └── logger.ts

prisma/
├── schema.prisma
└── migrations/

test/
├── setup/
├── mocks/
├── factories/
├── unit/
└── e2e/
```

## Критерии завершения

- [ ] Нулевые зависимости от `pg`
- [ ] Все тесты проходят
- [ ] Нет TypeScript ошибок
- [ ] Линтер проходит без ошибок
- [ ] Build успешен
- [ ] Документация актуальна
- [ ] CI/CD работает
