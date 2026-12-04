package postgres_test

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"

	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/adapters/postgres"
	"github.com/qaspa-org/qaspa/services/api/internal/testutil"
)

// =============================================================================
// GetByHash Tests
// =============================================================================

func TestRepository_GetByHash_Integration(t *testing.T) {
	if testing.Short() {
		t.Skip("Skipping integration test in short mode")
	}

	db := testutil.NewTestDB(t)
	defer db.Close(t)

	repo := postgres.NewRepository(sqlcdb.New(db.Pool), zap.NewNop())

	t.Run("returns block with all fields", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		hash := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		timestamp := time.Now().UnixMilli()
		db.InsertBlockWithDetails(t, hash, 1000, 500, timestamp, true)

		block, err := repo.GetByHash(context.Background(), hash)

		require.NoError(t, err)
		require.NotNil(t, block)
		assert.Equal(t, hash, block.Hash)
		assert.Equal(t, uint64(1000), block.DAAScore)
		assert.Equal(t, uint64(500), block.BlueScore)
		assert.True(t, block.IsChainBlock)
	})

	t.Run("returns nil for non-existent hash", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		block, err := repo.GetByHash(context.Background(), "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")

		require.NoError(t, err)
		assert.Nil(t, block)
	})

	t.Run("includes parent hashes", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		hash := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		parent1 := "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
		parent2 := "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"

		db.InsertBlockWithDetails(t, hash, 1000, 500, time.Now().UnixMilli(), true)
		db.InsertBlockParent(t, hash, parent1, 0)
		db.InsertBlockParent(t, hash, parent2, 1)

		block, err := repo.GetByHash(context.Background(), hash)

		require.NoError(t, err)
		require.NotNil(t, block)
		assert.Len(t, block.ParentHashes, 2)
		assert.Equal(t, parent1, block.ParentHashes[0])
		assert.Equal(t, parent2, block.ParentHashes[1])
	})

	t.Run("includes transaction IDs", func(t *testing.T) {
		db.Truncate(t, "tx_inputs", "transactions", "block_parents", "transaction_blocks", "blocks")

		hash := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		tx1 := "tx1_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		tx2 := "tx2_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

		db.InsertBlockWithDetails(t, hash, 1000, 500, time.Now().UnixMilli(), true)
		db.InsertTransaction(t, tx1, time.Now().UnixMilli(), true)
		db.InsertTransaction(t, tx2, time.Now().UnixMilli(), true)
		db.InsertBlockTransaction(t, hash, tx1)
		db.InsertBlockTransaction(t, hash, tx2)

		block, err := repo.GetByHash(context.Background(), hash)

		require.NoError(t, err)
		require.NotNil(t, block)
		assert.Len(t, block.TransactionIDs, 2)
	})

	t.Run("returns block without parents or transactions", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		hash := "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
		db.InsertBlockWithDetails(t, hash, 2000, 1000, time.Now().UnixMilli(), true)

		block, err := repo.GetByHash(context.Background(), hash)

		require.NoError(t, err)
		require.NotNil(t, block)
		assert.Empty(t, block.ParentHashes)
		assert.Empty(t, block.TransactionIDs)
	})
}

// =============================================================================
// ListRecent Tests
// =============================================================================

