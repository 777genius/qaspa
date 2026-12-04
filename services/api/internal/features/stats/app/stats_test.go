package app_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"

	"github.com/qaspa-org/qaspa/services/api/internal/features/stats/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/stats/domain"
)

// mockStatsRepository is a mock implementation of StatsRepository
type mockStatsRepository struct {
	mock.Mock
}

func (m *mockStatsRepository) GetNetworkStats(ctx context.Context, from, to time.Time) (*domain.NetworkStats, error) {
	args := m.Called(ctx, from, to)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*domain.NetworkStats), args.Error(1)
}

func (m *mockStatsRepository) GetTPSHistory(ctx context.Context, from, to time.Time) ([]domain.MetricPoint, error) {
	args := m.Called(ctx, from, to)
	return args.Get(0).([]domain.MetricPoint), args.Error(1)
}

func (m *mockStatsRepository) GetVolumeHistory(ctx context.Context, from, to time.Time) ([]domain.MetricPoint, error) {
	args := m.Called(ctx, from, to)
	return args.Get(0).([]domain.MetricPoint), args.Error(1)
}

func (m *mockStatsRepository) GetActiveAddressesHistory(ctx context.Context, from, to time.Time) ([]domain.MetricPoint, error) {
	args := m.Called(ctx, from, to)
	return args.Get(0).([]domain.MetricPoint), args.Error(1)
}

// =============================================================================
// GetNetworkStatsUseCase Tests
// =============================================================================

func TestGetNetworkStatsUseCase_Success(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetNetworkStatsUseCase(repo, cache)

	expectedStats := &domain.NetworkStats{
		TPS:             2.5,
		TotalVolume:     1000000000,
		ActiveAddresses: 1234,
		TotalTxCount:    56789,
		TotalBlockCount: 12345,
	}

	repo.On("GetNetworkStats", mock.Anything, mock.Anything, mock.Anything).Return(expectedStats, nil)

	result, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-01",
		To:   "2024-01-07",
	})

	require.NoError(t, err)
	assert.Equal(t, expectedStats.TPS, result.TPS)
	assert.Equal(t, expectedStats.TotalVolume, result.TotalVolume)
	assert.Equal(t, expectedStats.ActiveAddresses, result.ActiveAddresses)
	assert.Equal(t, expectedStats.TotalTxCount, result.TotalTxCount)
	assert.Equal(t, expectedStats.TotalBlockCount, result.TotalBlockCount)
	repo.AssertExpectations(t)
}

func TestGetNetworkStatsUseCase_InvalidFromDate(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetNetworkStatsUseCase(repo, cache)

	_, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "invalid-date",
		To:   "2024-01-07",
	})

	assert.ErrorIs(t, err, domain.ErrInvalidDateFormat)
}

func TestGetNetworkStatsUseCase_InvalidToDate(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetNetworkStatsUseCase(repo, cache)

	_, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-01",
		To:   "2024/01/07",
	})

	assert.ErrorIs(t, err, domain.ErrInvalidDateFormat)
}

func TestGetNetworkStatsUseCase_FromAfterTo(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetNetworkStatsUseCase(repo, cache)

	_, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-31",
		To:   "2024-01-01",
	})

	assert.ErrorIs(t, err, domain.ErrInvalidDateRange)
}

func TestGetNetworkStatsUseCase_DateRangeTooLong(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetNetworkStatsUseCase(repo, cache)

	_, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-01",
		To:   "2024-12-31",
	})

	assert.ErrorIs(t, err, domain.ErrDateRangeTooLong)
}

func TestGetNetworkStatsUseCase_MaxDaysExactly90(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetNetworkStatsUseCase(repo, cache)

	expectedStats := &domain.NetworkStats{TPS: 1.0}
	repo.On("GetNetworkStats", mock.Anything, mock.Anything, mock.Anything).Return(expectedStats, nil)

	// Exactly 90 days should work
	_, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-01",
		To:   "2024-03-31", // 90 days
	})

	require.NoError(t, err)
}

