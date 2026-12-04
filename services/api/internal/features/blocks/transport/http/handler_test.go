package http_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/domain"
	blocksHttp "github.com/qaspa-org/qaspa/services/api/internal/features/blocks/transport/http"
)

// mockBlockRepository is a mock implementation of BlockRepository
type mockBlockRepository struct {
	getByHashFn          func(ctx context.Context, hash string) (*domain.Block, error)
	listRecentFn         func(ctx context.Context, limit, offset int) ([]*domain.Block, error)
	listAfterHashFn      func(ctx context.Context, lowHash string, limit int) ([]*domain.Block, error)
	listFromBlueScoreFn  func(ctx context.Context, blueScore uint64, limit int) ([]*domain.Block, error)
	getParentHashesFn    func(ctx context.Context, blockHash string) ([]string, error)
	getTransactionIDsFn  func(ctx context.Context, blockHash string) ([]string, error)
}

func (m *mockBlockRepository) GetByHash(ctx context.Context, hash string) (*domain.Block, error) {
	if m.getByHashFn != nil {
		return m.getByHashFn(ctx, hash)
	}
	return nil, nil
}

func (m *mockBlockRepository) ListRecent(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
	if m.listRecentFn != nil {
		return m.listRecentFn(ctx, limit, offset)
	}
	return nil, nil
}

func (m *mockBlockRepository) ListAfterHash(ctx context.Context, lowHash string, limit int) ([]*domain.Block, error) {
	if m.listAfterHashFn != nil {
		return m.listAfterHashFn(ctx, lowHash, limit)
	}
	return nil, nil
}

func (m *mockBlockRepository) ListFromBlueScore(ctx context.Context, blueScore uint64, limit int) ([]*domain.Block, error) {
	if m.listFromBlueScoreFn != nil {
		return m.listFromBlueScoreFn(ctx, blueScore, limit)
	}
	return nil, nil
}

func (m *mockBlockRepository) GetParentHashes(ctx context.Context, blockHash string) ([]string, error) {
	if m.getParentHashesFn != nil {
		return m.getParentHashesFn(ctx, blockHash)
	}
	return []string{}, nil
}

func (m *mockBlockRepository) GetTransactionIDs(ctx context.Context, blockHash string) ([]string, error) {
	if m.getTransactionIDsFn != nil {
		return m.getTransactionIDsFn(ctx, blockHash)
	}
	return []string{}, nil
}

// Helper to create test block
func newTestBlock(hash string, daaScore, blueScore uint64) *domain.Block {
	return &domain.Block{
		Hash:                 hash,
		Version:              1,
		DAAScore:             daaScore,
		BlueScore:            blueScore,
		BlueWork:             "abc123",
		Timestamp:            time.Date(2025, 1, 1, 12, 0, 0, 0, time.UTC),
		HashMerkleRoot:       "merkle_root_hash",
		AcceptedIDMerkleRoot: "accepted_merkle",
		UTXOCommitment:       "utxo_commit",
		Bits:                 123456,
		Nonce:                "789",
		Difficulty:           12345.67,
		IsChainBlock:         true,
		ParentHashes:         []string{"parent1", "parent2"},
		TransactionIDs:       []string{"tx1", "tx2", "tx3"},
	}
}

// Valid 64-character hex hash for testing
const validHash = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

// =============================================================================
// GetBlock Tests
// =============================================================================

func TestGetBlock_ValidHash_ReturnsBlock(t *testing.T) {
	// Arrange
	repo := &mockBlockRepository{
		getByHashFn: func(ctx context.Context, hash string) (*domain.Block, error) {
			return newTestBlock(hash, 1000, 500), nil
		},
		getParentHashesFn: func(ctx context.Context, blockHash string) ([]string, error) {
			return []string{"parent1", "parent2"}, nil
		},
		getTransactionIDsFn: func(ctx context.Context, blockHash string) ([]string, error) {
			return []string{"tx1", "tx2"}, nil
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks/"+validHash, nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	require.Equal(t, http.StatusOK, rec.Code)

	var response blocksHttp.BlockDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	assert.Equal(t, validHash, response.VerboseData.Hash)
	assert.Equal(t, "1000", response.Header.DAAScore)
	assert.Equal(t, "500", response.Header.BlueScore)
	assert.True(t, response.VerboseData.IsChainBlock)
	assert.Len(t, response.VerboseData.TransactionIDs, 2)
}

func TestGetBlock_InvalidHash_Returns400(t *testing.T) {
	// Arrange
	repo := &mockBlockRepository{}
	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	testCases := []struct {
		name string
		hash string
	}{
		{"too short", "abc123"},
		{"too long", validHash + "extra"},
		{"non-hex characters", "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/blocks/"+tc.hash, nil)
			rec := httptest.NewRecorder()

			// Act
			router.ServeHTTP(rec, req)

			// Assert
			assert.Equal(t, http.StatusBadRequest, rec.Code)
		})
	}
}

