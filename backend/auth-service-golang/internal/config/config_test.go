package config

import (
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func settings(values map[string]string) func(string) (string, bool) {
	return func(name string) (string, bool) {
		value, ok := values[name]
		return value, ok
	}
}

func TestLoadDefaultsRequireExplicitJWTSecret(t *testing.T) {
	if _, err := Load(settings(nil)); err == nil || !strings.Contains(err.Error(), "JWT_SECRET") {
		t.Fatalf("missing JWT secret must fail: %v", err)
	}
	cfg, err := Load(settings(map[string]string{"JWT_SECRET": "configured-secret"}))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.JWT.Secret != "configured-secret" || cfg.JWT.AccessExpiresIn != "15m" || cfg.JWT.RefreshExpiresIn != "7d" {
		t.Fatalf("unexpected JWT configuration: access=%q refresh=%q", cfg.JWT.AccessExpiresIn, cfg.JWT.RefreshExpiresIn)
	}
	if cfg.DB.DSN() != "postgresql://postgres:@localhost:5433/unison_messanger_auth" {
		t.Fatal("unexpected default database settings")
	}
	if cfg.Redis.Address() != "localhost:6379" || cfg.GRPC.Address() != "localhost:50051" || cfg.RMQ.Queue != "notifications_queue" {
		t.Fatalf("unexpected infrastructure defaults: redis=%s grpc=%s queue=%s", cfg.Redis.Address(), cfg.GRPC.Address(), cfg.RMQ.Queue)
	}
	if _, err := Load(nil); err == nil {
		t.Fatal("nil lookup must fail")
	}
}

func TestLoadRejectsMalformedSettings(t *testing.T) {
	tests := []struct{ name, value string }{
		{"JWT_SECRET", ""}, {"JWT_SECRET", " \t"},
		{"DATABASE_USER", " "}, {"DATABASE_NAME", ""}, {"DATABASE_HOST", " "},
		{"REDIS_HOST", ""}, {"GRPC_HOST", "\t"}, {"GRPC_HOST", "localhost:50051"},
		{"DATABASE_PORT", "not-a-port"}, {"DATABASE_PORT", ""}, {"DATABASE_PORT", "0"},
		{"REDIS_PORT", "-1"}, {"REDIS_PORT", "65536"}, {"REDIS_PORT", "6379.0"},
		{"GRPC_PORT", "50051 "}, {"GRPC_PORT", "+50051"},
		{"RMQ_QUEUE", " "}, {"RMQ_URL", "https://localhost:5672"},
		{"RMQ_URL", "amqp:///queue"}, {"RMQ_URL", "amqp://guest:do-not-leak@localhost:0"},
		{"RMQ_URL", "amqp://guest:do-not-leak@localhost:"},
		{"RMQ_URL", "amqp://guest:do-not-leak@localhost:wrong"},
		{"RMQ_URL", "amqp://guest:do-not-leak@localhost:65536"},
		{"RMQ_URL", "amqp://guest:%invalid-do-not-leak@localhost:5672"},
		{"POSTGRES_URI", ""}, {"POSTGRES_URI", "postgres://user:do-not-leak@/auth"},
		{"POSTGRES_URI", "https://user:do-not-leak@localhost/auth"},
		{"POSTGRES_URI", "postgres://user:do-not-leak@localhost"},
		{"POSTGRES_URI", "postgres://localhost/auth"},
		{"POSTGRES_URI", "postgres://:do-not-leak@localhost/auth"},
		{"POSTGRES_URI", "postgres://user:do-not-leak@localhost:70000/auth"},
		{"POSTGRES_URI", "postgres://user:do-not-leak@localhost:/auth"},
		{"POSTGRES_URI", "postgres://user:%invalid-do-not-leak@localhost/auth"},
	}
	for _, test := range tests {
		t.Run(test.name+"/"+test.value, func(t *testing.T) {
			values := map[string]string{"JWT_SECRET": "configured-secret", test.name: test.value}
			cfg, err := Load(settings(values))
			if err == nil || cfg != nil {
				t.Fatal("invalid configuration must return an error and no config")
			}
			if !strings.Contains(err.Error(), test.name) {
				t.Fatalf("error must identify %s: %v", test.name, err)
			}
			if strings.Contains(err.Error(), "do-not-leak") || strings.Contains(err.Error(), "configured-secret") {
				t.Fatal("configuration error exposed credentials")
			}
		})
	}
}

func TestPostgresURIOverridesIndividualSettings(t *testing.T) {
	const databaseURL = "postgresql://uri-user:p%40ss%3Aword@[::1]:5432/uri-db?sslmode=require"
	cfg, err := Load(settings(map[string]string{
		"JWT_SECRET": "configured-secret", "POSTGRES_URI": databaseURL,
		"DATABASE_HOST": "", "DATABASE_USER": "", "DATABASE_NAME": "", "DATABASE_PORT": "invalid-unused-port",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.DB.URL != databaseURL || cfg.DB.DSN() != databaseURL {
		t.Fatal("POSTGRES_URI must preserve connection options and override individual settings")
	}
}

func TestLoadDatabaseDoesNotRequireRuntimeSettings(t *testing.T) {
	cfg, err := LoadDatabase(settings(map[string]string{
		"DATABASE_USER": "migration-user", "DATABASE_NAME": "auth_migrations",
		"JWT_SECRET": "", "REDIS_PORT": "invalid", "RMQ_URL": "invalid", "GRPC_PORT": "invalid",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.User != "migration-user" || cfg.Name != "auth_migrations" || cfg.Port != 5433 {
		t.Fatal("database-only loader must retain database defaults and overrides")
	}
	if _, err := LoadDatabase(nil); err == nil {
		t.Fatal("nil lookup must fail")
	}
	if _, err := LoadDatabase(settings(map[string]string{"DATABASE_PORT": "invalid"})); err == nil {
		t.Fatal("database-only loader must validate its settings")
	}
}

func TestNewDatabaseConfigLoadsOptionalDotEnv(t *testing.T) {
	t.Chdir(t.TempDir())
	const databaseURL = "postgres://migrations:password@[::1]:5432/auth"
	t.Setenv("POSTGRES_URI", databaseURL)
	t.Setenv("JWT_SECRET", "")
	if err := os.WriteFile(".env", []byte("POSTGRES_URI=postgres://file:password@localhost/auth\n"), 0600); err != nil {
		t.Fatal(err)
	}
	cfg, err := NewDatabaseConfig()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.DSN() != databaseURL {
		t.Fatal("database-only loader must preserve environment precedence")
	}
}

func TestDSNEscapesCredentialsAndDatabaseName(t *testing.T) {
	cfg, err := Load(settings(map[string]string{
		"JWT_SECRET": "configured-secret", "DATABASE_HOST": "::1", "DATABASE_PORT": "5432",
		"DATABASE_USER": "user@/name", "DATABASE_PASSWORD": "p:a#ss?% /word", "DATABASE_NAME": "auth/name ?#%",
	}))
	if err != nil {
		t.Fatal(err)
	}
	parsed, err := url.Parse(cfg.DB.DSN())
	if err != nil {
		t.Fatal(err)
	}
	password, ok := parsed.User.Password()
	if !ok || password != cfg.DB.Password || parsed.User.Username() != cfg.DB.User || parsed.Path != "/"+cfg.DB.Name || parsed.Host != "[::1]:5432" {
		t.Fatal("DSN did not preserve IPv6 host, database name or escaped credentials")
	}
	if parsed.RawQuery != "" || parsed.Fragment != "" || !strings.Contains(parsed.EscapedPath(), "%2F") {
		t.Fatal("database name must be escaped as a single path segment")
	}
}

func TestAddressesSupportIPv6AndAMQPS(t *testing.T) {
	cfg, err := Load(settings(map[string]string{
		"JWT_SECRET": "configured-secret", "REDIS_HOST": "::1", "GRPC_HOST": "[::1]",
		"RMQ_URL": "amqps://guest:p%40ss@[::1]:5671/%2F?heartbeat=10",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Redis.Address() != "[::1]:6379" || cfg.GRPC.Address() != "[::1]:50051" {
		t.Fatalf("invalid IPv6 addresses: redis=%s grpc=%s", cfg.Redis.Address(), cfg.GRPC.Address())
	}
}

func TestLoadLeavesLifetimeValidationToJWTModule(t *testing.T) {
	cfg, err := Load(settings(map[string]string{
		"JWT_SECRET": "configured-secret", "JWT_ACCESS_EXPIRES_IN": "invalid", "JWT_REFRESH_EXPIRES_IN": "",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if cfg.JWT.AccessExpiresIn != "invalid" || cfg.JWT.RefreshExpiresIn != "" {
		t.Fatal("JWT module must receive the explicitly configured lifetimes for validation")
	}
}

func TestNewConfigProcessEnvironmentOverridesDotEnv(t *testing.T) {
	// t.Setenv and t.Chdir restore process state and preclude parallel execution.
	t.Chdir(t.TempDir())
	t.Setenv("JWT_SECRET", "process-secret")
	t.Setenv("GRPC_PORT", "50052")
	t.Setenv("POSTGRES_URI", "postgresql://process:password@localhost:5432/process_db")
	if err := os.WriteFile(filepath.Join(".", ".env"), []byte("JWT_SECRET=file-secret\nGRPC_PORT=50053\nPOSTGRES_URI=postgresql://file:password@localhost:5432/file_db\n"), 0600); err != nil {
		t.Fatal(err)
	}
	cfg, err := NewConfig()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.JWT.Secret != "process-secret" || cfg.GRPC.Port != 50052 || !strings.Contains(cfg.DB.DSN(), "/process_db") {
		t.Fatal(".env must not override process environment")
	}
}

func TestNewConfigDoesNotExposeMalformedDotEnv(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := os.WriteFile(".env", []byte("PASSWORD^do-not-leak=secret\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := NewConfig(); err == nil || strings.Contains(err.Error(), "do-not-leak") || strings.Contains(err.Error(), "secret") {
		t.Fatal("malformed dotenv must fail without exposing its contents")
	}
}
