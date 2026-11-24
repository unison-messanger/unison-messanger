package api

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/crucified999/s3-storage/internal/storage"
	"github.com/golang-jwt/jwt/v5"
	"github.com/unison-messanger/unison-messanger/backend/common-go/httpx"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/common-go/token"
)

const (
	MaxUploadSize     = 32 << 20 // 32 MiB
	mediaServiceScope = "media:service"
)

var (
	errInvalidKey   = errors.New("invalid key")
	errUploadPrefix = errors.New("uploads must use avatars/, chats/, or bdui/ prefix")
)

type Handler struct {
	storage *storage.Storage
	log     logger.Logger
	secret  []byte
	origins []string
}

func NewHandler(
	store *storage.Storage,
	log logger.Logger,
	jwtSecret string,
	allowedOrigins []string,
) *Handler {
	return &Handler{
		storage: store,
		log:     log.With("component", "api"),
		secret:  []byte(jwtSecret),
		origins: append([]string(nil), allowedOrigins...),
	}
}

func (h *Handler) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", h.health)
	mux.Handle("POST /files", h.requireAuth([]string{mediaServiceScope}, http.HandlerFunc(h.upload)))
	// Avatars and BDUI assets are public so <img src> works without Authorization.
	// Other objects still require a valid JWT.
	mux.Handle("GET /files/{key...}", h.optionalAuthForNonAvatars(http.HandlerFunc(h.download)))
	mux.Handle("DELETE /files/{key...}", h.requireAuth([]string{mediaServiceScope}, http.HandlerFunc(h.delete)))
	return h.cors(mux)
}

func (h *Handler) health(w http.ResponseWriter, _ *http.Request) {
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (h *Handler) upload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, MaxUploadSize)
	contentType := strings.TrimSpace(strings.Split(r.Header.Get("Content-Type"), ";")[0])
	if !strings.HasPrefix(contentType, "multipart/") {
		writeError(w, http.StatusUnsupportedMediaType, "multipart form required")
		return
	}

	claims := claimsFrom(r)
	if claims.Scope != mediaServiceScope {
		writeError(w, http.StatusForbidden, "upload requires media:service scope")
		return
	}
	if err := r.ParseMultipartForm(MaxUploadSize); err != nil {
		writeError(w, http.StatusBadRequest, "invalid multipart form or file too large")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "file is required")
		return
	}
	defer file.Close()

	key, err := uploadKey(r.FormValue("key"), header.Filename)
	if errors.Is(err, errInvalidKey) || errors.Is(err, errUploadPrefix) {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err != nil {
		h.log.Error("[API] failed to generate key", "err", err)
		writeError(w, http.StatusInternalServerError, "failed to generate file key")
		return
	}

	objectType := header.Header.Get("Content-Type")
	if objectType == "" {
		objectType = "application/octet-stream"
	}
	result, err := h.storage.Upload(r.Context(), key, file, objectType, header.Size)
	if err != nil {
		h.log.Error("[API] upload failed", "err", err)
		writeError(w, http.StatusInternalServerError, "failed to upload file")
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, result)
}

func (h *Handler) download(w http.ResponseWriter, r *http.Request) {
	key, ok := parseKey(r)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid key")
		return
	}

	obj, err := h.storage.Download(r.Context(), key)
	if err != nil {
		h.log.Error("[API] download failed", "key", key, "err", err)
		writeError(w, http.StatusNotFound, "file not found")
		return
	}
	defer obj.Body.Close()

	setDownloadHeaders(w.Header(), key, obj.ContentType, obj.Size, r.URL.Query().Get("download") == "1")

	if _, err := io.Copy(w, obj.Body); err != nil {
		h.log.Error("[API] stream failed", "key", key, "err", err)
	}
}

