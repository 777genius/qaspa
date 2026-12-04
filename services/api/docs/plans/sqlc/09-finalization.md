# Итерация 9: Финализация

## Обзор

Финальный этап миграции: интеграция всех репозиториев, централизованная инициализация, CI/CD, cleanup.

---

## Шаг 1: Централизованная инициализация sqlc.Queries

**Файл:** `cmd/api/main.go`

### До (текущее состояние):
```go
func registerRoutes(server *chi.Mux, database *db.PostgresDB, ...) {
    pool := database.Pool

    // Каждый репозиторий создаётся с pool
    blocksRepository := blocksRepo.NewRepository(pool, logger)
    txRepository := txRepo.NewRepository(pool, logger)
    // ...
}
```

### После:
```go
import (
    sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"

    // Импорты репозиториев остаются те же
    blocksRepo "github.com/qaspa-org/qaspa/services/api/internal/features/blocks/adapters/postgres"
    txRepo "github.com/qaspa-org/qaspa/services/api/internal/features/transactions/adapters/postgres"
    // ...
)

func registerRoutes(server *chi.Mux, database *db.PostgresDB, ...) {
    pool := database.Pool

    // Создаём единый Queries объект
    queries := sqlcdb.New(pool)

    // Все репозитории используют queries
    blocksRepository := blocksRepo.NewRepository(queries, logger.Named("blocks"))
    txRepository := txRepo.NewRepository(queries, logger.Named("tx"))
    addrRepository := addrRepo.NewRepository(queries)
    stealthRepository := stealthRepo.NewRepository(queries)
    infoRepository := infoRepo.NewRepository(queries)
    mldsaRepository := mldsaRepo.NewRepository(queries)
    statsRepository := statsRepo.NewRepository(queries)
    searchRepository := searchRepo.NewRepository(queries)

    // Остальная регистрация без изменений
    // ...
}
```

---

## Шаг 2: Обновить сигнатуры NewRepository

Проверить, что все репозитории принимают `*sqlcdb.Queries`:

| Репозиторий | Новая сигнатура |
|-------------|-----------------|
| search | `NewRepository(q *sqlcdb.Queries)` |
| mldsa | `NewRepository(q *sqlcdb.Queries)` |
| info | `NewRepository(q *sqlcdb.Queries)` |
| stats | `NewRepository(q *sqlcdb.Queries)` |
| addresses | `NewRepository(q *sqlcdb.Queries)` |
| blocks | `NewRepository(q *sqlcdb.Queries, logger *zap.Logger)` |
| stealth | `NewRepository(q *sqlcdb.Queries)` |
| transactions | `NewRepository(q *sqlcdb.Queries, logger *zap.Logger)` |

---

## Шаг 3: Обновить тестовую инфраструктуру

**Файл:** `internal/testutil/postgres.go`

```go
import sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"

// TestDB wraps a test database connection
type TestDB struct {
    Pool    *pgxpool.Pool
    Queries *sqlcdb.Queries  // Добавить
}

// NewTestDB creates a test database with sqlc Queries
func NewTestDB(t *testing.T) *TestDB {
    // ... существующий код для создания pool

    return &TestDB{
        Pool:    pool,
        Queries: sqlcdb.New(pool),  // Добавить
    }
}
```

Обновить тесты репозиториев:
```go
func TestRepository_GetByID(t *testing.T) {
    db := testutil.NewTestDB(t)
    defer db.Close(t)

    // Используем db.Queries вместо db.Pool
    repo := postgres.NewRepository(db.Queries, zap.NewNop())

    // ... тесты
}
```

---

## Шаг 4: Добавить sqlc в CI/CD

### GitHub Actions (.github/workflows/ci.yml):

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up Go
        uses: actions/setup-go@v5
        with:
          go-version: '1.24'

      - name: Install sqlc
        run: go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest

      - name: Verify sqlc
        run: |
          cd services/api
          sqlc diff
        # Fails if generated code differs from committed

      - name: Build
        run: go build ./...

      - name: Test
        run: go test ./...
```

### Makefile:

```makefile
.PHONY: sqlc-generate sqlc-verify sqlc-diff

