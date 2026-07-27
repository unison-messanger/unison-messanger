package wsserver

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/crucified999/chat-service/internal/auth"
	"github.com/crucified999/chat-service/internal/chat"
	"github.com/crucified999/chat-service/internal/pkg/logger"
	"github.com/gorilla/websocket"
)

type WsServer struct {
	hub            *Hub
	authenticator  *auth.Authenticator
	service        *chat.Service
	allowedOrigins map[string]struct{}
	logger         logger.Logger
}

func NewWsServer(
	hub *Hub,
	authenticator *auth.Authenticator,
	service *chat.Service,
	allowedOrigins []string,
	log logger.Logger,
) *WsServer {
	origins := make(map[string]struct{}, len(allowedOrigins))
	for _, origin := range allowedOrigins {
		origins[origin] = struct{}{}
	}
	return &WsServer{
		hub:            hub,
		authenticator:  authenticator,
		service:        service,
		allowedOrigins: origins,
		logger:         log.With("component", "websocket"),
	}
}

func (s *WsServer) ServeWs(w http.ResponseWriter, r *http.Request) {
	token := auth.TokenFromWebSocketRequest(r)
	if token == "" {
		http.Error(w, "authorization required", http.StatusUnauthorized)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	claims, err := s.authenticator.Verify(ctx, token)
	if err != nil {
		http.Error(w, "invalid access token", http.StatusUnauthorized)
		return
	}

	upgrader := websocket.Upgrader{
		ReadBufferSize:  4096,
		WriteBufferSize: 4096,
		CheckOrigin:     s.checkOrigin,
	}
	responseHeaders := http.Header{}
	if protocols := strings.Split(r.Header.Get("Sec-WebSocket-Protocol"), ","); len(protocols) == 2 &&
		strings.TrimSpace(protocols[0]) == "bearer" {
		responseHeaders.Set("Sec-WebSocket-Protocol", "bearer")
	}
	conn, err := upgrader.Upgrade(w, r, responseHeaders)
	if err != nil {
		s.logger.Warn("WebSocket upgrade failed", "err", err)
		return
	}

	client := &Client{
		Hub:     s.hub,
		UserID:  claims.UserID,
		Conn:    conn,
		Service: s.service,
		Send:    make(chan []byte, 256),
		Done:    make(chan struct{}),
		Log:     s.logger.With("user_id", claims.UserID),
	}
	s.hub.Register(client)

	go client.WritePump()
	go client.ReadPump()

	ready, _ := json.Marshal(map[string]any{
		"type": "ready",
		"data": map[string]string{"user_id": claims.UserID},
	})
	if !client.Enqueue(ready) {
		s.hub.Unregister(client)
	}
}

func (s *WsServer) checkOrigin(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	if _, allowAll := s.allowedOrigins["*"]; allowAll {
		return true
	}
	_, allowed := s.allowedOrigins[origin]
	return allowed
}
