# Итерация 1: Миграция search репозитория

## Обзор

**Репозиторий:** `internal/features/search/adapters/postgres/repository.go`
**Методов:** 3
**Строк кода:** 48
**Сложность:** Простой (EXISTS запросы)

---

## Текущие методы

| Метод | Описание | SQL |
|-------|----------|-----|
| `ExistsByHash` | Проверить существование блока | `SELECT EXISTS(...)` |
| `ExistsByID` | Проверить существование транзакции | `SELECT EXISTS(...)` |
| `HasActivity` | Проверить активность адреса | `EXISTS OR EXISTS` |

---

## Шаг 1: Создать db/sqlc/queries/search.sql

```sql
-- name: ExistsByBlockHash :one
-- Проверяет существование блока по хешу
SELECT EXISTS(SELECT 1 FROM blocks WHERE hash = $1) AS exists;

-- name: ExistsByTransactionID :one
-- Проверяет существование транзакции по ID
SELECT EXISTS(SELECT 1 FROM transactions WHERE transaction_id = $1) AS exists;

-- name: HasAddressUTXO :one
-- Проверяет наличие UTXO у адреса
SELECT EXISTS(SELECT 1 FROM utxos WHERE address = $1 LIMIT 1) AS exists;

-- name: HasAddressTransaction :one
-- Проверяет наличие транзакций у адреса
SELECT EXISTS(SELECT 1 FROM address_tx WHERE address = $1 LIMIT 1) AS exists;
```

**Примечание:** `HasActivity` разбит на 2 запроса для лучшей читаемости.

---

## Шаг 2: Сгенерировать код

```bash
cd services/api
sqlc generate
```

Будет создан `internal/db/sqlc/search.sql.go`:
```go
func (q *Queries) ExistsByBlockHash(ctx context.Context, hash string) (bool, error)
func (q *Queries) ExistsByTransactionID(ctx context.Context, transactionID string) (bool, error)
func (q *Queries) HasAddressUTXO(ctx context.Context, address string) (bool, error)
func (q *Queries) HasAddressTransaction(ctx context.Context, address string) (bool, error)
```

---

## Шаг 3: Перезаписать repository.go

**Файл:** `internal/features/search/adapters/postgres/repository.go`

```go
package postgres

import (
	"context"

	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
	"github.com/qaspa-org/qaspa/services/api/internal/features/search/app"
)

// Repository implements search interfaces using sqlc.
type Repository struct {
	q *sqlcdb.Queries
}

// NewRepository creates a new search repository.
func NewRepository(q *sqlcdb.Queries) *Repository {
	return &Repository{q: q}
}

var _ app.BlockSearcher = (*Repository)(nil)
var _ app.TransactionSearcher = (*Repository)(nil)
var _ app.AddressSearcher = (*Repository)(nil)

// ExistsByHash checks if a block exists by hash.
func (r *Repository) ExistsByHash(ctx context.Context, hash string) (bool, error) {
	return r.q.ExistsByBlockHash(ctx, hash)
}

// ExistsByID checks if a transaction exists by ID.
func (r *Repository) ExistsByID(ctx context.Context, txID string) (bool, error) {
	return r.q.ExistsByTransactionID(ctx, txID)
}

// HasActivity checks if an address has any UTXO or transaction history.
func (r *Repository) HasActivity(ctx context.Context, address string) (bool, error) {
	// Check UTXO first (usually faster)
	hasUTXO, err := r.q.HasAddressUTXO(ctx, address)
	if err != nil {
		return false, err
	}
	if hasUTXO {
		return true, nil
	}

	// Check transaction history
	return r.q.HasAddressTransaction(ctx, address)
}
```

---

## Шаг 4: Обновить инициализацию (если нужно)

**Файл:** `cmd/api/main.go` (или где регистрируются репозитории)

```go
// Было:
// searchRepo := searchPostgres.NewRepository(pool)

// Стало:
queries := sqlcdb.New(pool)
searchRepo := searchPostgres.NewRepository(queries)
```

**Примечание:** Если queries ещё не инициализированы глобально, добавить временно. В финальной итерации будет централизованно.

---

## Шаг 5: Тестирование

```bash
# Запустить существующие тесты
go test ./internal/features/search/...

# Или интеграционные тесты
go test -v ./internal/features/search/adapters/postgres/...
```

---

## Изменения в файлах

| Файл | Действие |
|------|----------|
| `db/sqlc/queries/search.sql` | Создать |
| `internal/db/sqlc/search.sql.go` | Генерируется |
| `internal/features/search/adapters/postgres/repository.go` | Перезаписать |

---

## Критерии завершения

- [ ] `sqlc compile` проходит
- [ ] `sqlc generate` создаёт код
- [ ] Тесты проходят
- [ ] API работает (ручная проверка)

---

## Откат (если что-то пошло не так)

```bash
git checkout internal/features/search/adapters/postgres/repository.go
git checkout db/sqlc/queries/search.sql
```
