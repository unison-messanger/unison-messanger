package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/unison-messanger/unison-messanger/backend/tanker-service/internal/postgres"
)

func TestTranslationRoutesWithPostgres(t *testing.T) {
	dsn := os.Getenv("TANKER_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set TANKER_TEST_DATABASE_URL to an empty testing database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(context.Background())
	var schemaExists bool
	if err := tx.QueryRow(ctx, `SELECT to_regnamespace('tanker') IS NOT NULL`).Scan(&schemaExists); err != nil {
		t.Fatal(err)
	}
	if schemaExists {
		t.Fatal("TANKER_TEST_DATABASE_URL must point to a database without a tanker schema")
	}
	if err := postgres.ApplyMigrations(ctx, tx); err != nil {
		t.Fatal(err)
	}
	if err := postgres.ApplyMigrations(ctx, tx); err != nil {
		t.Fatal(err)
	}
	seed := os.DirFS("../../catalogs")
	if err := postgres.Seed(ctx, tx, seed); err != nil {
		t.Fatal(err)
	}
	handler := New(postgres.NewRepository(tx))
	tests := []struct {
		path   string
		status int
		key    string
		value  string
	}{
		{"/health", http.StatusOK, "status", "ok"},
		{"/tanker/locales", http.StatusOK, "defaultLocale", "ru"},
		{"/tanker/translations/auth/en", http.StatusOK, "auth.login", "Login"},
		{"/tanker/translations/auth/en?key=auth.login", http.StatusOK, "value", "Login"},
		{"/tanker/translations/auth/en?key=missing", http.StatusNotFound, "", ""},
		{"/tanker/translations/auth/unknown", http.StatusNotFound, "", ""},
		{"/tanker/translations/missing/en", http.StatusNotFound, "", ""},
		{"/tanker/translations/auth/en?key=", http.StatusBadRequest, "", ""},
		{"/tanker/translations/auth/en?key=auth.login&key=auth.phone", http.StatusBadRequest, "", ""},
	}
	for _, tt := range tests {
		t.Run(tt.path, func(t *testing.T) {
			checkResponse(t, handler, tt.path, tt.status, tt.key, tt.value)
		})
	}

	if _, err := tx.Exec(ctx, `
		UPDATE tanker.translations SET value = 'Sign in' WHERE namespace = 'auth' AND locale = 'en' AND key = 'auth.login';
		INSERT INTO tanker.locales (code, label) VALUES ('fr-CA', 'Français');
		INSERT INTO tanker.namespaces (name) VALUES ('admin');
		INSERT INTO tanker.translations (namespace, locale, key, value) VALUES ('admin', 'ru', 'heading', 'Настройки');
		INSERT INTO tanker.translations (namespace, locale, key, value) VALUES ('auth', 'fr-CA', 'auth.login', 'Connexion');
		INSERT INTO tanker.translations (namespace, locale, key, value) VALUES ('auth', 'fr-CA', 'new.key', 'Nouveau');`); err != nil {
		t.Fatal(err)
	}
	if err := postgres.Seed(ctx, tx, seed); err != nil {
		t.Fatal(err)
	}
	checkResponse(t, handler, "/tanker/translations/auth/en?key=auth.login", http.StatusOK, "value", "Sign in")
	checkResponse(t, handler, "/tanker/translations/auth/fr-CA", http.StatusOK, "auth.login", "Connexion")
	checkResponse(t, handler, "/tanker/translations/auth/fr-CA?key=new.key", http.StatusOK, "value", "Nouveau")
	checkResponse(t, handler, "/tanker/translations/admin/fr-CA?key=heading", http.StatusOK, "value", "Настройки")

	metadata, err := postgres.NewRepository(tx).Locales(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(metadata.Locales) != 3 || metadata.Locales[2].Locale != "fr-CA" {
		t.Fatalf("new locale missing from metadata: %+v", metadata.Locales)
	}
}

func checkResponse(t *testing.T, handler http.Handler, path string, status int, key, value string) {
	t.Helper()
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
	if response.Code != status {
		t.Fatalf("%s status = %d, want %d. Body: %s", path, response.Code, status, response.Body)
	}
	if key == "" {
		return
	}
	var body map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body[key] != value {
		t.Errorf("%s body[%q] = %v, want %q", path, key, body[key], value)
	}
}

func TestReadErrors(t *testing.T) {
	for _, tt := range []struct {
		err     error
		missing string
		status  int
	}{
		{pgx.ErrNoRows, "Unknown translation", http.StatusNotFound},
		{pgx.ErrNoRows, "", http.StatusServiceUnavailable},
		{errors.New("connection closed"), "Unknown translation", http.StatusServiceUnavailable},
		{context.DeadlineExceeded, "Unknown translation", http.StatusGatewayTimeout},
	} {
		response := httptest.NewRecorder()
		writeReadError(response, tt.err, tt.missing)
		if response.Code != tt.status {
			t.Errorf("error %v returned %d, want %d", tt.err, response.Code, tt.status)
		}
	}
}
