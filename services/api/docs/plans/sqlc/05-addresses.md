# Итерация 5: Миграция addresses репозитория

## Обзор

**Репозиторий:** `internal/features/addresses/adapters/postgres/repository.go`
**Методов:** 8
**Строк кода:** 315
**Сложность:** Средняя (batch queries, CTE, пагинация)

---

## Текущие методы

| Метод | Описание | Особенности |
|-------|----------|-------------|
| `GetBalance` | Баланс одного адреса | SUM |
| `GetBalances` | Балансы нескольких адресов | ANY(), batch |
| `GetUTXOs` | UTXO адреса | Пагинация |
| `GetTransactions` | Транзакции адреса | Пагинация |
| `GetTransactionCount` | Количество транзакций | COUNT DISTINCT |
| `GetTopAddresses` | Топ адресов по балансу | GROUP BY, ORDER BY |
| `GetAddressNames` | Известные имена адресов | Простой SELECT |
| `GetAddressDistribution` | Распределение по тирам | CTE, CASE |

---

## Шаг 1: Создать db/sqlc/queries/addresses.sql

```sql
-- =============================================================================
-- ADDRESSES QUERIES
-- =============================================================================

-- name: GetAddressBalance :one
-- Баланс одного адреса
SELECT COALESCE(SUM(amount), 0)::bigint AS balance
FROM utxos
WHERE address = $1;

-- name: GetAddressBalances :many
-- Балансы нескольких адресов (batch query)
SELECT address, COALESCE(SUM(amount), 0)::bigint AS balance
FROM utxos
WHERE address = ANY($1::text[])
GROUP BY address;

-- name: CountAddressUTXOs :one
-- Количество UTXO для адреса
SELECT COUNT(*)::int AS count
FROM utxos
WHERE address = $1;

-- name: GetAddressUTXOs :many
-- UTXO адреса с пагинацией
SELECT
    transaction_id,
    output_index,
    amount,
    script_type,
    is_coinbase,
    block_daa_score
FROM utxos
WHERE address = $1
ORDER BY amount DESC
LIMIT $2 OFFSET $3;

-- name: CountAddressTransactions :one
-- Количество записей транзакций для адреса
SELECT COUNT(*)::int AS count
FROM address_tx
WHERE address = $1;

-- name: GetAddressTransactions :many
-- Транзакции адреса с пагинацией
SELECT
    transaction_id,
    block_daa_score,
    block_time,
    is_input,
    amount
FROM address_tx
WHERE address = $1
ORDER BY block_daa_score DESC
LIMIT $2 OFFSET $3;

-- name: GetAddressTransactionCount :one
-- Количество уникальных транзакций для адреса
SELECT COUNT(DISTINCT transaction_id)::int AS count
FROM address_tx
WHERE address = $1;

-- name: GetTopAddresses :many
-- Топ адресов по балансу
SELECT address, SUM(amount)::bigint AS total_amount
FROM utxos
GROUP BY address
ORDER BY total_amount DESC
LIMIT $1;

-- name: GetAddressNames :many
-- Известные имена/метки адресов
SELECT address, name
FROM address_names
ORDER BY name;

-- name: GetAddressDistribution :many
-- Распределение адресов по тирам баланса
-- Тиры: 0 = < 1 KAS, 1 = 1-100 KAS, 2 = 100-10000 KAS, 3 = > 10000 KAS
WITH address_balances AS (
    SELECT address, SUM(amount) AS balance
    FROM utxos
    GROUP BY address
)
SELECT
    CASE
        WHEN balance < $1 THEN 0
        WHEN balance < $2 THEN 1
        WHEN balance < $3 THEN 2
        ELSE 3
    END AS tier,
    COUNT(*)::int AS count,
    COALESCE(SUM(balance), 0)::bigint AS total_amount
FROM address_balances
GROUP BY tier
ORDER BY tier;
```

---

## Шаг 2: Сгенерировать код

```bash
cd services/api
sqlc generate
```

---

## Шаг 3: Перезаписать repository.go

**Файл:** `internal/features/addresses/adapters/postgres/repository.go`

