package httpapi

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/unison-messanger/unison-messanger/backend/common-go/httpx"
	"github.com/unison-messanger/unison-messanger/backend/tanker-service/internal/postgres"
)

type store interface {
	Locales(context.Context) (postgres.Locales, error)
	Translation(context.Context, string, string, string) (string, error)
	Dictionary(context.Context, string, string) (map[string]string, error)
}

func New(store store) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if _, err := store.Locales(ctx); err != nil {
			httpx.WriteJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready"})
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /tanker/locales", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		locales, err := store.Locales(ctx)
		if err != nil {
			writeReadError(w, err, "")
			return
		}
		httpx.WriteJSON(w, http.StatusOK, locales)
	})
	mux.HandleFunc("GET /tanker/translations/{namespace}/{locale}", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		query, err := url.ParseQuery(r.URL.RawQuery)
		keys, hasKey := query["key"]
		if err != nil || (hasKey && (len(keys) != 1 || keys[0] == "")) {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"message": "Expected one nonempty translation key"})
			return
		}

		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		namespace, locale := r.PathValue("namespace"), r.PathValue("locale")
		if !hasKey {
			dictionary, err := store.Dictionary(ctx, namespace, locale)
			if err != nil {
				writeReadError(w, err, "Unknown namespace or locale")
				return
			}
			httpx.WriteJSON(w, http.StatusOK, dictionary)
			return
		}

		key := keys[0]
		value, err := store.Translation(ctx, namespace, locale, key)
		if err != nil {
			writeReadError(w, err, "Unknown namespace, locale or translation key")
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"key": key, "value": value})
	})
	return mux
}

func writeReadError(w http.ResponseWriter, err error, notFoundMessage string) {
	status := http.StatusServiceUnavailable
	message := "Translation storage is unavailable"
	switch {
	case errors.Is(err, pgx.ErrNoRows) && notFoundMessage != "":
		status = http.StatusNotFound
		message = notFoundMessage
	case errors.Is(err, context.DeadlineExceeded):
		status = http.StatusGatewayTimeout
		message = "Translation query timed out"
	}
	httpx.WriteJSON(w, status, map[string]string{"message": message})
}
