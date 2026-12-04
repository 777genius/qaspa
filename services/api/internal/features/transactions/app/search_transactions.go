package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/transactions/domain"
)

// SearchTransactionsUseCase handles searching transactions.
type SearchTransactionsUseCase struct {
	repo TransactionRepository
}

// NewSearchTransactionsUseCase creates a new SearchTransactionsUseCase.
func NewSearchTransactionsUseCase(repo TransactionRepository) *SearchTransactionsUseCase {
	return &SearchTransactionsUseCase{repo: repo}
}

// SearchTransactionsInput represents input for SearchTransactions use case.
type SearchTransactionsInput struct {
	TransactionIDs []string
}

// SearchTransactionsOutput represents output for SearchTransactions use case.
type SearchTransactionsOutput struct {
	Transactions []*domain.Transaction
}

// Execute searches transactions by their IDs.
func (uc *SearchTransactionsUseCase) Execute(ctx context.Context, input SearchTransactionsInput) (*SearchTransactionsOutput, error) {
	if len(input.TransactionIDs) == 0 {
		return &SearchTransactionsOutput{Transactions: []*domain.Transaction{}}, nil
	}

	// Validate bounds to prevent DoS via excessive transaction IDs
	if len(input.TransactionIDs) > domain.MaxTransactionIDs {
		return nil, domain.ErrTooManyTransactions
	}

	txs, err := uc.repo.GetByIDs(ctx, input.TransactionIDs)
	if err != nil {
		return nil, err
	}

	return &SearchTransactionsOutput{
		Transactions: txs,
	}, nil
}