func TestGetNetworkStatsUseCase_CacheHit(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetNetworkStatsUseCase(repo, cache)

	expectedStats := &domain.NetworkStats{TPS: 2.5}
	repo.On("GetNetworkStats", mock.Anything, mock.Anything, mock.Anything).Return(expectedStats, nil).Once()

	// First call - hits DB
	result1, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-01",
		To:   "2024-01-07",
	})
	require.NoError(t, err)
	assert.Equal(t, 2.5, result1.TPS)

	// Second call - from cache (repo should NOT be called again)
	result2, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-01",
		To:   "2024-01-07",
	})
	require.NoError(t, err)
	assert.Equal(t, 2.5, result2.TPS)

	// Verify repo was only called once
	repo.AssertNumberOfCalls(t, "GetNetworkStats", 1)
}

func TestGetNetworkStatsUseCase_NilCache(t *testing.T) {
	repo := new(mockStatsRepository)
	uc := app.NewGetNetworkStatsUseCase(repo, nil) // nil cache

	expectedStats := &domain.NetworkStats{TPS: 3.0}
	repo.On("GetNetworkStats", mock.Anything, mock.Anything, mock.Anything).Return(expectedStats, nil)

	result, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-01",
		To:   "2024-01-07",
	})

	require.NoError(t, err)
	assert.Equal(t, 3.0, result.TPS)
}

func TestGetNetworkStatsUseCase_RepositoryError(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetNetworkStatsUseCase(repo, cache)

	dbError := errors.New("database connection failed")
	repo.On("GetNetworkStats", mock.Anything, mock.Anything, mock.Anything).Return(nil, dbError)

	_, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-01",
		To:   "2024-01-07",
	})

	assert.Error(t, err)
	assert.Contains(t, err.Error(), "database connection failed")
}

func TestGetNetworkStatsUseCase_SameDayRange(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetNetworkStatsUseCase(repo, cache)

	expectedStats := &domain.NetworkStats{TPS: 1.5}
	repo.On("GetNetworkStats", mock.Anything, mock.Anything, mock.Anything).Return(expectedStats, nil)

	// Same day should work
	result, err := uc.Execute(context.Background(), app.GetNetworkStatsInput{
		From: "2024-01-15",
		To:   "2024-01-15",
	})

	require.NoError(t, err)
	assert.Equal(t, 1.5, result.TPS)
}

// =============================================================================
// GetHistoryUseCase Tests
// =============================================================================

func TestGetHistoryUseCase_TPS(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetHistoryUseCase(repo, cache)

	expectedData := []domain.MetricPoint{
		{Date: "2024-01-01", Value: 2.1},
		{Date: "2024-01-02", Value: 2.3},
		{Date: "2024-01-03", Value: 2.5},
	}

	repo.On("GetTPSHistory", mock.Anything, mock.Anything, mock.Anything).Return(expectedData, nil)

	result, err := uc.Execute(context.Background(), app.GetHistoryInput{
		Metric: "tps",
		From:   "2024-01-01",
		To:     "2024-01-03",
	})

	require.NoError(t, err)
	assert.Equal(t, domain.MetricTPS, result.Metric)
	assert.Equal(t, "2024-01-01", result.From)
	assert.Equal(t, "2024-01-03", result.To)
	assert.Len(t, result.Data, 3)
	assert.Equal(t, 2.1, result.Data[0].Value)
	repo.AssertExpectations(t)
}

func TestGetHistoryUseCase_Volume(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetHistoryUseCase(repo, cache)

	expectedData := []domain.MetricPoint{
		{Date: "2024-01-01", Value: 1000000},
		{Date: "2024-01-02", Value: 1500000},
	}

	repo.On("GetVolumeHistory", mock.Anything, mock.Anything, mock.Anything).Return(expectedData, nil)

	result, err := uc.Execute(context.Background(), app.GetHistoryInput{
		Metric: "volume",
		From:   "2024-01-01",
		To:     "2024-01-02",
	})

	require.NoError(t, err)
	assert.Equal(t, domain.MetricVolume, result.Metric)
	assert.Len(t, result.Data, 2)
	repo.AssertExpectations(t)
}

