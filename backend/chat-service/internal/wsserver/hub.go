package wsserver

import (
	"encoding/json"
	"sync"

	"github.com/crucified999/chat-service/internal/models"
	"github.com/crucified999/chat-service/internal/pkg/logger"
	myredis "github.com/crucified999/chat-service/internal/pkg/redis"
)

type Room struct {
	Id      string             `json:"id"`
	Name    string             `json:"name"`
	Clients map[string]*Client `json:"clients"`
}

type Hub struct {
	Clients    map[string]*Client
	Broadcast  chan []byte
	Register   chan *Client
	Unregister chan *Client
	redis      *myredis.RedisClient
	mu         sync.RWMutex
	logger     logger.Logger
}

func NewHub(redis *myredis.RedisClient, logger logger.Logger) *Hub {
	return &Hub{
		Clients:    make(map[string]*Client),
		Broadcast:  make(chan []byte),
		Register:   make(chan *Client),
		Unregister: make(chan *Client),
		redis:      redis,
		logger:     logger.With("component", "hub"),
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.Register:
			h.Clients[client.Id] = client
			// h.redis.SetUserOnline(client.Id)
		case client := <-h.Unregister:
			if _, ok := h.Clients[client.Id]; ok {
				delete(h.Clients, client.Id)

			}

			// h.redis.SetUserOffline(client.Id)
		case message := <-h.Broadcast:
			h.HandleMessage(message)
		}
	}
}

func (h *Hub) BroadcastStatus(userId string, status string) {
	message := models.Message{
		Type:     models.TypeStatus,
		SenderId: userId,
		Status:   status,
	}

	bytes, _ := json.Marshal(message)

	for _, client := range h.Clients {
		select {
		case client.Send <- bytes:
		default:
			close(client.Send)
			delete(h.Clients, client.Id)
		}
	}
}

func (h *Hub) HandleMessage(message []byte) {
	var msg models.Message

	if err := json.Unmarshal(message, &msg); err != nil {
		h.logger.Error("[HUB] Error unmarshalling", "err", err)
		return
	}

	if msg.Type == models.TypeTyping {
		h.RouteMessage(msg, message)
		return
	}

	if msg.Type == models.TypePrivate || msg.Type == models.TypeGroup {
		// Сохранение в базу данных
		h.RouteMessage(msg, message)
	}
}

func (h *Hub) RouteMessage(msg models.Message, rawMessages []byte) {
	if msg.Type == models.TypePrivate || (msg.Type == models.TypeTyping && msg.TargetId != "") {
		if target, ok := h.Clients[msg.TargetId]; ok {
			target.Send <- rawMessages
		}
	} else if msg.Type == models.TypeGroup {
		members := getGroupMembers(msg.TargetId)

		for _, memberId := range members {
			if memberId == msg.SenderId {
				continue
			}

			if client, ok := h.Clients[memberId]; ok {
				client.Send <- rawMessages
			}
		}
	}
}

func getGroupMembers(groupId string) []string {
	return nil
}
