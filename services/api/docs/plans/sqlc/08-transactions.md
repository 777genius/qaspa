# Итерация 8: Миграция transactions репозитория

## Обзор

**Репозиторий:** `internal/features/transactions/adapters/postgres/repository.go`
**Методов:** 14
**Строк кода:** 593
**Сложность:** Высокая (batch queries, LEFT JOIN, FILTER, N+1 оптимизация)

---

## Текущий интерфейс (ports.go)

```go
type TransactionCounts struct {
    Regular  int64
    Coinbase int64
}

type DailyTransactionCounts struct {
    Date      string
    Timestamp int64
    Regular   int64
    Coinbase  int64
}

type TransactionRepository interface {
    GetByID(ctx context.Context, txID string, resolveInputs bool) (*domain.Transaction, error)
    GetByIDs(ctx context.Context, txIDs []string) ([]*domain.Transaction, error)
    GetInputs(ctx context.Context, txID string) ([]domain.TxInput, error)
    GetOutputs(ctx context.Context, txID string) ([]domain.TxOutput, error)
    GetCount(ctx context.Context) (int64, error)
    GetCounts(ctx context.Context) (*TransactionCounts, error)
    GetCountsByDate(ctx context.Context, date string) (*TransactionCounts, error)
    GetCountsByDays(ctx context.Context, days int) ([]DailyTransactionCounts, error)
}
```

---

## Domain модели

```go
type Transaction struct {
    TransactionID           string
    Hash                    string
    Version                 uint16
    LockTime                uint64
    SubnetworkID            string
    Gas                     uint64
    Payload                 string
    Mass                    uint64
    IsAccepted              bool
    AcceptingBlockHash      *string
    AcceptingBlockBlueScore *uint64
    AcceptingBlockTime      *time.Time
    BlockTime               time.Time
    BlockHashes             []string
    Inputs                  []TxInput
    Outputs                 []TxOutput
}

type TxInput struct {
    Index                   int
    PreviousOutpointHash    string
    PreviousOutpointIndex   int
    SignatureScript         []byte   // []byte НЕ string!
    SigOpCount              int
    Sequence                uint64
    PreviousOutpointAmount  *uint64
    PreviousOutpointAddress *string
}

type TxOutput struct {
    Index                  int
    Amount                 uint64
    ScriptPublicKey        []byte   // []byte НЕ string!
    ScriptVersion          uint16   // uint16 НЕ int!
    ScriptType             string
    ScriptPublicKeyAddress *string
    IsSpent                bool
    SpendingTxID           *string
    SpendingInputIndex     *int
    StealthData            *StealthData
}

type StealthData struct {
    ViewTag           int      // int НЕ uint8!
    EphemeralPubkey   string
    DestinationPubkey string
    AnchorHint        string
}
```

**Важно:**
- `SignatureScript` и `ScriptPublicKey` — это `[]byte`
- `ScriptVersion` — это `uint16`
- `StealthData.ViewTag` — это `int`

---

## Текущие методы

| Метод | Описание | Особенности |
|-------|----------|-------------|
| `GetByID` | Транзакция по ID | Несколько связанных запросов, resolveInputs |
| `GetByIDs` | Несколько транзакций | **Batch queries, N+1 оптимизация** |
| `GetInputs` | Inputs для tx | ORDER BY |
| `GetOutputs` | Outputs для tx | LEFT JOIN stealth |
| `GetCount` | Количество accepted tx | COUNT |
| `GetCounts` | Regular vs coinbase | **FILTER clause** |
| `GetCountsByDate` | Counts по дате | FILTER, DATE |
| `GetCountsByDays` | Counts по дням | GROUP BY, FILTER |

---

## Шаг 1: Создать db/sqlc/queries/transactions.sql

