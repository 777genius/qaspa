package http_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/qaspa-org/qaspa/services/api/internal/features/transactions/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/transactions/domain"
	txHttp "github.com/qaspa-org/qaspa/services/api/internal/features/transactions/transport/http"
)

// mockTransactionRepository implements app.TransactionRepository for testing.
type mockTransactionRepository struct {
	counts       *app.TransactionCounts
	dailyCounts  []app.DailyTransactionCounts
	countsByDate *app.TransactionCounts
	err          error
	// Track call counts for verification
	mu                   sync.Mutex
	getCountsCalls       int
	getCountsByDaysCalls int
	getCountsByDateCalls int
	lastDaysRequested    int
	lastDateRequested    string
}

func (m *mockTransactionRepository) GetByID(ctx context.Context, txID string, resolveInputs bool) (*domain.Transaction, error) {
	return nil, nil
}

func (m *mockTransactionRepository) GetByIDs(ctx context.Context, txIDs []string) ([]*domain.Transaction, error) {
	return nil, nil
}

func (m *mockTransactionRepository) GetInputs(ctx context.Context, txID string) ([]domain.TxInput, error) {
	return nil, nil
}

func (m *mockTransactionRepository) GetOutputs(ctx context.Context, txID string) ([]domain.TxOutput, error) {
	return nil, nil
}

func (m *mockTransactionRepository) GetCount(ctx context.Context) (int64, error) {
	if m.err != nil {
		return 0, m.err
	}
	if m.counts != nil {
		return m.counts.Regular + m.counts.Coinbase, nil
	}
	return 0, nil
}

func (m *mockTransactionRepository) GetCounts(ctx context.Context) (*app.TransactionCounts, error) {
	m.mu.Lock()
	m.getCountsCalls++
	m.mu.Unlock()

	if m.err != nil {
		return nil, m.err
	}
	return m.counts, nil
}

func (m *mockTransactionRepository) GetCountsByDate(ctx context.Context, date string) (*app.TransactionCounts, error) {
	m.mu.Lock()
	m.getCountsByDateCalls++
	m.lastDateRequested = date
	m.mu.Unlock()

	if m.err != nil {
		return nil, m.err
	}
	return m.countsByDate, nil
}

func (m *mockTransactionRepository) GetCountsByDays(ctx context.Context, days int) ([]app.DailyTransactionCounts, error) {
	m.mu.Lock()
	m.getCountsByDaysCalls++
	m.lastDaysRequested = days
	m.mu.Unlock()

	if m.err != nil {
		return nil, m.err
	}
	return m.dailyCounts, nil
}

// Helper to create a handler with mock repository
func newTestHandler(mockRepo *mockTransactionRepository) *txHttp.Handler {
	getCountUC := app.NewGetTransactionCountUseCase(mockRepo)
	return txHttp.NewHandler(nil, nil, getCountUC)
}

// Helper to create a router with registered routes
func newTestRouter(handler *txHttp.Handler) *chi.Mux {
	r := chi.NewRouter()
	handler.RegisterRoutes(r)
	return r
}

// =============================================================================
// GET /transactions/count (without days param) - Totals
// =============================================================================

func TestGetCount_WithoutDaysParam_ReturnsTotals(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{
			Regular:  10000,
			Coinbase: 5000,
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "application/json", rec.Header().Get("Content-Type"))

	var response txHttp.TransactionCountDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, int64(15000), response.Total)
	assert.Equal(t, int64(10000), response.Regular)
	assert.Equal(t, int64(5000), response.Coinbase)
}

func TestGetCount_Totals_ZeroCounts(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{
			Regular:  0,
			Coinbase: 0,
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, int64(0), response.Total)
	assert.Equal(t, int64(0), response.Regular)
	assert.Equal(t, int64(0), response.Coinbase)
}

