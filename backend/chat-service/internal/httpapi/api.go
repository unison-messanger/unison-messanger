package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path"
	"strconv"
	"strings"
	"time"

	"github.com/crucified999/chat-service/internal/auth"
	"github.com/crucified999/chat-service/internal/chat"
	"github.com/crucified999/chat-service/internal/models"
	"github.com/crucified999/chat-service/internal/pkg/database"
	"github.com/crucified999/chat-service/internal/pkg/logger"
	myredis "github.com/crucified999/chat-service/internal/pkg/redis"
)

const (
	maxRequestBody = 64 * 1024
	maxUploadBytes = models.MaxAttachmentBytes
)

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
	protected.HandleFunc("POST /v1/rooms/{roomID}/media", a.uploadMedia)
	protected.HandleFunc("GET /v1/rooms/{roomID}/attachments/{attachmentID}", a.downloadAttachment)
	protected.HandleFunc("POST /v1/rooms/{roomID}/read", a.markRead)
	protected.HandleFunc("POST /v1/rooms/{roomID}/reactions", a.addReaction)
	protected.HandleFunc("DELETE /v1/rooms/{roomID}/reactions", a.removeReaction)
	protected.HandleFunc("POST /v1/rooms/{roomID}/messages/{messageID}/replies", a.addReply)
	root.Handle("/v1/", authenticator.Middleware(timeoutMiddleware(2*time.Minute, protected)))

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

func (a *API) uploadMedia(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxUploadBytes+1024*1024)
	if err := r.ParseMultipartForm(maxUploadBytes); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid multipart form or file too large"})
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "file is required"})
		return
	}
	defer file.Close()

	kind := strings.TrimSpace(r.FormValue("kind"))
	contentType := header.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	result, err := a.service.UploadMedia(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		kind,
		header.Filename,
		contentType,
		file,
		header.Size,
		optionalPositiveInt(r.FormValue("width")),
		optionalPositiveInt(r.FormValue("height")),
		optionalPositiveInt(r.FormValue("duration_ms")),
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, result)
}

func (a *API) addReaction(w http.ResponseWriter, r *http.Request) {
	var input struct {
		MessageID string `json:"message_id"`
		Reaction  string `json:"reaction"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	reaction, err := a.service.AddReaction(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		input.MessageID,
		input.Reaction,
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, reaction)
}

func (a *API) removeReaction(w http.ResponseWriter, r *http.Request) {
	var input struct {
		MessageID string `json:"message_id"`
		Reaction  string `json:"reaction"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}

	if err := a.service.RemoveReaction(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		input.MessageID,
		input.Reaction,
	); err != nil {
		a.writeServiceError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) addReply(w http.ResponseWriter, r *http.Request) {
	var input struct {
		MessageID string `json:"message_id"`
		ReplyID   string `json:"reply_id"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}

	reply, err := a.service.AddReply(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		input.MessageID,
		input.ReplyID,
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, reply)
}

func (a *API) downloadAttachment(w http.ResponseWriter, r *http.Request) {
	attachment, object, err := a.service.OpenAttachment(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		r.PathValue("attachmentID"),
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	defer object.Body.Close()

	filename := "file"
	if attachment.FileName != nil && *attachment.FileName != "" {
		filename = path.Base(*attachment.FileName)
	}
	contentType := attachment.MimeType
	if object.ContentType != "" {
		contentType = object.ContentType
	}
	if contentType != "" {
		w.Header().Set("Content-Type", contentType)
	}
	disposition := "inline"
	if attachment.Kind == models.MessageKindFile || r.URL.Query().Get("download") == "1" {
		disposition = "attachment"
	}
	w.Header().Set("Content-Disposition", fmt.Sprintf(`%s; filename="%s"`, disposition, filename))
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, max-age=3600")
	if object.Size > 0 {
		w.Header().Set("Content-Length", strconv.FormatInt(object.Size, 10))
	} else if attachment.SizeBytes > 0 {
		w.Header().Set("Content-Length", strconv.FormatInt(attachment.SizeBytes, 10))
	}

	if _, err := io.Copy(w, object.Body); err != nil {
		a.logger.Error("stream attachment failed", "err", err)
	}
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

func optionalPositiveInt(value string) *int {
	value = strings.TrimSpace(value)
	if value == "" {
		return nil
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		return nil
	}
	return &parsed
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
			w.Header().Set("Access-Control-Expose-Headers", "Content-Disposition, Content-Type, Content-Length")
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
