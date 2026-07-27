package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/crucified999/chat-service/internal/auth"
	"github.com/crucified999/chat-service/internal/chat"
	"github.com/crucified999/chat-service/internal/models"
	"github.com/crucified999/chat-service/internal/pkg/database"
	"github.com/crucified999/chat-service/internal/pkg/logger"
	myredis "github.com/crucified999/chat-service/internal/pkg/redis"
)

const maxRequestBody = 64 * 1024

type API struct {
	service        *chat.Service
	db             *database.Database
	redis          *myredis.RedisClient
	allowedOrigins map[string]struct{}
	logger         logger.Logger
}

func New(
	service *chat.Service,
	db *database.Database,
	redis *myredis.RedisClient,
	allowedOrigins []string,
	log logger.Logger,
) *API {
	origins := make(map[string]struct{}, len(allowedOrigins))
	for _, origin := range allowedOrigins {
		origins[origin] = struct{}{}
	}
	return &API{
		service:        service,
		db:             db,
		redis:          redis,
		allowedOrigins: origins,
		logger:         log.With("component", "http_api"),
	}
}

func (a *API) Routes(
	authenticator *auth.Authenticator,
	websocketHandler http.Handler,
) http.Handler {
	root := http.NewServeMux()
	root.HandleFunc("GET /health/live", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	root.HandleFunc("GET /health/ready", a.ready)
	root.Handle("/ws", websocketHandler)

	protected := http.NewServeMux()
	protected.HandleFunc("POST /v1/rooms", a.createRoom)
	protected.HandleFunc("GET /v1/rooms", a.listRooms)
	protected.HandleFunc("GET /v1/rooms/{roomID}/messages", a.listMessages)
	protected.HandleFunc("POST /v1/rooms/{roomID}/messages", a.sendMessage)
	protected.HandleFunc("POST /v1/rooms/{roomID}/read", a.markRead)
	root.Handle("/v1/", authenticator.Middleware(timeoutMiddleware(15*time.Second, protected)))

	return a.cors(recoverMiddleware(a.logger, root))
}

func (a *API) createRoom(w http.ResponseWriter, r *http.Request) {
	var input models.CreateRoomInput
	if !decodeJSON(w, r, &input) {
		return
	}
	room, err := a.service.CreateRoom(r.Context(), auth.UserID(r.Context()), input)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, room)
}

func (a *API) listRooms(w http.ResponseWriter, r *http.Request) {
	page, err := a.service.ListRooms(
		r.Context(),
		auth.UserID(r.Context()),
		queryInt(r, "limit"),
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, page)
}

func (a *API) listMessages(w http.ResponseWriter, r *http.Request) {
	page, err := a.service.ListMessages(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		queryInt(r, "limit"),
		r.URL.Query().Get("cursor"),
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, page)
}

func (a *API) sendMessage(w http.ResponseWriter, r *http.Request) {
	var input models.SendMessageInput
	if !decodeJSON(w, r, &input) {
		return
	}
	message, err := a.service.SendMessage(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		input,
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, message)
}

func (a *API) markRead(w http.ResponseWriter, r *http.Request) {
	var input struct {
		MessageID string `json:"message_id"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	if err := a.service.MarkRead(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		input.MessageID,
	); err != nil {
		a.writeServiceError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) ready(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := a.db.HealthCheck(ctx); err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready"})
		return
	}
	if err := a.redis.Ping(ctx); err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid JSON body"})
		return false
	}
	return true
}

func queryInt(r *http.Request, name string) int {
	value, _ := strconv.Atoi(r.URL.Query().Get(name))
	return value
}

func (a *API) writeServiceError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, chat.ErrInvalidInput):
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
	case errors.Is(err, chat.ErrForbidden):
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "room access denied"})
	case errors.Is(err, chat.ErrNotFound):
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "resource not found"})
	case errors.Is(err, context.DeadlineExceeded):
		writeJSON(w, http.StatusGatewayTimeout, map[string]string{"error": "request timed out"})
	default:
		a.logger.Error("HTTP request failed", "err", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal server error"})
	}
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func recoverMiddleware(log logger.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recovered := recover(); recovered != nil {
				log.Error("HTTP handler panic", "panic", recovered)
				writeJSON(w, http.StatusInternalServerError, map[string]string{
					"error": "internal server error",
				})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func (a *API) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		_, allowAll := a.allowedOrigins["*"]
		_, allowed := a.allowedOrigins[origin]
		if origin != "" && (allowAll || allowed) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func timeoutMiddleware(timeout time.Duration, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), timeout)
		defer cancel()
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