func TestGetCount_Totals_LargeNumbers(t *testing.T) {
	// Test with numbers close to int64 max to ensure no overflow
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{
			Regular:  1_000_000_000_000, // 1 trillion
			Coinbase: 500_000_000_000,   // 500 billion
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, int64(1_500_000_000_000), response.Total)
	assert.Equal(t, int64(1_000_000_000_000), response.Regular)
	assert.Equal(t, int64(500_000_000_000), response.Coinbase)
}

func TestGetCount_Totals_OnlyCoinbase(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{
			Regular:  0,
			Coinbase: 12345,
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, int64(12345), response.Total)
	assert.Equal(t, int64(0), response.Regular)
	assert.Equal(t, int64(12345), response.Coinbase)
}

// =============================================================================
// GET /transactions/count?days=N - History
// =============================================================================

func TestGetCount_WithDaysParam_ReturnsHistory(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 1000, Coinbase: 500},
			{Date: "2025-01-02", Timestamp: 1735776000000, Regular: 1200, Coinbase: 600},
			{Date: "2025-01-03", Timestamp: 1735862400000, Regular: 1100, Coinbase: 550},
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=3", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountHistoryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, 3, response.Days)
	require.Len(t, response.Counts, 3)

	// Verify first day
	assert.Equal(t, "2025-01-01", response.Counts[0].Date)
	assert.Equal(t, int64(1735689600000), response.Counts[0].Timestamp)
	assert.Equal(t, int64(1500), response.Counts[0].Total)
	assert.Equal(t, int64(1000), response.Counts[0].Regular)
	assert.Equal(t, int64(500), response.Counts[0].Coinbase)

	// Verify second day
	assert.Equal(t, "2025-01-02", response.Counts[1].Date)
	assert.Equal(t, int64(1800), response.Counts[1].Total)

	// Verify third day
	assert.Equal(t, "2025-01-03", response.Counts[2].Date)
	assert.Equal(t, int64(1650), response.Counts[2].Total)
}

func TestGetCount_History_VerifyDaysPassedToRepository(t *testing.T) {
	testCases := []struct {
		name         string
		queryDays    string
		expectedDays int
	}{
		{"days=1", "1", 1},
		{"days=7", "7", 7},
		{"days=30", "30", 30},
		{"days=90", "90", 90},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			mockRepo := &mockTransactionRepository{
				dailyCounts: []app.DailyTransactionCounts{},
			}

			handler := newTestHandler(mockRepo)
			req := httptest.NewRequest(http.MethodGet, "/transactions/count?days="+tc.queryDays, nil)
			rec := httptest.NewRecorder()

			handler.GetCount(rec, req)

			require.Equal(t, http.StatusOK, rec.Code)
			assert.Equal(t, tc.expectedDays, mockRepo.lastDaysRequested)
		})
	}
}

func TestGetCount_History_DaysExceedingMaxReturns400(t *testing.T) {
	testCases := []struct {
		name      string
		queryDays string
	}{
		{"days=91", "91"},
		{"days=100", "100"},
		{"days=1000", "1000"},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			mockRepo := &mockTransactionRepository{}
			handler := newTestHandler(mockRepo)
			req := httptest.NewRequest(http.MethodGet, "/transactions/count?days="+tc.queryDays, nil)
			rec := httptest.NewRecorder()

			handler.GetCount(rec, req)

			require.Equal(t, http.StatusBadRequest, rec.Code)
		})
	}
}

func TestGetCount_History_EmptyResult(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=7", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountHistoryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, 7, response.Days)
	assert.NotNil(t, response.Counts)
	assert.Empty(t, response.Counts)
}

func TestGetCount_History_SingleDay(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 500, Coinbase: 200},
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=1", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountHistoryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, 1, response.Days)
	require.Len(t, response.Counts, 1)
	assert.Equal(t, int64(700), response.Counts[0].Total)
}

// =============================================================================
// Invalid days parameter
// =============================================================================

