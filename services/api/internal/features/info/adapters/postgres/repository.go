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
	q           *sqlcdb.Queries
	networkName string
}

// NewRepository creates a new info repository.
func NewRepository(q *sqlcdb.Queries, networkName string) *Repository {
	return &Repository{q: q, networkName: networkName}
}

var _ app.InfoRepository = (*Repository)(nil)

// GetBlockDAGInfo retrieves block DAG information.
func (r *Repository) GetBlockDAGInfo(ctx context.Context) (*domain.BlockDAGInfo, error) {
	info := &domain.BlockDAGInfo{
		NetworkName: r.networkName,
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
		if chainBlock.Difficulty.Valid {
			info.Difficulty = chainBlock.Difficulty.Float64
		}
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
		NetworkName: r.networkName,
		ServerVersion: "1.0.0",
		// This adapter only reads PostgreSQL. It cannot prove node sync or
		// whether the node's UTXO index is enabled, so report both as unknown
		// rather than returning hard-coded success.
		IsUtxoIndexed: false,
		IsSynced:      false,
		NodeStatusKnown: false,
	}

	// Get latest DAA score
	maxDAAScore, err := r.q.GetMaxDAAScore(ctx)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	info.VirtualDAAScore = uint64(maxDAAScore)

	return info, nil
}
