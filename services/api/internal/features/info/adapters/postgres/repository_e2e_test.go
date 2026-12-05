package postgres

import (
	"context"
	"testing"

	sqlcdb "github.com/qaspa-org/qaspa/services/api/internal/db/sqlc"
	"github.com/qaspa-org/qaspa/services/api/internal/testutil"
)

func TestNetworkInfo_E2E(t *testing.T) {
	if testing.Short() {
		t.Skip("requires Docker/Testcontainers; run with make test-e2e")
	}

	testDB := testutil.NewTestDB(t)
	repository := NewRepository(sqlcdb.New(testDB.Pool), "qaspa-devnet")

	info, err := repository.GetNetworkInfo(context.Background())
	if err != nil {
		t.Fatalf("GetNetworkInfo() error = %v", err)
	}

	if info.NetworkName != "qaspa-devnet" {
		t.Fatalf("NetworkName = %q, want configured network qaspa-devnet", info.NetworkName)
	}
	if info.NodeStatusKnown {
		t.Fatal("NodeStatusKnown = true without node RPC evidence")
	}
	if info.IsSynced {
		t.Fatal("IsSynced = true without node RPC evidence")
	}
	if info.IsUtxoIndexed {
		t.Fatal("IsUtxoIndexed = true without node RPC evidence")
	}
}
