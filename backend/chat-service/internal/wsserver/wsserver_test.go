package wsserver

import (
	"net/http/httptest"
	"testing"
)

func TestCheckOrigin(t *testing.T) {
	server := &WsServer{allowedOrigins: map[string]struct{}{
		"https://messenger.example": {},
	}}

	allowed := httptest.NewRequest("GET", "http://localhost/ws", nil)
	allowed.Header.Set("Origin", "https://messenger.example")
	if !server.checkOrigin(allowed) {
		t.Fatal("expected configured origin to be accepted")
	}

	rejected := httptest.NewRequest("GET", "http://localhost/ws", nil)
	rejected.Header.Set("Origin", "https://evil.example")
	if server.checkOrigin(rejected) {
		t.Fatal("expected unknown origin to be rejected")
	}

	nonBrowser := httptest.NewRequest("GET", "http://localhost/ws", nil)
	if !server.checkOrigin(nonBrowser) {
		t.Fatal("expected request without Origin to be accepted")
	}
}
