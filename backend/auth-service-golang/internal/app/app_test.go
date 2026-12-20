package app

import (
	"testing"

	"github.com/unison-messanger/unison-messanger/backend/common-go/config"
)

func TestRedisClientUsesConfiguredDatabase(t *testing.T) {
	t.Setenv("REDIS_DB", "3")
	t.Setenv("REDIS_HOST", "::1")
	t.Setenv("REDIS_PORT", "6380")
	cfg := &config.Config{}
	if err := config.WithRedis()(cfg); err != nil {
		t.Fatal(err)
	}
	options, err := redisOptions(cfg)
	if err != nil {
		t.Fatal(err)
	}
	if options.DB != 3 || options.Addr != "[::1]:6380" {
		t.Fatalf("unexpected Redis database or address: %d at %s", options.DB, options.Addr)
	}
}
