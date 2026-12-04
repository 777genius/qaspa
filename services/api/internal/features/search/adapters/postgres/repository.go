package postgres

import (
	"context"

	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
)

// Repository provides optimized search queries using sqlc.
type Repository struct {
	q *sqlcdb.Queries
}

// NewRepository creates a new search Repository.
func NewRepository(q *sqlcdb.Queries) *Repository {
	return &Repository{q: q}
}

// ExistsByHash checks if a block exists by hash (fast EXISTS query).
func (r *Repository) ExistsByHash(ctx context.Context, hash string) (bool, error) {
	return r.q.ExistsByBlockHash(ctx, hash)
}

// ExistsByID checks if a transaction exists by ID (fast EXISTS query).
func (r *Repository) ExistsByID(ctx context.Context, txID string) (bool, error) {
	return r.q.ExistsByTransactionID(ctx, txID)
}

// HasActivity checks if an address has any activity (UTXOs or transactions).
// Uses separate EXISTS queries for short-circuit evaluation.
func (r *Repository) HasActivity(ctx context.Context, address string) (bool, error) {
	// Check UTXO first (usually faster)
	hasUTXO, err := r.q.HasAddressUTXO(ctx, address)
	if err != nil {
		return false, err
	}
	if hasUTXO {
		return true, nil
	}

	// Check transaction history
	return r.q.HasAddressTransaction(ctx, address)
}
