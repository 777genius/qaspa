package websocket

import (
	"encoding/json"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/zap"
)

// TestIntegration_BroadcastReachesClient tests that broadcast messages
// are correctly delivered to subscribed clients
func TestIntegration_BroadcastReachesClient(t *testing.T) {
	logger, _ := zap.NewDevelopment()

	// Create Hub directly for testing
	hub := NewHub(logger)
	go hub.Run()

	// Create and register client
	client := NewClient("test-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	// Subscribe to room
	hub.JoinRoom(client, RoomBlocks)

	// Broadcast through hub
	testData := []byte(`{"block_hash":"test123"}`)
	hub.Broadcast(RoomBlocks, EventNewBlock, testData)

	// Verify client receives the message
	select {
	case received := <-client.Send:
		assert.Equal(t, testData, received)
	case <-time.After(time.Second):
		t.Fatal("Timeout waiting for broadcast")
	}
}

// TestIntegration_BroadcastOnlyToSubscribedRoom verifies that messages
// are only delivered to clients in the target room
func TestIntegration_BroadcastOnlyToSubscribedRoom(t *testing.T) {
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

// TestIntegration_ClientUnregisterCleansRooms verifies that unregistering
// a client removes it from all rooms
func TestIntegration_ClientUnregisterCleansRooms(t *testing.T) {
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

// TestIntegration_MultipleBroadcasts tests sending multiple messages
func TestIntegration_MultipleBroadcasts(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("test-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlocks)

	// Send multiple messages
	messages := []string{
		`{"block_hash":"block1"}`,
		`{"block_hash":"block2"}`,
		`{"block_hash":"block3"}`,
	}

	for _, msg := range messages {
		hub.Broadcast(RoomBlocks, EventNewBlock, []byte(msg))
	}

	// Receive all messages
	received := make([]string, 0, len(messages))
	for i := 0; i < len(messages); i++ {
		select {
		case data := <-client.Send:
			received = append(received, string(data))
		case <-time.After(time.Second):
			t.Fatalf("Timeout waiting for message %d", i)
		}
	}

	// Verify all messages received in order
	for i, msg := range messages {
		assert.Equal(t, msg, received[i])
	}
}

// TestIntegration_BroadcastToMultipleRooms tests broadcasting to different rooms
func TestIntegration_BroadcastToMultipleRooms(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("multi-room-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlocks)
	hub.JoinRoom(client, RoomStealth)

	// Broadcast to blocks room
	blocksMsg := []byte(`{"type":"block"}`)
	hub.Broadcast(RoomBlocks, EventNewBlock, blocksMsg)

	// Broadcast to stealth room
	stealthMsg := []byte(`{"type":"stealth"}`)
	hub.Broadcast(RoomStealth, EventStealthStats, stealthMsg)

	// Should receive both messages
	receivedCount := 0
	timeout := time.After(time.Second)

	for receivedCount < 2 {
		select {
		case data := <-client.Send:
			if string(data) == string(blocksMsg) || string(data) == string(stealthMsg) {
				receivedCount++
			}
		case <-timeout:
			t.Fatalf("Expected 2 messages, got %d", receivedCount)
		}
	}

	assert.Equal(t, 2, receivedCount)
}

// TestIntegration_BlockEventFullCycle tests the full cycle of BlockEvent
func TestIntegration_BlockEventFullCycle(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("block-watcher")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlocks)

	// Create realistic block event
	addr := "qaspa:test"
	blockEvent := BlockEvent{
		BlockHash:          "0123456789abcdef",
		DAAScore:           12345,
		BlueScore:          12344,
		Timestamp:          time.Now().Unix(),
		TxCount:            3,
		IsChainBlock:       true,
		Difficulty:         1234567.89,
		StealthOutputCount: 1,
		StealthAmount:      50000,
		TotalAmount:        150000,
		Txs: []TxSummary{
			{
				TxID: "tx1",
				Outputs: []TxOutput{
					{Address: &addr, Amount: 100000, IsStealth: false},
					{Address: nil, Amount: 50000, IsStealth: true},
				},
			},
		},
	}

	// Serialize and broadcast
	data, err := json.Marshal(blockEvent)
	require.NoError(t, err)

	hub.Broadcast(RoomBlocks, EventNewBlock, data)

	// Receive and verify
	select {
	case received := <-client.Send:
		var decoded BlockEvent
		err := json.Unmarshal(received, &decoded)
		require.NoError(t, err)

		assert.Equal(t, blockEvent.BlockHash, decoded.BlockHash)
		assert.Equal(t, blockEvent.DAAScore, decoded.DAAScore)
		assert.Equal(t, blockEvent.TxCount, decoded.TxCount)
		assert.Len(t, decoded.Txs, 1)
		assert.Len(t, decoded.Txs[0].Outputs, 2)
	case <-time.After(time.Second):
		t.Fatal("Timeout waiting for block event")
	}
}

// TestIntegration_StealthStatsEventFullCycle tests StealthStatsEvent delivery
func TestIntegration_StealthStatsEventFullCycle(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("stealth-watcher")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomStealth)

	statsEvent := StealthStatsEvent{
		PeriodStartDAA:      10000,
		TotalStealthOutputs: 150,
		TotalStealthAmount:  5000000,
		BlockCount:          500,
	}

	data, err := json.Marshal(statsEvent)
	require.NoError(t, err)

	hub.Broadcast(RoomStealth, EventStealthStats, data)

	select {
	case received := <-client.Send:
		var decoded StealthStatsEvent
		err := json.Unmarshal(received, &decoded)
		require.NoError(t, err)

		assert.Equal(t, statsEvent.PeriodStartDAA, decoded.PeriodStartDAA)
		assert.Equal(t, statsEvent.TotalStealthOutputs, decoded.TotalStealthOutputs)
		assert.Equal(t, statsEvent.TotalStealthAmount, decoded.TotalStealthAmount)
		assert.Equal(t, statsEvent.BlockCount, decoded.BlockCount)
	case <-time.After(time.Second):
		t.Fatal("Timeout waiting for stealth stats event")
	}
}

// TestIntegration_ConcurrentBroadcasts tests concurrent broadcasting
func TestIntegration_ConcurrentBroadcasts(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("concurrent-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlocks)

	numMessages := 100
	var wg sync.WaitGroup

	// Send messages concurrently
	for i := 0; i < numMessages; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			msg := []byte(`{"id":` + string(rune('0'+id%10)) + `}`)
			hub.Broadcast(RoomBlocks, EventNewBlock, msg)
		}(i)
	}

	wg.Wait()

	// Receive all messages
	receivedCount := 0
	timeout := time.After(5 * time.Second)

	for receivedCount < numMessages {
		select {
		case <-client.Send:
			receivedCount++
		case <-timeout:
			t.Fatalf("Expected %d messages, got %d", numMessages, receivedCount)
		}
	}

	assert.Equal(t, numMessages, receivedCount)
}

// TestIntegration_ClientBufferFull tests behavior when client buffer is full
func TestIntegration_ClientBufferFull(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	// Create client with default buffer size (256)
	client := NewClient("slow-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlocks)

	// Send more messages than buffer size without reading
	for i := 0; i < 300; i++ {
		hub.Broadcast(RoomBlocks, EventNewBlock, []byte(`{"id":`+string(rune('0'+i%10))+`}`))
	}

	// Give time for processing
	time.Sleep(100 * time.Millisecond)

	// Should still be able to read some messages
	receivedCount := 0
	for {
		select {
		case <-client.Send:
			receivedCount++
		default:
			// No more messages
			goto done
		}
	}
done:

	// Should have received at most buffer size messages
	assert.LessOrEqual(t, receivedCount, 256)
	t.Logf("Received %d messages (buffer overflow handled correctly)", receivedCount)
}

// TestIntegration_BroadcastEmptyRoom tests broadcasting to an empty room
func TestIntegration_BroadcastEmptyRoom(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	// Broadcast without any clients
	assert.NotPanics(t, func() {
		hub.Broadcast(RoomBlocks, EventNewBlock, []byte(`{"test":"empty"}`))
	})

	// No crash means success
}

// TestIntegration_LeaveRoomStopsReceiving tests that leaving a room stops message delivery
func TestIntegration_LeaveRoomStopsReceiving(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("leaving-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlocks)

	// First message should be received
	hub.Broadcast(RoomBlocks, EventNewBlock, []byte(`{"first":"message"}`))

	select {
	case <-client.Send:
		// OK
	case <-time.After(100 * time.Millisecond):
		t.Fatal("Should receive first message")
	}

	// Leave room
	hub.LeaveRoom(client, RoomBlocks)
	time.Sleep(10 * time.Millisecond)

	// Second message should NOT be received
	hub.Broadcast(RoomBlocks, EventNewBlock, []byte(`{"second":"message"}`))

	select {
	case <-client.Send:
		t.Fatal("Should NOT receive message after leaving room")
	case <-time.After(100 * time.Millisecond):
		// OK - expected timeout
	}
}

// TestIntegration_MempoolEventFullCycle tests MempoolEvent delivery
func TestIntegration_MempoolEventFullCycle(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("mempool-watcher")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomMempool)

	mempoolEvent := MempoolEvent{
		Size: 42,
	}

	data, err := json.Marshal(mempoolEvent)
	require.NoError(t, err)

	hub.Broadcast(RoomMempool, EventMempoolSize, data)

	select {
	case received := <-client.Send:
		var decoded MempoolEvent
		err := json.Unmarshal(received, &decoded)
		require.NoError(t, err)

		assert.Equal(t, mempoolEvent.Size, decoded.Size)
	case <-time.After(time.Second):
		t.Fatal("Timeout waiting for mempool event")
	}
}

// TestIntegration_CoinSupplyRoom tests CoinSupply room events
func TestIntegration_CoinSupplyRoom(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("coinsupply-watcher")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomCoinSupply)

	coinSupply := map[string]interface{}{
		"circulatingSupply": 28000000000000000,
		"maxSupply":         28700000000000000,
	}

	data, err := json.Marshal(coinSupply)
	require.NoError(t, err)

	hub.Broadcast(RoomCoinSupply, EventCoinSupply, data)

	select {
	case received := <-client.Send:
		var decoded map[string]interface{}
		err := json.Unmarshal(received, &decoded)
		require.NoError(t, err)

		assert.Contains(t, decoded, "circulatingSupply")
		assert.Contains(t, decoded, "maxSupply")
	case <-time.After(time.Second):
		t.Fatal("Timeout waiting for coin supply event")
	}
}

// TestIntegration_BlockDAGRoom tests BlockDAG room events
func TestIntegration_BlockDAGRoom(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("blockdag-watcher")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlockDAG)

	dagUpdate := map[string]interface{}{
		"tipCount":   5,
		"virtualDAA": 12345678,
	}

	data, err := json.Marshal(dagUpdate)
	require.NoError(t, err)

	hub.Broadcast(RoomBlockDAG, EventLastBlocks, data)

	select {
	case received := <-client.Send:
		var decoded map[string]interface{}
		err := json.Unmarshal(received, &decoded)
		require.NoError(t, err)

		assert.Contains(t, decoded, "tipCount")
		assert.Contains(t, decoded, "virtualDAA")
	case <-time.After(time.Second):
		t.Fatal("Timeout waiting for blockdag event")
	}
}

// TestIntegration_BlueScoreRoom tests BlueScore room events
func TestIntegration_BlueScoreRoom(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("bluescore-watcher")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlueScore)

	blueScore := map[string]interface{}{
		"blueScore": 12345678,
	}

	data, err := json.Marshal(blueScore)
	require.NoError(t, err)

	hub.Broadcast(RoomBlueScore, EventVirtualChainChanged, data)

	select {
	case received := <-client.Send:
		var decoded map[string]interface{}
		err := json.Unmarshal(received, &decoded)
		require.NoError(t, err)

		assert.Contains(t, decoded, "blueScore")
	case <-time.After(time.Second):
		t.Fatal("Timeout waiting for blue score event")
	}
}

