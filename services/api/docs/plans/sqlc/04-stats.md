# Итерация 4: Миграция stats репозитория

## Обзор

**Репозиторий:** `internal/features/stats/adapters/postgres/repository.go`
**Методов:** 4
**Строк кода:** 179
**Сложность:** Средняя (агрегации, GROUP BY, DATE функции)

---

## Текущие методы

| Метод | Описание | Особенности |
|-------|----------|-------------|
| `GetNetworkStats` | Статистика за период | COUNT, SUM, JOIN |
| `GetTPSHistory` | История TPS по дням | GROUP BY DATE, деление |
| `GetVolumeHistory` | История объёма по дням | GROUP BY DATE, SUM |
| `GetActiveAddressesHistory` | История активных адресов | GROUP BY DATE, COUNT DISTINCT |

---

## Шаг 1: Создать db/sqlc/queries/stats.sql

```sql
-- =============================================================================
-- STATS QUERIES
-- =============================================================================

-- Константа для исключения coinbase
-- coinbaseSubnetworkID = "0000000000000000000000000000000000000001"

-- name: GetTransactionCountInRange :one
-- Количество транзакций за период (исключая coinbase)
SELECT COUNT(*)::bigint AS count
FROM transactions
WHERE is_accepted = true
  AND block_time >= $1
  AND block_time <= $2
  AND subnetwork_id != $3;

-- name: GetVolumeInRange :one
-- Общий объём транзакций за период
SELECT COALESCE(SUM(o.amount), 0)::bigint AS volume
FROM tx_outputs o
INNER JOIN transactions t ON t.transaction_id = o.transaction_id
WHERE t.is_accepted = true
  AND t.block_time >= $1
  AND t.block_time <= $2
  AND t.subnetwork_id != $3;

-- name: GetActiveAddressesInRange :one
-- Количество уникальных адресов за период
SELECT COUNT(DISTINCT at.address)::bigint AS count
FROM address_tx at
INNER JOIN transactions t ON t.transaction_id = at.transaction_id
WHERE at.block_time >= $1
  AND at.block_time <= $2
  AND t.subnetwork_id != $3;

-- name: GetBlockCountInRange :one
-- Количество блоков за период
SELECT COUNT(*)::bigint AS count
FROM blocks
WHERE timestamp >= $1
  AND timestamp <= $2;

-- name: GetTPSHistory :many
-- История TPS по дням
SELECT
    DATE(TO_TIMESTAMP(block_time / 1000)) AS day,
    COUNT(*)::float8 / 86400 AS tps
FROM transactions
WHERE is_accepted = true
  AND block_time >= $1
  AND block_time <= $2
  AND subnetwork_id != $3
GROUP BY DATE(TO_TIMESTAMP(block_time / 1000))
ORDER BY day;

-- name: GetVolumeHistory :many
-- История объёма по дням
SELECT
    DATE(TO_TIMESTAMP(t.block_time / 1000)) AS day,
    COALESCE(SUM(o.amount), 0)::float8 AS volume
FROM tx_outputs o
INNER JOIN transactions t ON t.transaction_id = o.transaction_id
WHERE t.is_accepted = true
  AND t.block_time >= $1
  AND t.block_time <= $2
  AND t.subnetwork_id != $3
GROUP BY DATE(TO_TIMESTAMP(t.block_time / 1000))
ORDER BY day;

-- name: GetActiveAddressesHistory :many
-- История активных адресов по дням
SELECT
    DATE(TO_TIMESTAMP(at.block_time / 1000)) AS day,
    COUNT(DISTINCT at.address)::float8 AS active_count
FROM address_tx at
INNER JOIN transactions t ON t.transaction_id = at.transaction_id
WHERE at.block_time >= $1
  AND at.block_time <= $2
  AND t.subnetwork_id != $3
GROUP BY DATE(TO_TIMESTAMP(at.block_time / 1000))
ORDER BY day;
```

---

## Шаг 2: Сгенерировать код

```bash
cd services/api
sqlc generate
```

---

## Шаг 3: Перезаписать repository.go

**Файл:** `internal/features/stats/adapters/postgres/repository.go`

