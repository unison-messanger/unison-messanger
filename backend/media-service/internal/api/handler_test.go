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

func TestAllowedUploadPrefix(t *testing.T) {
	tests := []struct {
		key  string
		want bool
	}{
		{key: "avatars/u/a.png", want: true},
		{key: "chats/r/u/f.jpg", want: true},
		{key: "bdui/bottom-sheet/item-dark.svg", want: true},
		{key: "other/x.svg", want: false},
		{key: "bdui", want: false},
	}

	for _, tt := range tests {
		if got := allowedUploadPrefix(tt.key); got != tt.want {
			t.Fatalf("%s: got %v want %v", tt.key, got, tt.want)
		}
	}
}

func TestIsPublicObject(t *testing.T) {
	if !isPublicObject("bdui/bottom-sheet/item-dark.svg") {
		t.Fatal("bdui objects should be public")
	}
	if !isPublicObject("avatars/u/a.png") {
		t.Fatal("avatar objects should be public")
	}
	if isPublicObject("chats/r/f.jpg") {
		t.Fatal("chat objects should stay private")
	}
}

func TestPublicObjectSkipsAuth(t *testing.T) {
	handler := &Handler{secret: []byte("secret")}
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	wrapped := handler.optionalAuthForNonAvatars(next)

	for _, key := range []string{"avatars/u/a.png", "bdui/bottom-sheet/item-dark.svg"} {
		t.Run(key, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/files/"+key, nil)
			request.SetPathValue("key", key)
			response := httptest.NewRecorder()
			wrapped.ServeHTTP(response, request)
			if response.Code != http.StatusNoContent {
				t.Fatalf("expected 204, got %d", response.Code)
			}
		})
	}
}

func TestPrivateObjectRequiresAuth(t *testing.T) {
	handler := &Handler{secret: []byte("secret")}
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	wrapped := handler.optionalAuthForNonAvatars(next)

	request := httptest.NewRequest(http.MethodGet, "/files/chats/r/f.jpg", nil)
	request.SetPathValue("key", "chats/r/f.jpg")
	response := httptest.NewRecorder()
	wrapped.ServeHTTP(response, request)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", response.Code)
	}
}
