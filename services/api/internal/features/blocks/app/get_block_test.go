package app_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"

	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/app"
	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/domain"
)

// mockBlockRepo is a mock implementation of BlockRepository
type mockBlockRepo struct {
	mock.Mock
}

func (m *mockBlockRepo) GetByHash(ctx context.Context, hash string) (*domain.Block, error) {
	args := m.Called(ctx, hash)
	if args.Get(0) == nil {
		return nil, args.Error(1)
	}
	return args.Get(0).(*domain.Block), args.Error(1)
}

func (m *mockBlockRepo) ListRecent(ctx context.Context, limit, offset int) ([]*domain.Block, error) {
	args := m.Called(ctx, limit, offset)
	return args.Get(0).([]*domain.Block), args.Error(1)
}

func (m *mockBlockRepo) GetParentHashes(ctx context.Context, hash string) ([]string, error) {
	args := m.Called(ctx, hash)
	return args.Get(0).([]string), args.Error(1)
}

func (m *mockBlockRepo) GetTransactionIDs(ctx context.Context, hash string) ([]string, error) {
	args := m.Called(ctx, hash)
	return args.Get(0).([]string), args.Error(1)
}

func (m *mockBlockRepo) ListAfterHash(ctx context.Context, lowHash string, limit int) ([]*domain.Block, error) {
	args := m.Called(ctx, lowHash, limit)
	return args.Get(0).([]*domain.Block), args.Error(1)
}

func (m *mockBlockRepo) ListFromBlueScore(ctx context.Context, blueScore uint64, limit int) ([]*domain.Block, error) {
	args := m.Called(ctx, blueScore, limit)
	return args.Get(0).([]*domain.Block), args.Error(1)
}

func TestGetBlockUseCase_Success(t *testing.T) {
	// Arrange
	repo := new(mockBlockRepo)
	uc := app.NewGetBlockUseCase(repo)

	hash := "abcd1234567890abcd1234567890abcd1234567890abcd1234567890abcd1234"
	expectedBlock := &domain.Block{
		Hash:      hash,
		DAAScore:  12345,
		BlueScore: 12340,
		Timestamp: time.Unix(1703001234, 567000000),
	}
	parentHashes := []string{"parent1", "parent2"}
	txIDs := []string{"tx1", "tx2", "tx3"}

	repo.On("GetByHash", mock.Anything, hash).Return(expectedBlock, nil)
	repo.On("GetParentHashes", mock.Anything, hash).Return(parentHashes, nil)
	repo.On("GetTransactionIDs", mock.Anything, hash).Return(txIDs, nil)

	// Act
	result, err := uc.Execute(context.Background(), app.GetBlockInput{
		Hash: hash,
	})

	// Assert
	require.NoError(t, err)
	assert.Equal(t, expectedBlock.DAAScore, result.DAAScore)
	assert.Equal(t, parentHashes, result.ParentHashes)
	assert.Equal(t, txIDs, result.TransactionIDs)
	repo.AssertExpectations(t)
}

func TestGetBlockUseCase_NotFound(t *testing.T) {
	// Arrange
	repo := new(mockBlockRepo)
	uc := app.NewGetBlockUseCase(repo)

	hash := "0000000000000000000000000000000000000000000000000000000000000000"

	repo.On("GetByHash", mock.Anything, hash).Return(nil, nil)

	// Act
	_, err := uc.Execute(context.Background(), app.GetBlockInput{
		Hash: hash,
	})

	// Assert
	assert.ErrorIs(t, err, domain.ErrBlockNotFound)
}

func TestGetBlockUseCase_InvalidHash(t *testing.T) {
	// Arrange
	repo := new(mockBlockRepo)
	uc := app.NewGetBlockUseCase(repo)

	// Act - hash too short
	_, err := uc.Execute(context.Background(), app.GetBlockInput{
		Hash: "invalid-hash",
	})

	// Assert
	assert.ErrorIs(t, err, domain.ErrInvalidHash)
}

func TestGetBlockUseCase_RepositoryError(t *testing.T) {
	// Arrange
	repo := new(mockBlockRepo)
	uc := app.NewGetBlockUseCase(repo)

	hash := "abcd1234567890abcd1234567890abcd1234567890abcd1234567890abcd1234"
	dbError := errors.New("db connection failed")

	repo.On("GetByHash", mock.Anything, hash).Return(nil, dbError)

	// Act
	_, err := uc.Execute(context.Background(), app.GetBlockInput{
		Hash: hash,
	})

	// Assert
	assert.Error(t, err)
	assert.Contains(t, err.Error(), "db connection failed")
}

func TestGetBlockUseCase_ParentHashesError(t *testing.T) {
	// Arrange
	repo := new(mockBlockRepo)
	uc := app.NewGetBlockUseCase(repo)

	hash := "abcd1234567890abcd1234567890abcd1234567890abcd1234567890abcd1234"
	expectedBlock := &domain.Block{
		Hash:      hash,
		DAAScore:  12345,
		BlueScore: 12340,
	}

	repo.On("GetByHash", mock.Anything, hash).Return(expectedBlock, nil)
	repo.On("GetParentHashes", mock.Anything, hash).Return([]string{}, errors.New("failed to get parents"))

	// Act
	_, err := uc.Execute(context.Background(), app.GetBlockInput{
		Hash: hash,
	})

	// Assert
	assert.Error(t, err)
	assert.Contains(t, err.Error(), "failed to get parents")
}
