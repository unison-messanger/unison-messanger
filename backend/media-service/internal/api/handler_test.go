package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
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

func TestAuthPreservesLeewayAndRequiresUserAndExpiration(t *testing.T) {
	const secret = "test-secret"
	handler := &Handler{secret: []byte(secret)}
	protected := handler.requireAuth([]string{"media:service"}, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		claims := claimsFrom(r)
		if claims.UserID != "user-a" || claims.Scope != "media:service" {
			t.Fatalf("claims missing from request context: %+v", claims)
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	now := time.Now()
	for _, tt := range []struct {
		name       string
		userID     string
		expiration *jwt.NumericDate
		want       int
	}{
		{"within five second leeway", "user-a", jwt.NewNumericDate(now.Add(-time.Second)), http.StatusNoContent},
		{"outside leeway", "user-a", jwt.NewNumericDate(now.Add(-10 * time.Second)), http.StatusUnauthorized},
		{"missing user", "", jwt.NewNumericDate(now.Add(time.Minute)), http.StatusUnauthorized},
		{"missing expiration", "user-a", nil, http.StatusUnauthorized},
	} {
		t.Run(tt.name, func(t *testing.T) {
			raw, err := jwt.NewWithClaims(jwt.SigningMethodHS256, tokenClaims{
				UserID: tt.userID,
				Scope:  "media:service",
				RegisteredClaims: jwt.RegisteredClaims{
					ExpiresAt: tt.expiration,
				},
			}).SignedString([]byte(secret))
			if err != nil {
				t.Fatal(err)
			}
			request := httptest.NewRequest(http.MethodPost, "/files", nil)
			request.Header.Set("Authorization", "Bearer "+raw)
			response := httptest.NewRecorder()
			protected.ServeHTTP(response, request)
			if response.Code != tt.want {
				t.Fatalf("got %d, want %d: %s", response.Code, tt.want, response.Body)
			}
		})
	}
}

func TestCORSPreservesMediaPolicy(t *testing.T) {
	for _, tt := range []struct {
		name    string
		origins []string
		want    string
	}{
		{"explicit origin", []string{"https://chat.example"}, "https://chat.example"},
		{"wildcard does not grant access", []string{"*"}, ""},
	} {
		t.Run(tt.name, func(t *testing.T) {
			handler := &Handler{origins: tt.origins}
			wrapped := handler.cors(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(http.StatusOK)
			}))
			request := httptest.NewRequest(http.MethodGet, "/files/avatar", nil)
			request.Header.Set("Origin", "https://chat.example")
			response := httptest.NewRecorder()
			wrapped.ServeHTTP(response, request)
			if got := response.Header().Get("Access-Control-Allow-Origin"); got != tt.want {
				t.Fatalf("got allowed origin %q, want %q", got, tt.want)
			}
			if tt.want != "" {
				if got := response.Header().Get("Access-Control-Allow-Methods"); got != "GET, POST, DELETE, OPTIONS" {
					t.Errorf("unexpected allowed methods: %q", got)
				}
				if got := response.Header().Get("Access-Control-Allow-Headers"); got != "Authorization, Content-Type" {
					t.Errorf("unexpected allowed headers: %q", got)
				}
			}
			for _, name := range []string{"Access-Control-Allow-Credentials", "Access-Control-Expose-Headers"} {
				if got := response.Header().Get(name); got != "" {
					t.Errorf("media policy unexpectedly received %s: %q", name, got)
				}
			}
		})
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

	for _, key := range []string{"avatars/u/a.png", "bdui/bottom-sheet/item-dark.svg", "bdui/microfrontends/auth/releases/release-1/remoteEntry.js", "bdui/microfrontends/auth/latest.json"} {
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

func TestChatObjectRequiresServiceToken(t *testing.T) {
	secret := "secret"
	handler := &Handler{secret: []byte(secret)}
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	wrapped := handler.optionalAuthForNonAvatars(next)

	for _, tc := range []struct {
		name  string
		token string
		want  int
	}{
		{"no token", "", http.StatusUnauthorized},
		{"user", mediaToken(t, secret, "", time.Now().Add(time.Minute)), http.StatusUnauthorized},
		{"chat service", mediaToken(t, secret, "media:service", time.Now().Add(time.Minute)), http.StatusNoContent},
	} {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/files/chats/r/f.jpg", nil)
			request.SetPathValue("key", "chats/r/f.jpg")
			if tc.token != "" {
				request.Header.Set("Authorization", "Bearer "+tc.token)
			}
			response := httptest.NewRecorder()
			wrapped.ServeHTTP(response, request)
			if response.Code != tc.want {
				t.Fatalf("expected %d, got %d", tc.want, response.Code)
			}
		})
	}
}

func TestAuthReleaseDownloadHeaders(t *testing.T) {
	const prefix = "bdui/microfrontends/auth/releases/release-1/"
	for _, tt := range []struct {
		file        string
		contentType string
		cache       string
	}{
		{"remoteEntry.js", "text/javascript; charset=utf-8", "no-store"},
		{"release-manifest.json", "application/json", "no-store"},
		{"assets/login.123456ab.js", "application/javascript", "public, max-age=31536000, immutable"},
		{"assets/login.123456ab.css", "text/css", "public, max-age=31536000, immutable"},
		{"assets/login.123456ab.js.map", "application/json", "public, max-age=31536000, immutable"},
		{"assets/data.json", "application/json", "public, max-age=31536000, immutable"},
		{"assets/font.woff", "font/woff", "public, max-age=31536000, immutable"},
		{"assets/font.woff2", "font/woff2", "public, max-age=31536000, immutable"},
		{"assets/font.ttf", "font/ttf", "public, max-age=31536000, immutable"},
		{"assets/logo.svg", "image/svg+xml", "public, max-age=31536000, immutable"},
		{"assets/logo.png", "image/png", "public, max-age=31536000, immutable"},
		{"LICENSE.txt", "text/plain", "public, max-age=31536000, immutable"},
	} {
		t.Run(tt.file, func(t *testing.T) {
			headers := make(http.Header)
			setDownloadHeaders(headers, prefix+tt.file, tt.contentType, 123, false)
			if got := headers.Get("Content-Disposition"); !strings.HasPrefix(got, "inline;") {
				t.Errorf("browser asset must render inline, got %q", got)
			}
			if got := headers.Get("Cache-Control"); got != tt.cache {
				t.Errorf("got cache policy %q, want %q", got, tt.cache)
			}
			if got := headers.Get("Content-Type"); got != tt.contentType {
				t.Errorf("content type changed: %q", got)
			}
			if got := headers.Get("Content-Length"); got != "123" {
				t.Errorf("unexpected content length: %q", got)
			}
			if got := headers.Get("X-Content-Type-Options"); got != "nosniff" {
				t.Errorf("missing nosniff: %q", got)
			}
		})
	}
}

func TestAuthLatestDownloadHeaders(t *testing.T) {
	const key = "bdui/microfrontends/auth/latest.json"
	for _, contentType := range []string{"application/json", "text/plain", "application/octet-stream", ""} {
		t.Run(contentType, func(t *testing.T) {
			headers := make(http.Header)
			setDownloadHeaders(headers, key, contentType, 123, false)
			if got := headers.Get("Content-Type"); got != "application/json" {
				t.Errorf("pointer content type: got %q, want application/json", got)
			}
			if got := headers.Get("Content-Disposition"); got != `inline; filename="latest.json"` {
				t.Errorf("pointer disposition: got %q, want inline", got)
			}
			if got := headers.Get("Cache-Control"); got != "no-store" {
				t.Errorf("pointer cache policy: got %q, want no-store", got)
			}
			if got := headers.Get("Content-Length"); got != "123" {
				t.Errorf("unexpected content length: %q", got)
			}
			if got := headers.Get("X-Content-Type-Options"); got != "nosniff" {
				t.Errorf("missing nosniff: %q", got)
			}
		})
	}
}

func TestAuthLatestPolicyMatchesOnlyExactPointerKey(t *testing.T) {
	for _, key := range []string{
		"bdui/microfrontends/auth/latest.json.bak",
		"bdui/microfrontends/auth/latest.json/child.json",
		"bdui/microfrontends/auth/Latest.json",
		"bdui/microfrontends/auth/other/latest.json",
		"bdui/microfrontends/other/latest.json",
		"bdui/settings.json",
	} {
		t.Run(key, func(t *testing.T) {
			headers := make(http.Header)
			setDownloadHeaders(headers, key, "text/plain", 0, false)
			if got := headers.Get("Content-Type"); got != "text/plain" {
				t.Errorf("ordinary BDUI content type changed: %q", got)
			}
			if got := headers.Get("Content-Disposition"); !strings.HasPrefix(got, "attachment;") {
				t.Errorf("ordinary BDUI document disposition changed: %q", got)
			}
			if got := headers.Get("Cache-Control"); got != "public, max-age=604800" {
				t.Errorf("ordinary BDUI cache policy changed: %q", got)
			}
		})
	}
}

func TestAvatarResponsesCannotBeCachedAfterDeletion(t *testing.T) {
	for _, download := range []bool{false, true} {
		headers := make(http.Header)
		setDownloadHeaders(headers, "avatars/alice/photo.png", "image/png", 100, download)
		if got := headers.Get("Cache-Control"); got != "no-store" {
			t.Errorf("download=%t: cache policy = %q, want no-store", download, got)
		}
	}
}

func TestAuthLatestPreservesExplicitDownload(t *testing.T) {
	headers := make(http.Header)
	setDownloadHeaders(headers, "bdui/microfrontends/auth/latest.json", "application/json", 0, true)
	if got := headers.Get("Content-Disposition"); got != `attachment; filename="latest.json"` {
		t.Errorf("explicit download must remain an attachment, got %q", got)
	}
	if got := headers.Get("Cache-Control"); got != "no-store" {
		t.Errorf("explicit pointer download must not be cached, got %q", got)
	}
}

func TestAuthReleaseHeadersPreserveExplicitDownloadAndDocumentPolicy(t *testing.T) {
	for _, tt := range []struct {
		key         string
		contentType string
		download    bool
		cache       string
	}{
		{"bdui/microfrontends/auth/releases/release-1/remoteEntry.js", "text/javascript", true, "no-store"},
		{"bdui/microfrontends/auth/releases/release-1/assets/app.css", "text/css", true, "public, max-age=31536000, immutable"},
		{"bdui/microfrontends/auth/releases/release-1/index.html", "text/html", false, "public, max-age=31536000, immutable"},
		{"bdui/microfrontends/auth/releases/release-1/guide.pdf", "application/pdf", false, "public, max-age=31536000, immutable"},
		{"bdui/app.js", "text/javascript", false, "public, max-age=604800"},
		{"bdui/microfrontends/auth/remoteEntry.js", "text/javascript", false, "public, max-age=604800"},
		{"bdui/microfrontends/other/releases/release-1/app.css", "text/css", false, "public, max-age=604800"},
		{"chats/room-1/remoteEntry.js", "text/javascript", false, "private, max-age=3600"},
		{"chats/room-1/document.pdf", "application/pdf", false, "private, max-age=3600"},
		{"chats/room-1/latest.json", "application/json", false, "private, max-age=3600"},
	} {
		t.Run(tt.key, func(t *testing.T) {
			headers := make(http.Header)
			setDownloadHeaders(headers, tt.key, tt.contentType, 0, tt.download)
			if got := headers.Get("Content-Disposition"); !strings.HasPrefix(got, "attachment;") {
				t.Errorf("expected attachment, got %q", got)
			}
			if got := headers.Get("Cache-Control"); got != tt.cache {
				t.Errorf("got cache policy %q, want %q", got, tt.cache)
			}
		})
	}
}

func TestAuthReleasePrefixRequiresReleaseAndCanonicalFile(t *testing.T) {
	for _, key := range []string{
		"bdui/microfrontends/auth/releases/remoteEntry.js",
		"bdui/microfrontends/auth/releases//remoteEntry.js",
		"bdui/microfrontends/auth/releases/release-1/",
		"bdui/microfrontends/auth/releases/release-1/../remoteEntry.js",
		"bdui/microfrontends/auth/releases/release-1//remoteEntry.js",
		"bdui/microfrontends/auth/releases/release-1\\assets/app.js",
		"chats/bdui/microfrontends/auth/releases/release-1/remoteEntry.js",
	} {
		t.Run(key, func(t *testing.T) {
			if _, ok := authReleaseFile(key); ok {
				t.Fatal("key must not receive auth release policy")
			}
		})
	}
}

func TestAuthReleaseSupportDoesNotExposePrivateChatAssets(t *testing.T) {
	const secret = "test-secret"
	handler := &Handler{secret: []byte(secret)}
	protected := handler.optionalAuthForNonAvatars(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	for _, key := range []string{"chats/room-1/app.js", "chats/room-1/auth/releases/release-1/remoteEntry.js", "chats/room-1/latest.json"} {
		t.Run(key, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/files/"+key, nil)
			request.SetPathValue("key", key)
			response := httptest.NewRecorder()
			protected.ServeHTTP(response, request)
			if response.Code != http.StatusUnauthorized {
				t.Fatalf("private asset without auth: got %d, want 401", response.Code)
			}

			request.Header.Set("Authorization", "Bearer "+mediaToken(t, secret, "media:service", time.Now().Add(time.Minute)))
			response = httptest.NewRecorder()
			protected.ServeHTTP(response, request)
			if response.Code != http.StatusNoContent {
				t.Fatalf("valid service token rejected: got %d, want 204", response.Code)
			}
		})
	}
}
