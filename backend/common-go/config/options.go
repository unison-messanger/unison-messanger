package config

import (
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
)

func WithDatabase() Option {
	return WithDatabaseDefaults("postgres", 5432)
}

// WithDatabaseDefaults keeps local development defaults specific to each service.
func WithDatabaseDefaults(name string, defaultPort int) Option {
	return func(cfg *Config) error {
		// The migration command and the service must always select the same DB.
		if uri, ok := os.LookupEnv("POSTGRES_URI"); ok {
			parsed, err := url.Parse(uri)
			if err != nil || (parsed.Scheme != "postgresql" && parsed.Scheme != "postgres") ||
				parsed.Hostname() == "" || strings.Trim(parsed.Path, "/ ") == "" || parsed.Fragment != "" {
				return fmt.Errorf("POSTGRES_URI must specify a PostgreSQL host and database")
			}
			if parsed.Port() != "" {
				if _, err := parsePort("POSTGRES_URI", parsed.Port()); err != nil {
					return err
				}
			}
			cfg.Database = &DatabaseConfig{URI: uri}
			return nil
		}
		port, err := envPort("DATABASE_PORT", defaultPort)
		if err != nil {
			return err
		}
		for _, key := range []string{"DATABASE_HOST", "DATABASE_NAME", "DATABASE_USER"} {
			if value, ok := os.LookupEnv(key); ok && strings.TrimSpace(value) == "" {
				return fmt.Errorf("%s must not be blank", key)
			}
		}
		cfg.Database = &DatabaseConfig{
			Host:            env.String("DATABASE_HOST", "localhost"),
			Port:            port,
			User:            env.String("DATABASE_USER", "postgres"),
			Password:        env.String("DATABASE_PASSWORD", ""),
			DBName:          env.String("DATABASE_NAME", name),
			SSLMode:         env.String("DATABASE_SSL_MODE", "disable"),
			MaxConnections:  int32(env.Int("DATABASE_MAX_CONNECTIONS", 10)),
			MinConnections:  int32(env.Int("DATABASE_MIN_CONNECTIONS", 2)),
			MaxConnLifetime: env.Duration("DATABASE_MAX_CONN_LIFETIME", 30*time.Minute),
		}

		if cfg.Database.MaxConnections < 1 {
			return fmt.Errorf("DATABASE_MAX_CONNECTIONS must be >= 1")
		}
		if cfg.Database.MinConnections < 0 {
			return fmt.Errorf("DATABASE_MIN_CONNECTIONS must be >= 0")
		}
		if cfg.Database.MinConnections > cfg.Database.MaxConnections {
			return fmt.Errorf("DATABASE_MIN_CONNECTIONS cannot be greater than DATABASE_MAX_CONNECTIONS")
		}

		return nil
	}
}

func envPort(key string, fallback int) (int, error) {
	if value, ok := os.LookupEnv(key); ok {
		return parsePort(key, value)
	}
	return fallback, nil
}

func parsePort(key, value string) (int, error) {
	port, err := strconv.Atoi(value)
	if err != nil || port < 1 || port > 65535 {
		return 0, fmt.Errorf("%s must specify a port between 1 and 65535", key)
	}
	return port, nil
}

func WithRedis(opts ...RedisOption) Option {
	return func(cfg *Config) error {
		port, err := envPort("REDIS_PORT", 6379)
		if err != nil {
			return err
		}
		db := 0
		if value, ok := os.LookupEnv("REDIS_DB"); ok {
			db, err = strconv.Atoi(value)
			if err != nil || db < 0 {
				return fmt.Errorf("REDIS_DB must be a non-negative integer")
			}
		}
		cfg.Redis = &RedisConfig{
			Host:     env.String("REDIS_HOST", "localhost"),
			Port:     port,
			User:     env.String("REDIS_USER", ""),
			Password: env.String("REDIS_PASSWORD", ""),
			DB:       db,
			Channel:  "",
		}

		for _, opt := range opts {
			opt(cfg.Redis)
		}

		return nil
	}
}

type RedisOption func(*RedisConfig)

func WithRedisChannel(channel string) RedisOption {
	return func(cfg *RedisConfig) {
		cfg.Channel = env.String("REDIS_CHAT_CHANNEL", channel)
	}
}

func WithJWT() Option {
	return func(cfg *Config) error {
		secret := env.String("JWT_SECRET", "")
		if strings.TrimSpace(secret) == "" {
			return fmt.Errorf("JWT_SECRET is required")
		}

		cfg.JWT = &JWTConfig{
			Secret:           secret,
			AccessExpiresIn:  env.String("JWT_ACCESS_EXPIRES_IN", "15m"),
			RefreshExpiresIn: env.String("JWT_REFRESH_EXPIRES_IN", "7d"),
		}

		return nil
	}
}

func WithGRPC() Option {
	return func(cfg *Config) error {
		port, err := envPort("GRPC_PORT", 50051)
		if err != nil {
			return err
		}
		cfg.GRPC = &GRPCConfig{
			Host: env.String("GRPC_HOST", "localhost"),
			Port: port,
		}
		return nil
	}
}

func WithRMQ() Option {
	return func(cfg *Config) error {
		address, ok := os.LookupEnv("RMQ_URL")
		if !ok {
			address = "amqp://guest:guest@localhost:5672"
		}
		parsed, err := url.Parse(address)
		if err != nil || (parsed.Scheme != "amqp" && parsed.Scheme != "amqps") || parsed.Hostname() == "" {
			return fmt.Errorf("RMQ_URL must specify a RabbitMQ host")
		}
		if parsed.Port() != "" {
			if _, err := parsePort("RMQ_URL", parsed.Port()); err != nil {
				return err
			}
		}
		queue, configured := os.LookupEnv("RMQ_QUEUE")
		if !configured {
			queue = "notifications_queue"
		}

		if strings.TrimSpace(queue) == "" {
			return fmt.Errorf("RMQ_QUEUE is required")
		}

		cfg.RMQ = &RMQConfig{
			URL:   address,
			Queue: queue,
		}

		return nil
	}
}

func WithServer() Option {
	return func(cfg *Config) error {
		cfg.Server = &ServerConfig{
			Address:           env.String("SERVER_ADDRESS", "127.0.0.1:8080"),
			PublicBaseURL:     env.String("PUBLIC_BASE_URL", "http://localhost:8080"),
			AllowedOrigins:    strings.Split(env.String("ALLOWED_ORIGINS", "http://localhost:3000"), ","),
			ReadHeaderTimeout: env.Duration("READ_HEADER_TIMEOUT", 5*time.Second),
			ShutdownTimeout:   env.Duration("SHUTDOWN_TIMEOUT", 15*time.Second),
		}

		for i := range cfg.Server.AllowedOrigins {
			cfg.Server.AllowedOrigins[i] = strings.TrimSpace(cfg.Server.AllowedOrigins[i])
		}

		return nil
	}
}

func WithMedia() Option {
	return func(cfg *Config) error {
		cfg.Media = &MediaConfig{
			BaseURL: env.String("MEDIA_SERVICE_URL", "http://localhost:8081"),
		}
		return nil
	}
}