func TestRepository_ListRecent_Integration(t *testing.T) {
	if testing.Short() {
		t.Skip("Skipping integration test in short mode")
	}

	db := testutil.NewTestDB(t)
	defer db.Close(t)

	repo := postgres.NewRepository(sqlcdb.New(db.Pool), zap.NewNop())

	t.Run("returns blocks ordered by daa_score DESC", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		now := time.Now().UnixMilli()
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000001", 100, 50, now, true)
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000002", 300, 150, now, true)
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000003", 200, 100, now, true)

		blocks, err := repo.ListRecent(context.Background(), 10, 0)

		require.NoError(t, err)
		require.Len(t, blocks, 3)
		assert.Equal(t, uint64(300), blocks[0].DAAScore)
		assert.Equal(t, uint64(200), blocks[1].DAAScore)
		assert.Equal(t, uint64(100), blocks[2].DAAScore)
	})

	t.Run("respects limit parameter", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		now := time.Now().UnixMilli()
		for i := 0; i < 10; i++ {
			hash := fmt.Sprintf("aaaa0000000000000000000000000000000000000000000000000000000000%02d", i)
			db.InsertBlockWithDetails(t, hash, uint64(100+i), uint64(50+i), now, true)
		}

		blocks, err := repo.ListRecent(context.Background(), 3, 0)

		require.NoError(t, err)
		assert.Len(t, blocks, 3)
	})

	t.Run("respects offset parameter", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		now := time.Now().UnixMilli()
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000001", 300, 150, now, true)
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000002", 200, 100, now, true)
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000003", 100, 50, now, true)

		blocks, err := repo.ListRecent(context.Background(), 10, 1)

		require.NoError(t, err)
		require.Len(t, blocks, 2)
		assert.Equal(t, uint64(200), blocks[0].DAAScore)
		assert.Equal(t, uint64(100), blocks[1].DAAScore)
	})

	t.Run("returns empty slice for empty db", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		blocks, err := repo.ListRecent(context.Background(), 10, 0)

		require.NoError(t, err)
		assert.Empty(t, blocks)
	})

	t.Run("includes transaction IDs for each block", func(t *testing.T) {
		db.Truncate(t, "tx_inputs", "transactions", "block_parents", "transaction_blocks", "blocks")

		now := time.Now().UnixMilli()
		hash := "aaaa000000000000000000000000000000000000000000000000000000000001"
		tx1 := "tx1_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

		db.InsertBlockWithDetails(t, hash, 1000, 500, now, true)
		db.InsertTransaction(t, tx1, now, true)
		db.InsertBlockTransaction(t, hash, tx1)

		blocks, err := repo.ListRecent(context.Background(), 10, 0)

		require.NoError(t, err)
		require.Len(t, blocks, 1)
		assert.Len(t, blocks[0].TransactionIDs, 1)
	})
}

// =============================================================================
// ListAfterHash Tests
// =============================================================================

func TestRepository_ListAfterHash_Integration(t *testing.T) {
	if testing.Short() {
		t.Skip("Skipping integration test in short mode")
	}

	db := testutil.NewTestDB(t)
	defer db.Close(t)

	repo := postgres.NewRepository(sqlcdb.New(db.Pool), zap.NewNop())

	t.Run("returns blocks after given hash", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		now := time.Now().UnixMilli()
		lowHash := "aaaa000000000000000000000000000000000000000000000000000000000001"

		db.InsertBlockWithDetails(t, lowHash, 100, 50, now, true)
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000002", 200, 100, now, true)
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000003", 300, 150, now, true)

		blocks, err := repo.ListAfterHash(context.Background(), lowHash, 10)

		require.NoError(t, err)
		require.Len(t, blocks, 2)
		assert.Equal(t, uint64(200), blocks[0].DAAScore)
		assert.Equal(t, uint64(300), blocks[1].DAAScore)
	})

	t.Run("returns nil for non-existent hash", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		blocks, err := repo.ListAfterHash(context.Background(), "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", 10)

		require.NoError(t, err)
		assert.Nil(t, blocks)
	})

	t.Run("orders by daa_score ASC", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		now := time.Now().UnixMilli()
		lowHash := "aaaa000000000000000000000000000000000000000000000000000000000001"

		db.InsertBlockWithDetails(t, lowHash, 100, 50, now, true)
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000002", 300, 150, now, true)
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000003", 200, 100, now, true)
		db.InsertBlockWithDetails(t, "aaaa000000000000000000000000000000000000000000000000000000000004", 400, 200, now, true)

		blocks, err := repo.ListAfterHash(context.Background(), lowHash, 10)

		require.NoError(t, err)
		require.Len(t, blocks, 3)
		assert.Equal(t, uint64(200), blocks[0].DAAScore)
		assert.Equal(t, uint64(300), blocks[1].DAAScore)
		assert.Equal(t, uint64(400), blocks[2].DAAScore)
	})

	t.Run("respects limit parameter", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		now := time.Now().UnixMilli()
		lowHash := "aaaa000000000000000000000000000000000000000000000000000000000001"

		db.InsertBlockWithDetails(t, lowHash, 100, 50, now, true)
		for i := 2; i <= 10; i++ {
			hash := fmt.Sprintf("aaaa0000000000000000000000000000000000000000000000000000000000%02d", i)
			db.InsertBlockWithDetails(t, hash, uint64(100*i), uint64(50*i), now, true)
		}

		blocks, err := repo.ListAfterHash(context.Background(), lowHash, 3)

		require.NoError(t, err)
		assert.Len(t, blocks, 3)
	})
}

// =============================================================================
// GetParentHashes Tests
// =============================================================================

