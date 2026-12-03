package wsserver

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/crucified999/chat-service/internal/auth"
	"github.com/crucified999/chat-service/internal/chat"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

type WsServer struct {
	hub            *Hub
	authenticator  *auth.Authenticator
	service        *chat.Service
	instanceID     string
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
	instanceID, err := os.Hostname()
	if err != nil || instanceID == "" {
		instanceID = uuid.NewString()
	}
	return &WsServer{
		hub:            hub,
		authenticator:  authenticator,
		service:        service,
		instanceID:     instanceID,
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

	sessionID := s.instanceID + ":" + uuid.NewString()
	client := &Client{
		Hub:       s.hub,
		UserID:    claims.UserID,
		SessionID: sessionID,
		Conn:      conn,
		Service:   s.service,
		Send:      make(chan []byte, 256),
		Done:      make(chan struct{}),
		Log:       s.logger.With("user_id", claims.UserID),
		VerifyAccess: func(ctx context.Context) error {
			_, err := s.authenticator.Verify(ctx, token)
			return err
		},
	}
	s.hub.Register(client)

	presenceCtx, presenceCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer presenceCancel()
	snapshot, err := s.service.HandleConnect(presenceCtx, claims.UserID, sessionID)
	if err != nil {
		s.logger.Warn("failed to update presence on connect", "err", err, "user_id", claims.UserID)
		s.hub.Unregister(client)
		return
	}

	go client.WritePump()
	go client.ReadPump()

	ready, _ := json.Marshal(map[string]any{
		"type": "ready",
		"data": map[string]string{"user_id": claims.UserID},
	})
	if !client.Enqueue(ready) {
		s.hub.Unregister(client)
		return
	}
	payload, _ := json.Marshal(map[string]any{
		"type": "presence.snapshot",
		"data": map[string]any{"users": snapshot},
	})
	if !client.Enqueue(payload) {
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