func TestGetHistoryUseCase_ActiveAddresses(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetHistoryUseCase(repo, cache)

	expectedData := []domain.MetricPoint{
		{Date: "2024-01-01", Value: 500},
		{Date: "2024-01-02", Value: 600},
		{Date: "2024-01-03", Value: 550},
	}

	repo.On("GetActiveAddressesHistory", mock.Anything, mock.Anything, mock.Anything).Return(expectedData, nil)

	result, err := uc.Execute(context.Background(), app.GetHistoryInput{
		Metric: "active_addresses",
		From:   "2024-01-01",
		To:     "2024-01-03",
	})

	require.NoError(t, err)
	assert.Equal(t, domain.MetricActiveAddresses, result.Metric)
	assert.Len(t, result.Data, 3)
	repo.AssertExpectations(t)
}

func TestGetHistoryUseCase_InvalidMetric(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetHistoryUseCase(repo, cache)

	tests := []struct {
		name   string
		metric string
	}{
		{"unknown metric", "unknown"},
		{"empty metric", ""},
		{"typo in tps", "TPS"},
		{"invalid metric", "transactions"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := uc.Execute(context.Background(), app.GetHistoryInput{
				Metric: tt.metric,
				From:   "2024-01-01",
				To:     "2024-01-07",
			})
			assert.ErrorIs(t, err, domain.ErrInvalidMetric)
		})
	}
}

func TestGetHistoryUseCase_InvalidDates(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetHistoryUseCase(repo, cache)

	tests := []struct {
		name        string
		from        string
		to          string
		expectedErr error
	}{
		{"invalid from format", "01-01-2024", "2024-01-07", domain.ErrInvalidDateFormat},
		{"invalid to format", "2024-01-01", "01-07-2024", domain.ErrInvalidDateFormat},
		{"from after to", "2024-01-31", "2024-01-01", domain.ErrInvalidDateRange},
		{"range too long", "2024-01-01", "2024-12-31", domain.ErrDateRangeTooLong},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := uc.Execute(context.Background(), app.GetHistoryInput{
				Metric: "tps",
				From:   tt.from,
				To:     tt.to,
			})
			assert.ErrorIs(t, err, tt.expectedErr)
		})
	}
}

func TestGetHistoryUseCase_CacheHit(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetHistoryUseCase(repo, cache)

	expectedData := []domain.MetricPoint{
		{Date: "2024-01-01", Value: 2.0},
	}
	repo.On("GetTPSHistory", mock.Anything, mock.Anything, mock.Anything).Return(expectedData, nil).Once()

	// First call - hits DB
	result1, err := uc.Execute(context.Background(), app.GetHistoryInput{
		Metric: "tps",
		From:   "2024-01-01",
		To:     "2024-01-01",
	})
	require.NoError(t, err)
	assert.Len(t, result1.Data, 1)

	// Second call - from cache
	result2, err := uc.Execute(context.Background(), app.GetHistoryInput{
		Metric: "tps",
		From:   "2024-01-01",
		To:     "2024-01-01",
	})
	require.NoError(t, err)
	assert.Len(t, result2.Data, 1)

	// Verify repo was only called once
	repo.AssertNumberOfCalls(t, "GetTPSHistory", 1)
}

func TestGetHistoryUseCase_DifferentMetricsDifferentCache(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetHistoryUseCase(repo, cache)

	tpsData := []domain.MetricPoint{{Date: "2024-01-01", Value: 1.0}}
	volumeData := []domain.MetricPoint{{Date: "2024-01-01", Value: 1000000}}

	repo.On("GetTPSHistory", mock.Anything, mock.Anything, mock.Anything).Return(tpsData, nil).Once()
	repo.On("GetVolumeHistory", mock.Anything, mock.Anything, mock.Anything).Return(volumeData, nil).Once()

	// Call TPS
	result1, _ := uc.Execute(context.Background(), app.GetHistoryInput{
		Metric: "tps",
		From:   "2024-01-01",
		To:     "2024-01-01",
	})
	assert.Equal(t, domain.MetricTPS, result1.Metric)
	assert.Equal(t, 1.0, result1.Data[0].Value)

	// Call Volume (different metric = different cache key)
	result2, _ := uc.Execute(context.Background(), app.GetHistoryInput{
		Metric: "volume",
		From:   "2024-01-01",
		To:     "2024-01-01",
	})
	assert.Equal(t, domain.MetricVolume, result2.Metric)
	assert.Equal(t, float64(1000000), result2.Data[0].Value)

	// Both methods should be called exactly once
	repo.AssertNumberOfCalls(t, "GetTPSHistory", 1)
	repo.AssertNumberOfCalls(t, "GetVolumeHistory", 1)
}

