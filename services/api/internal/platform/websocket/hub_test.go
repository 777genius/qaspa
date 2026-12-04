package websocket

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

func TestHub_RegisterUnregister(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("test-client-1")
	hub.Register(client)

	// Wait for registration
	time.Sleep(10 * time.Millisecond)
	assert.Equal(t, 1, hub.GetTotalClientCount())

	hub.Unregister(client)
	time.Sleep(10 * time.Millisecond)
	assert.Equal(t, 0, hub.GetTotalClientCount())
}

func TestHub_JoinLeaveRoom(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("test-client-1")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	// Join room
	hub.JoinRoom(client, RoomBlocks)
	assert.Equal(t, 1, hub.GetRoomClientCount(RoomBlocks))
	assert.True(t, client.IsInRoom(RoomBlocks))

	// Leave room
	hub.LeaveRoom(client, RoomBlocks)
	assert.Equal(t, 0, hub.GetRoomClientCount(RoomBlocks))
	assert.False(t, client.IsInRoom(RoomBlocks))
}

func TestHub_MultipleClientsInRoom(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client1 := NewClient("client-1")
	client2 := NewClient("client-2")
	client3 := NewClient("client-3")

	hub.Register(client1)
	hub.Register(client2)
	hub.Register(client3)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client1, RoomBlocks)
	hub.JoinRoom(client2, RoomBlocks)
	hub.JoinRoom(client3, RoomStealth)

	assert.Equal(t, 2, hub.GetRoomClientCount(RoomBlocks))
	assert.Equal(t, 1, hub.GetRoomClientCount(RoomStealth))
	assert.Equal(t, 3, hub.GetTotalClientCount())
}

func TestHub_ClientInMultipleRooms(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("multi-room-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	// Join multiple rooms
	hub.JoinRoom(client, RoomBlocks)
	hub.JoinRoom(client, RoomStealth)
	hub.JoinRoom(client, RoomMempool)

	assert.Equal(t, 1, hub.GetRoomClientCount(RoomBlocks))
	assert.Equal(t, 1, hub.GetRoomClientCount(RoomStealth))
	assert.Equal(t, 1, hub.GetRoomClientCount(RoomMempool))
	assert.True(t, client.IsInRoom(RoomBlocks))
	assert.True(t, client.IsInRoom(RoomStealth))
	assert.True(t, client.IsInRoom(RoomMempool))
}

func TestHub_UnregisterRemovesFromAllRooms(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("test-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlocks)
	hub.JoinRoom(client, RoomStealth)

	assert.Equal(t, 1, hub.GetRoomClientCount(RoomBlocks))
	assert.Equal(t, 1, hub.GetRoomClientCount(RoomStealth))

	// Unregister should clean from all rooms
	hub.Unregister(client)
	time.Sleep(10 * time.Millisecond)

	assert.Equal(t, 0, hub.GetRoomClientCount(RoomBlocks))
	assert.Equal(t, 0, hub.GetRoomClientCount(RoomStealth))
	assert.Equal(t, 0, hub.GetTotalClientCount())
}

func TestHub_BroadcastToRoom(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("test-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlocks)

	// Broadcast message
	testData := []byte(`{"block_hash":"test123"}`)
	hub.Broadcast(RoomBlocks, EventNewBlock, testData)

	// Client should receive the message
	select {
	case received := <-client.Send:
		assert.Equal(t, testData, received)
	case <-time.After(time.Second):
		t.Fatal("Timeout waiting for broadcast")
	}
}

func TestHub_BroadcastOnlyToSubscribedRoom(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client1 := NewClient("blocks-client")
	client2 := NewClient("stealth-client")

	hub.Register(client1)
	hub.Register(client2)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client1, RoomBlocks)
	hub.JoinRoom(client2, RoomStealth)

	// Broadcast to blocks room only
	hub.Broadcast(RoomBlocks, EventNewBlock, []byte(`{"test":"blocks"}`))

	// client1 should receive
	select {
	case <-client1.Send:
		// OK
	case <-time.After(100 * time.Millisecond):
		t.Fatal("client1 should receive blocks event")
	}

	// client2 should NOT receive
	select {
	case <-client2.Send:
		t.Fatal("client2 should NOT receive blocks event")
	case <-time.After(100 * time.Millisecond):
		// OK - timeout expected
	}
}

func TestHub_EmptyRoomCount(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	// Empty room should return 0
	assert.Equal(t, 0, hub.GetRoomClientCount(RoomBlocks))
	assert.Equal(t, 0, hub.GetRoomClientCount(RoomStealth))
	assert.Equal(t, 0, hub.GetTotalClientCount())
}

func TestClient_NewClient(t *testing.T) {
	client := NewClient("test-id")

	assert.Equal(t, "test-id", client.ID)
	assert.NotNil(t, client.Rooms)
	assert.NotNil(t, client.Send)
	assert.Len(t, client.Rooms, 0)
}

func TestClient_JoinLeaveRoom(t *testing.T) {
	client := NewClient("test-id")

	// Initially not in any room
	assert.False(t, client.IsInRoom(RoomBlocks))

	// Join room
	client.JoinRoom(RoomBlocks)
	assert.True(t, client.IsInRoom(RoomBlocks))

	// Leave room
	client.LeaveRoom(RoomBlocks)
	assert.False(t, client.IsInRoom(RoomBlocks))
}

func TestHub_BroadcastToMultipleClients(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	clients := make([]*Client, 5)
	for i := 0; i < 5; i++ {
		clients[i] = NewClient(string(rune('a' + i)))
		hub.Register(clients[i])
	}
	time.Sleep(10 * time.Millisecond)

	// All clients join blocks room
	for _, c := range clients {
		hub.JoinRoom(c, RoomBlocks)
	}

	// Broadcast
	testData := []byte(`{"test":"multi"}`)
	hub.Broadcast(RoomBlocks, EventNewBlock, testData)

	// All clients should receive
	for i, c := range clients {
		select {
		case received := <-c.Send:
			assert.Equal(t, testData, received, "client %d should receive correct data", i)
		case <-time.After(time.Second):
			t.Fatalf("client %d timeout waiting for broadcast", i)
		}
	}
}

func TestHub_ConcurrentOperations(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	// Concurrent registrations
	done := make(chan bool)
	for i := 0; i < 10; i++ {
		go func(id int) {
			client := NewClient(string(rune('0' + id)))
			hub.Register(client)
			hub.JoinRoom(client, RoomBlocks)
			done <- true
		}(i)
	}

	// Wait for all goroutines
	for i := 0; i < 10; i++ {
		<-done
	}

	time.Sleep(50 * time.Millisecond)

	// Should have 10 clients in blocks room
	require.Equal(t, 10, hub.GetTotalClientCount())
	require.Equal(t, 10, hub.GetRoomClientCount(RoomBlocks))
}
