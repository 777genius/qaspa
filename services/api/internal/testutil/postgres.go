package testutil

import (
	"context"
	"fmt"
	"path/filepath"
	"runtime"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
	"github.com/testcontainers/testcontainers-go/wait"
)

// TestDB holds a test database connection
type TestDB struct {
	Container testcontainers.Container
	Pool      *pgxpool.Pool
	DSN       string
	closeOnce sync.Once
}

// NewTestDB creates a new test database using testcontainers
func NewTestDB(t *testing.T) *TestDB {
	t.Helper()

	ctx := context.Background()

	// Start PostgreSQL container
	container, err := postgres.Run(ctx,
		"postgres:15-alpine",
		postgres.WithDatabase("qaspa_test"),
		postgres.WithUsername("test"),
		postgres.WithPassword("test"),
		testcontainers.WithWaitStrategy(
			wait.ForLog("database system is ready to accept connections").
				WithOccurrence(2).
				WithStartupTimeout(60*time.Second),
		),
	)
	if err != nil {
		t.Fatalf("Failed to start postgres container: %v", err)
	}

	testDB := &TestDB{Container: container}
	// Register cleanup immediately so setup failures cannot leak containers.
	t.Cleanup(func() { testDB.Close(t) })

	// Get connection string
	dsn, err := container.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		t.Fatalf("Failed to get connection string: %v", err)
	}
	testDB.DSN = dsn

	// Connect
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("Failed to connect to test database: %v", err)
	}
	testDB.Pool = pool

	// Run migrations
	if err := runMigrations(ctx, dsn); err != nil {
		t.Fatalf("Failed to run migrations: %v", err)
	}

	return testDB
}

// runMigrations runs database migrations using goose
func runMigrations(ctx context.Context, dsn string) error {
	db, err := goose.OpenDBWithDriver("pgx", dsn)
	if err != nil {
		return fmt.Errorf("failed to open db for migrations: %w", err)
	}
	defer db.Close()

	_, sourceFile, _, ok := runtime.Caller(0)
	if !ok {
		return fmt.Errorf("failed to resolve testutil source path")
	}
	migrationDir := filepath.Clean(filepath.Join(filepath.Dir(sourceFile), "../../db/migrations"))
	if err := goose.Up(db, migrationDir); err != nil {
		return fmt.Errorf("failed to apply migrations from %s: %w", migrationDir, err)
	}
	return nil
}

// Close closes the test database and terminates the container
func (db *TestDB) Close(t *testing.T) {
	t.Helper()
	db.closeOnce.Do(func() {
		if db.Pool != nil {
			db.Pool.Close()
		}
		if db.Container != nil {
			if err := db.Container.Terminate(context.Background()); err != nil {
				t.Logf("Failed to terminate container: %v", err)
			}
		}
	})
}

// Truncate truncates specified tables
func (db *TestDB) Truncate(t *testing.T, tables ...string) {
	t.Helper()
	ctx := context.Background()
	for _, table := range tables {
		_, err := db.Pool.Exec(ctx, fmt.Sprintf("TRUNCATE TABLE %s CASCADE", table))
		if err != nil {
			t.Fatalf("Failed to truncate table %s: %v", table, err)
		}
	}
}

// InsertBlock inserts a test block
func (db *TestDB) InsertBlock(t *testing.T, hash string, daaScore, blueScore uint64) {
	t.Helper()
	ctx := context.Background()

	_, err := db.Pool.Exec(ctx, `
		INSERT INTO blocks (
			hash, version, daa_score, blue_score, blue_work, timestamp,
			hash_merkle_root, accepted_id_merkle_root, utxo_commitment,
			bits, nonce, is_chain_block
		) VALUES ($1, 1, $2, $3, 'abc', $4, 'merkle', 'accepted', 'utxo', 123, '456', true)
	`, hash, daaScore, blueScore, time.Now().UnixMilli())
	if err != nil {
		t.Fatalf("Failed to insert block: %v", err)
	}
}

// InsertStealthOutput inserts a test stealth output
func (db *TestDB) InsertStealthOutput(t *testing.T, txID string, outputIndex int, viewTag uint8, daaScore int64, amount int64) {
	t.Helper()
	ctx := context.Background()

	_, err := db.Pool.Exec(ctx, `
		INSERT INTO stealth_outputs (
			transaction_id, output_index, view_tag, ephemeral_pubkey,
			destination_pubkey, amount, block_hash, block_daa_score, block_time
		) VALUES ($1, $2, $3, 'ephemeral_pk', 'dest_pk', $4, 'blockhash', $5, $6)
	`, txID, outputIndex, viewTag, amount, daaScore, time.Now().UnixMilli())
	if err != nil {
		t.Fatalf("Failed to insert stealth output: %v", err)
	}
}

