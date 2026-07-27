package httpapi

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/crucified999/chat-service/internal/models"
)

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
