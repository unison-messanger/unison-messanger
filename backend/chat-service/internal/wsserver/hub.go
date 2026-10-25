package wsserver

import (
	"context"
	"encoding/json"
	"sync"

	"github.com/crucified999/chat-service/internal/chat"
	myredis "github.com/crucified999/chat-service/internal/pkg/redis"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

type Hub struct {
	clients map[string]map[*Client]struct{}
	redis   *myredis.RedisClient
	channel string
	mu      sync.RWMutex
	logger  logger.Logger
	pubsub  interface{ Close() error }
}

func NewHub(redis *myredis.RedisClient, channel string, log logger.Logger) *Hub {
	return &Hub{
		clients: make(map[string]map[*Client]struct{}),
		redis:   redis,
		channel: channel,
		logger:  log.With("component", "websocket_hub"),
	}
}

func (h *Hub) Start(ctx context.Context) error {
	pubsub := h.redis.Subscribe(ctx, h.channel)
	if _, err := pubsub.Receive(ctx); err != nil {
		_ = pubsub.Close()
		return err
	}
	h.pubsub = pubsub

	go func() {
		for message := range pubsub.Channel() {
			var delivery chat.Delivery
			if err := json.Unmarshal([]byte(message.Payload), &delivery); err != nil {
				h.logger.Error("invalid Redis chat event", "err", err)
				continue
			}
			h.deliver(delivery)
		}
	}()
	return nil
}

func (h *Hub) Publish(ctx context.Context, delivery chat.Delivery) error {
	if len(delivery.Recipients) == 0 {
		return nil
	}
	payload, err := json.Marshal(delivery)
	if err != nil {
		return err
	}
	return h.redis.Publish(ctx, h.channel, payload).Err()
}

func (h *Hub) Register(client *Client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	userClients := h.clients[client.UserID]
	if userClients == nil {
		userClients = make(map[*Client]struct{})
		h.clients[client.UserID] = userClients
	}
	userClients[client] = struct{}{}
}

func (h *Hub) Unregister(client *Client) {
	h.mu.Lock()
	userClients := h.clients[client.UserID]
	if userClients != nil {
		delete(userClients, client)
		if len(userClients) == 0 {
			delete(h.clients, client.UserID)
		}
	}
	h.mu.Unlock()
	client.leavePresence()
	client.Close()
}

func (h *Hub) deliver(delivery chat.Delivery) {
	h.mu.RLock()
	clients := make([]*Client, 0)
	for _, userID := range delivery.Recipients {
		for client := range h.clients[userID] {
			clients = append(clients, client)
		}
	}
	h.mu.RUnlock()

	for _, client := range clients {
		if !client.Enqueue(delivery.Payload) {
			h.logger.Warn("disconnecting slow WebSocket client", "user_id", client.UserID)
			h.Unregister(client)
		}
	}
}

func (h *Hub) Close() error {
	h.mu.Lock()
	clients := make([]*Client, 0)
	for _, userClients := range h.clients {
		for client := range userClients {
			clients = append(clients, client)
		}
	}
	h.clients = make(map[string]map[*Client]struct{})
	h.mu.Unlock()

	for _, client := range clients {
		client.Close()
	}
	if h.pubsub != nil {
		return h.pubsub.Close()
	}
	return nil
}
