package websocket

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

func TestEventBroadcaster_NewEventBroadcaster(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	broadcaster := NewEventBroadcaster(server, logger)
	assert.NotNil(t, broadcaster)
}

func TestEventBroadcaster_BroadcastNewBlock(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	broadcaster := NewEventBroadcaster(server, logger)

	event := BlockEvent{
		BlockHash:          "abc123def456",
		DAAScore:           1000,
		BlueScore:          999,
		Timestamp:          time.Now().Unix(),
		TxCount:            5,
		IsChainBlock:       true,
		Difficulty:         123.456,
		StealthOutputCount: 2,
		StealthAmount:      50000,
		TotalAmount:        100000,
	}

	// Should not panic
	assert.NotPanics(t, func() {
		broadcaster.BroadcastNewBlock(event)
	})
}

func TestEventBroadcaster_BroadcastStealthStats(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	broadcaster := NewEventBroadcaster(server, logger)

	event := StealthStatsEvent{
		PeriodStartDAA:      1000,
		TotalStealthOutputs: 50,
		TotalStealthAmount:  1000000,
		BlockCount:          100,
	}

	// Should not panic
	assert.NotPanics(t, func() {
		broadcaster.BroadcastStealthStats(event)
	})
}

func TestEventBroadcaster_BroadcastMempoolSize(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	broadcaster := NewEventBroadcaster(server, logger)

	// Should not panic with various sizes
	assert.NotPanics(t, func() {
		broadcaster.BroadcastMempoolSize(0)
		broadcaster.BroadcastMempoolSize(42)
		broadcaster.BroadcastMempoolSize(10000)
	})
}

func TestEventBroadcaster_BroadcastLastBlocks(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	broadcaster := NewEventBroadcaster(server, logger)

	blocks := []BlockEvent{
		{BlockHash: "block1", DAAScore: 100},
		{BlockHash: "block2", DAAScore: 101},
		{BlockHash: "block3", DAAScore: 102},
	}

	// Should not panic
	assert.NotPanics(t, func() {
		broadcaster.BroadcastLastBlocks(blocks)
	})
}

func TestEventBroadcaster_BroadcastEmptyLastBlocks(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	broadcaster := NewEventBroadcaster(server, logger)

	// Should not panic with empty slice
	assert.NotPanics(t, func() {
		broadcaster.BroadcastLastBlocks([]BlockEvent{})
	})
}

func TestEventBroadcaster_GetClientCount(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	broadcaster := NewEventBroadcaster(server, logger)

	// Initially 0
	assert.Equal(t, 0, broadcaster.GetClientCount())
}

func TestEventBroadcaster_GetRoomClientCount(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	broadcaster := NewEventBroadcaster(server, logger)

	// All rooms should have 0 clients initially
	assert.Equal(t, 0, broadcaster.GetRoomClientCount(RoomBlocks))
	assert.Equal(t, 0, broadcaster.GetRoomClientCount(RoomStealth))
	assert.Equal(t, 0, broadcaster.GetRoomClientCount(RoomMempool))
}

func TestEventBroadcaster_BroadcastNewBlockWithTxs(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	broadcaster := NewEventBroadcaster(server, logger)

	addr := "qaspa:test123"
	event := BlockEvent{
		BlockHash:          "abc123def456",
		DAAScore:           1000,
		BlueScore:          999,
		Timestamp:          time.Now().Unix(),
		TxCount:            2,
		IsChainBlock:       true,
		Difficulty:         123.456,
		StealthOutputCount: 1,
		StealthAmount:      50000,
		TotalAmount:        100000,
		Txs: []TxSummary{
			{
				TxID: "tx1",
				Outputs: []TxOutput{
					{Address: &addr, Amount: 1000, IsStealth: false},
					{Address: nil, Amount: 500, IsStealth: true},
				},
			},
			{
				TxID: "tx2",
				Outputs: []TxOutput{
					{Address: &addr, Amount: 2000, IsStealth: false},
				},
			},
		},
	}

	// Should not panic with complex event
	assert.NotPanics(t, func() {
		broadcaster.BroadcastNewBlock(event)
	})
}