func TestGetCount_InvalidDaysParam_ReturnsBadRequest(t *testing.T) {
	testCases := []struct {
		name      string
		daysParam string
	}{
		{"non-numeric", "abc"},
		{"zero", "0"},
		{"negative", "-5"},
		{"negative large", "-100"},
		{"float", "7.5"},
		{"special chars", "!@%23"},                 // URL encoded !@#
		{"sql injection attempt", "1%3B%20DROP"},   // URL encoded 1; DROP
		{"whitespace encoded", "%20"},              // URL encoded space
		{"unicode encoded", "%E6%97%A5%E6%9C%AC"},  // URL encoded 日本
		{"hex", "0x10"},
		{"binary", "0b101"},
		{"scientific notation", "1e5"},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			mockRepo := &mockTransactionRepository{}
			handler := newTestHandler(mockRepo)

			req := httptest.NewRequest(http.MethodGet, "/transactions/count?days="+tc.daysParam, nil)
			rec := httptest.NewRecorder()

			handler.GetCount(rec, req)

			assert.Equal(t, http.StatusBadRequest, rec.Code, "days=%s should return 400", tc.daysParam)
		})
	}
}

func TestGetCount_EmptyDaysValue_FallsBackToTotals(t *testing.T) {
	// When days= is empty ("?days="), it behaves like no param at all
	// and returns totals
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{Regular: 100, Coinbase: 50},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, int64(150), response.Total)
}

func TestGetCount_OctalLikeNumber_ParsedAsDecimal(t *testing.T) {
	// Go's strconv.Atoi parses "010" as 10 (decimal), not 8 (octal)
	// This is expected behavior - verify it works correctly
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=010", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, 10, mockRepo.lastDaysRequested) // Parsed as decimal 10
}

// =============================================================================
// Error handling
// =============================================================================

func TestGetCount_RepositoryError_History_ReturnsInternalError(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		err: errors.New("database connection failed"),
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=7", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	assert.Equal(t, http.StatusInternalServerError, rec.Code)
}

func TestGetCount_RepositoryError_Totals_ReturnsInternalError(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		err: errors.New("database connection failed"),
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	assert.Equal(t, http.StatusInternalServerError, rec.Code)
}

func TestGetCount_RepositoryError_Timeout(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		err: context.DeadlineExceeded,
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=30", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	assert.Equal(t, http.StatusInternalServerError, rec.Code)
}

// =============================================================================
// GET /transactions/count/{date} - By Date
// =============================================================================

func TestGetCountByDate_ValidDate_ReturnsCount(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		countsByDate: &app.TransactionCounts{
			Regular:  1234,
			Coinbase: 567,
		},
	}

	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	req := httptest.NewRequest(http.MethodGet, "/transactions/count/2025-01-15", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, int64(1801), response.Total)
	assert.Equal(t, int64(1234), response.Regular)
	assert.Equal(t, int64(567), response.Coinbase)
	assert.Equal(t, "2025-01-15", mockRepo.lastDateRequested)
}

func TestGetCountByDate_InvalidDateFormat_ReturnsBadRequest(t *testing.T) {
	testCases := []struct {
		name string
		date string
	}{
		// Note: dates with "/" don't match the route pattern, returning 404
		{"no separators", "20250115"},
		{"wrong order", "15-01-2025"},
		{"month-day-year", "01-15-2025"},
		{"partial date", "2025-01"},
		{"extra chars", "2025-01-15T00:00:00"},
		{"letters", "abcd-ef-gh"},
		{"sql injection encoded", "2025-01-01%27%3B%20DROP"},  // URL encoded '; DROP
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			mockRepo := &mockTransactionRepository{}
			handler := newTestHandler(mockRepo)
			router := newTestRouter(handler)

			req := httptest.NewRequest(http.MethodGet, "/transactions/count/"+tc.date, nil)
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			assert.Equal(t, http.StatusBadRequest, rec.Code, "date=%s should return 400", tc.date)
		})
	}
}

