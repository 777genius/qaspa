package kaspad

import (
	"context"
	"sort"
	"sync"
	"time"

	"go.uber.org/zap"

	"github.com/qaspa-org/qaspa/services/api/internal/features/mempool/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/mempool/domain"
	kaspadClient "github.com/qaspa-org/qaspa/services/api/internal/platform/kaspad"
)

// Repository implements MempoolRepository using kaspad RPC.
type Repository struct {
	client *kaspadClient.Client
	logger *zap.Logger

	// Cache for mempool data - separate times for each cache type
	mu            sync.RWMutex
	cachedInfo    *domain.MempoolInfo
	cachedFee     *domain.FeeEstimate
	infoCacheTime time.Time // Cache time for MempoolInfo
	feeCacheTime  time.Time // Cache time for FeeEstimate
	cacheTTL      time.Duration
}

// NewRepository creates a new kaspad mempool repository.
func NewRepository(client *kaspadClient.Client, logger *zap.Logger) *Repository {
	return &Repository{
		client:   client,
		logger:   logger,
		cacheTTL: 5 * time.Second,
	}
}

var _ app.MempoolRepository = (*Repository)(nil)

// GetMempoolInfo retrieves mempool information from kaspad.
func (r *Repository) GetMempoolInfo(ctx context.Context, limit int, sortBy string, order string) (*domain.MempoolInfo, error) {
	// Check cache
	r.mu.RLock()
	if r.cachedInfo != nil && time.Since(r.infoCacheTime) < r.cacheTTL {
		info := r.sortAndLimit(r.cachedInfo, limit, sortBy, order)
		r.mu.RUnlock()
		return info, nil
	}
	r.mu.RUnlock()

	// Fetch from kaspad
	entries, err := r.client.GetMempoolEntries(ctx)
	if err != nil {
		r.logger.Error("Failed to get mempool entries", zap.Error(err))
		return nil, err
	}

	now := time.Now()
	info := &domain.MempoolInfo{
		Size:         len(entries),
		Transactions: make([]domain.MempoolTransaction, 0, len(entries)),
		LastUpdated:  now,
	}

	var totalFees uint64
	for _, e := range entries {
		feeRate := float64(0)
		if e.Mass > 0 {
			feeRate = float64(e.Fee) / float64(e.Mass)
		}

		tx := domain.MempoolTransaction{
			TxID:         e.TxID,
			Fee:          e.Fee,
			Mass:         e.Mass,
			FeeRate:      feeRate,
			InputsCount:  e.InputsCount,
			OutputsCount: e.OutputsCount,
			TotalAmount:  e.TotalAmount,
			IsOrphan:     e.IsOrphan,
			ReceivedAt:   now, // kaspad doesn't provide this, use current time
		}

		info.Transactions = append(info.Transactions, tx)
		totalFees += e.Fee
	}
	info.TotalFees = totalFees

	// Update cache
	r.mu.Lock()
	r.cachedInfo = info
	r.infoCacheTime = now
	r.mu.Unlock()

	return r.sortAndLimit(info, limit, sortBy, order), nil
}

func (r *Repository) sortAndLimit(info *domain.MempoolInfo, limit int, sortBy, order string) *domain.MempoolInfo {
	// Make a copy for sorting
	result := &domain.MempoolInfo{
		Size:         info.Size,
		TotalFees:    info.TotalFees,
		Transactions: make([]domain.MempoolTransaction, len(info.Transactions)),
		LastUpdated:  info.LastUpdated,
	}
	copy(result.Transactions, info.Transactions)

	// Sort
	switch sortBy {
	case "fee_rate":
		sort.Slice(result.Transactions, func(i, j int) bool {
			if order == "asc" {
				return result.Transactions[i].FeeRate < result.Transactions[j].FeeRate
			}
			return result.Transactions[i].FeeRate > result.Transactions[j].FeeRate
		})
	case "fee":
		sort.Slice(result.Transactions, func(i, j int) bool {
			if order == "asc" {
				return result.Transactions[i].Fee < result.Transactions[j].Fee
			}
			return result.Transactions[i].Fee > result.Transactions[j].Fee
		})
	case "amount":
		sort.Slice(result.Transactions, func(i, j int) bool {
			if order == "asc" {
				return result.Transactions[i].TotalAmount < result.Transactions[j].TotalAmount
			}
			return result.Transactions[i].TotalAmount > result.Transactions[j].TotalAmount
		})
	}

	// Limit
	if limit > 0 && limit < len(result.Transactions) {
		result.Transactions = result.Transactions[:limit]
	}

	return result
}

// percentileIndex safely calculates array index for given percentile.
// Returns valid index in range [0, n-1] for non-empty arrays.
func percentileIndex(n, percentile int) int {
	if n == 0 {
		return 0
	}
	idx := (n * percentile) / 100
	if idx >= n {
		idx = n - 1
	}
	return idx
}

// GetFeeEstimate calculates fee estimates based on mempool analysis.
func (r *Repository) GetFeeEstimate(ctx context.Context) (*domain.FeeEstimate, error) {
	// Check cache
	r.mu.RLock()
	if r.cachedFee != nil && time.Since(r.feeCacheTime) < r.cacheTTL {
		fee := *r.cachedFee
		r.mu.RUnlock()
		return &fee, nil
	}
	r.mu.RUnlock()

	// Get mempool data (no sorting needed - we sort feeRates ourselves)
	info, err := r.GetMempoolInfo(ctx, 0, "", "")
	if err != nil {
		return nil, err
	}

	now := time.Now()

	// Calculate percentiles
	estimate := &domain.FeeEstimate{
		MempoolSize: info.Size,
		LastUpdated: now,
	}

	if len(info.Transactions) == 0 {
		// Empty mempool - use minimum fee
		estimate.Low = 1.0
		estimate.Normal = 1.0
		estimate.High = 1.0
	} else {
		// Sort by fee rate ascending for percentile calculation
		feeRates := make([]float64, len(info.Transactions))
		for i, tx := range info.Transactions {
			feeRates[i] = tx.FeeRate
		}
		sort.Float64s(feeRates)

		n := len(feeRates)
		// Low = 25th percentile (for slower confirmation)
		estimate.Low = feeRates[percentileIndex(n, 25)]
		// Normal = 50th percentile (median)
		estimate.Normal = feeRates[percentileIndex(n, 50)]
		// High = 75th percentile (for faster confirmation)
		estimate.High = feeRates[percentileIndex(n, 75)]

		// Ensure minimum fee rate (1 sompi/gram)
		if estimate.Low < 1.0 {
			estimate.Low = 1.0
		}
		if estimate.Normal < 1.0 {
			estimate.Normal = 1.0
		}
		if estimate.High < 1.0 {
			estimate.High = 1.0
		}
	}

	// Update cache
	r.mu.Lock()
	r.cachedFee = estimate
	r.feeCacheTime = now
	r.mu.Unlock()

	return estimate, nil
}
