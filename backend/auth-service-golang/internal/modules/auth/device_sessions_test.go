package auth

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

func TestDeviceSessionRotationAndRevocation(t *testing.T) {
	cache := miniredis.RunT(t)
	client := redis.NewClient(&redis.Options{Addr: cache.Addr()})
	defer client.Close()
	store := NewTokenBlacklist(client)
	ctx := context.Background()
	session := TokenClaims{UserID: "demo-user", SessionID: "demo-device", ExpiresAt: time.Now().Add(time.Hour)}
	if err := store.registerDeviceSession(ctx, session, "", "old", "Demo browser"); err != nil {
		t.Fatal(err)
	}
	if err := store.registerDeviceSession(ctx, session, "old", "current", ""); err != nil {
		t.Fatal(err)
	}
	if err := store.registerDeviceSession(ctx, session, "old", "replayed", ""); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("rotated token replay returned %v", err)
	}
	if err := store.revokeSessionWithRefresh(ctx, session, "old"); err != nil {
		t.Fatal(err)
	}
	sessions, err := store.deviceSessions(ctx, session.UserID, session.SessionID)
	if err != nil || len(sessions) != 1 || !sessions[0].Current || sessions[0].UserAgent != "Demo browser" {
		t.Fatalf("active sessions = %v, err = %v", sessions, err)
	}
	if err := store.revokeDeviceSession(ctx, "other-user", session.SessionID); err != nil {
		t.Fatal(err)
	}
	if err := store.revokeDeviceSession(ctx, session.UserID, session.SessionID); err != nil {
		t.Fatal(err)
	}
	if err := store.registerDeviceSession(ctx, session, "current", "rotated", ""); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("revoked session refresh returned %v", err)
	}
}

func TestTOTPStandardVector(t *testing.T) {
	if got := totp([]byte("12345678901234567890"), 59/30); got != "287082" {
		t.Fatalf("TOTP = %s, want 287082", got)
	}
}