// TestIntegration_AllRoomsSameClient tests client subscribed to all rooms
func TestIntegration_AllRoomsSameClient(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("all-rooms-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	// Subscribe to all rooms
	allRooms := []Room{RoomBlocks, RoomStealth, RoomCoinSupply, RoomBlockDAG, RoomBlueScore, RoomMempool}
	for _, room := range allRooms {
		hub.JoinRoom(client, room)
	}

	// Verify client is in all rooms
	for _, room := range allRooms {
		assert.Equal(t, 1, hub.GetRoomClientCount(room), "Client should be in room %s", room)
	}

	// Broadcast to each room and verify reception
	for _, room := range allRooms {
		msg := []byte(`{"room":"` + string(room) + `"}`)
		hub.Broadcast(room, EventNewBlock, msg)

		select {
		case received := <-client.Send:
			assert.Contains(t, string(received), string(room))
		case <-time.After(100 * time.Millisecond):
			t.Fatalf("Should receive message from room %s", room)
		}
	}
}

// TestIntegration_VirtualChainChangedEvent tests virtual chain changed event
func TestIntegration_VirtualChainChangedEvent(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("chain-watcher")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	hub.JoinRoom(client, RoomBlocks)

	chainEvent := map[string]interface{}{
		"addedChainBlockHashes":   []string{"hash1", "hash2"},
		"removedChainBlockHashes": []string{},
		"acceptedTransactionIDs":  []string{"tx1", "tx2"},
	}

	data, err := json.Marshal(chainEvent)
	require.NoError(t, err)

	hub.Broadcast(RoomBlocks, EventVirtualChainChanged, data)

	select {
	case received := <-client.Send:
		var decoded map[string]interface{}
		err := json.Unmarshal(received, &decoded)
		require.NoError(t, err)

		assert.Contains(t, decoded, "addedChainBlockHashes")
		assert.Contains(t, decoded, "removedChainBlockHashes")
		assert.Contains(t, decoded, "acceptedTransactionIDs")
	case <-time.After(time.Second):
		t.Fatal("Timeout waiting for virtual chain changed event")
	}
}

// TestIntegration_RejoinRoomAfterLeave tests rejoining a room after leaving
func TestIntegration_RejoinRoomAfterLeave(t *testing.T) {
	logger, _ := zap.NewDevelopment()
	hub := NewHub(logger)
	go hub.Run()

	client := NewClient("rejoin-client")
	hub.Register(client)
	time.Sleep(10 * time.Millisecond)

	// Join room
	hub.JoinRoom(client, RoomBlocks)
	assert.Equal(t, 1, hub.GetRoomClientCount(RoomBlocks))

	// Leave room
	hub.LeaveRoom(client, RoomBlocks)
	time.Sleep(10 * time.Millisecond)
	assert.Equal(t, 0, hub.GetRoomClientCount(RoomBlocks))

	// Rejoin room
	hub.JoinRoom(client, RoomBlocks)
	assert.Equal(t, 1, hub.GetRoomClientCount(RoomBlocks))

	// Should receive messages again
	hub.Broadcast(RoomBlocks, EventNewBlock, []byte(`{"rejoined":"true"}`))

	select {
	case received := <-client.Send:
		assert.Contains(t, string(received), "rejoined")
	case <-time.After(100 * time.Millisecond):
		t.Fatal("Should receive message after rejoining room")
	}
}
