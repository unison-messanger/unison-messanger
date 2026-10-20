package httpx

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"
)

func TestCORSOriginPolicy(t *testing.T) {
	for _, tt := range []struct {
		name          string
		origin        string
		allowed       []string
		allowWildcard bool
		wantAllowed   bool
	}{
		{"allowed origin", "https://chat.example", []string{"https://chat.example"}, false, true},
		{"denied origin", "https://other.example", []string{"https://chat.example"}, false, false},
		{"no origin", "", []string{"*"}, true, false},
		{"chat wildcard", "https://other.example", []string{"*"}, true, true},
		{"media wildcard disabled", "https://other.example", []string{"*"}, false, false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			calls := 0
			wrapped := CORS(CORSOptions{
				AllowedOrigins:   tt.allowed,
				AllowWildcard:    tt.allowWildcard,
				AllowedMethods:   []string{"GET", "POST", "OPTIONS"},
				AllowedHeaders:   []string{"Authorization", "Content-Type"},
				ExposedHeaders:   []string{"Content-Disposition", "Content-Length"},
				AllowCredentials: true,
			}, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				calls++
				w.WriteHeader(http.StatusAccepted)
			}))
			request := httptest.NewRequest(http.MethodGet, "/", nil)
			request.Header.Set("Origin", tt.origin)
			response := httptest.NewRecorder()
			wrapped.ServeHTTP(response, request)
			if calls != 1 || response.Code != http.StatusAccepted {
				t.Fatalf("wrapped handler was not called: calls=%d, status=%d", calls, response.Code)
			}
			if !tt.wantAllowed {
				for _, name := range []string{
					"Access-Control-Allow-Origin", "Access-Control-Allow-Methods",
					"Access-Control-Allow-Headers", "Access-Control-Allow-Credentials",
					"Access-Control-Expose-Headers", "Vary",
				} {
					if got := response.Header().Get(name); got != "" {
						t.Errorf("denied origin received %s: %q", name, got)
					}
				}
				return
			}
			for name, want := range map[string]string{
				"Access-Control-Allow-Origin":      tt.origin,
				"Access-Control-Allow-Methods":     "GET, POST, OPTIONS",
				"Access-Control-Allow-Headers":     "Authorization, Content-Type",
				"Access-Control-Expose-Headers":    "Content-Disposition, Content-Length",
				"Access-Control-Allow-Credentials": "true",
				"Vary":                             "Origin",
			} {
				if got := response.Header().Get(name); got != want {
					t.Errorf("%s: got %q, want %q", name, got, want)
				}
			}
		})
	}
}

func TestCORSPreflightDoesNotCallNext(t *testing.T) {
	for _, origin := range []string{"https://chat.example", "https://other.example", ""} {
		t.Run(origin, func(t *testing.T) {
			wrapped := CORS(CORSOptions{
				AllowedOrigins: []string{"https://chat.example"},
				AllowedMethods: []string{"GET", "OPTIONS"},
			}, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
				t.Fatal("preflight must not reach the application")
			}))
			request := httptest.NewRequest(http.MethodOptions, "/", nil)
			request.Header.Set("Origin", origin)
			response := httptest.NewRecorder()
			wrapped.ServeHTTP(response, request)
			if response.Code != http.StatusNoContent || response.Body.Len() != 0 {
				t.Fatalf("expected empty 204 response, got %d: %s", response.Code, response.Body)
			}
		})
	}
}

func TestCORSPreservesVary(t *testing.T) {
	for _, tt := range []struct {
		name string
		vary []string
		want []string
	}{
		{"other fields", []string{"Accept-Encoding", "Accept-Language"}, []string{"Accept-Encoding", "Accept-Language", "Origin"}},
		{"origin already present", []string{"Accept-Encoding, origin"}, []string{"Accept-Encoding, origin"}},
		{"all fields", []string{"*"}, []string{"*"}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			wrapped := CORS(CORSOptions{
				AllowedOrigins: []string{"https://chat.example"},
			}, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
			request := httptest.NewRequest(http.MethodGet, "/", nil)
			request.Header.Set("Origin", "https://chat.example")
			response := httptest.NewRecorder()
			for _, field := range tt.vary {
				response.Header().Add("Vary", field)
			}
			wrapped.ServeHTTP(response, request)
			if got := response.Header().Values("Vary"); !reflect.DeepEqual(got, tt.want) {
				t.Fatalf("got Vary %v, want %v", got, tt.want)
			}
			if got := response.Header().Get("Access-Control-Allow-Credentials"); got != "" {
				t.Fatalf("credentials were not enabled, got %q", got)
			}
		})
	}
}

func TestWriteJSON(t *testing.T) {
	response := httptest.NewRecorder()
	WriteJSON(response, http.StatusCreated, map[string]string{"status": "created"})
	if response.Code != http.StatusCreated || response.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("unexpected response: %d, %v", response.Code, response.Header())
	}
	var decoded map[string]string
	if err := json.Unmarshal(response.Body.Bytes(), &decoded); err != nil {
		t.Fatal(err)
	}
	if decoded["status"] != "created" {
		t.Fatalf("unexpected response body: %s", response.Body)
	}
}