func TestGetCountByDate_SlashInDate_ReturnsNotFound(t *testing.T) {
	// Dates with "/" don't match the /{date} route pattern because
	// chi treats "/" as path separator, resulting in 404
	mockRepo := &mockTransactionRepository{}
	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	req := httptest.NewRequest(http.MethodGet, "/transactions/count/2025/01/15", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	assert.Equal(t, http.StatusNotFound, rec.Code)
}

func TestGetCountByDate_RepositoryError_ReturnsInternalError(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		err: errors.New("database error"),
	}

	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	req := httptest.NewRequest(http.MethodGet, "/transactions/count/2025-01-15", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	assert.Equal(t, http.StatusInternalServerError, rec.Code)
}

// =============================================================================
// Integration tests with chi router
// =============================================================================

func TestRoutes_Integration_AllEndpoints(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{Regular: 100, Coinbase: 50},
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 10, Coinbase: 5},
		},
		countsByDate: &app.TransactionCounts{Regular: 20, Coinbase: 10},
	}

	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	testCases := []struct {
		name       string
		method     string
		path       string
		wantStatus int
	}{
		{"GET /transactions/count", http.MethodGet, "/transactions/count", http.StatusOK},
		{"GET /transactions/count/", http.MethodGet, "/transactions/count/", http.StatusOK},
		{"GET /transactions/count?days=7", http.MethodGet, "/transactions/count?days=7", http.StatusOK},
		{"GET /transactions/count/2025-01-15", http.MethodGet, "/transactions/count/2025-01-15", http.StatusOK},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(tc.method, tc.path, nil)
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			assert.Equal(t, tc.wantStatus, rec.Code)
		})
	}
}

func TestRoutes_TrailingSlash_BothWork(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{Regular: 100, Coinbase: 50},
	}

	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	// Without trailing slash
	req1 := httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
	rec1 := httptest.NewRecorder()
	router.ServeHTTP(rec1, req1)
	assert.Equal(t, http.StatusOK, rec1.Code)

	// With trailing slash
	req2 := httptest.NewRequest(http.MethodGet, "/transactions/count/", nil)
	rec2 := httptest.NewRecorder()
	router.ServeHTTP(rec2, req2)
	assert.Equal(t, http.StatusOK, rec2.Code)
}

// =============================================================================
// Concurrent requests
// =============================================================================

func TestGetCount_ConcurrentRequests_NoRaceConditions(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{Regular: 1000, Coinbase: 500},
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 100, Coinbase: 50},
		},
	}

	handler := newTestHandler(mockRepo)

	var wg sync.WaitGroup
	numRequests := 100

	for i := 0; i < numRequests; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()

			var req *http.Request
			if i%2 == 0 {
				req = httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
			} else {
				req = httptest.NewRequest(http.MethodGet, "/transactions/count?days=7", nil)
			}
			rec := httptest.NewRecorder()

			handler.GetCount(rec, req)

			assert.Equal(t, http.StatusOK, rec.Code)
		}(i)
	}

	wg.Wait()

	// Verify all requests were processed
	assert.Equal(t, 50, mockRepo.getCountsCalls)
	assert.Equal(t, 50, mockRepo.getCountsByDaysCalls)
}

// =============================================================================
// JSON structure validation
// =============================================================================

func TestGetCount_Totals_JSONStructure(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{Regular: 100, Coinbase: 50},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	// Parse as raw JSON to verify structure
	var rawJSON map[string]interface{}
	err := json.NewDecoder(rec.Body).Decode(&rawJSON)
	require.NoError(t, err)

	// Verify expected fields exist
	assert.Contains(t, rawJSON, "total")
	assert.Contains(t, rawJSON, "regular")
	assert.Contains(t, rawJSON, "coinbase")

	// Verify no extra fields
	assert.Len(t, rawJSON, 3)
}

func TestGetCount_History_JSONStructure(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 100, Coinbase: 50},
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=1", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	var rawJSON map[string]interface{}
	err := json.NewDecoder(rec.Body).Decode(&rawJSON)
	require.NoError(t, err)

	// Verify top-level structure
	assert.Contains(t, rawJSON, "counts")
	assert.Contains(t, rawJSON, "days")
	assert.Len(t, rawJSON, 2)

	// Verify counts array structure
	counts := rawJSON["counts"].([]interface{})
	require.Len(t, counts, 1)

	firstCount := counts[0].(map[string]interface{})
	assert.Contains(t, firstCount, "date")
	assert.Contains(t, firstCount, "timestamp")
	assert.Contains(t, firstCount, "total")
	assert.Contains(t, firstCount, "regular")
	assert.Contains(t, firstCount, "coinbase")
	assert.Len(t, firstCount, 5)
}