# Генерация кода
sqlc-generate:
	@echo "Generating sqlc code..."
	cd services/api && sqlc generate

# Проверка синтаксиса SQL
sqlc-compile:
	@echo "Compiling sqlc..."
	cd services/api && sqlc compile

# Проверка что сгенерированный код актуален
sqlc-diff:
	@echo "Checking sqlc diff..."
	cd services/api && sqlc diff

# Полная проверка перед коммитом
pre-commit: sqlc-compile sqlc-diff
	@echo "Pre-commit checks passed"
```

---

## Шаг 5: Pre-commit hook

**Файл:** `.pre-commit-config.yaml`

```yaml
repos:
  - repo: local
    hooks:
      - id: sqlc-compile
        name: sqlc compile
        entry: bash -c 'cd services/api && sqlc compile'
        language: system
        files: \.sql$
        pass_filenames: false

      - id: sqlc-diff
        name: sqlc diff
        entry: bash -c 'cd services/api && sqlc diff'
        language: system
        files: \.sql$
        pass_filenames: false
```

Или через git hooks напрямую:

**Файл:** `.git/hooks/pre-commit`

```bash
#!/bin/bash

echo "Running sqlc checks..."

cd services/api

# Check syntax
if ! sqlc compile; then
    echo "sqlc compile failed"
    exit 1
fi

# Check generated code is up to date
if ! sqlc diff; then
    echo "sqlc diff failed - run 'sqlc generate' and commit changes"
    exit 1
fi

echo "sqlc checks passed"
```

---

## Шаг 6: Полный тест

```bash
# 1. Генерация
cd services/api
sqlc generate

# 2. Компиляция
go build ./...

# 3. Тесты
go test ./...

# 4. Интеграционные тесты (если есть)
go test -tags=integration ./...

# 5. Ручная проверка API
curl http://localhost:8080/api/blocks | jq
curl http://localhost:8080/api/transactions/count | jq
curl http://localhost:8080/api/addresses/balance/qaspa1... | jq
```

---

## Шаг 7: Cleanup (опционально)

После успешного тестирования можно удалить старый код:

```bash
# Если были созданы adapters/sqlc/ вместо перезаписи postgres/
# rm -rf internal/features/*/adapters/postgres/

# Если коммитим сгенерированный код
git add internal/db/sqlc/
```

---

## Шаг 8: Документация

Обновить README.md:

```markdown
## Development

### Database

This project uses [sqlc](https://sqlc.dev/) for type-safe SQL queries.

#### Regenerate SQL code

```bash
make sqlc-generate
```

#### Verify SQL code is up to date

```bash
make sqlc-diff
```

#### Add new query

1. Add SQL query to `db/sqlc/queries/<feature>.sql`
2. Run `make sqlc-generate`
3. Use generated functions in repository
```

---

## Чек-лист финализации

- [ ] Все 8 репозиториев мигрированы
- [ ] `sqlc.yaml` настроен
- [ ] `schema.sql` создан из миграций
- [ ] Все query файлы в `db/sqlc/queries/`
- [ ] `main.go` использует `sqlcdb.New(pool)`
- [ ] Тестовая инфраструктура обновлена
- [ ] CI/CD проверяет `sqlc diff`
- [ ] Pre-commit hook настроен
- [ ] Все тесты проходят
- [ ] API работает корректно
- [ ] README обновлён

---

## Возможные проблемы и решения

| Проблема | Решение |
|----------|---------|
| `sqlc diff` показывает различия | Запустить `sqlc generate` и закоммитить |
| Ошибки типов в сгенерированном коде | Добавить overrides в `sqlc.yaml` |
| Nullable поля неправильно обрабатываются | Использовать `sql.NullString`, `sql.NullInt64` и т.д. |
| Тесты падают | Проверить что используется `db.Queries` |
| CI падает | Убедиться что sqlc установлен в CI |

---

## Результат

После завершения:
- ✅ 52 SQL запроса типизированы
- ✅ Ошибки SQL выявляются на этапе генерации
- ✅ Никакого ручного `Scan()` boilerplate
- ✅ IDE автокомплит для параметров и результатов
- ✅ CI гарантирует актуальность кода
