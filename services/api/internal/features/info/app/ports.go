package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/info/domain"
)

// InfoRepository defines the interface for info data access.
type InfoRepository interface {
	GetBlockDAGInfo(ctx context.Context) (*domain.BlockDAGInfo, error)
	GetCoinSupply(ctx context.Context) (*domain.CoinSupply, error)
	GetNetworkInfo(ctx context.Context) (*domain.NetworkInfo, error)
}

// HashRateRepository defines the interface for hash rate data access.
// This is separate from InfoRepository because it uses kaspad RPC, not database.
type HashRateRepository interface {
	GetNetworkHashRate(ctx context.Context, windowSize uint32) (uint64, error)
}
