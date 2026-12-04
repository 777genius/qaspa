# Итерация 0: Инфраструктура sqlc

## Цель
Подготовить проект к миграции на sqlc: конфигурация, схема, pre-commit hook.

---

## Задачи

### 1. Установить sqlc

```bash
# macOS
brew install sqlc

# или через Go
go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest

# Проверка
sqlc version
```

---

### 2. Создать структуру каталогов

```bash
mkdir -p db/sqlc/queries
mkdir -p internal/db/sqlc
```

Итоговая структура:
```
services/api/
├── sqlc.yaml                    # Конфигурация
├── db/
│   ├── migrations/              # Существующие goose миграции
│   └── sqlc/
│       ├── schema.sql           # Объединённая схема
│       └── queries/             # SQL запросы по фичам
│           ├── search.sql
│           ├── mldsa.sql
│           ├── info.sql
│           ├── stats.sql
│           ├── addresses.sql
│           ├── blocks.sql
│           ├── stealth.sql
│           └── transactions.sql
└── internal/
    └── db/
        └── sqlc/                # Генерируемый код
            ├── db.go
            ├── models.go
            ├── querier.go
            └── *.sql.go
```

---

### 3. Создать sqlc.yaml

**Файл:** `services/api/sqlc.yaml`

```yaml
version: "2"
sql:
  - engine: "postgresql"
    queries: "db/sqlc/queries/"
    schema: "db/sqlc/schema.sql"
    gen:
      go:
        package: "sqlcdb"
        out: "internal/db/sqlc"
        sql_package: "pgx/v5"
        emit_json_tags: true
        emit_empty_slices: true
        emit_result_struct_pointers: true
        emit_params_struct_pointers: false
        emit_interface: true
        overrides:
          # Enum script_type -> string
          - db_type: "script_type"
            go_type: "string"

          # BIGINT amounts -> uint64
          - column: "tx_outputs.amount"
            go_type: "uint64"
          - column: "utxos.amount"
            go_type: "uint64"
          - column: "stealth_outputs.amount"
            go_type: "uint64"
          - column: "address_tx.amount"
            go_type: "uint64"

          # NUMERIC nonce -> string (для больших чисел)
          - column: "blocks.nonce"
            go_type: "string"
```

---

### 4. Создать db/sqlc/schema.sql

Объединить миграции без goose директив:

```sql
-- =============================================================================
-- SCHEMA FOR SQLC (combined from migrations)
-- =============================================================================

-- Script types enum
CREATE TYPE script_type AS ENUM (
    'pubkey',
    'pubkey_ecdsa',
    'pubkey_mldsa',
    'script_hash',
    'stealth',
    'non_standard'
);

-- BLOCKS
CREATE TABLE blocks (
    hash              VARCHAR(64) PRIMARY KEY,
    version           SMALLINT NOT NULL,
    daa_score         BIGINT NOT NULL,
    blue_score        BIGINT NOT NULL,
    blue_work         VARCHAR(64) NOT NULL,
    pruning_point     VARCHAR(64),
    timestamp         BIGINT NOT NULL,
    hash_merkle_root       VARCHAR(64) NOT NULL,
    accepted_id_merkle_root VARCHAR(64) NOT NULL,
    utxo_commitment        VARCHAR(64) NOT NULL,
    bits              BIGINT NOT NULL,
    nonce             NUMERIC(20, 0) NOT NULL,
    difficulty        DOUBLE PRECISION,
    selected_parent_hash VARCHAR(64),
    is_chain_block    BOOLEAN NOT NULL DEFAULT FALSE,
    miner_address     VARCHAR(128),
    miner_info        TEXT,
    color             VARCHAR(16),
    created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ... (скопировать остальные таблицы из 001_init_schema.sql)
-- Полный файл будет создан из миграций автоматически
```

**Команда для создания:**
```bash
# Извлечь схему из миграций (убрать +goose директивы)
cat db/migrations/001_init_schema.sql | \
  grep -v "^-- +goose" | \
  grep -v "^-- +goose" > db/sqlc/schema.sql
```

---

### 5. Добавить pre-commit hook

**Файл:** `.pre-commit-config.yaml` (добавить секцию)

```yaml
repos:
  # ... существующие hooks

  - repo: local
    hooks:
      - id: sqlc-generate
        name: sqlc generate
        entry: sqlc generate
        language: system
        files: \.sql$
        pass_filenames: false
```

Или в Makefile:
```makefile
.PHONY: sqlc-generate sqlc-verify sqlc-compile

sqlc-generate:
	cd services/api && sqlc generate

sqlc-verify:
	cd services/api && sqlc diff

sqlc-compile:
	cd services/api && sqlc compile
```

---

### 6. Добавить в .gitignore

```gitignore
# sqlc generated files (опционально, можно коммитить)
# internal/db/sqlc/
```

---

## Проверка

```bash
cd services/api

# Проверить конфигурацию
sqlc compile

# Должно вывести: OK
```

---

## Файлы для создания/изменения

| Файл | Действие |
|------|----------|
| `sqlc.yaml` | Создать |
| `db/sqlc/schema.sql` | Создать из миграций |
| `db/sqlc/queries/` | Создать директорию |
| `internal/db/sqlc/` | Создать директорию |
| `.pre-commit-config.yaml` | Добавить hook |
| `Makefile` | Добавить targets |

---

## Критерии завершения

- [ ] `sqlc version` работает
- [ ] `sqlc compile` проходит без ошибок
- [ ] Структура директорий создана
- [ ] Pre-commit hook настроен