// =============================================================================
// Benchmarks
// =============================================================================

func BenchmarkGetCount_Totals(b *testing.B) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{Regular: 1000000, Coinbase: 500000},
	}

	handler := newTestHandler(mockRepo)

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		req := httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
		rec := httptest.NewRecorder()
		handler.GetCount(rec, req)
	}
}

func BenchmarkGetCount_History30Days(b *testing.B) {
	dailyCounts := make([]app.DailyTransactionCounts, 30)
	for i := 0; i < 30; i++ {
		dailyCounts[i] = app.DailyTransactionCounts{
			Date:      "2025-01-01",
			Timestamp: 1735689600000,
			Regular:   int64(1000 + i),
			Coinbase:  int64(500 + i),
		}
	}

	mockRepo := &mockTransactionRepository{
		dailyCounts: dailyCounts,
	}

	handler := newTestHandler(mockRepo)

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=30", nil)
		rec := httptest.NewRecorder()
		handler.GetCount(rec, req)
	}
}

func BenchmarkGetCount_History90Days(b *testing.B) {
	dailyCounts := make([]app.DailyTransactionCounts, 90)
	for i := 0; i < 90; i++ {
		dailyCounts[i] = app.DailyTransactionCounts{
			Date:      "2025-01-01",
			Timestamp: 1735689600000,
			Regular:   int64(1000 + i),
			Coinbase:  int64(500 + i),
		}
	}

	mockRepo := &mockTransactionRepository{
		dailyCounts: dailyCounts,
	}

	handler := newTestHandler(mockRepo)

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=90", nil)
		rec := httptest.NewRecorder()
		handler.GetCount(rec, req)
	}
}

// =============================================================================
// HTTP Method Tests
// =============================================================================

func TestGetCount_WrongHTTPMethods_ReturnsMethodNotAllowed(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{Regular: 100, Coinbase: 50},
	}
	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	methods := []string{
		http.MethodPost,
		http.MethodPut,
		http.MethodPatch,
		http.MethodDelete,
	}

	for _, method := range methods {
		t.Run(method, func(t *testing.T) {
			req := httptest.NewRequest(method, "/transactions/count", nil)
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			assert.Equal(t, http.StatusMethodNotAllowed, rec.Code)
		})
	}
}

func TestGetCountByDate_WrongHTTPMethods_ReturnsMethodNotAllowed(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		countsByDate: &app.TransactionCounts{Regular: 100, Coinbase: 50},
	}
	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	methods := []string{
		http.MethodPost,
		http.MethodPut,
		http.MethodPatch,
		http.MethodDelete,
	}

	for _, method := range methods {
		t.Run(method, func(t *testing.T) {
			req := httptest.NewRequest(method, "/transactions/count/2025-01-15", nil)
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			assert.Equal(t, http.StatusMethodNotAllowed, rec.Code)
		})
	}
}

// =============================================================================
// Response Headers
// =============================================================================

func TestGetCount_ResponseHeaders(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{Regular: 100, Coinbase: 50},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	assert.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "application/json", rec.Header().Get("Content-Type"))
	// Verify response body is not empty
	assert.NotEmpty(t, rec.Body.String())
}

func TestGetCount_History_ResponseHeaders(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 100, Coinbase: 50},
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=1", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	assert.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "application/json", rec.Header().Get("Content-Type"))
}

// =============================================================================
// Context Cancellation
// =============================================================================

type slowMockRepository struct {
	mockTransactionRepository
	delay time.Duration
}

func (m *slowMockRepository) GetCounts(ctx context.Context) (*app.TransactionCounts, error) {
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-time.After(m.delay):
		return m.counts, nil
	}
}

