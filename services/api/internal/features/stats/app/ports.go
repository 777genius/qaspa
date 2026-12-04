package app

import (
	"context"
	"time"

	"github.com/qaspa-org/qaspa/services/api/internal/features/stats/domain"
)

// StatsRepository provides access to network statistics data.
type StatsRepository interface {
	GetNetworkStats(ctx context.Context, from, to time.Time) (*domain.NetworkStats, error)
	GetTPSHistory(ctx context.Context, from, to time.Time) ([]domain.MetricPoint, error)
	GetVolumeHistory(ctx context.Context, from, to time.Time) ([]domain.MetricPoint, error)
	GetActiveAddressesHistory(ctx context.Context, from, to time.Time) ([]domain.MetricPoint, error)
}