func TestGetHistoryUseCase_RepositoryError(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetHistoryUseCase(repo, cache)

	dbError := errors.New("query timeout")
	repo.On("GetTPSHistory", mock.Anything, mock.Anything, mock.Anything).Return([]domain.MetricPoint{}, dbError)

	_, err := uc.Execute(context.Background(), app.GetHistoryInput{
		Metric: "tps",
		From:   "2024-01-01",
		To:     "2024-01-07",
	})

	assert.Error(t, err)
	assert.Contains(t, err.Error(), "query timeout")
}

func TestGetHistoryUseCase_EmptyResult(t *testing.T) {
	repo := new(mockStatsRepository)
	cache := app.NewStatsCache(5*time.Minute, 100)
	uc := app.NewGetHistoryUseCase(repo, cache)

	// Empty data is valid
	repo.On("GetTPSHistory", mock.Anything, mock.Anything, mock.Anything).Return([]domain.MetricPoint{}, nil)

	result, err := uc.Execute(context.Background(), app.GetHistoryInput{
		Metric: "tps",
		From:   "2024-01-01",
		To:     "2024-01-07",
	})

	require.NoError(t, err)
	assert.Empty(t, result.Data)
}

// =============================================================================
// StatsCache Tests
// =============================================================================

func TestStatsCache_GetSet(t *testing.T) {
	cache := app.NewStatsCache(5*time.Minute, 100)

	// Set value
	cache.Set("test_key", "test_value")

	// Get value
	value, ok := cache.Get("test_key")
	assert.True(t, ok)
	assert.Equal(t, "test_value", value)
}

func TestStatsCache_GetMissing(t *testing.T) {
	cache := app.NewStatsCache(5*time.Minute, 100)

	value, ok := cache.Get("nonexistent_key")
	assert.False(t, ok)
	assert.Nil(t, value)
}

func TestStatsCache_Expiration(t *testing.T) {
	// Very short TTL for testing
	cache := app.NewStatsCache(10*time.Millisecond, 100)

	cache.Set("test_key", "test_value")

	// Should be available immediately
	value, ok := cache.Get("test_key")
	assert.True(t, ok)
	assert.Equal(t, "test_value", value)

	// Wait for expiration
	time.Sleep(20 * time.Millisecond)

	// Should be expired
	value, ok = cache.Get("test_key")
	assert.False(t, ok)
	assert.Nil(t, value)
}

func TestStatsCache_CacheKey(t *testing.T) {
	tests := []struct {
		prefix   string
		from     string
		to       string
		expected string
	}{
		{"network_stats", "2024-01-01", "2024-01-07", "network_stats:2024-01-01:2024-01-07"},
		{"history:tps", "2024-01-01", "2024-01-01", "history:tps:2024-01-01:2024-01-01"},
	}

	for _, tt := range tests {
		result := app.CacheKey(tt.prefix, tt.from, tt.to)
		assert.Equal(t, tt.expected, result)
	}
}

// =============================================================================
// MetricType Tests
// =============================================================================

func TestMetricType_IsValid(t *testing.T) {
	tests := []struct {
		metric domain.MetricType
		valid  bool
	}{
		{domain.MetricTPS, true},
		{domain.MetricVolume, true},
		{domain.MetricActiveAddresses, true},
		{domain.MetricType("invalid"), false},
		{domain.MetricType(""), false},
		{domain.MetricType("TPS"), false}, // case sensitive
	}

	for _, tt := range tests {
		t.Run(string(tt.metric), func(t *testing.T) {
			assert.Equal(t, tt.valid, tt.metric.IsValid())
		})
	}
}
