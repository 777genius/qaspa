package app

import (
	"context"
)

// GetTransactionCountUseCase handles getting transaction count.
type GetTransactionCountUseCase struct {
	repo TransactionRepository
}

// NewGetTransactionCountUseCase creates a new GetTransactionCountUseCase.
func NewGetTransactionCountUseCase(repo TransactionRepository) *GetTransactionCountUseCase {
	return &GetTransactionCountUseCase{repo: repo}
}

// Execute gets the total count of accepted transactions.
func (uc *GetTransactionCountUseCase) Execute(ctx context.Context) (int64, error) {
	return uc.repo.GetCount(ctx)
}

// ExecuteCounts gets regular and coinbase transaction counts separately.
func (uc *GetTransactionCountUseCase) ExecuteCounts(ctx context.Context) (*TransactionCounts, error) {
	return uc.repo.GetCounts(ctx)
}

// ExecuteCountsByDate gets transaction counts for a specific date.
func (uc *GetTransactionCountUseCase) ExecuteCountsByDate(ctx context.Context, date string) (*TransactionCounts, error) {
	return uc.repo.GetCountsByDate(ctx, date)
}

// ExecuteCountsByDays gets transaction counts grouped by day for the last N days.
func (uc *GetTransactionCountUseCase) ExecuteCountsByDays(ctx context.Context, days int) ([]DailyTransactionCounts, error) {
	return uc.repo.GetCountsByDays(ctx, days)
}
