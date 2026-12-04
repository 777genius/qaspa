# Iteration 0: Project Setup

## Цель
Подготовить окружение разработки и инициализировать структуру проекта qaspa-pool.

## Scope
- Инициализация репозитория
- Настройка зависимостей и tooling
- Базовая структура проекта
- CI/CD pipeline

## Prerequisites
- [ ] Bun >= 1.0.31 установлен
- [ ] Rust toolchain установлен (для WASM в iteration-1)
- [ ] Docker и docker-compose установлены
- [ ] Git настроен

---

## Задачи

### 0.1 Инициализация репозитория
**Acceptance Criteria**: Пустой проект инициализирован с правильной структурой

```bash
cd /Users/belief/dev/projects/qaspa/services/pool
git init
```

**Артефакты**:
- `.gitignore` (node_modules, .env, wasm/node_modules, dist)
- `README.md` (базовое описание проекта)

---

### 0.2 Package.json и зависимости
**Acceptance Criteria**: Все зависимости установлены, `bun install` проходит успешно

```json
{
  "name": "qaspa-pool",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "bun --watch src/index.ts",
    "build": "bun build src/index.ts --outdir ./dist",
    "test": "bun test",
    "lint": "eslint src/",
    "format": "prettier --write src/"
  },
  "dependencies": {
    "pg": "^8.13.1",
    "redis": "^4.7.0",
    "winston": "^3.17.0",
    "winston-daily-rotate-file": "^5.0.0",
    "express": "^5.0.1",
    "prom-client": "^15.1.3",
    "async-mutex": "^0.5.0",
    "dotenv": "^16.4.7",
    "zod": "^3.24.1",
    "@scure/base": "^1.2.1",
    "blake2b": "^2.1.4",
    "denque": "^2.1.0"
  },
  "devDependencies": {
    "@types/bun": "latest",
    "@types/node": "^22.10.2",
    "@types/pg": "^8.11.10",
    "@types/express": "^5.0.0",
    "typescript": "^5.7.2",
    "eslint": "^9.17.0",
    "@eslint/js": "^9.17.0",
    "typescript-eslint": "^8.18.2",
    "prettier": "^3.4.2"
  }
}
```

---

### 0.3 TypeScript конфигурация
**Acceptance Criteria**: Strict TypeScript, пути алиасы настроены

**Файл**: `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"],
      "@wasm/*": ["./wasm/*"]
    }
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "wasm"]
}
```

---

### 0.4 Структура src/
**Acceptance Criteria**: Базовая структура папок создана

```
src/
├── index.ts              # Entry point
├── config/
│   ├── index.ts          # Config loader
│   └── schema.ts         # Config validation (Zod)
├── stratum/              # Stratum server (iteration-4)
├── pool/                 # Pool logic (iteration-3)
├── stealth/              # Stealth addresses (iteration-5)
├── treasury/             # Payments (iteration-5)
├── database/             # PostgreSQL (iteration-2)
├── monitoring/           # Prometheus metrics (iteration-6)
├── types/                # Shared TypeScript types
│   └── index.ts
└── utils/
    ├── logger.ts         # Winston logger
    └── env.ts            # Environment helpers
```

---

### 0.5 ESLint + Prettier
**Acceptance Criteria**: Linting и formatting работают

```javascript
// eslint.config.js
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-function-return-type': 'warn',
    },
  }
);
```

```json
// .prettierrc
{
  "semi": true,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5",
  "printWidth": 100
}
```

---

### 0.6 Environment configuration
**Acceptance Criteria**: .env.example создан, config loader работает

```bash
# .env.example
NODE_ENV=development

# Qaspa Node
QASPA_GRPC_URL=grpc://localhost:16210
QASPA_WRPC_URL=ws://localhost:17210

# Database
DATABASE_URL=postgres://qaspa_pool:secret@localhost:5432/qaspa_pool

# Redis
REDIS_URL=redis://localhost:6379

# Pool
POOL_ADDRESS=qaspa:qr...
POOL_FEE_PERCENT=1.0
STEALTH_PAYOUTS_ENABLED=true

# Stratum
STRATUM_PORT=3333
STRATUM_VARDIFF_PORT=3334
```

---

### 0.7 Logger setup (Winston)
**Acceptance Criteria**: Логгер настроен с ротацией файлов

```typescript
// src/utils/logger.ts
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';

const fileTransport = new DailyRotateFile({
  filename: 'logs/qaspa-pool-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  maxFiles: '14d',
  maxSize: '20m',
});

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'qaspa-pool' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ level, message, timestamp, ...meta }) => {
          const metaStr = Object.keys(meta).length ? JSON.stringify(meta) : '';
          return `${timestamp} [${level}]: ${message} ${metaStr}`;
        })
      ),
    }),
    fileTransport,
  ],
});

// Handle uncaught exceptions
logger.exceptions.handle(
  new winston.transports.File({ filename: 'logs/exceptions.log' })
);

export default logger;
```

---

### 0.8 Entry point с Graceful Shutdown
**Acceptance Criteria**: `bun run dev` запускается без ошибок, корректно завершается по SIGTERM/SIGINT

