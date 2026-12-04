package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/domain"
)

// BlockRepository defines the interface for block data access.
type BlockRepository interface {
	GetByHash(ctx context.Context, hash string) (*domain.Block, error)
	ListRecent(ctx context.Context, limit, offset int) ([]*domain.Block, error)
	ListAfterHash(ctx context.Context, lowHash string, limit int) ([]*domain.Block, error)
	ListFromBlueScore(ctx context.Context, blueScore uint64, limit int) ([]*domain.Block, error)
	GetParentHashes(ctx context.Context, blockHash string) ([]string, error)
	GetTransactionIDs(ctx context.Context, blockHash string) ([]string, error)
}