```sql
-- =============================================================================
-- TRANSACTIONS QUERIES
-- =============================================================================

-- name: GetTransactionByID :one
-- Получить транзакцию по ID
SELECT
    transaction_id,
    hash,
    subnetwork_id,
    COALESCE(mass, 0) AS mass,
    payload,
    is_accepted,
    accepting_block_hash,
    accepting_block_blue_score,
    accepting_block_time,
    block_time
FROM transactions
WHERE transaction_id = $1;

-- name: GetTransactionsByIDs :many
-- Batch fetch транзакций по IDs
SELECT
    transaction_id,
    hash,
    subnetwork_id,
    COALESCE(mass, 0) AS mass,
    payload,
    is_accepted,
    accepting_block_hash,
    accepting_block_blue_score,
    accepting_block_time,
    block_time
FROM transactions
WHERE transaction_id = ANY($1::text[]);

-- =============================================================================
-- Block Hashes
-- =============================================================================

-- name: GetTransactionBlockHashes :many
-- Блоки для одной транзакции
SELECT block_hash
FROM transaction_blocks
WHERE transaction_id = $1;

-- name: GetTransactionBlockHashesByIDs :many
-- Batch fetch блоков для нескольких транзакций
SELECT transaction_id, block_hash
FROM transaction_blocks
WHERE transaction_id = ANY($1::text[]);

-- =============================================================================
-- Inputs
-- =============================================================================

-- name: GetTransactionInputs :many
-- Inputs для одной транзакции
SELECT
    input_index,
    previous_outpoint_hash,
    previous_outpoint_index,
    signature_script,
    sig_op_count
FROM tx_inputs
WHERE transaction_id = $1
ORDER BY input_index;

-- name: GetTransactionInputsByIDs :many
-- Batch fetch inputs для нескольких транзакций
SELECT
    transaction_id,
    input_index,
    previous_outpoint_hash,
    previous_outpoint_index,
    signature_script,
    sig_op_count
FROM tx_inputs
WHERE transaction_id = ANY($1::text[])
ORDER BY transaction_id, input_index;

-- =============================================================================
-- Outputs
-- =============================================================================

-- name: GetTransactionOutputs :many
-- Outputs для одной транзакции (с stealth данными)
SELECT
    o.output_index,
    o.amount,
    o.script_public_key,
    o.script_version,
    o.script_type,
    o.script_public_key_address,
    o.is_spent,
    o.spending_tx_id,
    o.spending_input_index,
    s.view_tag,
    s.ephemeral_pubkey,
    s.destination_pubkey,
    s.anchor_hint
FROM tx_outputs o
LEFT JOIN stealth_outputs s
    ON o.transaction_id = s.transaction_id
    AND o.output_index = s.output_index
WHERE o.transaction_id = $1
ORDER BY o.output_index;

-- name: GetTransactionOutputsByIDs :many
-- Batch fetch outputs для нескольких транзакций (с stealth данными)
SELECT
    o.transaction_id,
    o.output_index,
    o.amount,
    o.script_public_key,
    o.script_version,
    o.script_type,
    o.script_public_key_address,
    o.is_spent,
    o.spending_tx_id,
    o.spending_input_index,
    s.view_tag,
    s.ephemeral_pubkey,
    s.destination_pubkey,
    s.anchor_hint
FROM tx_outputs o
LEFT JOIN stealth_outputs s
    ON o.transaction_id = s.transaction_id
    AND o.output_index = s.output_index
WHERE o.transaction_id = ANY($1::text[])
ORDER BY o.transaction_id, o.output_index;

-- =============================================================================
-- Resolve Previous Outpoint
-- =============================================================================

-- name: ResolvePreviousOutpoint :one
-- Получить amount и address для previous outpoint
SELECT amount, script_public_key_address
FROM tx_outputs
WHERE transaction_id = $1 AND output_index = $2;

-- =============================================================================
-- Counts
-- =============================================================================

-- name: GetAcceptedTransactionCount :one
-- Общее количество accepted транзакций
SELECT COUNT(*)::bigint AS count
FROM transactions
WHERE is_accepted = true;

-- name: GetTransactionCounts :one
-- Количество regular и coinbase транзакций
SELECT
    COUNT(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM tx_inputs WHERE tx_inputs.transaction_id = transactions.transaction_id
    ))::bigint AS regular_count,
    COUNT(*) FILTER (WHERE NOT EXISTS (
        SELECT 1 FROM tx_inputs WHERE tx_inputs.transaction_id = transactions.transaction_id
    ))::bigint AS coinbase_count
FROM transactions
WHERE is_accepted = true;

-- name: GetTransactionCountsByDate :one
-- Количество транзакций за конкретную дату
SELECT
    COUNT(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM tx_inputs WHERE tx_inputs.transaction_id = transactions.transaction_id
    ))::bigint AS regular_count,
    COUNT(*) FILTER (WHERE NOT EXISTS (
        SELECT 1 FROM tx_inputs WHERE tx_inputs.transaction_id = transactions.transaction_id
    ))::bigint AS coinbase_count
FROM transactions
WHERE is_accepted = true
  AND DATE(TO_TIMESTAMP(block_time / 1000)) = $1::date;

-- name: GetTransactionCountsByDays :many
-- Количество транзакций по дням за последние N дней
SELECT
    DATE(TO_TIMESTAMP(block_time / 1000)) AS date,
    COUNT(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM tx_inputs WHERE tx_inputs.transaction_id = transactions.transaction_id
    ))::bigint AS regular_count,
    COUNT(*) FILTER (WHERE NOT EXISTS (
        SELECT 1 FROM tx_inputs WHERE tx_inputs.transaction_id = transactions.transaction_id
    ))::bigint AS coinbase_count
FROM transactions
WHERE is_accepted = true
  AND block_time >= EXTRACT(EPOCH FROM NOW() - INTERVAL '1 day' * $1) * 1000
GROUP BY DATE(TO_TIMESTAMP(block_time / 1000))
ORDER BY date ASC;
```