```go
package postgres

import (
	"context"
	"time"

	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
	"github.com/qaspa-org/qaspa/services/api/internal/features/stats/domain"
)

// coinbaseSubnetworkID is excluded from regular transaction counts.
const coinbaseSubnetworkID = "0000000000000000000000000000000000000001"

// Repository provides stats data access using sqlc.
type Repository struct {
	q *sqlcdb.Queries
}

// NewRepository creates a new stats Repository.
func NewRepository(q *sqlcdb.Queries) *Repository {
	return &Repository{q: q}
}

// GetNetworkStats returns aggregated network statistics for a date range.
func (r *Repository) GetNetworkStats(ctx context.Context, from, to time.Time) (*domain.NetworkStats, error) {
	fromMs := from.UnixMilli()
	toMs := to.UnixMilli()

	stats := &domain.NetworkStats{From: from, To: to}

	// Transaction count
	txCount, err := r.q.GetTransactionCountInRange(ctx, sqlcdb.GetTransactionCountInRangeParams{
		BlockTime:    fromMs,
		BlockTime_2:  toMs,
		SubnetworkID: coinbaseSubnetworkID,
	})
	if err != nil {
		return nil, err
	}
	stats.TotalTxCount = txCount

	// TPS
	durationSec := to.Sub(from).Seconds()
	if durationSec > 0 {
		stats.TPS = float64(stats.TotalTxCount) / durationSec
	}

	// Volume
	volume, err := r.q.GetVolumeInRange(ctx, sqlcdb.GetVolumeInRangeParams{
		BlockTime:    fromMs,
		BlockTime_2:  toMs,
		SubnetworkID: coinbaseSubnetworkID,
	})
	if err != nil {
		return nil, err
	}
	stats.TotalVolume = uint64(volume)

	// Active addresses
	activeAddr, err := r.q.GetActiveAddressesInRange(ctx, sqlcdb.GetActiveAddressesInRangeParams{
		BlockTime:    fromMs,
		BlockTime_2:  toMs,
		SubnetworkID: coinbaseSubnetworkID,
	})
	if err != nil {
		return nil, err
	}
	stats.ActiveAddresses = activeAddr

	// Block count
	blockCount, err := r.q.GetBlockCountInRange(ctx, sqlcdb.GetBlockCountInRangeParams{
		Timestamp:   fromMs,
		Timestamp_2: toMs,
	})
	if err != nil {
		return nil, err
	}
	stats.TotalBlockCount = blockCount

	return stats, nil
}

// GetTPSHistory returns daily TPS history.
func (r *Repository) GetTPSHistory(ctx context.Context, from, to time.Time) ([]domain.MetricPoint, error) {
	rows, err := r.q.GetTPSHistory(ctx, sqlcdb.GetTPSHistoryParams{
		BlockTime:    from.UnixMilli(),
		BlockTime_2:  to.UnixMilli(),
		SubnetworkID: coinbaseSubnetworkID,
	})
	if err != nil {
		return nil, err
	}

	points := make([]domain.MetricPoint, len(rows))
	for i, row := range rows {
		points[i] = domain.MetricPoint{
			Date:  row.Day.Time.Format("2006-01-02"),
			Value: row.Tps,
		}
	}

	if points == nil {
		points = []domain.MetricPoint{}
	}
	return points, nil
}

// GetVolumeHistory returns daily volume history.
func (r *Repository) GetVolumeHistory(ctx context.Context, from, to time.Time) ([]domain.MetricPoint, error) {
	rows, err := r.q.GetVolumeHistory(ctx, sqlcdb.GetVolumeHistoryParams{
		BlockTime:    from.UnixMilli(),
		BlockTime_2:  to.UnixMilli(),
		SubnetworkID: coinbaseSubnetworkID,
	})
	if err != nil {
		return nil, err
	}

	points := make([]domain.MetricPoint, len(rows))
	for i, row := range rows {
		points[i] = domain.MetricPoint{
			Date:  row.Day.Time.Format("2006-01-02"),
			Value: row.Volume,
		}
	}

	if points == nil {
		points = []domain.MetricPoint{}
	}
	return points, nil
}

// GetActiveAddressesHistory returns daily active addresses history.
func (r *Repository) GetActiveAddressesHistory(ctx context.Context, from, to time.Time) ([]domain.MetricPoint, error) {
	rows, err := r.q.GetActiveAddressesHistory(ctx, sqlcdb.GetActiveAddressesHistoryParams{
		BlockTime:    from.UnixMilli(),
		BlockTime_2:  to.UnixMilli(),
		SubnetworkID: coinbaseSubnetworkID,
	})
	if err != nil {
		return nil, err
	}

	points := make([]domain.MetricPoint, len(rows))
	for i, row := range rows {
		points[i] = domain.MetricPoint{
			Date:  row.Day.Time.Format("2006-01-02"),
			Value: row.ActiveCount,
		}
	}

	if points == nil {
		points = []domain.MetricPoint{}
	}
	return points, nil
}
```

---

## Шаг 4: Тестирование

```bash
go test ./internal/features/stats/...
```

---

## Изменения в файлах

| Файл | Действие |
|------|----------|
| `db/sqlc/queries/stats.sql` | Создать |
| `internal/db/sqlc/stats.sql.go` | Генерируется |
| `internal/features/stats/adapters/postgres/repository.go` | Перезаписать |

---

## Примечания

- `DATE(TO_TIMESTAMP(...))` — PostgreSQL-специфичный синтаксис, sqlc его поддерживает
- Параметры `$1`, `$2`, `$3` генерируются в struct `*Params`
- `::float8` нужен для правильного типа в Go

---

## Критерии завершения

- [ ] `sqlc compile` проходит
- [ ] `sqlc generate` создаёт код
- [ ] Тесты проходят
- [ ] API `/stats` работает
