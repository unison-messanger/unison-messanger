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
	myredis "github.com/crucified999/chat-service/internal/pkg/redis"
	"github.com/unison-messanger/unison-messanger/backend/common-go/httpx"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

const (
	maxRequestBody = 512 * 1024
	maxUploadBytes = models.MaxAttachmentBytes
)

type API struct {
	service        *chat.Service
	db             *database.Database
	redis          *myredis.RedisClient
	allowedOrigins []string
	logger         logger.Logger
}

func New(
	service *chat.Service,
	db *database.Database,
	redis *myredis.RedisClient,
	allowedOrigins []string,
	log logger.Logger,
) *API {
	return &API{
		service:        service,
		db:             db,
		redis:          redis,
		allowedOrigins: append([]string(nil), allowedOrigins...),
		logger:         log.With("component", "http_api"),
	}
}

func (a *API) Routes(
	authenticator *auth.Authenticator,
	websocketHandler http.Handler,
) http.Handler {
	root := http.NewServeMux()
	root.HandleFunc("GET /health/live", func(w http.ResponseWriter, _ *http.Request) {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	root.HandleFunc("GET /health/ready", a.ready)
	root.Handle("/ws", websocketHandler)

	protected := http.NewServeMux()
	protected.HandleFunc("POST /v1/rooms", a.createRoom)
	protected.HandleFunc("GET /v1/rooms", a.listRooms)
	protected.HandleFunc("GET /v1/rooms/{roomID}", a.getRoom)
	protected.HandleFunc("PATCH /v1/rooms/{roomID}/settings", a.setRoomSettings)
	protected.HandleFunc("PUT /v1/rooms/{roomID}/members/{userID}", a.setRoomMember)
	protected.HandleFunc("DELETE /v1/rooms/{roomID}/members/{userID}", a.removeRoomMember)
	protected.HandleFunc("GET /v1/rooms/{roomID}/encryption-keys", a.getRoomEncryptionKeys)
	protected.HandleFunc("GET /v1/encryption/keys", a.listOwnEncryptionKeys)
	protected.HandleFunc("PUT /v1/encryption/keys/{keyID}", a.registerEncryptionKey)
	protected.HandleFunc("DELETE /v1/encryption/keys/{keyID}", a.revokeEncryptionKey)
	protected.HandleFunc("GET /v1/rooms/{roomID}/messages", a.listMessages)
	protected.HandleFunc("GET /v1/rooms/{roomID}/messages/stats", a.messageSearchStats)
	protected.HandleFunc("GET /v1/rooms/{roomID}/messages/context", a.messageContext)
	protected.HandleFunc("POST /v1/rooms/{roomID}/messages", a.sendMessage)
	protected.HandleFunc("PATCH /v1/rooms/{roomID}/messages/{messageID}", a.editMessage)
	protected.HandleFunc("DELETE /v1/rooms/{roomID}/messages/{messageID}", a.deleteMessage)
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
	httpx.WriteJSON(w, http.StatusCreated, room)
}

func (a *API) listRooms(w http.ResponseWriter, r *http.Request) {
	page, err := a.service.ListRooms(
		r.Context(),
		auth.UserID(r.Context()),
		queryInt(r, "limit"),
		r.URL.Query().Get("cursor"),
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, page)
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
	httpx.WriteJSON(w, http.StatusOK, page)
}

func (a *API) messageSearchStats(w http.ResponseWriter, r *http.Request) {
	result, err := a.service.MessageSearchStats(r.Context(), auth.UserID(r.Context()), r.PathValue("roomID"))
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, result)
}

func (a *API) messageContext(w http.ResponseWriter, r *http.Request) {
	result, err := a.service.MessageContext(r.Context(), auth.UserID(r.Context()), r.PathValue("roomID"),
		r.URL.Query().Get("message_id"), r.URL.Query().Get("at"))
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, result)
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
	httpx.WriteJSON(w, http.StatusCreated, message)
}

func (a *API) deleteMessage(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Scope string `json:"scope"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	if err := a.service.DeleteMessage(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		r.PathValue("messageID"),
		input.Scope,
	); err != nil {
		a.writeServiceError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) uploadMedia(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxUploadBytes+1024*1024)
	if err := r.ParseMultipartForm(1 << 20); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid multipart form or file too large"})
		return
	}
	defer r.MultipartForm.RemoveAll()
	file, header, err := r.FormFile("file")
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "file is required"})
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
		r.FormValue("encrypted") == "true",
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, result)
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
	httpx.WriteJSON(w, http.StatusCreated, reaction)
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
	parentID := r.PathValue("messageID")
	if input.MessageID != "" && input.MessageID != parentID {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "message id does not match request path"})
		return
	}

	reply, err := a.service.AddReply(
		r.Context(),
		auth.UserID(r.Context()),
		r.PathValue("roomID"),
		parentID,
		input.ReplyID,
	)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, reply)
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
	w.Header().Set("Cache-Control", "no-store")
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
		httpx.WriteJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready"})
		return
	}
	if err := a.redis.Ping(ctx); err != nil {
		httpx.WriteJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready"})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	err := decoder.Decode(target)
	if err == nil {
		var extra json.RawMessage
		if err = decoder.Decode(&extra); errors.Is(err, io.EOF) {
			return true
		}
	}
	httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid JSON body"})
	return false
}

func queryInt(r *http.Request, name string) int {
	value, _ := strconv.Atoi(r.URL.Query().Get(name))
	return value
}

func (a *API) writeServiceError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, chat.ErrGroupContacts):
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "group_members_must_be_contacts"})
	case errors.Is(err, chat.ErrInvalidInput):
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
	case errors.Is(err, chat.ErrForbidden):
		httpx.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "room access denied"})
	case errors.Is(err, chat.ErrConflict):
		httpx.WriteJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
	case errors.Is(err, chat.ErrNotFound):
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "resource not found"})
	case errors.Is(err, context.DeadlineExceeded):
		httpx.WriteJSON(w, http.StatusGatewayTimeout, map[string]string{"error": "request timed out"})
	default:
		a.logger.Error("HTTP request failed", "err", err)
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal server error"})
	}
}

func recoverMiddleware(log logger.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recovered := recover(); recovered != nil {
				log.Error("HTTP handler panic", "panic", recovered)
				httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{
					"error": "internal server error",
				})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func (a *API) cors(next http.Handler) http.Handler {
	return httpx.CORS(httpx.CORSOptions{
		AllowedOrigins:   a.allowedOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Authorization", "Content-Type"},
		ExposedHeaders:   []string{"Content-Disposition", "Content-Type", "Content-Length"},
		AllowCredentials: true,
		AllowWildcard:    true,
	}, next)
}

func timeoutMiddleware(timeout time.Duration, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), timeout)
		defer cancel()
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