```go
package postgres

import (
	"context"
	"strings"

	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
	"github.com/qaspa-org/qaspa/services/api/internal/features/addresses/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/addresses/domain"
)

// Repository implements AddressRepository using sqlc.
type Repository struct {
	q *sqlcdb.Queries
}

// NewRepository creates a new PostgreSQL address repository.
func NewRepository(q *sqlcdb.Queries) *Repository {
	return &Repository{q: q}
}

var _ app.AddressRepository = (*Repository)(nil)

// GetBalance retrieves balance for an address.
func (r *Repository) GetBalance(ctx context.Context, address string) (*domain.Balance, error) {
	balance, err := r.q.GetAddressBalance(ctx, address)
	if err != nil {
		return nil, err
	}

	return &domain.Balance{
		Address: address,
		Balance: uint64(balance),
	}, nil
}

// GetBalances retrieves balances for multiple addresses.
func (r *Repository) GetBalances(ctx context.Context, addresses []string) ([]*domain.Balance, error) {
	if len(addresses) == 0 {
		return []*domain.Balance{}, nil
	}

	rows, err := r.q.GetAddressBalances(ctx, addresses)
	if err != nil {
		return nil, err
	}

	// Create a map to store balances by address
	balanceMap := make(map[string]uint64, len(rows))
	for _, row := range rows {
		balanceMap[row.Address] = uint64(row.Balance)
	}

	// Return balances in the same order as input, with 0 for missing addresses
	balances := make([]*domain.Balance, len(addresses))
	for i, addr := range addresses {
		balances[i] = &domain.Balance{
			Address: addr,
			Balance: balanceMap[addr], // Will be 0 if not found
		}
	}

	return balances, nil
}

// GetUTXOs retrieves UTXOs for an address.
func (r *Repository) GetUTXOs(ctx context.Context, address string, limit, offset int) ([]domain.UTXO, int, error) {
	// Get total count
	total, err := r.q.CountAddressUTXOs(ctx, address)
	if err != nil {
		return nil, 0, err
	}

	// Get UTXOs
	rows, err := r.q.GetAddressUTXOs(ctx, sqlcdb.GetAddressUTXOsParams{
		Address: address,
		Limit:   int32(limit),
		Offset:  int32(offset),
	})
	if err != nil {
		return nil, 0, err
	}

	utxos := make([]domain.UTXO, len(rows))
	for i, row := range rows {
		utxos[i] = domain.UTXO{
			TransactionID: row.TransactionID,
			Index:         int(row.OutputIndex),
			Amount:        row.Amount,
			ScriptType:    row.ScriptType,
			IsCoinbase:    row.IsCoinbase,
			BlockDAAScore: uint64(row.BlockDaaScore),
		}
	}

	return utxos, int(total), nil
}

// GetTransactions retrieves transactions for an address.
func (r *Repository) GetTransactions(ctx context.Context, address string, limit, offset int) ([]domain.AddressTransaction, int, error) {
	// Get total count
	total, err := r.q.CountAddressTransactions(ctx, address)
	if err != nil {
		return nil, 0, err
	}

	// Get transactions
	rows, err := r.q.GetAddressTransactions(ctx, sqlcdb.GetAddressTransactionsParams{
		Address: address,
		Limit:   int32(limit),
		Offset:  int32(offset),
	})
	if err != nil {
		return nil, 0, err
	}

	txs := make([]domain.AddressTransaction, len(rows))
	for i, row := range rows {
		txs[i] = domain.AddressTransaction{
			TransactionID: row.TransactionID,
			BlockDAAScore: uint64(row.BlockDaaScore),
			BlockTime:     row.BlockTime,
			IsInput:       row.IsInput,
			Amount:        uint64(row.Amount),
		}
	}

	return txs, int(total), nil
}

// GetTransactionCount returns the count of transactions for an address.
func (r *Repository) GetTransactionCount(ctx context.Context, address string) (int, error) {
	count, err := r.q.GetAddressTransactionCount(ctx, address)
	return int(count), err
}

// TopAddress represents an address with its balance for ranking.
type TopAddress struct {
	Address string
	Amount  uint64
}

// GetTopAddresses returns top addresses by balance.
func (r *Repository) GetTopAddresses(ctx context.Context, limit int) ([]TopAddress, error) {
	// Enforce maximum limit
	const maxLimit = 10000
	if limit <= 0 {
		limit = 100
	} else if limit > maxLimit {
		limit = maxLimit
	}

	rows, err := r.q.GetTopAddresses(ctx, int32(limit))
	if err != nil {
		return nil, err
	}

	addresses := make([]TopAddress, len(rows))
	for i, row := range rows {
		addresses[i] = TopAddress{
			Address: row.Address,
			Amount:  uint64(row.TotalAmount),
		}
	}

	return addresses, nil
}

// AddressName represents an address with a label/name.
type AddressName struct {
	Address string
	Name    string
}

// GetAddressNames returns known address names/labels.
func (r *Repository) GetAddressNames(ctx context.Context) ([]AddressName, error) {
	rows, err := r.q.GetAddressNames(ctx)
	if err != nil {
		// Check if error is due to missing table
		errStr := err.Error()
		if strings.Contains(errStr, "42P01") || strings.Contains(errStr, "does not exist") {
			return []AddressName{}, nil
		}
		return nil, err
	}

	names := make([]AddressName, len(rows))
	for i, row := range rows {
		names[i] = AddressName{
			Address: row.Address,
			Name:    row.Name,
		}
	}

	return names, nil
}

// AddressDistributionTier represents a tier in address distribution.
type AddressDistributionTier struct {
	Tier   int
	Count  int
	Amount uint64
}

// GetAddressDistribution returns address distribution by balance tiers.
func (r *Repository) GetAddressDistribution(ctx context.Context) ([]AddressDistributionTier, error) {
	const sompiPerKAS int64 = 100000000

	rows, err := r.q.GetAddressDistribution(ctx, sqlcdb.GetAddressDistributionParams{
		Balance:   sompiPerKAS,           // < 1 KAS
		Balance_2: 100 * sompiPerKAS,     // < 100 KAS
		Balance_3: 10000 * sompiPerKAS,   // < 10000 KAS
	})
	if err != nil {
		return nil, err
	}

	// Initialize all 4 tiers
	tiers := make([]AddressDistributionTier, 4)
	for _, row := range rows {
		tier := int(row.Tier)
		if tier >= 0 && tier < 4 {
			tiers[tier] = AddressDistributionTier{
				Tier:   tier,
				Count:  int(row.Count),
				Amount: uint64(row.TotalAmount),
			}
		}
	}

	return tiers, nil
}
```

---

## Шаг 4: Тестирование

```bash
go test ./internal/features/addresses/...
```

---

## Изменения в файлах

| Файл | Действие |
|------|----------|
| `db/sqlc/queries/addresses.sql` | Создать |
| `internal/db/sqlc/addresses.sql.go` | Генерируется |
| `internal/features/addresses/adapters/postgres/repository.go` | Перезаписать |

---

## Примечания

- `ANY($1::text[])` — для batch запросов с массивом
- CTE (`WITH`) поддерживается sqlc
- `CASE WHEN` работает для вычисления tier

---

## Критерии завершения

- [ ] `sqlc compile` проходит
- [ ] `sqlc generate` создаёт код
- [ ] Тесты проходят
- [ ] API `/addresses/*` работает