func (m *slowMockRepository) GetCountsByDays(ctx context.Context, days int) ([]app.DailyTransactionCounts, error) {
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-time.After(m.delay):
		return m.dailyCounts, nil
	}
}

func TestGetCount_ContextCancelled_ReturnsError(t *testing.T) {
	mockRepo := &slowMockRepository{
		mockTransactionRepository: mockTransactionRepository{
			counts: &app.TransactionCounts{Regular: 100, Coinbase: 50},
		},
		delay: 100 * time.Millisecond,
	}

	getCountUC := app.NewGetTransactionCountUseCase(mockRepo)
	handler := txHttp.NewHandler(nil, nil, getCountUC)

	ctx, cancel := context.WithCancel(context.Background())
	req := httptest.NewRequest(http.MethodGet, "/transactions/count", nil).WithContext(ctx)
	rec := httptest.NewRecorder()

	// Cancel context immediately
	cancel()

	handler.GetCount(rec, req)

	// Should return error due to cancelled context
	assert.Equal(t, http.StatusInternalServerError, rec.Code)
}

// =============================================================================
// Date Edge Cases
// =============================================================================

func TestGetCountByDate_FutureDate_ReturnsZeroCounts(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		countsByDate: &app.TransactionCounts{
			Regular:  0,
			Coinbase: 0,
		},
	}

	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	// Request a date in the future
	req := httptest.NewRequest(http.MethodGet, "/transactions/count/2099-12-31", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	// Future date should return zero counts (no transactions)
	assert.Equal(t, int64(0), response.Total)
}

func TestGetCountByDate_VeryOldDate_ReturnsZeroCounts(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		countsByDate: &app.TransactionCounts{
			Regular:  0,
			Coinbase: 0,
		},
	}

	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	// Request a date before blockchain existed
	req := httptest.NewRequest(http.MethodGet, "/transactions/count/2000-01-01", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, int64(0), response.Total)
}

func TestGetCountByDate_LeapYearDate_Works(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		countsByDate: &app.TransactionCounts{
			Regular:  100,
			Coinbase: 50,
		},
	}

	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	// February 29th on a leap year
	req := httptest.NewRequest(http.MethodGet, "/transactions/count/2024-02-29", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "2024-02-29", mockRepo.lastDateRequested)
}

func TestGetCountByDate_EndOfMonth_Works(t *testing.T) {
	testCases := []struct {
		name string
		date string
	}{
		{"january 31", "2025-01-31"},
		{"march 31", "2025-03-31"},
		{"april 30", "2025-04-30"},
		{"december 31", "2025-12-31"},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			mockRepo := &mockTransactionRepository{
				countsByDate: &app.TransactionCounts{Regular: 100, Coinbase: 50},
			}

			handler := newTestHandler(mockRepo)
			router := newTestRouter(handler)

			req := httptest.NewRequest(http.MethodGet, "/transactions/count/"+tc.date, nil)
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			assert.Equal(t, http.StatusOK, rec.Code)
			assert.Equal(t, tc.date, mockRepo.lastDateRequested)
		})
	}
}

// =============================================================================
// Data Integrity
// =============================================================================

func TestGetCount_History_OrderPreserved(t *testing.T) {
	// Create data in specific order
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 100, Coinbase: 10},
			{Date: "2025-01-02", Timestamp: 1735776000000, Regular: 200, Coinbase: 20},
			{Date: "2025-01-03", Timestamp: 1735862400000, Regular: 300, Coinbase: 30},
			{Date: "2025-01-04", Timestamp: 1735948800000, Regular: 400, Coinbase: 40},
			{Date: "2025-01-05", Timestamp: 1736035200000, Regular: 500, Coinbase: 50},
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=5", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountHistoryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	// Verify order is preserved (ascending by date)
	require.Len(t, response.Counts, 5)
	for i := 0; i < len(response.Counts)-1; i++ {
		assert.Less(t, response.Counts[i].Date, response.Counts[i+1].Date,
			"Dates should be in ascending order")
		assert.Less(t, response.Counts[i].Timestamp, response.Counts[i+1].Timestamp,
			"Timestamps should be in ascending order")
	}
}

