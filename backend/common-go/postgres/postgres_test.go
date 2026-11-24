package postgres

import (
	"net/url"
	"strings"
	"testing"
)

func TestDSNSSLMode(t *testing.T) {
	for _, sslMode := range []string{"", "verify-full"} {
		dsn := DSN("localhost:5433", "users", url.UserPassword("postgres", ""), sslMode)
		parsed, err := url.Parse(dsn)
		if err != nil {
			t.Fatal(err)
		}
		query := parsed.Query()
		if query.Get("sslmode") != sslMode || query.Has("sslmode") != (sslMode != "") {
			t.Fatalf("DSN(%q) query = %q", sslMode, parsed.RawQuery)
		}
	}
}

func TestParseConfigOmitsCredentials(t *testing.T) {
	const password = "private-password"
	cfg, err := ParseConfig("postgresql://postgres:" + password + "@%invalid/users")
	if cfg != nil || err == nil || strings.Contains(err.Error(), password) {
		t.Fatal("expected a sanitized configuration error")
	}
}