func TestRepository_GetParentHashes_Integration(t *testing.T) {
	if testing.Short() {
		t.Skip("Skipping integration test in short mode")
	}

	db := testutil.NewTestDB(t)
	defer db.Close(t)

	repo := postgres.NewRepository(sqlcdb.New(db.Pool), zap.NewNop())

	t.Run("returns parent hashes in order", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		hash := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		parent1 := "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
		parent2 := "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
		parent3 := "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"

		db.InsertBlockWithDetails(t, hash, 1000, 500, time.Now().UnixMilli(), true)
		db.InsertBlockParent(t, hash, parent1, 0)
		db.InsertBlockParent(t, hash, parent2, 1)
		db.InsertBlockParent(t, hash, parent3, 2)

		parents, err := repo.GetParentHashes(context.Background(), hash)

		require.NoError(t, err)
		require.Len(t, parents, 3)
		assert.Equal(t, parent1, parents[0])
		assert.Equal(t, parent2, parents[1])
		assert.Equal(t, parent3, parents[2])
	})

	t.Run("returns empty for block without parents", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		hash := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		db.InsertBlockWithDetails(t, hash, 1000, 500, time.Now().UnixMilli(), true)

		parents, err := repo.GetParentHashes(context.Background(), hash)

		require.NoError(t, err)
		assert.Empty(t, parents)
	})

	t.Run("returns empty for non-existent block", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		parents, err := repo.GetParentHashes(context.Background(), "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")

		require.NoError(t, err)
		assert.Empty(t, parents)
	})
}

// =============================================================================
// GetTransactionIDs Tests
// =============================================================================

func TestRepository_GetTransactionIDs_Integration(t *testing.T) {
	if testing.Short() {
		t.Skip("Skipping integration test in short mode")
	}

	db := testutil.NewTestDB(t)
	defer db.Close(t)

	repo := postgres.NewRepository(sqlcdb.New(db.Pool), zap.NewNop())

	t.Run("returns all transaction IDs", func(t *testing.T) {
		db.Truncate(t, "tx_inputs", "transactions", "block_parents", "transaction_blocks", "blocks")

		hash := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		tx1 := "tx1_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		tx2 := "tx2_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		tx3 := "tx3_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

		db.InsertBlockWithDetails(t, hash, 1000, 500, time.Now().UnixMilli(), true)
		db.InsertTransaction(t, tx1, time.Now().UnixMilli(), true)
		db.InsertTransaction(t, tx2, time.Now().UnixMilli(), true)
		db.InsertTransaction(t, tx3, time.Now().UnixMilli(), true)
		db.InsertBlockTransaction(t, hash, tx1)
		db.InsertBlockTransaction(t, hash, tx2)
		db.InsertBlockTransaction(t, hash, tx3)

		txIDs, err := repo.GetTransactionIDs(context.Background(), hash)

		require.NoError(t, err)
		assert.Len(t, txIDs, 3)
	})

	t.Run("returns empty for block without transactions", func(t *testing.T) {
		db.Truncate(t, "tx_inputs", "transactions", "block_parents", "transaction_blocks", "blocks")

		hash := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
		db.InsertBlockWithDetails(t, hash, 1000, 500, time.Now().UnixMilli(), true)

		txIDs, err := repo.GetTransactionIDs(context.Background(), hash)

		require.NoError(t, err)
		assert.Empty(t, txIDs)
	})

	t.Run("returns empty for non-existent block", func(t *testing.T) {
		db.Truncate(t, "tx_inputs", "transactions", "block_parents", "transaction_blocks", "blocks")

		txIDs, err := repo.GetTransactionIDs(context.Background(), "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")

		require.NoError(t, err)
		assert.Empty(t, txIDs)
	})
}

// =============================================================================
// Edge Cases and Performance Tests
// =============================================================================

func TestRepository_LargeBlockList_Integration(t *testing.T) {
	if testing.Short() {
		t.Skip("Skipping integration test in short mode")
	}

	db := testutil.NewTestDB(t)
	defer db.Close(t)

	repo := postgres.NewRepository(sqlcdb.New(db.Pool), zap.NewNop())

	t.Run("handles 100 blocks efficiently", func(t *testing.T) {
		db.Truncate(t, "block_parents", "transaction_blocks", "blocks")

		now := time.Now().UnixMilli()
		for i := 0; i < 100; i++ {
			hash := "aaaa0000000000000000000000000000000000000000000000000000000000" + fmt.Sprintf("%02x", i)
			db.InsertBlockWithDetails(t, hash, uint64(i), uint64(i/2), now, true)
		}

		start := time.Now()
		blocks, err := repo.ListRecent(context.Background(), 100, 0)
		elapsed := time.Since(start)

		require.NoError(t, err)
		assert.Len(t, blocks, 100)
		assert.Less(t, elapsed, 5*time.Second, "Query took too long")
	})
}

