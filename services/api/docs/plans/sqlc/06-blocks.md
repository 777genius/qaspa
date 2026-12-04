# Итерация 6: Миграция blocks репозитория

## Обзор

**Репозиторий:** `internal/features/blocks/adapters/postgres/repository.go`
**Методов:** 6
**Строк кода:** 308
**Сложность:** Средняя (несколько таблиц, N+1 запросы)

---

## Текущий интерфейс (ports.go)

```go
type BlockRepository interface {
    GetByHash(ctx context.Context, hash string) (*domain.Block, error)
    ListRecent(ctx context.Context, limit, offset int) ([]*domain.Block, error)
    ListAfterHash(ctx context.Context, lowHash string, limit int) ([]*domain.Block, error)
    ListFromBlueScore(ctx context.Context, blueScore uint64, limit int) ([]*domain.Block, error)
    GetParentHashes(ctx context.Context, blockHash string) ([]string, error)
    GetTransactionIDs(ctx context.Context, blockHash string) ([]string, error)
}
```

---

## Domain модель

```go
type Block struct {
    Hash                 string
    Version              uint16      // НЕ int!
    DAAScore             uint64
    BlueScore            uint64
    BlueWork             string
    PruningPoint         string
    Timestamp            time.Time
    HashMerkleRoot       string
    AcceptedIDMerkleRoot string
    UTXOCommitment       string
    Bits                 uint64
    Nonce                string      // НЕ uint64!
    Difficulty           float64
    SelectedParentHash   string
    IsChainBlock         bool
    ParentHashes         []string
    ChildrenHashes       []string
    MergeSetBluesHashes  []string
    MergeSetRedsHashes   []string
    TransactionIDs       []string
    MinerAddress         *string     // Указатель!
    MinerInfo            *string     // Указатель!
    Color                *string     // Указатель!
}
```

**Важно:** `MinerAddress`, `MinerInfo`, `Color` — это `*string` (указатели), не `string`!

---

## Текущее поведение репозитория

| Метод | Особенности |
|-------|-------------|
| `GetByHash` | Все поля + внутренние вызовы GetParentHashes, GetTransactionIDs |
| `ListRecent` | Ограниченный набор полей + N+1 за TransactionIDs |
| `ListAfterHash` | Сначала получает DAA score, потом блоки + N+1 |
| `ListFromBlueScore` | Ограниченный набор полей + N+1 |
| `GetParentHashes` | Простой SELECT из block_parents |
| `GetTransactionIDs` | Простой SELECT из transaction_blocks |

**Проблема N+1:** List методы вызывают GetTransactionIDs для каждого блока в цикле.

---

## Шаг 1: Создать db/sqlc/queries/blocks.sql

```sql
-- =============================================================================
-- BLOCKS QUERIES
-- =============================================================================

-- name: GetBlockByHash :one
-- Получить полную информацию о блоке по хешу
SELECT
    hash,
    version,
    daa_score,
    blue_score,
    blue_work,
    pruning_point,
    timestamp,
    hash_merkle_root,
    accepted_id_merkle_root,
    utxo_commitment,
    bits,
    nonce,
    difficulty,
    selected_parent_hash,
    is_chain_block,
    miner_address,
    miner_info,
    color
FROM blocks
WHERE hash = $1;

-- name: ListRecentBlocks :many
-- Список недавних блоков с пагинацией (ограниченный набор полей)
SELECT
    hash,
    version,
    daa_score,
    blue_score,
    blue_work,
    timestamp,
    is_chain_block,
    difficulty,
    miner_address
FROM blocks
ORDER BY daa_score DESC
LIMIT $1 OFFSET $2;

-- name: GetBlockDAAScoreByHash :one
-- Получить DAA score блока по хешу (для ListAfterHash)
SELECT daa_score
FROM blocks
WHERE hash = $1;

-- name: ListBlocksAfterDAAScore :many
-- Блоки после указанного DAA score (ограниченный набор полей)
SELECT
    hash,
    version,
    daa_score,
    blue_score,
    blue_work,
    timestamp,
    is_chain_block,
    difficulty,
    miner_address
FROM blocks
WHERE daa_score > $1
ORDER BY daa_score ASC
LIMIT $2;

-- name: ListBlocksFromBlueScore :many
-- Блоки начиная с указанного blue score (ограниченный набор полей)
SELECT
    hash,
    version,
    daa_score,
    blue_score,
    blue_work,
    timestamp,
    is_chain_block,
    difficulty,
    miner_address
FROM blocks
WHERE blue_score >= $1
ORDER BY blue_score ASC
LIMIT $2;

-- name: GetBlockParentHashes :many
-- Получить хеши родительских блоков
SELECT parent_hash
FROM block_parents
WHERE block_hash = $1
ORDER BY parent_level;

-- name: GetBlockTransactionIDs :many
-- Получить ID транзакций в блоке
SELECT transaction_id
FROM transaction_blocks
WHERE block_hash = $1;

-- name: GetBlockTransactionIDsBatch :many
-- Batch получение ID транзакций для нескольких блоков (устранение N+1)
SELECT block_hash, transaction_id
FROM transaction_blocks
WHERE block_hash = ANY($1::text[]);
```

