package auth

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	goredis "github.com/redis/go-redis/v9"
)

func newTestRedis(t *testing.T) (*miniredis.Miniredis, *goredis.Client) {
	t.Helper()
	server := miniredis.RunT(t)
	client := goredis.NewClient(&goredis.Options{Addr: server.Addr(), MaxRetries: -1})
	t.Cleanup(func() { _ = client.Close() })
	return server, client
}

func TestSessionRevocationCompatibilityAndExpiry(t *testing.T) {
	server, client := newTestRedis(t)
	store := NewTokenBlacklist(client)
	ctx := context.Background()
	now := time.Now().Truncate(time.Millisecond)
	server.SetTime(now)
	raw := "signed.access.token"
	if revoked, err := store.IsRevoked(ctx, raw); err != nil || revoked {
		t.Fatalf("unused token revoked = %v, err = %v", revoked, err)
	}
	expiresAt := now.Add(90 * time.Second)
	if err := store.Revoke(ctx, raw, expiresAt); err != nil {
		t.Fatal(err)
	}
	hash := sha256.Sum256([]byte(raw))
	key := "jwt:blacklist:" + hex.EncodeToString(hash[:])
	if value, err := server.Get(key); err != nil || value != "1" {
		t.Fatal("revocation must use the gateway/chat shared blacklist format")
	}
	if ttl := server.TTL(key); ttl != 90*time.Second {
		t.Fatalf("revocation TTL = %s, want exact token expiry", ttl)
	}
	server.FastForward(30 * time.Second)
	if err := store.Revoke(ctx, raw, expiresAt.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	if ttl := server.TTL(key); ttl != time.Minute {
		t.Fatalf("repeated revocation extended expiry to %s", ttl)
	}
	if revoked, err := store.IsRevoked(ctx, raw); err != nil || !revoked {
		t.Fatalf("revoked token revoked = %v, err = %v", revoked, err)
	}
	server.FastForward(time.Minute)
	if revoked, err := store.IsRevoked(ctx, raw); err != nil || revoked {
		t.Fatalf("expired revocation = %v, err = %v", revoked, err)
	}
}

func TestSessionConsumeRefreshIsAtomic(t *testing.T) {
	_, client := newTestRedis(t)
	store := NewTokenBlacklist(client)
	ctx := context.Background()
	expiresAt := time.Now().Add(time.Hour)
	var consumed atomic.Int32
	var workers sync.WaitGroup
	for range 24 {
		workers.Go(func() {
			ok, err := store.ConsumeRefresh(ctx, "signed.refresh.token", expiresAt)
			if err != nil {
				t.Errorf("consume refresh: %v", err)
			}
			if ok {
				consumed.Add(1)
			}
		})
	}
	workers.Wait()
	if got := consumed.Load(); got != 1 {
		t.Fatalf("successful concurrent refreshes = %d, want 1", got)
	}
	if revoked, err := store.IsRevoked(ctx, "signed.refresh.token"); err != nil || !revoked {
		t.Fatalf("consumed refresh revoked = %v, err = %v", revoked, err)
	}
}

func TestSessionExpiredTokensAreNotStored(t *testing.T) {
	server, client := newTestRedis(t)
	store := NewTokenBlacklist(client)
	ctx := context.Background()
	expiresAt := time.Now().Add(-time.Second)
	if err := store.Revoke(ctx, "expired.access.token", expiresAt); err != nil {
		t.Fatal(err)
	}
	if consumed, err := store.ConsumeRefresh(ctx, "expired.refresh.token", expiresAt); err != nil || consumed {
		t.Fatalf("expired refresh consumed = %v, err = %v", consumed, err)
	}
	if keys := server.Keys(); len(keys) != 0 {
		t.Fatalf("expired tokens created %d keys", len(keys))
	}
}

func TestTokenBlacklistReturnsRedisErrors(t *testing.T) {
	_, client := newTestRedis(t)
	if err := client.Close(); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	store := NewTokenBlacklist(client)
	if _, err := store.IsRevoked(ctx, "token"); err == nil {
		t.Error("IsRevoked hid Redis failure")
	}
	if err := store.Revoke(ctx, "token", time.Now().Add(time.Minute)); err == nil {
		t.Error("Revoke hid Redis failure")
	}
	if _, err := store.ConsumeRefresh(ctx, "token", time.Now().Add(time.Minute)); err == nil {
		t.Error("ConsumeRefresh hid Redis failure")
	}
}
