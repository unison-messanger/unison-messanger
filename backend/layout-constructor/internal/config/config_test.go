package config

import (
	"net/url"
	"strings"
	"testing"
)

func lookup(settings map[string]string) func(string) (string, bool) {
	return func(key string) (string, bool) { value, ok := settings[key]; return value, ok }
}

func TestLoadDatabaseAndOverrides(t *testing.T) {
	cfg, err := Load(lookup(map[string]string{
		"DATABASE_USER": "layout@user", "DATABASE_PASSWORD": "p@ss:/?#",
		"DATABASE_NAME": "layout db", "DATABASE_HOST": "::1",
	}))
	if err != nil {
		t.Fatal(err)
	}
	u, err := url.Parse(cfg.Database.DSN)
	if err != nil {
		t.Fatal(err)
	}
	password, _ := u.User.Password()
	if u.User.Username() != "layout@user" || password != "p@ss:/?#" || u.Host != "[::1]:5433" || u.Path != "/layout db" {
		t.Fatalf("connection components were not escaped correctly")
	}
	if cfg.GRPCAddress != "127.0.0.1:50053" || cfg.HTTPAddress != "127.0.0.1:8083" {
		t.Fatalf("unexpected service addresses: %s, %s", cfg.GRPCAddress, cfg.HTTPAddress)
	}
	const dsn = "postgresql://other:secret@localhost:5432/layout?sslmode=disable"
	db, err := LoadDatabase(lookup(map[string]string{"POSTGRES_URI": dsn, "DATABASE_PORT": "invalid"}))
	if err != nil || db.DSN != dsn {
		t.Fatalf("POSTGRES_URI did not override separate settings: %v", err)
	}
}

func TestInvalidConfigurationDoesNotLeakCredentials(t *testing.T) {
	for _, settings := range []map[string]string{
		{"POSTGRES_URI": "postgresql://user:private-password@%invalid/layout"},
		{"POSTGRES_URI": ""},
		{"POSTGRES_URI": "https://user:private-password@localhost/layout"},
		{"POSTGRES_URI": "postgresql://localhost/"},
		{"DATABASE_PORT": "0"},
		{"GRPC_PORT": "65536"},
		{"HTTP_HOST": "http://localhost"},
		{"REQUEST_TIMEOUT": "0s"},
		{"DB_CONNECT_TIMEOUT": "-1s"},
	} {
		_, err := Load(lookup(settings))
		if err == nil || strings.Contains(err.Error(), "private-password") {
			t.Fatalf("invalid settings accepted or credentials leaked: %v", err)
		}
	}
	if _, err := Load(nil); err == nil {
		t.Fatal("nil lookup accepted")
	}
}