---

## Шаг 2: Сгенерировать код

```bash
cd services/api
sqlc generate
```

---

## Шаг 3: Перезаписать repository.go

**Файл:** `internal/features/transactions/adapters/postgres/repository.go`

```go
package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
	"github.com/qaspa-org/qaspa/services/api/internal/features/transactions/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/transactions/domain"
	"go.uber.org/zap"
)

// Repository implements TransactionRepository using sqlc.
type Repository struct {
	q      *sqlcdb.Queries
	logger *zap.Logger
}

// NewRepository creates a new PostgreSQL transaction repository.
func NewRepository(q *sqlcdb.Queries, logger *zap.Logger) *Repository {
	if logger == nil {
		logger = zap.NewNop()
	}
	return &Repository{q: q, logger: logger}
}

var _ app.TransactionRepository = (*Repository)(nil)

// GetByID retrieves a transaction by ID.
func (r *Repository) GetByID(ctx context.Context, txID string, resolveInputs bool) (*domain.Transaction, error) {
	row, err := r.q.GetTransactionByID(ctx, txID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}

	tx := r.mapRowToTransaction(row)

	// Get block hashes (non-critical)
	blockHashes, err := r.q.GetTransactionBlockHashes(ctx, txID)
	if err != nil {
		r.logger.Warn("failed to get block hashes", zap.String("txID", txID), zap.Error(err))
	} else {
		tx.BlockHashes = blockHashes
	}

	// Get inputs
	inputs, err := r.GetInputs(ctx, txID)
	if err != nil {
		return nil, err
	}
	tx.Inputs = inputs

	// Get outputs
	outputs, err := r.GetOutputs(ctx, txID)
	if err != nil {
		return nil, err
	}
	tx.Outputs = outputs

	// Resolve previous outpoints if requested
	if resolveInputs {
		for i := range tx.Inputs {
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			r.resolvePreviousOutpoint(ctx, &tx.Inputs[i])
		}
	}

	return tx, nil
}

// GetByIDs retrieves multiple transactions by their IDs using batch queries.
func (r *Repository) GetByIDs(ctx context.Context, txIDs []string) ([]*domain.Transaction, error) {
	if len(txIDs) == 0 {
		return []*domain.Transaction{}, nil
	}

	// 1. Batch fetch main transaction data
	rows, err := r.q.GetTransactionsByIDs(ctx, txIDs)
	if err != nil {
		return nil, err
	}

	if len(rows) == 0 {
		return []*domain.Transaction{}, nil
	}

	txMap := make(map[string]*domain.Transaction, len(rows))
	foundTxIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		tx := r.mapBatchRowToTransaction(row)
		txMap[tx.TransactionID] = tx
		foundTxIDs = append(foundTxIDs, tx.TransactionID)
	}

	// 2. Batch fetch block hashes
	hashRows, err := r.q.GetTransactionBlockHashesByIDs(ctx, foundTxIDs)
	if err != nil {
		r.logger.Warn("failed to batch get block hashes", zap.Error(err))
	} else {
		for _, h := range hashRows {
			if tx, ok := txMap[h.TransactionID]; ok {
				tx.BlockHashes = append(tx.BlockHashes, h.BlockHash)
			}
		}
	}

	// 3. Batch fetch inputs
	inputRows, err := r.q.GetTransactionInputsByIDs(ctx, foundTxIDs)
	if err != nil {
		return nil, err
	}
	inputsMap := r.groupInputsByTxID(inputRows)
	for txID, inputs := range inputsMap {
		if tx, ok := txMap[txID]; ok {
			tx.Inputs = inputs
		}
	}

	// 4. Batch fetch outputs
	outputRows, err := r.q.GetTransactionOutputsByIDs(ctx, foundTxIDs)
	if err != nil {
		return nil, err
	}
	outputsMap := r.groupOutputsByTxID(outputRows)
	for txID, outputs := range outputsMap {
		if tx, ok := txMap[txID]; ok {
			tx.Outputs = outputs
		}
	}

	// Preserve original order
	txs := make([]*domain.Transaction, 0, len(txIDs))
	for _, txID := range txIDs {
		if tx, ok := txMap[txID]; ok {
			txs = append(txs, tx)
		}
	}

	return txs, nil
}

// GetInputs retrieves transaction inputs.
func (r *Repository) GetInputs(ctx context.Context, txID string) ([]domain.TxInput, error) {
	rows, err := r.q.GetTransactionInputs(ctx, txID)
	if err != nil {
		return nil, err
	}

	inputs := make([]domain.TxInput, len(rows))
	for i, row := range rows {
		inputs[i] = domain.TxInput{
			Index:                 int(row.InputIndex),
			PreviousOutpointHash:  row.PreviousOutpointHash,
			PreviousOutpointIndex: int(row.PreviousOutpointIndex),
			SignatureScript:       row.SignatureScript,
			SigOpCount:            int(row.SigOpCount),
		}
	}

	return inputs, nil
}

// GetOutputs retrieves transaction outputs with stealth data.
func (r *Repository) GetOutputs(ctx context.Context, txID string) ([]domain.TxOutput, error) {
	rows, err := r.q.GetTransactionOutputs(ctx, txID)
	if err != nil {
		return nil, err
	}

	outputs := make([]domain.TxOutput, len(rows))
	for i, row := range rows {
		outputs[i] = r.mapOutputRow(row)
	}

	return outputs, nil
}

func (r *Repository) resolvePreviousOutpoint(ctx context.Context, input *domain.TxInput) {
	row, err := r.q.ResolvePreviousOutpoint(ctx, sqlcdb.ResolvePreviousOutpointParams{
		TransactionID: input.PreviousOutpointHash,
		OutputIndex:   int32(input.PreviousOutpointIndex),
	})
	if err != nil {
		if !errors.Is(err, pgx.ErrNoRows) {
			r.logger.Warn("failed to resolve previous outpoint",
				zap.String("txID", input.PreviousOutpointHash),
				zap.Int("index", input.PreviousOutpointIndex),
				zap.Error(err))
		}
		return
	}
	amount := uint64(row.Amount)
	input.PreviousOutpointAmount = &amount
	if row.ScriptPublicKeyAddress.Valid {
		input.PreviousOutpointAddress = &row.ScriptPublicKeyAddress.String
	}
}

// GetCount returns the total count of accepted transactions.
func (r *Repository) GetCount(ctx context.Context) (int64, error) {
	return r.q.GetAcceptedTransactionCount(ctx)
}

// GetCounts returns separate counts for regular and coinbase transactions.
func (r *Repository) GetCounts(ctx context.Context) (*app.TransactionCounts, error) {
	row, err := r.q.GetTransactionCounts(ctx)
	if err != nil {
		return nil, err
	}
	return &app.TransactionCounts{
		Regular:  row.RegularCount,
		Coinbase: row.CoinbaseCount,
	}, nil
}

// GetCountsByDate returns transaction counts for a specific date.
func (r *Repository) GetCountsByDate(ctx context.Context, date string) (*app.TransactionCounts, error) {
	row, err := r.q.GetTransactionCountsByDate(ctx, date)
	if err != nil {
		return nil, err
	}
	return &app.TransactionCounts{
		Regular:  row.RegularCount,
		Coinbase: row.CoinbaseCount,
	}, nil
}

// GetCountsByDays returns transaction counts grouped by day.
func (r *Repository) GetCountsByDays(ctx context.Context, days int) ([]app.DailyTransactionCounts, error) {
	rows, err := r.q.GetTransactionCountsByDays(ctx, int32(days))
	if err != nil {
		return nil, err
	}

	results := make([]app.DailyTransactionCounts, len(rows))
	for i, row := range rows {
		results[i] = app.DailyTransactionCounts{
			Date:      row.Date.Time.Format("2006-01-02"),
			Timestamp: row.Date.Time.UnixMilli(),
			Regular:   row.RegularCount,
			Coinbase:  row.CoinbaseCount,
		}
	}

	return results, nil
}

// =============================================================================
// Mapping helpers
// =============================================================================

func (r *Repository) mapRowToTransaction(row sqlcdb.GetTransactionByIDRow) *domain.Transaction {
	tx := &domain.Transaction{
		TransactionID:           row.TransactionID,
		Hash:                    row.Hash,
		SubnetworkID:            row.SubnetworkID,
		Mass:                    uint64(row.Mass),
		Payload:                 string(row.Payload),
		IsAccepted:              row.IsAccepted,
		BlockTime:               time.UnixMilli(row.BlockTime),
	}

	if row.AcceptingBlockHash.Valid {
		tx.AcceptingBlockHash = &row.AcceptingBlockHash.String
	}
	if row.AcceptingBlockBlueScore.Valid {
		score := uint64(row.AcceptingBlockBlueScore.Int64)
		tx.AcceptingBlockBlueScore = &score
	}
	if row.AcceptingBlockTime.Valid {
		t := time.UnixMilli(row.AcceptingBlockTime.Int64)
		tx.AcceptingBlockTime = &t
	}

	return tx
}

func (r *Repository) mapBatchRowToTransaction(row sqlcdb.GetTransactionsByIDsRow) *domain.Transaction {
	tx := &domain.Transaction{
		TransactionID:           row.TransactionID,
		Hash:                    row.Hash,
		SubnetworkID:            row.SubnetworkID,
		Mass:                    uint64(row.Mass),
		Payload:                 string(row.Payload),
		IsAccepted:              row.IsAccepted,
		BlockTime:               time.UnixMilli(row.BlockTime),
	}

	if row.AcceptingBlockHash.Valid {
		tx.AcceptingBlockHash = &row.AcceptingBlockHash.String
	}
	if row.AcceptingBlockBlueScore.Valid {
		score := uint64(row.AcceptingBlockBlueScore.Int64)
		tx.AcceptingBlockBlueScore = &score
	}
	if row.AcceptingBlockTime.Valid {
		t := time.UnixMilli(row.AcceptingBlockTime.Int64)
		tx.AcceptingBlockTime = &t
	}

	return tx
}

func (r *Repository) groupInputsByTxID(rows []sqlcdb.GetTransactionInputsByIDsRow) map[string][]domain.TxInput {
	result := make(map[string][]domain.TxInput)
	for _, row := range rows {
		input := domain.TxInput{
			Index:                 int(row.InputIndex),
			PreviousOutpointHash:  row.PreviousOutpointHash,
			PreviousOutpointIndex: int(row.PreviousOutpointIndex),
			SignatureScript:       row.SignatureScript,
			SigOpCount:            int(row.SigOpCount),
		}
		result[row.TransactionID] = append(result[row.TransactionID], input)
	}
	return result
}

func (r *Repository) groupOutputsByTxID(rows []sqlcdb.GetTransactionOutputsByIDsRow) map[string][]domain.TxOutput {
	result := make(map[string][]domain.TxOutput)
	for _, row := range rows {
		output := domain.TxOutput{
			Index:                  int(row.OutputIndex),
			Amount:                 uint64(row.Amount),
			ScriptPublicKey:        row.ScriptPublicKey,
			ScriptVersion:          uint16(row.ScriptVersion),
			ScriptType:             row.ScriptType,
			IsSpent:                row.IsSpent,
		}

		if row.ScriptPublicKeyAddress.Valid {
			output.ScriptPublicKeyAddress = &row.ScriptPublicKeyAddress.String
		}
		if row.SpendingTxID.Valid {
			output.SpendingTxID = &row.SpendingTxID.String
		}
		if row.SpendingInputIndex.Valid {
			idx := int(row.SpendingInputIndex.Int32)
			output.SpendingInputIndex = &idx
		}

		// Stealth data
		if row.ViewTag.Valid {
			output.StealthData = &domain.StealthData{
				ViewTag: int(row.ViewTag.Int16),
			}
			if row.EphemeralPubkey.Valid {
				output.StealthData.EphemeralPubkey = row.EphemeralPubkey.String
			}
			if row.DestinationPubkey.Valid {
				output.StealthData.DestinationPubkey = row.DestinationPubkey.String
			}
			if row.AnchorHint.Valid {
				output.StealthData.AnchorHint = row.AnchorHint.String
			}
		}

		result[row.TransactionID] = append(result[row.TransactionID], output)
	}
	return result
}

func (r *Repository) mapOutputRow(row sqlcdb.GetTransactionOutputsRow) domain.TxOutput {
	output := domain.TxOutput{
		Index:           int(row.OutputIndex),
		Amount:          uint64(row.Amount),
		ScriptPublicKey: row.ScriptPublicKey,
		ScriptVersion:   uint16(row.ScriptVersion),
		ScriptType:      row.ScriptType,
		IsSpent:         row.IsSpent,
	}

	if row.ScriptPublicKeyAddress.Valid {
		output.ScriptPublicKeyAddress = &row.ScriptPublicKeyAddress.String
	}
	if row.SpendingTxID.Valid {
		output.SpendingTxID = &row.SpendingTxID.String
	}
	if row.SpendingInputIndex.Valid {
		idx := int(row.SpendingInputIndex.Int32)
		output.SpendingInputIndex = &idx
	}

	// Stealth data
	if row.ViewTag.Valid {
		output.StealthData = &domain.StealthData{
			ViewTag: int(row.ViewTag.Int16),
		}
		if row.EphemeralPubkey.Valid {
			output.StealthData.EphemeralPubkey = row.EphemeralPubkey.String
		}
		if row.DestinationPubkey.Valid {
			output.StealthData.DestinationPubkey = row.DestinationPubkey.String
		}
		if row.AnchorHint.Valid {
			output.StealthData.AnchorHint = row.AnchorHint.String
		}
	}

	return output
}
```

---

## Шаг 4: Тестирование

```bash
go test ./internal/features/transactions/...
```

---

## Изменения в файлах

| Файл | Действие |
|------|----------|
| `db/sqlc/queries/transactions.sql` | Создать |
| `internal/db/sqlc/transactions.sql.go` | Генерируется |
| `internal/features/transactions/adapters/postgres/repository.go` | Перезаписать |

---

## Примечания

- `FILTER (WHERE ...)` — PostgreSQL-специфичный синтаксис, sqlc поддерживает
- `ANY($1::text[])` — для batch запросов
- LEFT JOIN с несколькими условиями работает
- Batch подход сохранён для N+1 оптимизации

---

## Критерии завершения

- [ ] `sqlc compile` проходит
- [ ] `sqlc generate` создаёт код
- [ ] Все 14 методов работают
- [ ] Batch queries эффективны
- [ ] Тесты проходят
- [ ] API `/transactions/*` работает
