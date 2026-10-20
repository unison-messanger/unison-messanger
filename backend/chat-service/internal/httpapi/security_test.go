package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/crucified999/chat-service/internal/models"
)

func TestCORSPreservesChatPolicy(t *testing.T) {
	api := &API{allowedOrigins: []string{"*"}}
	wrapped := api.cors(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	request := httptest.NewRequest(http.MethodGet, "/", nil)
	request.Header.Set("Origin", "https://chat.example")
	response := httptest.NewRecorder()
	wrapped.ServeHTTP(response, request)
	for name, want := range map[string]string{
		"Access-Control-Allow-Origin":      "https://chat.example",
		"Access-Control-Allow-Credentials": "true",
		"Access-Control-Allow-Methods":     "GET, POST, PUT, DELETE, OPTIONS",
		"Access-Control-Allow-Headers":     "Authorization, Content-Type",
		"Access-Control-Expose-Headers":    "Content-Disposition, Content-Type, Content-Length",
	} {
		if got := response.Header().Get(name); got != want {
			t.Errorf("%s: got %q, want %q", name, got, want)
		}
	}
}

func TestOversizedMessageBodyIsRejected(t *testing.T) {
	body := `{"content":"` + strings.Repeat("A", maxRequestBody) + `","kind":"text"}`
	request := httptest.NewRequest("POST", "/", strings.NewReader(body))
	response := httptest.NewRecorder()
	var input models.SendMessageInput
	if decodeJSON(response, request, &input) {
		t.Fatal("oversized message body must be rejected")
	}
}

func TestValidPlaintextMessageShapeIsAccepted(t *testing.T) {
	request := httptest.NewRequest(
		"POST", "/v1/rooms/room/messages",
		strings.NewReader(`{"content":"hello","kind":"text"}`),
	)
	response := httptest.NewRecorder()
	var input models.SendMessageInput
	if !decodeJSON(response, request, &input) {
		t.Fatalf("plaintext message shape must be accepted, status=%d", response.Code)
	}
	if input.Content != "hello" || input.Kind != "text" {
		t.Fatalf("unexpected input: %+v", input)
	}
}
