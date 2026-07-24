package api

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/crucified999/s3-storage/internal/logger"
	"github.com/crucified999/s3-storage/internal/storage"
)

const MAX_UPLOAD_SIZE = 32 << 20 // 32 MB

type Handler struct {
	storage *storage.Storage
	log     logger.Logger
}

func NewHandler(store *storage.Storage, log logger.Logger) *Handler {
	return &Handler{
		storage: store,
		log:     log.With("component", "api"),
	}
}

func (h *Handler) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", h.health)
	mux.HandleFunc("POST /files", h.upload)
	mux.HandleFunc("GET /files/{key...}", h.download)
	mux.HandleFunc("DELETE /files/{key...}", h.delete)
	return mux
}

func (h *Handler) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (h *Handler) upload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, MAX_UPLOAD_SIZE)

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
	}

	contentType := header.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/octet-stream"
	}

	result, err := h.storage.Upload(r.Context(), key, file, contentType, header.Size)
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
	if obj.Size > 0 {
		w.Header().Set("Content-Length", fmt.Sprintf("%d", obj.Size))
	}
	w.Header().Set("Content-Disposition", fmt.Sprintf(`inline; filename="%s"`, storage.SanitizeKey(key)))

	if _, err := io.Copy(w, obj.Body); err != nil {
		h.log.Error("[API] stream failed", "key", key, "err", err)
	}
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

func randomID() (string, error) {
	buf := make([]byte, 16)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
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
