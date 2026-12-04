package websocket

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

func TestServer_NewServer(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	require.NotNil(t, server)
	defer server.Close()
}

func TestServer_Handler(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	// Handler should be available
	handler := server.Handler()
	assert.NotNil(t, handler)
}

func TestServer_ClientCount(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	// Initially 0 clients
	assert.Equal(t, 0, server.GetClientCount())
}

func TestServer_RoomClientCount(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	// Empty rooms should return 0
	assert.Equal(t, 0, server.GetRoomClientCount(RoomBlocks))
	assert.Equal(t, 0, server.GetRoomClientCount(RoomStealth))
	assert.Equal(t, 0, server.GetRoomClientCount(RoomMempool))
}

func TestServer_CORSAllowedOrigins(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	// Test with specific origins
	origins := []string{"http://localhost:3000", "https://example.com"}
	server, err := NewServer(logger, origins)
	require.NoError(t, err)
	defer server.Close()

	assert.NotNil(t, server)
}

func TestServer_CORSWildcard(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	// Test with wildcard origin
	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	assert.NotNil(t, server)
}

func TestServer_Close(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)

	// Close should not panic
	assert.NotPanics(t, func() {
		err := server.Close()
		assert.NoError(t, err)
	})
}

func TestServer_BroadcastToRoom(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	// BroadcastToRoom should not panic even with no clients
	assert.NotPanics(t, func() {
		server.BroadcastToRoom(RoomBlocks, EventNewBlock, map[string]string{"test": "data"})
	})
}

func TestServer_BroadcastToAll(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	server, err := NewServer(logger, []string{"*"})
	require.NoError(t, err)
	defer server.Close()

	// BroadcastToAll should not panic even with no clients
	assert.NotPanics(t, func() {
		server.BroadcastToAll(EventNewBlock, map[string]string{"test": "data"})
	})
}

func TestIsValidRoom(t *testing.T) {
	tests := []struct {
		room  Room
		valid bool
	}{
		{RoomBlocks, true},
		{RoomStealth, true},
		{RoomCoinSupply, true},
		{RoomBlockDAG, true},
		{RoomBlueScore, true},
		{RoomMempool, true},
		{Room("invalid"), false},
		{Room(""), false},
		{Room("unknown-room"), false},
	}

	for _, tt := range tests {
		t.Run(string(tt.room), func(t *testing.T) {
			assert.Equal(t, tt.valid, isValidRoom(tt.room))
		})
	}
}