```typescript
// src/utils/shutdown.ts
import logger from './logger';

type CleanupFn = () => Promise<void>;

class ShutdownManager {
  private cleanupFns: CleanupFn[] = [];
  private isShuttingDown = false;

  register(fn: CleanupFn): void {
    this.cleanupFns.push(fn);
  }

  async shutdown(signal: string): Promise<void> {
    if (this.isShuttingDown) {
      logger.warn('Shutdown already in progress');
      return;
    }

    this.isShuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    const timeout = setTimeout(() => {
      logger.error('Shutdown timeout, forcing exit');
      process.exit(1);
    }, 30000);

    for (const fn of this.cleanupFns.reverse()) {
      try {
        await fn();
      } catch (error) {
        logger.error({ error }, 'Cleanup function failed');
      }
    }

    clearTimeout(timeout);
    logger.info('Graceful shutdown completed');
    process.exit(0);
  }
}

export const shutdownManager = new ShutdownManager();

// Register signal handlers
const signals: NodeJS.Signals[] = ['SIGTERM', 'SIGINT', 'SIGHUP'];
for (const signal of signals) {
  process.on(signal, () => {
    void shutdownManager.shutdown(signal);
  });
}

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  logger.error({ error }, 'Uncaught exception');
  void shutdownManager.shutdown('uncaughtException');
});

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled rejection');
  void shutdownManager.shutdown('unhandledRejection');
});
```

```typescript
// src/index.ts
import logger from './utils/logger';
import { loadConfig } from './config';
import { shutdownManager } from './utils/shutdown';

async function main(): Promise<void> {
  logger.info('Starting qaspa-pool...');

  const config = loadConfig();
  logger.info({ network: config.network.id }, 'Configuration loaded');

  // Register cleanup handlers (will be called in reverse order)
  shutdownManager.register(async () => {
    logger.info('Closing database connections...');
    // await closeDatabase();
  });

  shutdownManager.register(async () => {
    logger.info('Closing Redis connections...');
    // await closeRedis();
  });

  // TODO: Initialize components in next iterations
  logger.info('qaspa-pool started successfully');
}

main().catch((error) => {
  logger.error({ error }, 'Failed to start qaspa-pool');
  process.exit(1);
});
```

---

### 0.9 EditorConfig и Bunfig
**Acceptance Criteria**: Единый стиль форматирования для всех редакторов

```ini
# .editorconfig
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true
indent_style = space
indent_size = 2

[*.md]
trim_trailing_whitespace = false

[*.{yml,yaml}]
indent_size = 2

[Makefile]
indent_style = tab
```

```toml
# bunfig.toml
[test]
coverage = true
coverageDir = "./coverage"
coverageThreshold = { line = 80, function = 80, branch = 70 }

[install]
production = false

[install.lockfile]
save = true
```

---

### 0.10 Pre-commit hooks (Husky + lint-staged)
**Acceptance Criteria**: Автоматический lint и format перед коммитом

Добавить в package.json:
```json
{
  "scripts": {
    "prepare": "husky"
  },
  "devDependencies": {
    "husky": "^9.1.7",
    "lint-staged": "^15.2.11"
  },
  "lint-staged": {
    "*.{ts,tsx}": ["eslint --fix", "prettier --write"],
    "*.{json,md,yml,yaml}": ["prettier --write"]
  }
}
```

```bash
# Инициализация husky
bunx husky init
echo "bunx lint-staged" > .husky/pre-commit
```

---

### 0.11 GitHub Actions CI
**Acceptance Criteria**: CI проходит на push/PR

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version: latest
      - run: bun install --frozen-lockfile
      - run: bun run lint

  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version: latest
      - run: bun install --frozen-lockfile
      - run: bun test --coverage
      - uses: codecov/codecov-action@v4
        with:
          files: ./coverage/lcov.info
          fail_ci_if_error: false

  build:
    runs-on: ubuntu-latest
    needs: [lint, test]
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version: latest
      - run: bun install --frozen-lockfile
      - run: bun run build
```

---

## Definition of Done

- [ ] `bun install` успешно
- [ ] `bun run dev` запускается без ошибок
- [ ] `bun run lint` проходит
- [ ] `bun test` проходит
- [ ] Структура папок создана
- [ ] .gitignore и .env.example созданы
- [ ] .editorconfig настроен
- [ ] bunfig.toml с coverage thresholds
- [ ] Husky + lint-staged работают
- [ ] Graceful shutdown обрабатывает SIGTERM/SIGINT
- [ ] README.md с базовой информацией
- [ ] Первый коммит в git
- [ ] CI pipeline проходит

---

## Критические файлы

| Файл | Назначение |
|------|------------|
| `package.json` | Зависимости и скрипты |
| `tsconfig.json` | TypeScript конфигурация |
| `bunfig.toml` | Bun конфигурация (тесты, coverage) |
| `.editorconfig` | Единый стиль форматирования |
| `src/index.ts` | Entry point |
| `src/config/index.ts` | Config loader |
| `src/utils/logger.ts` | Logging |
| `src/utils/shutdown.ts` | Graceful shutdown manager |
| `.husky/pre-commit` | Pre-commit hooks |

---

## Риски

| Риск | Митигация |
|------|-----------|
| Версии зависимостей несовместимы | Использовать lockfile, проверять changelog |
| Bun специфика ломает совместимость | Избегать Bun-only API где возможно |

---

## Следующая итерация
После завершения → [Iteration 1: WASM SDK](./iteration-1-wasm-sdk.md)
