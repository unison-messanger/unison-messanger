package redis_test

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	goredis "github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/common-go/redis"
)

func testLogger() logger.Logger {
	return logger.NewWithHandler(slog.NewTextHandler(io.Discard, nil))
}

func newClient(t *testing.T, options *goredis.Options) *redis.Client {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	client, err := redis.New(ctx, options, testLogger())
	if err != nil {
		t.Fatalf("connect to Redis: %v", err)
	}
	t.Cleanup(func() {
		if err := client.Close(); err != nil {
			t.Errorf("close Redis: %v", err)
		}
	})
	return client
}

func TestCacheOperations(t *testing.T) {
	server := miniredis.RunT(t)
	client := newClient(t, &goredis.Options{Addr: server.Addr()})
	ctx := context.Background()

	if value, err := client.Get(ctx, "missing"); err != nil || value != "" {
		t.Fatalf("missing key: got %q, %v; want empty value without error", value, err)
	}
	if err := client.Set(ctx, "expiring", "value", time.Minute); err != nil {
		t.Fatal(err)
	}
	if value, err := client.Get(ctx, "expiring"); err != nil || value != "value" {
		t.Fatalf("stored key: got %q, %v", value, err)
	}
	server.FastForward(time.Minute)
	if value, err := client.Get(ctx, "expiring"); err != nil || value != "" {
		t.Fatalf("expired key: got %q, %v", value, err)
	}

	for _, key := range []string{"first", "second"} {
		if err := client.Set(ctx, key, "value", 0); err != nil {
			t.Fatal(err)
		}
	}
	if exists, err := client.Exists(ctx, "missing", "first"); err != nil || !exists {
		t.Fatalf("Exists must report any existing key: got %v, %v", exists, err)
	}
	if err := client.Delete(ctx, "first", "second"); err != nil {
		t.Fatal(err)
	}
	if exists, err := client.Exists(ctx, "first", "second"); err != nil || exists {
		t.Fatalf("deleted keys: got Exists %v, %v", exists, err)
	}
}

func TestAuthenticationAndDatabaseOptions(t *testing.T) {
	server := miniredis.RunT(t)
	server.RequireUserAuth("cache-user", "cache-password")
	ctx := context.Background()

	client := newClient(t, &goredis.Options{
		Addr:     server.Addr(),
		Username: "cache-user",
		Password: "cache-password",
		DB:       2,
	})
	if err := client.Set(ctx, "selected-db", "value", 0); err != nil {
		t.Fatal(err)
	}
	if value, err := server.DB(2).Get("selected-db"); err != nil || value != "value" {
		t.Fatalf("key in configured database: got %q, %v", value, err)
	}
	if server.DB(0).Exists("selected-db") {
		t.Fatal("key leaked into the default database")
	}

	badClient, err := redis.New(ctx, &goredis.Options{
		Addr:       server.Addr(),
		Username:   "cache-user",
		Password:   "wrong-password",
		MaxRetries: -1,
	}, testLogger())
	if err == nil || badClient != nil {
		if badClient != nil {
			_ = badClient.Close()
		}
		t.Fatalf("invalid credentials: got client %v, error %v", badClient, err)
	}
}

func TestNewRejectsFailedPing(t *testing.T) {
	server := miniredis.RunT(t)
	server.SetError("ERR Redis unavailable")
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()

	client, err := redis.New(ctx, &goredis.Options{
		Addr:       server.Addr(),
		MaxRetries: -1,
	}, testLogger())
	if client != nil {
		_ = client.Close()
		t.Fatal("failed connection returned a client")
	}
	if err == nil || !strings.Contains(err.Error(), "redis ping failed:") {
		t.Fatalf("expected a wrapped ping error, got %v", err)
	}
	// A Redis error leaves a healthy connection in the pool. The constructor
	// must close that pool when its initial ping fails.
	deadline := time.Now().Add(time.Second)
	for server.CurrentConnectionCount() > 0 && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	if count := server.CurrentConnectionCount(); count != 0 {
		t.Fatalf("failed startup left %d Redis connections open", count)
	}
}

func TestCloseReleasesClient(t *testing.T) {
	server := miniredis.RunT(t)
	ctx := context.Background()
	client, err := redis.New(ctx, &goredis.Options{Addr: server.Addr()}, testLogger())
	if err != nil {
		t.Fatal(err)
	}
	if err := client.Ping(ctx); err != nil {
		t.Fatalf("ping before close: %v", err)
	}
	if err := client.Close(); err != nil {
		t.Fatal(err)
	}
	if err := client.Ping(ctx); !errors.Is(err, goredis.ErrClosed) {
		t.Fatalf("ping after close: got %v, want ErrClosed", err)
	}
}
