// Package config loads the same environment settings as the NestJS auth service.
package config

import (
	"errors"
	"fmt"
	"net"
	"net/netip"
	"net/url"
	"os"
	"strconv"
	"strings"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
)

type Config struct {
	DB    DatabaseConfig
	Redis RedisConfig
	GRPC  GRPCConfig
	RMQ   RMQConfig
	JWT   JWTConfig
}

type RedisConfig struct {
	User     string
	Password string
	Host     string
	Port     int
}

func (c RedisConfig) Address() string {
	return net.JoinHostPort(c.Host, strconv.Itoa(c.Port))
}

type GRPCConfig struct {
	Host string
	Port int
}

func (c GRPCConfig) Address() string {
	return net.JoinHostPort(c.Host, strconv.Itoa(c.Port))
}

type JWTConfig struct {
	Secret           string
	AccessExpiresIn  string
	RefreshExpiresIn string
}

type RMQConfig struct {
	URL   string
	Queue string
}

// NewConfig loads the optional local .env without overriding process settings.
func NewConfig() (*Config, error) {
	if err := env.LoadDotEnv(); err != nil {
		// dotenv parser errors can include the offending line and its secrets.
		return nil, errors.New("could not load .env configuration")
	}
	return Load(os.LookupEnv)
}

// Load reads settings from lookup without loading files or changing process state.
// Defaults apply only to unset settings; explicit empty values are validated.
func Load(lookup func(string) (string, bool)) (*Config, error) {
	if lookup == nil {
		return nil, errors.New("configuration lookup is required")
	}
	value := func(name, fallback string) string {
		if setting, ok := lookup(name); ok {
			return setting
		}
		return fallback
	}
	database, err := LoadDatabase(lookup)
	if err != nil {
		return nil, err
	}
	cfg := &Config{
		DB: *database,
		Redis: RedisConfig{
			User:     value("REDIS_USER", ""),
			Password: value("REDIS_PASSWORD", ""),
			Host:     value("REDIS_HOST", "localhost"),
		},
		GRPC: GRPCConfig{Host: value("GRPC_HOST", "localhost")},
		RMQ: RMQConfig{
			URL:   value("RMQ_URL", "amqp://guest:guest@localhost:5672"),
			Queue: value("RMQ_QUEUE", "notifications_queue"),
		},
		JWT: JWTConfig{
			Secret:           value("JWT_SECRET", ""),
			AccessExpiresIn:  value("JWT_ACCESS_EXPIRES_IN", "15m"),
			RefreshExpiresIn: value("JWT_REFRESH_EXPIRES_IN", "7d"),
		},
	}

	if cfg.Redis.Host, err = parseHost("REDIS_HOST", cfg.Redis.Host); err != nil {
		return nil, err
	}
	if cfg.Redis.Port, err = parsePort("REDIS_PORT", value("REDIS_PORT", "6379")); err != nil {
		return nil, err
	}
	if cfg.GRPC.Host, err = parseHost("GRPC_HOST", cfg.GRPC.Host); err != nil {
		return nil, err
	}
	if cfg.GRPC.Port, err = parsePort("GRPC_PORT", value("GRPC_PORT", "50051")); err != nil {
		return nil, err
	}
	if err := validateRMQURL(cfg.RMQ.URL); err != nil {
		return nil, err
	}
	if strings.TrimSpace(cfg.RMQ.Queue) == "" {
		return nil, errors.New("RMQ_QUEUE must not be blank")
	}
	if strings.TrimSpace(cfg.JWT.Secret) == "" {
		return nil, errors.New("JWT_SECRET is required and must not be blank")
	}
	// The JWT module validates lifetimes at startup, including the shared 7d syntax.
	return cfg, nil
}

func parsePort(name, raw string) (int, error) {
	for _, character := range raw {
		if character < '0' || character > '9' {
			return 0, fmt.Errorf("%s must be an integer between 1 and 65535", name)
		}
	}
	port, err := strconv.Atoi(raw)
	if err != nil || port < 1 || port > 65535 {
		return 0, fmt.Errorf("%s must be an integer between 1 and 65535", name)
	}
	return port, nil
}

func parseHost(name, raw string) (string, error) {
	if strings.TrimSpace(raw) == "" || strings.ContainsAny(raw, " \t\r\n/?#@") {
		return "", fmt.Errorf("%s must be a hostname or IP address", name)
	}
	host := raw
	if strings.HasPrefix(host, "[") && strings.HasSuffix(host, "]") {
		host = strings.TrimSuffix(strings.TrimPrefix(host, "["), "]")
	}
	if strings.ContainsAny(host, ":[]") {
		if _, err := netip.ParseAddr(host); err != nil {
			return "", fmt.Errorf("%s must be a hostname or IP address", name)
		}
	}
	return host, nil
}

func validateDatabaseURL(raw string) error {
	invalid := errors.New("POSTGRES_URI must be a postgres or postgresql URL with a host, user and database")
	parsed, err := url.Parse(raw)
	if err != nil || (parsed.Scheme != "postgres" && parsed.Scheme != "postgresql") || parsed.Opaque != "" || parsed.Fragment != "" {
		return invalid
	}
	if _, err := parseHost("POSTGRES_URI", parsed.Hostname()); err != nil || parsed.User == nil || strings.TrimSpace(parsed.User.Username()) == "" || strings.TrimSpace(strings.TrimPrefix(parsed.Path, "/")) == "" {
		return invalid
	}
	if port := parsed.Port(); port != "" {
		if _, err := parsePort("POSTGRES_URI", port); err != nil {
			return invalid
		}
	} else if strings.HasSuffix(parsed.Host, ":") {
		return invalid
	}
	return nil
}

func validateRMQURL(raw string) error {
	invalid := errors.New("RMQ_URL must be an amqp or amqps URL with a host and valid port")
	parsed, err := url.Parse(raw)
	if err != nil || (parsed.Scheme != "amqp" && parsed.Scheme != "amqps") || parsed.Opaque != "" || parsed.Fragment != "" {
		return invalid
	}
	if _, err := parseHost("RMQ_URL", parsed.Hostname()); err != nil {
		return invalid
	}
	if port := parsed.Port(); port != "" {
		if _, err := parsePort("RMQ_URL", port); err != nil {
			return invalid
		}
	} else if strings.HasSuffix(parsed.Host, ":") {
		return invalid
	}
	return nil
}