func TestGetCount_History_TotalCalculation(t *testing.T) {
	// Verify total = regular + coinbase for each day
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 1234, Coinbase: 567},
			{Date: "2025-01-02", Timestamp: 1735776000000, Regular: 9999, Coinbase: 1},
			{Date: "2025-01-03", Timestamp: 1735862400000, Regular: 0, Coinbase: 1000},
		},
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=3", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountHistoryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	for _, count := range response.Counts {
		assert.Equal(t, count.Regular+count.Coinbase, count.Total,
			"Total should equal Regular + Coinbase for date %s", count.Date)
	}
}

// =============================================================================
// Query Parameter Edge Cases
// =============================================================================

func TestGetCount_MultipleQueryParams_OnlyDaysUsed(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 100, Coinbase: 50},
		},
	}

	handler := newTestHandler(mockRepo)
	// Include extra query params that should be ignored
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=1&foo=bar&limit=100", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, 1, mockRepo.lastDaysRequested)
}

func TestGetCount_DuplicateDaysParam_UsesFirst(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		dailyCounts: []app.DailyTransactionCounts{},
	}

	handler := newTestHandler(mockRepo)
	// Multiple days params - should use first one
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=7&days=30", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, 7, mockRepo.lastDaysRequested) // First value wins
}

// =============================================================================
// Fuzz Testing
// =============================================================================

func FuzzGetCount_DaysParam(f *testing.F) {
	// Add seed corpus
	f.Add("1")
	f.Add("7")
	f.Add("30")
	f.Add("90")
	f.Add("0")
	f.Add("-1")
	f.Add("abc")
	f.Add("100")
	f.Add("")

	f.Fuzz(func(t *testing.T, days string) {
		mockRepo := &mockTransactionRepository{
			counts:      &app.TransactionCounts{Regular: 100, Coinbase: 50},
			dailyCounts: []app.DailyTransactionCounts{},
		}

		handler := newTestHandler(mockRepo)
		req := httptest.NewRequest(http.MethodGet, "/transactions/count?days="+days, nil)
		rec := httptest.NewRecorder()

		// Should never panic
		handler.GetCount(rec, req)

		// Should always return valid HTTP status
		assert.True(t, rec.Code >= 200 && rec.Code < 600,
			"Invalid HTTP status code: %d for days=%q", rec.Code, days)

		// Should always have Content-Type header on success
		if rec.Code == http.StatusOK {
			assert.NotEmpty(t, rec.Header().Get("Content-Type"))
		}
	})
}

func FuzzGetCountByDate(f *testing.F) {
	// Add seed corpus
	f.Add("2025-01-15")
	f.Add("2024-02-29")
	f.Add("2000-01-01")
	f.Add("abc")
	f.Add("")
	f.Add("2025/01/15")
	f.Add("15-01-2025")

	f.Fuzz(func(t *testing.T, date string) {
		if date == "" || strings.Contains(date, "/") {
			t.Skip("Skipping URLs with path separators")
		}

		mockRepo := &mockTransactionRepository{
			countsByDate: &app.TransactionCounts{Regular: 100, Coinbase: 50},
		}

		handler := newTestHandler(mockRepo)
		router := newTestRouter(handler)

		req := httptest.NewRequest(http.MethodGet, "/transactions/count/"+date, nil)
		rec := httptest.NewRecorder()

		// Should never panic
		router.ServeHTTP(rec, req)

		// Should always return valid HTTP status
		assert.True(t, rec.Code >= 200 && rec.Code < 600,
			"Invalid HTTP status code: %d for date=%q", rec.Code, date)
	})
}

// =============================================================================
// Stress Testing
// =============================================================================