func TestGetBlock_NotFound_Returns404(t *testing.T) {
	// Arrange
	repo := &mockBlockRepository{
		getByHashFn: func(ctx context.Context, hash string) (*domain.Block, error) {
			return nil, nil // Block not found
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks/"+validHash, nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	assert.Equal(t, http.StatusNotFound, rec.Code)
}

func TestGetBlock_IncludeColor_Works(t *testing.T) {
	// Arrange
	color := "blue"
	minerAddr := "kaspa:qz..."
	minerInfo := "TestPool"

	repo := &mockBlockRepository{
		getByHashFn: func(ctx context.Context, hash string) (*domain.Block, error) {
			block := newTestBlock(hash, 1000, 500)
			block.Color = &color
			block.MinerAddress = &minerAddr
			block.MinerInfo = &minerInfo
			return block, nil
		},
		getParentHashesFn: func(ctx context.Context, blockHash string) ([]string, error) {
			return []string{}, nil
		},
		getTransactionIDsFn: func(ctx context.Context, blockHash string) ([]string, error) {
			return []string{}, nil
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks/"+validHash+"?includeColor=true", nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	require.Equal(t, http.StatusOK, rec.Code)

	var response blocksHttp.BlockDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)

	require.NotNil(t, response.Extra)
	assert.Equal(t, "blue", response.Extra.Color)
	assert.Equal(t, "kaspa:qz...", response.Extra.MinerAddress)
	assert.Equal(t, "TestPool", response.Extra.MinerInfo)
}

func TestGetBlock_RepositoryError_Returns500(t *testing.T) {
	// Arrange
	repo := &mockBlockRepository{
		getByHashFn: func(ctx context.Context, hash string) (*domain.Block, error) {
			return nil, errors.New("database connection failed")
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks/"+validHash, nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	assert.Equal(t, http.StatusInternalServerError, rec.Code)
}

func TestGetBlock_ParentAndTxErrors_Returns500(t *testing.T) {
	// This tests the behavior when parent/tx fetch fails but block is found
	// The repository implementation logs errors but continues
	repo := &mockBlockRepository{
		getByHashFn: func(ctx context.Context, hash string) (*domain.Block, error) {
			return newTestBlock(hash, 1000, 500), nil
		},
		getParentHashesFn: func(ctx context.Context, blockHash string) ([]string, error) {
			return nil, errors.New("parent fetch failed")
		},
		getTransactionIDsFn: func(ctx context.Context, blockHash string) ([]string, error) {
			return nil, errors.New("tx fetch failed")
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks/"+validHash, nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert - should return 500 because use case propagates errors
	assert.Equal(t, http.StatusInternalServerError, rec.Code)
}

// =============================================================================
// ListBlocks Tests
// =============================================================================

func TestListBlocks_Default_Returns20Blocks(t *testing.T) {
	// Arrange
	blocks := make([]*domain.Block, 20)
	for i := 0; i < 20; i++ {
		blocks[i] = newTestBlock(validHash, uint64(1000-i), uint64(500-i))
	}

	repo := &mockBlockRepository{
		listRecentFn: func(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
			assert.Equal(t, 20, limit)
			assert.Equal(t, 0, offset)
			return blocks, nil
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks", nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	require.Equal(t, http.StatusOK, rec.Code)

	var response []*blocksHttp.BlockSummaryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)
	assert.Len(t, response, 20)
}

func TestListBlocks_LimitParam_Works(t *testing.T) {
	// Arrange
	blocks := make([]*domain.Block, 5)
	for i := 0; i < 5; i++ {
		blocks[i] = newTestBlock(validHash, uint64(1000-i), uint64(500-i))
	}

	repo := &mockBlockRepository{
		listRecentFn: func(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
			assert.Equal(t, 5, limit)
			return blocks[:limit], nil
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks?limit=5", nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	require.Equal(t, http.StatusOK, rec.Code)

	var response []*blocksHttp.BlockSummaryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)
	assert.Len(t, response, 5)
}

func TestListBlocks_OffsetParam_Works(t *testing.T) {
	// Arrange
	repo := &mockBlockRepository{
		listRecentFn: func(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
			assert.Equal(t, 10, offset)
			return []*domain.Block{newTestBlock(validHash, 990, 490)}, nil
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks?offset=10", nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	require.Equal(t, http.StatusOK, rec.Code)
}

func TestListBlocks_LowHashParam_Works(t *testing.T) {
	// Arrange
	lowHash := "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"

	repo := &mockBlockRepository{
		listAfterHashFn: func(ctx context.Context, hash string, limit int) ([]*domain.Block, error) {
			assert.Equal(t, lowHash, hash)
			return []*domain.Block{
				newTestBlock(validHash, 1001, 501),
				newTestBlock(validHash, 1002, 502),
			}, nil
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks?lowHash="+lowHash, nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	require.Equal(t, http.StatusOK, rec.Code)

	var response []*blocksHttp.BlockSummaryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)
	assert.Len(t, response, 2)
}

func TestListBlocks_EmptyResult_ReturnsEmptyArray(t *testing.T) {
	// Arrange
	repo := &mockBlockRepository{
		listRecentFn: func(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
			return []*domain.Block{}, nil
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks", nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	require.Equal(t, http.StatusOK, rec.Code)

	var response []*blocksHttp.BlockSummaryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)
	assert.Empty(t, response)
}

func TestListBlocks_LimitCappedAt100(t *testing.T) {
	// Arrange
	repo := &mockBlockRepository{
		listRecentFn: func(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
			assert.Equal(t, 100, limit) // Should be capped at 100
			return []*domain.Block{}, nil
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks?limit=500", nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	require.Equal(t, http.StatusOK, rec.Code)
}

func TestListBlocks_RepositoryError_Returns500(t *testing.T) {
	// Arrange
	repo := &mockBlockRepository{
		listRecentFn: func(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
			return nil, errors.New("database error")
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks", nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	assert.Equal(t, http.StatusInternalServerError, rec.Code)
}

func TestListBlocks_BlockSummaryDTO_HasCorrectFields(t *testing.T) {
	// Arrange
	minerAddr := "kaspa:qz12345"
	block := newTestBlock(validHash, 1000, 500)
	block.MinerAddress = &minerAddr
	block.TransactionIDs = []string{"tx1", "tx2", "tx3"}

	repo := &mockBlockRepository{
		listRecentFn: func(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
			return []*domain.Block{block}, nil
		},
	}

	getBlockUC := app.NewGetBlockUseCase(repo)
	listBlocksUC := app.NewListBlocksUseCase(repo)
	listFromBlueScoreUC := app.NewListFromBlueScoreUseCase(repo)
	handler := blocksHttp.NewHandler(getBlockUC, listBlocksUC, listFromBlueScoreUC)

	router := chi.NewRouter()
	handler.RegisterRoutes(router)

	req := httptest.NewRequest(http.MethodGet, "/blocks?limit=1", nil)
	rec := httptest.NewRecorder()

	// Act
	router.ServeHTTP(rec, req)

	// Assert
	require.Equal(t, http.StatusOK, rec.Code)

	var response []*blocksHttp.BlockSummaryDTO
	err := json.NewDecoder(rec.Body).Decode(&response)
	require.NoError(t, err)
	require.Len(t, response, 1)

	dto := response[0]
	assert.Equal(t, validHash, dto.Hash)
	assert.Equal(t, uint64(1000), dto.DAAScore)
	assert.Equal(t, uint64(500), dto.BlueScore)
	assert.True(t, dto.IsChainBlock)
	assert.Equal(t, 3, dto.TxCount)
	assert.Equal(t, "kaspa:qz12345", dto.MinerAddress)
}
