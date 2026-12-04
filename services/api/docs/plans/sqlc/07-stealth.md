# Итерация 7: Миграция stealth репозитория

## Обзор

**Репозиторий:** `internal/features/stealth/adapters/postgres/repository.go`
**Методов:** 4
**Строк кода:** 267
**Сложность:** Средняя-высокая (base64 cursor, динамический WHERE)

---

## Текущий интерфейс (ports.go)

```go
// ErrInvalidCursor indicates a malformed pagination cursor.
var ErrInvalidCursor = errors.New("invalid cursor format")

type StealthRepository interface {
    GetBlockViewTags(ctx context.Context, blockHash string) (*domain.ViewTagsResult, error)
    ScanByViewTag(ctx context.Context, viewTag uint8, fromDAAScore uint64, limit int) (*ScanResult, error)
    ListOutputs(ctx context.Context, limit int, cursor string, unspentOnly bool, anchorHint string) (*ListResult, error)
    GetStats(ctx context.Context) (*StatsResult, error)
}

type ScanResult struct {
    Outputs      []domain.StealthOutput
    LastDAAScore uint64
    HasMore      bool  // ScanResult ИМЕЕТ HasMore
}

type ListResult struct {
    Outputs    []domain.StealthOutput
    NextCursor string
    // НЕТ HasMore поля!
}

type StatsResult struct {
    TotalOutputs       int64
    TotalUnspent       int64
    TotalAmountSompi   uint64   // НЕ TotalAmount!
    UnspentAmountSompi uint64   // НЕ UnspentAmount!
}
```

---

## Domain модели

```go
type StealthOutput struct {
    TransactionID     string
    OutputIndex       int
    ViewTag           uint8
    EphemeralPubkey   string
    DestinationPubkey string
    Amount            uint64
    BlockHash         string
    BlockDAAScore     uint64
    BlockTime         int64
    AnchorHint        *string   // УКАЗАТЕЛЬ!
    IsCoinbase        bool
    IsSpent           bool
}

type ViewTagOutput struct {
    TransactionID     string
    OutputIndex       int
    ViewTag           uint8
    EphemeralPubkey   string
    DestinationPubkey string
    Amount            uint64
    BlockDAAScore     uint64
    IsCoinbase        bool
    AnchorHint        string    // НЕ указатель
    IsSpent           bool
}

type ViewTagsResult struct {
    Outputs       []ViewTagOutput
    BlockDAAScore uint64
}
```

**Важно:**
- `StealthOutput.AnchorHint` — это `*string`
- `ViewTagOutput.AnchorHint` — это `string`

---

## Особенности текущей реализации

### Cursor формат
```go
// Cursor: base64("daa_score:tx_id")
cursorData := fmt.Sprintf("%d:%s", lastOutput.BlockDAAScore, lastOutput.TransactionID)
nextCursor = base64.StdEncoding.EncodeToString([]byte(cursorData))
```

### Динамический WHERE в ListOutputs
Текущий код динамически строит WHERE clause:
```go
if unspentOnly {
    conditions = append(conditions, "is_spent = FALSE")
}
if anchorHint != "" {
    conditions = append(conditions, fmt.Sprintf("anchor_hint = $%d", argIdx))
}
if cursor != "" {
    conditions = append(conditions, fmt.Sprintf("(block_daa_score < $%d OR ...)", argIdx))
}
```

---

## Шаг 1: Создать db/sqlc/queries/stealth.sql