func (h *Handler) optionalAuthForNonAvatars(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key, ok := parseKey(r)
		if !ok {
			writeError(w, http.StatusBadRequest, "invalid key")
			return
		}
		if isPublicObject(key) {
			next.ServeHTTP(w, r)
			return
		}
		h.requireAuth(nil, next).ServeHTTP(w, r)
	})
}

func (h *Handler) delete(w http.ResponseWriter, r *http.Request) {
	key, ok := parseKey(r)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid key")
		return
	}

	if err := h.storage.Delete(r.Context(), key); err != nil {
		h.log.Error("[API] delete failed", "key", key, "err", err)
		writeError(w, http.StatusInternalServerError, "failed to delete file")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func parseKey(r *http.Request) (string, bool) {
	return normalizeKey(r.PathValue("key"))
}

func normalizeKey(raw string) (string, bool) {
	key := strings.Trim(raw, "/")
	if key == "" || strings.Contains(key, "..") {
		return "", false
	}
	return key, true
}

func uploadKey(raw, filename string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		id, err := randomID()
		if err != nil {
			return "", err
		}
		return fmt.Sprintf("%s/%s", id, storage.SanitizeKey(filename)), nil
	}
	key, ok := normalizeKey(raw)
	if !ok {
		return "", errInvalidKey
	}
	if !allowedUploadPrefix(key) {
		return "", errUploadPrefix
	}
	return key, nil
}

func allowedUploadPrefix(key string) bool {
	return strings.HasPrefix(key, "avatars/") ||
		strings.HasPrefix(key, "chats/") ||
		strings.HasPrefix(key, "bdui/")
}

func isPublicObject(key string) bool {
	return strings.HasPrefix(key, "avatars/") || strings.HasPrefix(key, "bdui/")
}

func isDocumentContentType(contentType string) bool {
	normalized := strings.ToLower(strings.TrimSpace(strings.Split(contentType, ";")[0]))
	if normalized == "" {
		return false
	}
	if strings.HasPrefix(normalized, "image/") || strings.HasPrefix(normalized, "video/") ||
		strings.HasPrefix(normalized, "audio/") {
		return false
	}
	return true
}

func randomID() (string, error) {
	buf := make([]byte, 16)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}

type tokenClaims struct {
	UserID string `json:"userId"`
	Scope  string `json:"scope,omitempty"`
	jwt.RegisteredClaims
}

type claimsContextKey struct{}

func claimsFrom(r *http.Request) tokenClaims {
	claims, _ := r.Context().Value(claimsContextKey{}).(tokenClaims)
	return claims
}

func verifyToken(raw string, secret []byte) (tokenClaims, bool) {
	var claims tokenClaims
	err := token.Verify(raw, secret, &claims, jwt.WithLeeway(5*time.Second))
	return claims, err == nil && claims.UserID != ""
}

func (h *Handler) requireAuth(allowedScopes []string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rawToken := token.Bearer(r.Header.Get("Authorization"))
		if rawToken == "" {
			writeError(w, http.StatusUnauthorized, "authorization required")
			return
		}
		claims, ok := verifyToken(rawToken, h.secret)
		if !ok {
			writeError(w, http.StatusUnauthorized, "invalid media token")
			return
		}
		if len(allowedScopes) > 0 {
			allowed := false
			for _, scope := range allowedScopes {
				if claims.Scope == scope {
					allowed = true
					break
				}
			}
			if !allowed {
				writeError(w, http.StatusUnauthorized, "invalid media token")
				return
			}
		}
		ctx := context.WithValue(r.Context(), claimsContextKey{}, claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (h *Handler) cors(next http.Handler) http.Handler {
	return httpx.CORS(httpx.CORSOptions{
		AllowedOrigins: h.origins,
		AllowedMethods: []string{"GET", "POST", "DELETE", "OPTIONS"},
		AllowedHeaders: []string{"Authorization", "Content-Type"},
	}, next)
}

func writeError(w http.ResponseWriter, status int, message string) {
	httpx.WriteJSON(w, status, map[string]string{"error": message})
}
