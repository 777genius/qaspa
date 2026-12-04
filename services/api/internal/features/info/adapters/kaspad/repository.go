package kaspad

import (
	"context"
	"sync"
	"time"

	"go.uber.org/zap"

	"github.com/qaspa-org/qaspa/services/api/internal/features/info/app"
	kaspadClient "github.com/qaspa-org/qaspa/services/api/internal/platform/kaspad"
)

// Repository implements HashRateRepository using kaspad RPC.
type Repository struct {
	client *kaspadClient.Client
	logger *zap.Logger

	// Cache for hash rate data
	mu            sync.RWMutex
	cachedRate    uint64
	cacheTime     time.Time
	cacheTTL      time.Duration
}

// NewRepository creates a new kaspad hash rate repository.
func NewRepository(client *kaspadClient.Client, logger *zap.Logger) *Repository {
	return &Repository{
		client:   client,
		logger:   logger,
		cacheTTL: 10 * time.Second, // Cache for 10 seconds
	}
}

var _ app.HashRateRepository = (*Repository)(nil)

// GetNetworkHashRate retrieves the estimated network hash rate from kaspad.
func (r *Repository) GetNetworkHashRate(ctx context.Context, windowSize uint32) (uint64, error) {
	// Check cache
	r.mu.RLock()
	if r.cachedRate > 0 && time.Since(r.cacheTime) < r.cacheTTL {
		rate := r.cachedRate
		r.mu.RUnlock()
		return rate, nil
	}
	r.mu.RUnlock()

	// Fetch from kaspad
	hashRate, err := r.client.GetNetworkHashRate(ctx, windowSize)
	if err != nil {
		r.logger.Error("Failed to get network hash rate", zap.Error(err))
		return 0, err
	}

	// Update cache
	r.mu.Lock()
	r.cachedRate = hashRate
	r.cacheTime = time.Now()
	r.mu.Unlock()

	return hashRate, nil
}
