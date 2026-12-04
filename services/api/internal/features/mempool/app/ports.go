package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/mempool/domain"
)

// MempoolRepository defines the interface for mempool data access.
type MempoolRepository interface {
	GetMempoolInfo(ctx context.Context, limit int, sortBy string, order string) (*domain.MempoolInfo, error)
	GetFeeEstimate(ctx context.Context) (*domain.FeeEstimate, error)
}
