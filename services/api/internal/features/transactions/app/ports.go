package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/transactions/domain"
)

// TransactionCounts holds regular and coinbase transaction counts.
type TransactionCounts struct {
	Regular  int64
	Coinbase int64
}

// DailyTransactionCounts holds transaction counts for a specific date.
type DailyTransactionCounts struct {
	Date      string
	Timestamp int64
	Regular   int64
	Coinbase  int64
}

// TransactionRepository defines the interface for transaction data access.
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
