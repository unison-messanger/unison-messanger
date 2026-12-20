package config

import (
	"net/url"
	"os"
	"strings"
	"testing"
)

func TestDatabaseURIHasPriority(t *testing.T) {
	const uri = "postgresql://test:secret@localhost:5433/auth?sslmode=require"
	t.Setenv("POSTGRES_URI", uri)
	t.Setenv("DATABASE_PORT", "invalid")
	cfg := &Config{}
	if err := WithDatabase()(cfg); err != nil {
		t.Fatal(err)
	}
	if dsn, err := cfg.DBDSN(); err != nil || dsn != uri {
		t.Fatal("POSTGRES_URI was not preserved")
	}
}

func TestDatabaseRejectsInvalidURIWithoutLoggingCredentials(t *testing.T) {
	for _, uri := range []string{"", "https://host/db", "postgres://host/", "postgres://u:secret@%bad:65536/db", "postgres://host:65536/db"} {
		t.Setenv("POSTGRES_URI", uri)
		if err := WithDatabase()(&Config{}); err == nil || strings.Contains(err.Error(), "secret") {
			t.Fatal("invalid PostgreSQL URI must return a sanitized error")
		}
	}
}

func TestDatabaseDefaultsAndEscaping(t *testing.T) {
	for _, key := range []string{"POSTGRES_URI", "DATABASE_NAME", "DATABASE_PORT"} {
		t.Setenv(key, "")
		if err := os.Unsetenv(key); err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("DATABASE_HOST", "::1")
	t.Setenv("DATABASE_PASSWORD", "a#b@c:d")
	t.Setenv("DATABASE_USER", "stream")
	t.Setenv("DATABASE_SSL_MODE", "require")
	cfg := &Config{}
	option := WithDatabaseDefaults("test db", 5433)
	if err := option(cfg); err != nil {
		t.Fatal(err)
	}
	dsn, err := cfg.DBDSN()
	if err != nil {
		t.Fatal(err)
	}
	u, err := url.Parse(dsn)
	if err != nil {
		t.Fatal(err)
	}
	password, _ := u.User.Password()
	if u.Host != "[::1]:5433" || u.Path != "/test db" || u.Query().Get("sslmode") != "require" || password != "a#b@c:d" {
		t.Fatal("incorrect PostgreSQL address, TLS mode or credentials")
	}
	t.Setenv("DATABASE_PORT", "abc")
	if err := option(cfg); err == nil {
		t.Fatal("invalid database port fell back to the default")
	}
}

func TestRedisDatabaseIndex(t *testing.T) {
	t.Setenv("REDIS_PORT", "6379")
	t.Setenv("REDIS_DB", "")
	if err := os.Unsetenv("REDIS_DB"); err != nil {
		t.Fatal(err)
	}
	cfg := &Config{}
	if err := WithRedis()(cfg); err != nil || cfg.Redis.DB != 0 {
		t.Fatal("expected Redis database 0 by default")
	}
	for value, want := range map[string]int{"0": 0, "3": 3} {
		t.Setenv("REDIS_DB", value)
		if err := WithRedis()(cfg); err != nil || cfg.Redis.DB != want {
			t.Fatalf("expected Redis database %d", want)
		}
	}
	for _, invalid := range []string{"", "-1", "abc", "1.5", "9223372036854775808"} {
		t.Setenv("REDIS_DB", invalid)
		if err := WithRedis()(cfg); err == nil || !strings.Contains(err.Error(), "REDIS_DB") {
			t.Fatalf("expected configuration error for REDIS_DB=%q", invalid)
		}
	}
}

func TestInvalidServiceAddresses(t *testing.T) {
	t.Setenv("REDIS_PORT", "-1")
	t.Setenv("GRPC_PORT", "65536")
	t.Setenv("RMQ_URL", "http://example.invalid")
	for _, option := range []Option{WithGRPC(), WithRedis(), WithRMQ()} {
		if err := option(&Config{}); err == nil {
			t.Fatal("invalid service address was accepted")
		}
	}
}
