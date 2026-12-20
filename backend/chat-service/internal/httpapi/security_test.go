package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/crucified999/chat-service/internal/chat"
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
		"Access-Control-Allow-Methods":     "GET, POST, PUT, PATCH, DELETE, OPTIONS",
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

func TestEncryptedMessageShapeIsAccepted(t *testing.T) {
	request := httptest.NewRequest(
		"POST", "/v1/rooms/room/messages",
		strings.NewReader(`{"encrypted_content":"ciphertext","kind":"text"}`),
	)
	response := httptest.NewRecorder()
	var input models.SendMessageInput
	if !decodeJSON(response, request, &input) {
		t.Fatalf("encrypted message shape must be accepted, status=%d", response.Code)
	}
	if input.Content != "" || input.EncryptedContent == nil || *input.EncryptedContent != "ciphertext" || input.Kind != "text" {
		t.Fatalf("unexpected input: %+v", input)
	}
}

func TestDeleteMessageRejectsInvalidRequests(t *testing.T) {
	api := &API{service: &chat.Service{}}
	const roomID = "7c2d4207-2425-41bc-b96d-f86dd99d81be"
	const messageID = "b5283d83-3b6c-4b33-90ca-1919ce54776d"
	for _, tc := range []struct {
		name, messageID, body string
	}{
		{"missing scope", messageID, `{}`},
		{"invalid scope", messageID, `{"scope":"other"}`},
		{"invalid message ID", "invalid", `{"scope":"self"}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodDelete, "/", strings.NewReader(tc.body))
			request.SetPathValue("roomID", roomID)
			request.SetPathValue("messageID", tc.messageID)
			response := httptest.NewRecorder()
			api.deleteMessage(response, request)
			if response.Code != http.StatusBadRequest {
				t.Errorf("delete message status = %d, want %d", response.Code, http.StatusBadRequest)
			}
		})
	}
}

func TestReplyRejectsInvalidReferences(t *testing.T) {
	api := &API{service: &chat.Service{}}
	const parentID = "7c2d4207-2425-41bc-b96d-f86dd99d81be"
	for _, body := range []string{
		`{"message_id":"wrong-parent","reply_id":"b5283d83-3b6c-4b33-90ca-1919ce54776d"}`,
		`{"reply_id":"invalid"}`,
		`{"reply_id":"` + parentID + `"}`,
	} {
		request := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
		request.SetPathValue("roomID", "40d6da49-6d51-464e-a215-d9174b655255")
		request.SetPathValue("messageID", parentID)
		response := httptest.NewRecorder()
		api.addReply(response, request)
		if response.Code != http.StatusBadRequest {
			t.Errorf("reply status = %d, want %d", response.Code, http.StatusBadRequest)
		}
	}
}
