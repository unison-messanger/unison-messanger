package api

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func mediaToken(t *testing.T, secret, scope string, expires time.Time) string {
	t.Helper()
	raw, err := jwt.NewWithClaims(jwt.SigningMethodHS256, tokenClaims{
		UserID: "user-a",
		Scope:  scope,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(expires),
		},
	}).SignedString([]byte(secret))
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

func TestUploadRequiresServiceScope(t *testing.T) {
	const secret = "test-secret"
	handler := &Handler{secret: []byte(secret)}
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	protected := handler.requireAuth([]string{"media:service"}, next)

	for name, token := range map[string]string{
		"access token": mediaToken(t, secret, "", time.Now().Add(time.Minute)),
		"upload scope": mediaToken(t, secret, "media:upload", time.Now().Add(time.Minute)),
		"expired":      mediaToken(t, secret, "media:service", time.Now().Add(-time.Minute)),
	} {
		t.Run(name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "/files", nil)
			request.Header.Set("Authorization", "Bearer "+token)
			response := httptest.NewRecorder()
			protected.ServeHTTP(response, request)
			if response.Code != http.StatusUnauthorized {
				t.Fatalf("expected 401, got %d", response.Code)
			}
		})
	}

	request := httptest.NewRequest(http.MethodPost, "/files", nil)
	request.Header.Set("Authorization", "Bearer "+
		mediaToken(t, secret, "media:service", time.Now().Add(time.Minute)))
	response := httptest.NewRecorder()
	protected.ServeHTTP(response, request)
	if response.Code != http.StatusNoContent {
		t.Fatalf("valid ticket rejected: %d", response.Code)
	}
}