// InsertTransaction inserts a test transaction
func (db *TestDB) InsertTransaction(t *testing.T, txID string, blockTime int64, isAccepted bool) {
	t.Helper()
	ctx := context.Background()

	_, err := db.Pool.Exec(ctx, `
		INSERT INTO transactions (
			transaction_id, hash, version, lock_time, subnetwork_id,
			gas, payload, mass, is_accepted, block_time
		) VALUES ($1, $1, 0, 0, '0000000000000000000000000000000000000000', 0, '', 1000, $2, $3)
	`, txID, isAccepted, blockTime)
	if err != nil {
		t.Fatalf("Failed to insert transaction: %v", err)
	}
}

// InsertTransactionInput inserts a transaction input (makes tx non-coinbase)
func (db *TestDB) InsertTransactionInput(t *testing.T, txID string, index int) {
	t.Helper()
	ctx := context.Background()

	_, err := db.Pool.Exec(ctx, `
		INSERT INTO tx_inputs (
			transaction_id, input_index, previous_outpoint_hash,
			previous_outpoint_index, signature_script, sig_op_count
		) VALUES ($1, $2, 'previous_outpoint_hash_placeholder_64chars000000000000000000000', 0, '', 0)
	`, txID, index)
	if err != nil {
		t.Fatalf("Failed to insert transaction input: %v", err)
	}
}

// InsertTransactionWithInputs inserts a transaction with the specified number of inputs
func (db *TestDB) InsertTransactionWithInputs(t *testing.T, txID string, blockTime int64, isAccepted bool, inputCount int) {
	t.Helper()
	db.InsertTransaction(t, txID, blockTime, isAccepted)
	for i := 0; i < inputCount; i++ {
		db.InsertTransactionInput(t, txID, i)
	}
}

// InsertBlockWithDetails inserts a block with full details
func (db *TestDB) InsertBlockWithDetails(t *testing.T, hash string, daaScore, blueScore uint64, timestamp int64, isChainBlock bool) {
	t.Helper()
	ctx := context.Background()

	_, err := db.Pool.Exec(ctx, `
		INSERT INTO blocks (
			hash, version, daa_score, blue_score, blue_work, timestamp,
			hash_merkle_root, accepted_id_merkle_root, utxo_commitment,
			bits, nonce, is_chain_block, difficulty
		) VALUES ($1, 1, $2, $3, 'abc123', $4, 'merkle_root', 'accepted_merkle', 'utxo_commit', 123456, '789', $5, 12345.67)
	`, hash, daaScore, blueScore, timestamp, isChainBlock)
	if err != nil {
		t.Fatalf("Failed to insert block with details: %v", err)
	}
}

// InsertBlockParent inserts a parent relationship for a block
func (db *TestDB) InsertBlockParent(t *testing.T, blockHash, parentHash string, parentLevel int) {
	t.Helper()
	ctx := context.Background()

	_, err := db.Pool.Exec(ctx, `
		INSERT INTO block_parents (block_hash, parent_hash, parent_level)
		VALUES ($1, $2, $3)
	`, blockHash, parentHash, parentLevel)
	if err != nil {
		t.Fatalf("Failed to insert block parent: %v", err)
	}
}

// InsertBlockWithParents inserts a block and its parent hashes
func (db *TestDB) InsertBlockWithParents(t *testing.T, hash string, daaScore, blueScore uint64, parentHashes []string) {
	t.Helper()
	db.InsertBlockWithDetails(t, hash, daaScore, blueScore, time.Now().UnixMilli(), true)
	for i, parentHash := range parentHashes {
		db.InsertBlockParent(t, hash, parentHash, i)
	}
}

// InsertBlockTransaction links a transaction to a block
func (db *TestDB) InsertBlockTransaction(t *testing.T, blockHash, txID string) {
	t.Helper()
	ctx := context.Background()

	_, err := db.Pool.Exec(ctx, `
		INSERT INTO transaction_blocks (transaction_id, block_hash)
		VALUES ($1, $2)
	`, txID, blockHash)
	if err != nil {
		t.Fatalf("Failed to insert block transaction: %v", err)
	}
}