---

## Шаг 2: Сгенерировать код

```bash
cd services/api
sqlc generate
```

---

## Шаг 3: Перезаписать repository.go

**Файл:** `internal/features/blocks/adapters/postgres/repository.go`

```go
package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/domain"
	"go.uber.org/zap"
)

// Repository implements BlockRepository using sqlc.
type Repository struct {
	q      *sqlcdb.Queries
	logger *zap.Logger
}

// NewRepository creates a new PostgreSQL block repository.
func NewRepository(q *sqlcdb.Queries, logger *zap.Logger) *Repository {
	if logger == nil {
		logger = zap.NewNop()
	}
	return &Repository{q: q, logger: logger}
}

var _ app.BlockRepository = (*Repository)(nil)

// GetByHash retrieves a block by its hash.
func (r *Repository) GetByHash(ctx context.Context, hash string) (*domain.Block, error) {
	row, err := r.q.GetBlockByHash(ctx, hash)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}

	b := r.mapFullRow(row)

	// Get parent hashes (non-critical, log error and continue)
	var parentErr error
	b.ParentHashes, parentErr = r.GetParentHashes(ctx, hash)
	if parentErr != nil {
		r.logger.Warn("failed to get parent hashes", zap.String("hash", hash), zap.Error(parentErr))
	}

	// Get transaction IDs (non-critical, log error and continue)
	var txErr error
	b.TransactionIDs, txErr = r.GetTransactionIDs(ctx, hash)
	if txErr != nil {
		r.logger.Warn("failed to get transaction IDs", zap.String("hash", hash), zap.Error(txErr))
	}

	return b, nil
}

// ListRecent lists recent blocks with pagination.
func (r *Repository) ListRecent(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
	rows, err := r.q.ListRecentBlocks(ctx, sqlcdb.ListRecentBlocksParams{
		Limit:  int32(limit),
		Offset: int32(offset),
	})
	if err != nil {
		return nil, err
	}

	blocks := r.mapListRows(rows)

	// Get transaction IDs for all blocks (batch to avoid N+1)
	r.loadTransactionIDsForBlocks(ctx, blocks)

	return blocks, nil
}

// ListAfterHash lists blocks after a given hash (for lowHash pagination).
func (r *Repository) ListAfterHash(ctx context.Context, lowHash string, limit int) ([]*domain.Block, error) {
	// First get the DAA score of the lowHash block
	lowDAAScore, err := r.q.GetBlockDAAScoreByHash(ctx, lowHash)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}

	rows, err := r.q.ListBlocksAfterDAAScore(ctx, sqlcdb.ListBlocksAfterDAAScoreParams{
		DaaScore: lowDAAScore,
		Limit:    int32(limit),
	})
	if err != nil {
		return nil, err
	}

	blocks := r.mapListRows(rows)

	// Get transaction IDs for all blocks (batch to avoid N+1)
	r.loadTransactionIDsForBlocks(ctx, blocks)

	return blocks, nil
}

// ListFromBlueScore lists blocks starting from a specific blue score.
func (r *Repository) ListFromBlueScore(ctx context.Context, blueScore uint64, limit int) ([]*domain.Block, error) {
	rows, err := r.q.ListBlocksFromBlueScore(ctx, sqlcdb.ListBlocksFromBlueScoreParams{
		BlueScore: int64(blueScore),
		Limit:     int32(limit),
	})
	if err != nil {
		return nil, err
	}

	blocks := r.mapListRows(rows)

	// Get transaction IDs for all blocks (batch to avoid N+1)
	r.loadTransactionIDsForBlocks(ctx, blocks)

	return blocks, nil
}

// GetParentHashes retrieves parent hashes for a block.
func (r *Repository) GetParentHashes(ctx context.Context, blockHash string) ([]string, error) {
	return r.q.GetBlockParentHashes(ctx, blockHash)
}

// GetTransactionIDs retrieves transaction IDs for a block.
func (r *Repository) GetTransactionIDs(ctx context.Context, blockHash string) ([]string, error) {
	return r.q.GetBlockTransactionIDs(ctx, blockHash)
}

// loadTransactionIDsForBlocks loads transaction IDs for multiple blocks in one query.
func (r *Repository) loadTransactionIDsForBlocks(ctx context.Context, blocks []*domain.Block) {
	if len(blocks) == 0 {
		return
	}

	// Collect block hashes
	hashes := make([]string, len(blocks))
	blockMap := make(map[string]*domain.Block, len(blocks))
	for i, b := range blocks {
		hashes[i] = b.Hash
		blockMap[b.Hash] = b
		b.TransactionIDs = []string{} // Initialize
	}

	// Batch fetch transaction IDs
	rows, err := r.q.GetBlockTransactionIDsBatch(ctx, hashes)
	if err != nil {
		r.logger.Debug("failed to batch load transaction IDs", zap.Error(err))
		return
	}

	// Group by block hash
	for _, row := range rows {
		if b, ok := blockMap[row.BlockHash]; ok {
			b.TransactionIDs = append(b.TransactionIDs, row.TransactionID)
		}
	}
}

// mapFullRow converts GetBlockByHash row to domain.Block
func (r *Repository) mapFullRow(row sqlcdb.GetBlockByHashRow) *domain.Block {
	b := &domain.Block{
		Hash:                 row.Hash,
		Version:              uint16(row.Version),
		DAAScore:             uint64(row.DaaScore),
		BlueScore:            uint64(row.BlueScore),
		BlueWork:             row.BlueWork,
		Timestamp:            time.UnixMilli(row.Timestamp),
		HashMerkleRoot:       row.HashMerkleRoot,
		AcceptedIDMerkleRoot: row.AcceptedIdMerkleRoot,
		UTXOCommitment:       row.UtxoCommitment,
		Bits:                 uint64(row.Bits),
		Nonce:                row.Nonce,
		Difficulty:           row.Difficulty,
		IsChainBlock:         row.IsChainBlock,
		MinerAddress:         row.MinerAddress,
		MinerInfo:            row.MinerInfo,
		Color:                row.Color,
	}

	// Handle nullable fields
	if row.PruningPoint != nil {
		b.PruningPoint = *row.PruningPoint
	}
	if row.SelectedParentHash != nil {
		b.SelectedParentHash = *row.SelectedParentHash
	}

	return b
}

// mapListRows converts list query rows to domain.Block slice
// Note: Works for ListRecentBlocks, ListBlocksAfterDAAScore, ListBlocksFromBlueScore
// since they all have identical field sets
func (r *Repository) mapListRows(rows interface{}) []*domain.Block {
	switch typedRows := rows.(type) {
	case []sqlcdb.ListRecentBlocksRow:
		blocks := make([]*domain.Block, len(typedRows))
		for i, row := range typedRows {
			blocks[i] = &domain.Block{
				Hash:         row.Hash,
				Version:      uint16(row.Version),
				DAAScore:     uint64(row.DaaScore),
				BlueScore:    uint64(row.BlueScore),
				BlueWork:     row.BlueWork,
				Timestamp:    time.UnixMilli(row.Timestamp),
				IsChainBlock: row.IsChainBlock,
				Difficulty:   row.Difficulty,
				MinerAddress: row.MinerAddress,
			}
		}
		return blocks

	case []sqlcdb.ListBlocksAfterDAAScoreRow:
		blocks := make([]*domain.Block, len(typedRows))
		for i, row := range typedRows {
			blocks[i] = &domain.Block{
				Hash:         row.Hash,
				Version:      uint16(row.Version),
				DAAScore:     uint64(row.DaaScore),
				BlueScore:    uint64(row.BlueScore),
				BlueWork:     row.BlueWork,
				Timestamp:    time.UnixMilli(row.Timestamp),
				IsChainBlock: row.IsChainBlock,
				Difficulty:   row.Difficulty,
				MinerAddress: row.MinerAddress,
			}
		}
		return blocks

	case []sqlcdb.ListBlocksFromBlueScoreRow:
		blocks := make([]*domain.Block, len(typedRows))
		for i, row := range typedRows {
			blocks[i] = &domain.Block{
				Hash:         row.Hash,
				Version:      uint16(row.Version),
				DAAScore:     uint64(row.DaaScore),
				BlueScore:    uint64(row.BlueScore),
				BlueWork:     row.BlueWork,
				Timestamp:    time.UnixMilli(row.Timestamp),
				IsChainBlock: row.IsChainBlock,
				Difficulty:   row.Difficulty,
				MinerAddress: row.MinerAddress,
			}
		}
		return blocks

	default:
		return nil
	}
}
```

---

## Шаг 4: Тестирование

```bash
go test ./internal/features/blocks/...
```

---

## Изменения в файлах

| Файл | Действие |
|------|----------|
| `db/sqlc/queries/blocks.sql` | Создать |
| `internal/db/sqlc/blocks.sql.go` | Генерируется |
| `internal/features/blocks/adapters/postgres/repository.go` | Перезаписать |

---

## Улучшения по сравнению с оригиналом

1. **Устранение N+1**: Добавлен `GetBlockTransactionIDsBatch` для batch-загрузки
2. **Type safety**: sqlc генерирует правильные типы
3. **Nullable поля**: Корректная обработка `*string` указателей

---

## Критерии завершения

- [ ] `sqlc compile` проходит
- [ ] `sqlc generate` создаёт код
- [ ] Тесты проходят
- [ ] API `/blocks/*` работает
