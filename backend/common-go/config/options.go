package config

import (
	"fmt"
	"strings"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
)

func WithDatabase() Option {
	return func(cfg *Config) error {
		cfg.Database = &DatabaseConfig{
			Host:            env.String("DATABASE_HOST", "localhost"),
			Port:            env.Int("DATABASE_PORT", 5432),
			User:            env.String("DATABASE_USER", "postgres"),
			Password:        env.String("DATABASE_PASSWORD", ""),
			DBName:          env.String("DATABASE_NAME", "postgres"),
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

func WithRedis(opts ...RedisOption) Option {
	return func(cfg *Config) error {
		cfg.Redis = &RedisConfig{
			Host:     env.String("REDIS_HOST", "localhost"),
			Port:     env.Int("REDIS_PORT", 6379),
			User:     env.String("REDIS_USER", ""),
			Password: env.String("REDIS_PASSWORD", ""),
			DB:       env.Int("REDIS_DB", 0),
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

func WithGRPC(defaultPort int) Option {
	return func(cfg *Config) error {
		cfg.GRPC = &GRPCConfig{
			Host: env.String("GRPC_HOST", "localhost"),
			Port: env.Int("GRPC_PORT", defaultPort),
		}
		return nil
	}
}

func WithRMQ() Option {
	return func(cfg *Config) error {
		url := env.String("RMQ_URL", "amqp://guest:guest@localhost:5672")
		queue := env.String("RMQ_QUEUE", "")

		if strings.TrimSpace(queue) == "" {
			return fmt.Errorf("RMQ_QUEUE is required")
		}

		cfg.RMQ = &RMQConfig{
			URL:   url,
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
			GRPCTarget: env.String("MEDIA_GRPC_TARGET", "127.0.0.1:50056"),
			PublicURL:  env.String("MEDIA_PUBLIC_URL", ""),
		}
		return nil
	}
}
