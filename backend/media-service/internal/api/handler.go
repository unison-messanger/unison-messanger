package api

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/crucified999/s3-storage/internal/logger"
	"github.com/crucified999/s3-storage/internal/storage"
	"github.com/golang-jwt/jwt/v5"
)

const MAX_UPLOAD_SIZE = 32 << 20 // 32 MB

type Handler struct {
	storage *storage.Storage
	log     logger.Logger
	secret  []byte
	origins map[string]struct{}
}

func NewHandler(
	store *storage.Storage,
	log logger.Logger,
	jwtSecret string,
	allowedOrigins []string,
) *Handler {
	origins := make(map[string]struct{}, len(allowedOrigins))
	for _, origin := range allowedOrigins {
		origins[origin] = struct{}{}
	}
	return &Handler{
		storage: store,
		log:     log.With("component", "api"),
		secret:  []byte(jwtSecret),
		origins: origins,
	}
}

func (h *Handler) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", h.health)
	mux.Handle("POST /files", h.requireAuth([]string{"media:service"}, http.HandlerFunc(h.upload)))
	// Avatars and BDUI assets are public so <img src> works without Authorization.
	// Other objects still require a valid JWT.
	mux.Handle("GET /files/{key...}", h.optionalAuthForNonAvatars(http.HandlerFunc(h.download)))
	mux.Handle("DELETE /files/{key...}", h.requireAuth([]string{"media:service"}, http.HandlerFunc(h.delete)))
	return h.cors(mux)
}

func (h *Handler) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (h *Handler) upload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, MAX_UPLOAD_SIZE)
	contentType := strings.TrimSpace(strings.Split(r.Header.Get("Content-Type"), ";")[0])
	if !strings.HasPrefix(contentType, "multipart/") {
		writeError(w, http.StatusUnsupportedMediaType, "multipart form required")
		return
	}

	claims := claimsFrom(r)
	if claims.Scope != "media:service" {
		writeError(w, http.StatusForbidden, "upload requires media:service scope")
		return
	}
	if err := r.ParseMultipartForm(MAX_UPLOAD_SIZE); err != nil {
		writeError(w, http.StatusBadRequest, "invalid multipart form or file too large")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "file is required")
		return
	}
	defer file.Close()

	filename := storage.SanitizeKey(header.Filename)
	key := strings.TrimSpace(r.FormValue("key"))
	if key == "" {
		id, genErr := randomID()
		if genErr != nil {
			h.log.Error("[API] failed to generate key", "err", genErr)
			writeError(w, http.StatusInternalServerError, "failed to generate file key")
			return
		}
		key = fmt.Sprintf("%s/%s", id, filename)
	} else {
		key = strings.Trim(key, "/")
		if key == "" || strings.Contains(key, "..") {
			writeError(w, http.StatusBadRequest, "invalid key")
			return
		}
		if !allowedUploadPrefix(key) {
			writeError(w, http.StatusBadRequest, "uploads must use avatars/, chats/, or bdui/ prefix")
			return
		}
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
	writeJSON(w, http.StatusCreated, result)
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

	if obj.ContentType != "" {
		w.Header().Set("Content-Type", obj.ContentType)
	}
	filename := storage.SanitizeKey(key)
	disposition := "inline"
	if r.URL.Query().Get("download") == "1" || isDocumentContentType(obj.ContentType) {
		disposition = "attachment"
	}
	w.Header().Set("Content-Disposition", fmt.Sprintf(`%s; filename="%s"`, disposition, filename))
	if obj.Size > 0 {
		w.Header().Set("Content-Length", fmt.Sprintf("%d", obj.Size))
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	switch {
	case strings.HasPrefix(key, "bdui/"):
		w.Header().Set("Cache-Control", "public, max-age=604800")
	case isPublicObject(key):
		w.Header().Set("Cache-Control", "public, max-age=86400")
	default:
		w.Header().Set("Cache-Control", "private, max-age=3600")
	}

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
	key := strings.Trim(r.PathValue("key"), "/")
	if key == "" || strings.Contains(key, "..") {
		return "", false
	}
	return key, true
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

func (h *Handler) requireAuth(allowedScopes []string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		const prefix = "Bearer "
		header := r.Header.Get("Authorization")
		if !strings.HasPrefix(header, prefix) {
			writeError(w, http.StatusUnauthorized, "authorization required")
			return
		}
		var claims tokenClaims
		token, err := jwt.ParseWithClaims(
			strings.TrimSpace(strings.TrimPrefix(header, prefix)),
			&claims,
			func(token *jwt.Token) (any, error) {
				if token.Method.Alg() != jwt.SigningMethodHS256.Alg() {
					return nil, errors.New("unexpected JWT algorithm")
				}
				return h.secret, nil
			},
			jwt.WithExpirationRequired(),
			jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
			jwt.WithLeeway(5*time.Second),
		)
		if err != nil || !token.Valid || claims.UserID == "" {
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
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if _, allowed := h.origins[origin]; origin != "" && allowed {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(payload); err != nil && !errors.Is(err, http.ErrHandlerTimeout) {
		return
	}
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}
