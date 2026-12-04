# Итерация 3: Миграция info репозитория

## Обзор

**Репозиторий:** `internal/features/info/adapters/postgres/repository.go`
**Методов:** 3
**Строк кода:** 107
**Сложность:** Простой (агрегации, single-row)

---

## Текущий интерфейс (ports.go)

```go
type InfoRepository interface {
    GetBlockDAGInfo(ctx context.Context) (*domain.BlockDAGInfo, error)
    GetCoinSupply(ctx context.Context) (*domain.CoinSupply, error)
    GetNetworkInfo(ctx context.Context) (*domain.NetworkInfo, error)
}
```

---

## Domain модели

```go
type BlockDAGInfo struct {
    NetworkName          string    // hardcoded "qaspa-mainnet"
    BlockCount           uint64    // COUNT(*) FROM blocks
    HeaderCount          uint64    // не используется
    TipHashes            []string  // [hash] от последнего chain block
    Difficulty           float64   // от последнего chain block
    PastMedianTime       int64     // не используется
    VirtualParentHashes  []string  // не используется
    PruningPointHash     string    // от последнего блока с pruning_point
    VirtualDAAScore      uint64    // от последнего chain block
}

type CoinSupply struct {
    MaxSompi         uint64  // hardcoded 28_700_000_000_00000000
    CirculatingSompi uint64  // SUM(amount) FROM utxos
}

type NetworkInfo struct {
    NetworkName     string  // hardcoded "qaspa-mainnet"
    ServerVersion   string  // hardcoded "1.0.0"
    IsUtxoIndexed   bool    // hardcoded true
    IsSynced        bool    // hardcoded true
    VirtualDAAScore uint64  // MAX(daa_score) FROM blocks
}
```

**Важно:** Большинство значений хардкодятся в репозитории, из БД читается минимум данных!

---

## Шаг 1: Создать db/sqlc/queries/info.sql

```sql
-- name: GetBlockCount :one
-- Общее количество блоков
SELECT COUNT(*)::bigint AS count FROM blocks;

-- name: GetLatestChainBlock :one
-- Последний блок в цепи (для BlockDAGInfo)
SELECT
    hash,
    daa_score,
    difficulty
FROM blocks
WHERE is_chain_block = TRUE
ORDER BY daa_score DESC
LIMIT 1;

-- name: GetLatestPruningPoint :one
-- Точка pruning из последнего блока
SELECT pruning_point
FROM blocks
WHERE pruning_point IS NOT NULL
ORDER BY daa_score DESC
LIMIT 1;

-- name: GetCirculatingSompi :one
-- Циркулирующий supply (сумма всех UTXO)
SELECT COALESCE(SUM(amount), 0)::bigint AS circulating_sompi
FROM utxos;

-- name: GetMaxDAAScore :one
-- Максимальный DAA score (для NetworkInfo)
SELECT COALESCE(MAX(daa_score), 0)::bigint AS max_daa_score FROM blocks;
```

---

## Шаг 2: Сгенерировать код

```bash
cd services/api
sqlc generate
```

---

## Шаг 3: Перезаписать repository.go

**Файл:** `internal/features/info/adapters/postgres/repository.go`

```go
package postgres

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
	"github.com/qaspa-org/qaspa/services/api/internal/features/info/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/info/domain"
)

// Repository implements InfoRepository using sqlc.
type Repository struct {
	q *sqlcdb.Queries
}

// NewRepository creates a new info repository.
func NewRepository(q *sqlcdb.Queries) *Repository {
	return &Repository{q: q}
}

var _ app.InfoRepository = (*Repository)(nil)

// GetBlockDAGInfo retrieves block DAG information.
func (r *Repository) GetBlockDAGInfo(ctx context.Context) (*domain.BlockDAGInfo, error) {
	info := &domain.BlockDAGInfo{
		NetworkName: "qaspa-mainnet",
		TipHashes:   []string{}, // Initialize to empty slice
	}

	// Get block count
	count, err := r.q.GetBlockCount(ctx)
	if err != nil {
		return nil, err
	}
	info.BlockCount = uint64(count)

	// Get tip hash and DAA score from latest chain block
	chainBlock, err := r.q.GetLatestChainBlock(ctx)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	if err == nil {
		info.TipHashes = []string{chainBlock.Hash}
		info.VirtualDAAScore = uint64(chainBlock.DaaScore)
		info.Difficulty = chainBlock.Difficulty
	}

	// Get pruning point
	pruningPoint, err := r.q.GetLatestPruningPoint(ctx)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	if err == nil && pruningPoint.Valid {
		info.PruningPointHash = pruningPoint.String
	}

	return info, nil
}

// GetCoinSupply retrieves coin supply information.
func (r *Repository) GetCoinSupply(ctx context.Context) (*domain.CoinSupply, error) {
	supply := &domain.CoinSupply{
		MaxSompi: 28_700_000_000_00000000, // 28.7 billion coins
	}

	circulating, err := r.q.GetCirculatingSompi(ctx)
	if err != nil {
		return nil, err
	}
	supply.CirculatingSompi = uint64(circulating)

	return supply, nil
}

// GetNetworkInfo retrieves network information.
func (r *Repository) GetNetworkInfo(ctx context.Context) (*domain.NetworkInfo, error) {
	info := &domain.NetworkInfo{
		NetworkName:   "qaspa-mainnet",
		ServerVersion: "1.0.0",
		IsUtxoIndexed: true,
		IsSynced:      true,
	}

	// Get latest DAA score
	maxDAAScore, err := r.q.GetMaxDAAScore(ctx)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	info.VirtualDAAScore = uint64(maxDAAScore)

	return info, nil
}
```

---

## Изменения в файлах

| Файл | Действие |
|------|----------|
| `db/sqlc/queries/info.sql` | Создать |
| `internal/db/sqlc/info.sql.go` | Генерируется |
| `internal/features/info/adapters/postgres/repository.go` | Перезаписать |

---

## Критерии завершения

- [ ] `sqlc compile` проходит
- [ ] `sqlc generate` создаёт код
- [ ] Тесты проходят
- [ ] API `/info/*` работает
