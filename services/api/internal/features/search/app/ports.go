package app

import "context"

// BlockSearcher provides block search capabilities.
type BlockSearcher interface {
	ExistsByHash(ctx context.Context, hash string) (bool, error)
	GetByHash(ctx context.Context, hash string) (interface{}, error)
}

// TransactionSearcher provides transaction search capabilities.
type TransactionSearcher interface {
	ExistsByID(ctx context.Context, txID string) (bool, error)
	GetByID(ctx context.Context, txID string) (interface{}, error)
}

// AddressSearcher provides address search capabilities.
type AddressSearcher interface {
	HasActivity(ctx context.Context, address string) (bool, error)
	GetBalance(ctx context.Context, address string) (uint64, error)
	GetTransactionCount(ctx context.Context, address string) (int, error)
}
