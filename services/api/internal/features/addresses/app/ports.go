package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/addresses/domain"
)

// AddressRepository defines the interface for address data access.
type AddressRepository interface {
	GetBalance(ctx context.Context, address string) (*domain.Balance, error)
	GetBalances(ctx context.Context, addresses []string) ([]*domain.Balance, error)
	GetUTXOs(ctx context.Context, address string, limit, offset int) ([]domain.UTXO, int, error)
	GetTransactions(ctx context.Context, address string, limit, offset int) ([]domain.AddressTransaction, int, error)
	GetTransactionCount(ctx context.Context, address string) (int, error)
}