```sql
-- =============================================================================
-- STEALTH QUERIES
-- =============================================================================

-- name: GetBlockDAAScoreForStealth :one
-- Получить DAA score блока для stealth операций
SELECT daa_score
FROM blocks
WHERE hash = $1;

-- name: GetBlockViewTags :many
-- View tags для конкретного блока
SELECT
    transaction_id,
    output_index,
    view_tag,
    ephemeral_pubkey,
    destination_pubkey,
    amount,
    block_daa_score,
    is_coinbase,
    anchor_hint,
    is_spent
FROM stealth_outputs
WHERE block_hash = $1
ORDER BY transaction_id, output_index;

-- name: ScanByViewTag :many
-- Сканирование stealth outputs по view tag
-- Возвращает limit+1 для определения hasMore
SELECT
    transaction_id,
    output_index,
    view_tag,
    ephemeral_pubkey,
    destination_pubkey,
    amount,
    block_hash,
    block_daa_score,
    block_time,
    anchor_hint,
    is_coinbase,
    is_spent
FROM stealth_outputs
WHERE view_tag = $1
  AND block_daa_score >= $2
ORDER BY block_daa_score ASC
LIMIT $3;

-- =============================================================================
-- ListOutputs variants (для cursor pagination с динамическими фильтрами)
-- =============================================================================

-- name: ListStealthOutputsAll :many
-- Все stealth outputs (без фильтров)
SELECT
    transaction_id,
    output_index,
    view_tag,
    ephemeral_pubkey,
    destination_pubkey,
    amount,
    block_hash,
    block_daa_score,
    block_time,
    anchor_hint,
    is_coinbase,
    is_spent
FROM stealth_outputs
ORDER BY block_daa_score DESC, transaction_id
LIMIT $1;

-- name: ListStealthOutputsAllWithCursor :many
-- Все stealth outputs с cursor
SELECT
    transaction_id,
    output_index,
    view_tag,
    ephemeral_pubkey,
    destination_pubkey,
    amount,
    block_hash,
    block_daa_score,
    block_time,
    anchor_hint,
    is_coinbase,
    is_spent
FROM stealth_outputs
WHERE block_daa_score < $1
   OR (block_daa_score = $1 AND transaction_id > $2)
ORDER BY block_daa_score DESC, transaction_id
LIMIT $3;

-- name: ListStealthOutputsUnspent :many
-- Только unspent stealth outputs
SELECT
    transaction_id,
    output_index,
    view_tag,
    ephemeral_pubkey,
    destination_pubkey,
    amount,
    block_hash,
    block_daa_score,
    block_time,
    anchor_hint,
    is_coinbase,
    is_spent
FROM stealth_outputs
WHERE is_spent = FALSE
ORDER BY block_daa_score DESC, transaction_id
LIMIT $1;

-- name: ListStealthOutputsUnspentWithCursor :many
-- Unspent stealth outputs с cursor
SELECT
    transaction_id,
    output_index,
    view_tag,
    ephemeral_pubkey,
    destination_pubkey,
    amount,
    block_hash,
    block_daa_score,
    block_time,
    anchor_hint,
    is_coinbase,
    is_spent
FROM stealth_outputs
WHERE is_spent = FALSE
  AND (block_daa_score < $1 OR (block_daa_score = $1 AND transaction_id > $2))
ORDER BY block_daa_score DESC, transaction_id
LIMIT $3;

-- name: ListStealthOutputsByAnchor :many
-- Stealth outputs по anchor hint
SELECT
    transaction_id,
    output_index,
    view_tag,
    ephemeral_pubkey,
    destination_pubkey,
    amount,
    block_hash,
    block_daa_score,
    block_time,
    anchor_hint,
    is_coinbase,
    is_spent
FROM stealth_outputs
WHERE anchor_hint = $1
ORDER BY block_daa_score DESC, transaction_id
LIMIT $2;

-- name: ListStealthOutputsByAnchorWithCursor :many
-- Stealth outputs по anchor hint с cursor
SELECT
    transaction_id,
    output_index,
    view_tag,
    ephemeral_pubkey,
    destination_pubkey,
    amount,
    block_hash,
    block_daa_score,
    block_time,
    anchor_hint,
    is_coinbase,
    is_spent
FROM stealth_outputs
WHERE anchor_hint = $1
  AND (block_daa_score < $2 OR (block_daa_score = $2 AND transaction_id > $3))
ORDER BY block_daa_score DESC, transaction_id
LIMIT $4;

-- =============================================================================
-- Stats
-- =============================================================================

-- name: GetStealthStats :one
-- Агрегированная статистика stealth
SELECT
    COUNT(*)::bigint AS total_outputs,
    COUNT(*) FILTER (WHERE NOT is_spent)::bigint AS total_unspent,
    COALESCE(SUM(amount), 0)::bigint AS total_amount_sompi,
    COALESCE(SUM(amount) FILTER (WHERE NOT is_spent), 0)::bigint AS unspent_amount_sompi
FROM stealth_outputs;
```

