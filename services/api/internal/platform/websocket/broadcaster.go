package websocket

import (
	"go.uber.org/zap"
)

// EventBroadcaster provides a high-level API for broadcasting events
// Open/Closed Principle: extend by adding new broadcast methods
type EventBroadcaster struct {
	server *Server
	logger *zap.Logger
}

// NewEventBroadcaster creates a new event broadcaster
func NewEventBroadcaster(server *Server, logger *zap.Logger) *EventBroadcaster {
	return &EventBroadcaster{
		server: server,
		logger: logger.Named("ws-broadcaster"),
	}
}

// BroadcastNewBlock sends a new block event to the blocks room
func (b *EventBroadcaster) BroadcastNewBlock(event BlockEvent) {
	b.server.BroadcastToRoom(RoomBlocks, EventNewBlock, event)
}

// BroadcastStealthStats sends stealth statistics to the stealth room
func (b *EventBroadcaster) BroadcastStealthStats(event StealthStatsEvent) {
	b.server.BroadcastToRoom(RoomStealth, EventStealthStats, event)
}

// BroadcastMempoolSize sends mempool size update to the mempool room
func (b *EventBroadcaster) BroadcastMempoolSize(size int) {
	b.server.BroadcastToRoom(RoomMempool, EventMempoolSize, MempoolEvent{Size: size})
}

// BroadcastLastBlocks sends cached recent blocks to a specific client
func (b *EventBroadcaster) BroadcastLastBlocks(blocks []BlockEvent) {
	b.server.BroadcastToRoom(RoomBlocks, EventLastBlocks, blocks)
}

// GetClientCount returns the total number of connected clients
func (b *EventBroadcaster) GetClientCount() int {
	return b.server.GetClientCount()
}

// GetRoomClientCount returns the number of clients in a specific room
func (b *EventBroadcaster) GetRoomClientCount(room Room) int {
	return b.server.GetRoomClientCount(room)
}

// Ensure EventBroadcaster implements Broadcaster interface
var _ Broadcaster = (*Server)(nil)
