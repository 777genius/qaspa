package websocket

import (
	"sync"

	"go.uber.org/zap"
)

// Client represents a connected WebSocket client
type Client struct {
	ID     string
	Rooms  map[Room]bool
	Send   chan []byte
	mu     sync.RWMutex
}

// NewClient creates a new client instance
func NewClient(id string) *Client {
	return &Client{
		ID:    id,
		Rooms: make(map[Room]bool),
		Send:  make(chan []byte, 256),
	}
}

// JoinRoom adds the client to a room
func (c *Client) JoinRoom(room Room) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.Rooms[room] = true
}

// LeaveRoom removes the client from a room
func (c *Client) LeaveRoom(room Room) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.Rooms, room)
}

// IsInRoom checks if client is in a specific room
func (c *Client) IsInRoom(room Room) bool {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.Rooms[room]
}

// Hub maintains the set of active clients and broadcasts messages
// Single Responsibility: manages client connections and room membership
type Hub struct {
	clients    map[string]*Client
	rooms      map[Room]map[string]*Client
	register   chan *Client
	unregister chan *Client
	broadcast  chan *broadcastMessage
	mu         sync.RWMutex
	logger     *zap.Logger
}

type broadcastMessage struct {
	room  Room
	event string
	data  []byte
}

// NewHub creates a new Hub instance
func NewHub(logger *zap.Logger) *Hub {
	return &Hub{
		clients:    make(map[string]*Client),
		rooms:      make(map[Room]map[string]*Client),
		register:   make(chan *Client),
		unregister: make(chan *Client),
		broadcast:  make(chan *broadcastMessage, 256),
		logger:     logger.Named("ws-hub"),
	}
}

// Run starts the hub's event loop
func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client.ID] = client
			h.mu.Unlock()
			h.logger.Debug("Client connected", zap.String("client_id", client.ID))

		case client := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[client.ID]; ok {
				// Remove from all rooms
				for room := range client.Rooms {
					if roomClients, ok := h.rooms[room]; ok {
						delete(roomClients, client.ID)
					}
				}
				delete(h.clients, client.ID)
				close(client.Send)
			}
			h.mu.Unlock()
			h.logger.Debug("Client disconnected", zap.String("client_id", client.ID))

		case msg := <-h.broadcast:
			h.mu.RLock()
			if roomClients, ok := h.rooms[msg.room]; ok {
				for _, client := range roomClients {
					select {
					case client.Send <- msg.data:
					default:
						// Client buffer full, skip
						h.logger.Warn("Client buffer full, dropping message",
							zap.String("client_id", client.ID))
					}
				}
			}
			h.mu.RUnlock()
		}
	}
}

// Register adds a client to the hub
func (h *Hub) Register(client *Client) {
	h.register <- client
}

// Unregister removes a client from the hub
func (h *Hub) Unregister(client *Client) {
	h.unregister <- client
}

// JoinRoom adds a client to a room
func (h *Hub) JoinRoom(client *Client, room Room) {
	h.mu.Lock()
	defer h.mu.Unlock()

	if _, ok := h.rooms[room]; !ok {
		h.rooms[room] = make(map[string]*Client)
	}
	h.rooms[room][client.ID] = client
	client.JoinRoom(room)

	h.logger.Debug("Client joined room",
		zap.String("client_id", client.ID),
		zap.String("room", string(room)))
}

// LeaveRoom removes a client from a room
func (h *Hub) LeaveRoom(client *Client, room Room) {
	h.mu.Lock()
	defer h.mu.Unlock()

	if roomClients, ok := h.rooms[room]; ok {
		delete(roomClients, client.ID)
	}
	client.LeaveRoom(room)

	h.logger.Debug("Client left room",
		zap.String("client_id", client.ID),
		zap.String("room", string(room)))
}

// GetRoomClientCount returns the number of clients in a room
func (h *Hub) GetRoomClientCount(room Room) int {
	h.mu.RLock()
	defer h.mu.RUnlock()

	if roomClients, ok := h.rooms[room]; ok {
		return len(roomClients)
	}
	return 0
}

// GetTotalClientCount returns the total number of connected clients
func (h *Hub) GetTotalClientCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clients)
}

// Broadcast sends a message to all clients in a room
func (h *Hub) Broadcast(room Room, event string, data []byte) {
	h.broadcast <- &broadcastMessage{
		room:  room,
		event: event,
		data:  data,
	}
}