---

## Шаг 2: Сгенерировать код

```bash
cd services/api
sqlc generate
```

---

## Шаг 3: Перезаписать repository.go

**Файл:** `internal/features/stealth/adapters/postgres/repository.go`

```go
package postgres

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
	"github.com/qaspa-org/qaspa/services/api/internal/features/stealth/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/stealth/domain"
)

// Repository implements StealthRepository using sqlc.
type Repository struct {
	q *sqlcdb.Queries
}

// NewRepository creates a new stealth repository.
func NewRepository(q *sqlcdb.Queries) *Repository {
	return &Repository{q: q}
}

var _ app.StealthRepository = (*Repository)(nil)

// GetBlockViewTags retrieves view tags for a block.
func (r *Repository) GetBlockViewTags(ctx context.Context, blockHash string) (*domain.ViewTagsResult, error) {
	// Get block DAA score
	blockDAAScore, err := r.q.GetBlockDAAScoreForStealth(ctx, blockHash)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return &domain.ViewTagsResult{
				Outputs:       []domain.ViewTagOutput{},
				BlockDAAScore: 0,
			}, nil
		}
		return nil, fmt.Errorf("failed to get block DAA score: %w", err)
	}

	rows, err := r.q.GetBlockViewTags(ctx, blockHash)
	if err != nil {
		return nil, err
	}

	outputs := make([]domain.ViewTagOutput, len(rows))
	for i, row := range rows {
		outputs[i] = domain.ViewTagOutput{
			TransactionID:     row.TransactionID,
			OutputIndex:       int(row.OutputIndex),
			ViewTag:           uint8(row.ViewTag),
			EphemeralPubkey:   row.EphemeralPubkey,
			DestinationPubkey: row.DestinationPubkey,
			Amount:            uint64(row.Amount),
			BlockDAAScore:     uint64(row.BlockDaaScore),
			IsCoinbase:        row.IsCoinbase,
			IsSpent:           row.IsSpent,
		}
		if row.AnchorHint != nil {
			outputs[i].AnchorHint = *row.AnchorHint
		}
	}

	return &domain.ViewTagsResult{
		Outputs:       outputs,
		BlockDAAScore: uint64(blockDAAScore),
	}, nil
}

// ScanByViewTag scans stealth outputs by view tag.
func (r *Repository) ScanByViewTag(ctx context.Context, viewTag uint8, fromDAAScore uint64, limit int) (*app.ScanResult, error) {
	// Request limit+1 to know if there's more
	rows, err := r.q.ScanByViewTag(ctx, sqlcdb.ScanByViewTagParams{
		ViewTag:       int16(viewTag),
		BlockDaaScore: int64(fromDAAScore),
		Limit:         int32(limit + 1),
	})
	if err != nil {
		return nil, err
	}

	outputs := make([]domain.StealthOutput, 0, len(rows))
	for _, row := range rows {
		outputs = append(outputs, domain.StealthOutput{
			TransactionID:     row.TransactionID,
			OutputIndex:       int(row.OutputIndex),
			ViewTag:           uint8(row.ViewTag),
			EphemeralPubkey:   row.EphemeralPubkey,
			DestinationPubkey: row.DestinationPubkey,
			Amount:            uint64(row.Amount),
			BlockHash:         row.BlockHash,
			BlockDAAScore:     uint64(row.BlockDaaScore),
			BlockTime:         row.BlockTime,
			AnchorHint:        row.AnchorHint,
			IsCoinbase:        row.IsCoinbase,
			IsSpent:           row.IsSpent,
		})
	}

	hasMore := len(outputs) > limit
	if hasMore {
		outputs = outputs[:limit]
	}

	var lastDAAScore uint64
	if len(outputs) > 0 {
		lastDAAScore = outputs[len(outputs)-1].BlockDAAScore
	}

	return &app.ScanResult{
		Outputs:      outputs,
		LastDAAScore: lastDAAScore,
		HasMore:      hasMore,
	}, nil
}

// ListOutputs lists stealth outputs with cursor-based pagination.
func (r *Repository) ListOutputs(ctx context.Context, limit int, cursor string, unspentOnly bool, anchorHint string) (*app.ListResult, error) {
	var cursorDAAScore uint64
	var cursorTxID string

	// Parse cursor (format: "daa_score:tx_id" base64 encoded)
	if cursor != "" {
		decoded, err := base64.StdEncoding.DecodeString(cursor)
		if err != nil {
			return nil, fmt.Errorf("%w: base64 decode failed", app.ErrInvalidCursor)
		}
		parts := strings.SplitN(string(decoded), ":", 2)
		if len(parts) != 2 {
			return nil, fmt.Errorf("%w: expected format daa_score:tx_id", app.ErrInvalidCursor)
		}
		parsedScore, err := strconv.ParseUint(parts[0], 10, 64)
		if err != nil {
			return nil, fmt.Errorf("%w: invalid daa_score", app.ErrInvalidCursor)
		}
		cursorDAAScore = parsedScore
		cursorTxID = parts[1]
		if cursorTxID == "" {
			return nil, fmt.Errorf("%w: empty transaction_id", app.ErrInvalidCursor)
		}
	}

	// Select appropriate query based on parameters
	var outputs []domain.StealthOutput
	var err error

	// Fetch limit+1 to detect if there are more results
	fetchLimit := int32(limit + 1)

	if anchorHint != "" {
		outputs, err = r.listByAnchor(ctx, anchorHint, fetchLimit, cursorDAAScore, cursorTxID)
	} else if unspentOnly {
		outputs, err = r.listUnspent(ctx, fetchLimit, cursorDAAScore, cursorTxID)
	} else {
		outputs, err = r.listAll(ctx, fetchLimit, cursorDAAScore, cursorTxID)
	}

	if err != nil {
		return nil, err
	}

	// Determine if there are more results
	if len(outputs) > limit {
		outputs = outputs[:limit]
	}

	// Build next cursor
	var nextCursor string
	if len(outputs) > 0 && len(outputs) == limit {
		lastOutput := outputs[len(outputs)-1]
		cursorData := fmt.Sprintf("%d:%s", lastOutput.BlockDAAScore, lastOutput.TransactionID)
		nextCursor = base64.StdEncoding.EncodeToString([]byte(cursorData))
	}

	return &app.ListResult{
		Outputs:    outputs,
		NextCursor: nextCursor,
	}, nil
}

// listAll returns all outputs (with optional cursor)
func (r *Repository) listAll(ctx context.Context, limit int32, cursorDAAScore uint64, cursorTxID string) ([]domain.StealthOutput, error) {
	if cursorDAAScore == 0 && cursorTxID == "" {
		rows, err := r.q.ListStealthOutputsAll(ctx, limit)
		if err != nil {
			return nil, err
		}
		return r.mapOutputRows(rows), nil
	}

	rows, err := r.q.ListStealthOutputsAllWithCursor(ctx, sqlcdb.ListStealthOutputsAllWithCursorParams{
		BlockDaaScore:   int64(cursorDAAScore),
		BlockDaaScore_2: int64(cursorDAAScore),
		TransactionID:   cursorTxID,
		Limit:           limit,
	})
	if err != nil {
		return nil, err
	}
	return r.mapOutputRowsWithCursor(rows), nil
}

// listUnspent returns unspent outputs (with optional cursor)
func (r *Repository) listUnspent(ctx context.Context, limit int32, cursorDAAScore uint64, cursorTxID string) ([]domain.StealthOutput, error) {
	if cursorDAAScore == 0 && cursorTxID == "" {
		rows, err := r.q.ListStealthOutputsUnspent(ctx, limit)
		if err != nil {
			return nil, err
		}
		return r.mapOutputRowsUnspent(rows), nil
	}

	rows, err := r.q.ListStealthOutputsUnspentWithCursor(ctx, sqlcdb.ListStealthOutputsUnspentWithCursorParams{
		BlockDaaScore:   int64(cursorDAAScore),
		BlockDaaScore_2: int64(cursorDAAScore),
		TransactionID:   cursorTxID,
		Limit:           limit,
	})
	if err != nil {
		return nil, err
	}
	return r.mapOutputRowsUnspentWithCursor(rows), nil
}

// listByAnchor returns outputs by anchor hint (with optional cursor)
func (r *Repository) listByAnchor(ctx context.Context, anchorHint string, limit int32, cursorDAAScore uint64, cursorTxID string) ([]domain.StealthOutput, error) {
	if cursorDAAScore == 0 && cursorTxID == "" {
		rows, err := r.q.ListStealthOutputsByAnchor(ctx, sqlcdb.ListStealthOutputsByAnchorParams{
			AnchorHint: &anchorHint,
			Limit:      limit,
		})
		if err != nil {
			return nil, err
		}
		return r.mapOutputRowsByAnchor(rows), nil
	}

	rows, err := r.q.ListStealthOutputsByAnchorWithCursor(ctx, sqlcdb.ListStealthOutputsByAnchorWithCursorParams{
		AnchorHint:      &anchorHint,
		BlockDaaScore:   int64(cursorDAAScore),
		BlockDaaScore_2: int64(cursorDAAScore),
		TransactionID:   cursorTxID,
		Limit:           limit,
	})
	if err != nil {
		return nil, err
	}
	return r.mapOutputRowsByAnchorWithCursor(rows), nil
}

// GetStats retrieves aggregated stealth statistics.
func (r *Repository) GetStats(ctx context.Context) (*app.StatsResult, error) {
	row, err := r.q.GetStealthStats(ctx)
	if err != nil {
		return nil, err
	}

	return &app.StatsResult{
		TotalOutputs:       row.TotalOutputs,
		TotalUnspent:       row.TotalUnspent,
		TotalAmountSompi:   uint64(row.TotalAmountSompi),
		UnspentAmountSompi: uint64(row.UnspentAmountSompi),
	}, nil
}

// Mapping helpers - convert sqlc rows to domain types

func (r *Repository) mapOutputRows(rows []sqlcdb.ListStealthOutputsAllRow) []domain.StealthOutput {
	outputs := make([]domain.StealthOutput, len(rows))
	for i, row := range rows {
		outputs[i] = domain.StealthOutput{
			TransactionID:     row.TransactionID,
			OutputIndex:       int(row.OutputIndex),
			ViewTag:           uint8(row.ViewTag),
			EphemeralPubkey:   row.EphemeralPubkey,
			DestinationPubkey: row.DestinationPubkey,
			Amount:            uint64(row.Amount),
			BlockHash:         row.BlockHash,
			BlockDAAScore:     uint64(row.BlockDaaScore),
			BlockTime:         row.BlockTime,
			AnchorHint:        row.AnchorHint,
			IsCoinbase:        row.IsCoinbase,
			IsSpent:           row.IsSpent,
		}
	}
	return outputs
}

// Additional map functions for other query types (similar pattern)
func (r *Repository) mapOutputRowsWithCursor(rows []sqlcdb.ListStealthOutputsAllWithCursorRow) []domain.StealthOutput {
	outputs := make([]domain.StealthOutput, len(rows))
	for i, row := range rows {
		outputs[i] = domain.StealthOutput{
			TransactionID:     row.TransactionID,
			OutputIndex:       int(row.OutputIndex),
			ViewTag:           uint8(row.ViewTag),
			EphemeralPubkey:   row.EphemeralPubkey,
			DestinationPubkey: row.DestinationPubkey,
			Amount:            uint64(row.Amount),
			BlockHash:         row.BlockHash,
			BlockDAAScore:     uint64(row.BlockDaaScore),
			BlockTime:         row.BlockTime,
			AnchorHint:        row.AnchorHint,
			IsCoinbase:        row.IsCoinbase,
			IsSpent:           row.IsSpent,
		}
	}
	return outputs
}

func (r *Repository) mapOutputRowsUnspent(rows []sqlcdb.ListStealthOutputsUnspentRow) []domain.StealthOutput {
	outputs := make([]domain.StealthOutput, len(rows))
	for i, row := range rows {
		outputs[i] = domain.StealthOutput{
			TransactionID:     row.TransactionID,
			OutputIndex:       int(row.OutputIndex),
			ViewTag:           uint8(row.ViewTag),
			EphemeralPubkey:   row.EphemeralPubkey,
			DestinationPubkey: row.DestinationPubkey,
			Amount:            uint64(row.Amount),
			BlockHash:         row.BlockHash,
			BlockDAAScore:     uint64(row.BlockDaaScore),
			BlockTime:         row.BlockTime,
			AnchorHint:        row.AnchorHint,
			IsCoinbase:        row.IsCoinbase,
			IsSpent:           row.IsSpent,
		}
	}
	return outputs
}

func (r *Repository) mapOutputRowsUnspentWithCursor(rows []sqlcdb.ListStealthOutputsUnspentWithCursorRow) []domain.StealthOutput {
	outputs := make([]domain.StealthOutput, len(rows))
	for i, row := range rows {
		outputs[i] = domain.StealthOutput{
			TransactionID:     row.TransactionID,
			OutputIndex:       int(row.OutputIndex),
			ViewTag:           uint8(row.ViewTag),
			EphemeralPubkey:   row.EphemeralPubkey,
			DestinationPubkey: row.DestinationPubkey,
			Amount:            uint64(row.Amount),
			BlockHash:         row.BlockHash,
			BlockDAAScore:     uint64(row.BlockDaaScore),
			BlockTime:         row.BlockTime,
			AnchorHint:        row.AnchorHint,
			IsCoinbase:        row.IsCoinbase,
			IsSpent:           row.IsSpent,
		}
	}
	return outputs
}

func (r *Repository) mapOutputRowsByAnchor(rows []sqlcdb.ListStealthOutputsByAnchorRow) []domain.StealthOutput {
	outputs := make([]domain.StealthOutput, len(rows))
	for i, row := range rows {
		outputs[i] = domain.StealthOutput{
			TransactionID:     row.TransactionID,
			OutputIndex:       int(row.OutputIndex),
			ViewTag:           uint8(row.ViewTag),
			EphemeralPubkey:   row.EphemeralPubkey,
			DestinationPubkey: row.DestinationPubkey,
			Amount:            uint64(row.Amount),
			BlockHash:         row.BlockHash,
			BlockDAAScore:     uint64(row.BlockDaaScore),
			BlockTime:         row.BlockTime,
			AnchorHint:        row.AnchorHint,
			IsCoinbase:        row.IsCoinbase,
			IsSpent:           row.IsSpent,
		}
	}
	return outputs
}

func (r *Repository) mapOutputRowsByAnchorWithCursor(rows []sqlcdb.ListStealthOutputsByAnchorWithCursorRow) []domain.StealthOutput {
	outputs := make([]domain.StealthOutput, len(rows))
	for i, row := range rows {
		outputs[i] = domain.StealthOutput{
			TransactionID:     row.TransactionID,
			OutputIndex:       int(row.OutputIndex),
			ViewTag:           uint8(row.ViewTag),
			EphemeralPubkey:   row.EphemeralPubkey,
			DestinationPubkey: row.DestinationPubkey,
			Amount:            uint64(row.Amount),
			BlockHash:         row.BlockHash,
			BlockDAAScore:     uint64(row.BlockDaaScore),
			BlockTime:         row.BlockTime,
			AnchorHint:        row.AnchorHint,
			IsCoinbase:        row.IsCoinbase,
			IsSpent:           row.IsSpent,
		}
	}
	return outputs
}
```

---

## Шаг 4: Тестирование

```bash
go test ./internal/features/stealth/...
```

---

## Изменения в файлах

| Файл | Действие |
|------|----------|
| `db/sqlc/queries/stealth.sql` | Создать |
| `internal/db/sqlc/stealth.sql.go` | Генерируется |
| `internal/features/stealth/adapters/postgres/repository.go` | Перезаписать |

---

## Примечания

- 6 вариантов ListOutputs запросов для разных комбинаций фильтров
- Cursor использует **base64** кодирование формата `daa_score:transaction_id`
- `FILTER (WHERE ...)` поддерживается sqlc
- `ListResult` не имеет `HasMore` - определяется по наличию `NextCursor`
- `ScanResult` имеет `HasMore` (определяется через limit+1)

---

## Критерии завершения

- [ ] `sqlc compile` проходит
- [ ] `sqlc generate` создаёт код
- [ ] Тесты проходят
- [ ] API `/stealth/*` работает