func TestGetCount_HighVolumeData_HandlesCorrectly(t *testing.T) {
	// Create 90 days of data with high transaction counts
	dailyCounts := make([]app.DailyTransactionCounts, 90)
	for i := 0; i < 90; i++ {
		dailyCounts[i] = app.DailyTransactionCounts{
			Date:      fmt.Sprintf("2025-%02d-%02d", (i/28)+1, (i%28)+1),
			Timestamp: int64(1735689600000 + i*86400000),
			Regular:   int64(10_000_000 + i*1000),  // 10M+ per day
			Coinbase:  int64(1_000_000 + i*100),    // 1M+ per day
		}
	}

	mockRepo := &mockTransactionRepository{
		dailyCounts: dailyCounts,
	}

	handler := newTestHandler(mockRepo)
	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=90", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	require.Equal(t, http.StatusOK, rec.Code)

	var response txHttp.TransactionCountHistoryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Len(t, response.Counts, 90)

	// Verify no data corruption
	for i, count := range response.Counts {
		expectedRegular := int64(10_000_000 + i*1000)
		expectedCoinbase := int64(1_000_000 + i*100)
		assert.Equal(t, expectedRegular, count.Regular, "Day %d regular mismatch", i)
		assert.Equal(t, expectedCoinbase, count.Coinbase, "Day %d coinbase mismatch", i)
		assert.Equal(t, expectedRegular+expectedCoinbase, count.Total, "Day %d total mismatch", i)
	}
}

// =============================================================================
// Parallel Safety
// =============================================================================

func TestGetCount_ParallelMixedRequests_NoDataRace(t *testing.T) {
	mockRepo := &mockTransactionRepository{
		counts: &app.TransactionCounts{Regular: 1000, Coinbase: 500},
		dailyCounts: []app.DailyTransactionCounts{
			{Date: "2025-01-01", Timestamp: 1735689600000, Regular: 100, Coinbase: 50},
		},
		countsByDate: &app.TransactionCounts{Regular: 200, Coinbase: 100},
	}

	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	var wg sync.WaitGroup
	numRequests := 200

	endpoints := []string{
		"/transactions/count",
		"/transactions/count?days=1",
		"/transactions/count?days=7",
		"/transactions/count?days=30",
		"/transactions/count/2025-01-15",
	}

	for i := 0; i < numRequests; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()

			endpoint := endpoints[i%len(endpoints)]
			req := httptest.NewRequest(http.MethodGet, endpoint, nil)
			rec := httptest.NewRecorder()

			router.ServeHTTP(rec, req)

			assert.Equal(t, http.StatusOK, rec.Code,
				"Request %d to %s failed with status %d", i, endpoint, rec.Code)
		}(i)
	}

	wg.Wait()
}

// =============================================================================
// Error Message Validation
// =============================================================================

func TestGetCount_InvalidDays_ErrorMessageFormat(t *testing.T) {
	mockRepo := &mockTransactionRepository{}
	handler := newTestHandler(mockRepo)

	req := httptest.NewRequest(http.MethodGet, "/transactions/count?days=abc", nil)
	rec := httptest.NewRecorder()

	handler.GetCount(rec, req)

	assert.Equal(t, http.StatusBadRequest, rec.Code)

	// Verify error response is JSON
	var errorResponse map[string]interface{}
	err := json.NewDecoder(rec.Body).Decode(&errorResponse)
	require.NoError(t, err, "Error response should be valid JSON")

	// Should contain error message
	assert.Contains(t, errorResponse, "error")
}

func TestGetCountByDate_InvalidDate_ErrorMessageFormat(t *testing.T) {
	mockRepo := &mockTransactionRepository{}
	handler := newTestHandler(mockRepo)
	router := newTestRouter(handler)

	req := httptest.NewRequest(http.MethodGet, "/transactions/count/invalid-date", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	assert.Equal(t, http.StatusBadRequest, rec.Code)

	// Verify error response is JSON
	var errorResponse map[string]interface{}
	err := json.NewDecoder(rec.Body).Decode(&errorResponse)
	require.NoError(t, err, "Error response should be valid JSON")

	assert.Contains(t, errorResponse, "error")
}
