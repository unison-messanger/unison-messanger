package config

import (
	"errors"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
)

type Config struct {
	Server       ServerConfig
	DB           DBConfig
	Redis        RedisConfig
	JWT          JWTConfig
	AuthGRPCURL  string
	UsersGRPCURL string
	Media        MediaConfig
}

type ServerConfig struct {
	Address           string
	PublicBaseURL     string
	AllowedOrigins    []string
	ReadHeaderTimeout time.Duration
	ShutdownTimeout   time.Duration
}

type DBConfig struct {
	Host            string
	Port            int
	User            string
	Password        string
	DBName          string
	SSLMode         string
	MaxConnections  int32
	MinConnections  int32
	MaxConnLifetime time.Duration
}

type RedisConfig struct {
	Host     string
	Password string
	Port     int
	User     string
	DB       int
	Channel  string
}

type JWTConfig struct {
	Secret string
}

type MediaConfig struct {
	BaseURL string
}

func Load() (*Config, error) {
	// A local .env is convenient in development. In production environment
	// variables are expected to be injected by the runtime.
	if err := env.LoadDotEnv(); err != nil {
		return nil, err
	}

	cfg := &Config{
		Server: ServerConfig{
			Address:           env.String("SERVER_ADDRESS", "127.0.0.1:8080"),
			PublicBaseURL:     env.String("PUBLIC_BASE_URL", "http://localhost:8080"),
			AllowedOrigins:    env.SplitCSV(env.String("ALLOWED_ORIGINS", "http://localhost:3000")),
			ReadHeaderTimeout: env.Duration("READ_HEADER_TIMEOUT", 5*time.Second),
			ShutdownTimeout:   env.Duration("SHUTDOWN_TIMEOUT", 15*time.Second),
		},
		DB: DBConfig{
			Host:            env.String("DATABASE_HOST", "localhost"),
			Port:            env.Int("DATABASE_PORT", 5433),
			User:            env.String("DATABASE_USER", "postgres"),
			Password:        env.String("DATABASE_PASSWORD", ""),
			DBName:          env.String("DATABASE_NAME", "unison_messanger_chats"),
			SSLMode:         env.String("DATABASE_SSL_MODE", "disable"),
			MaxConnections:  int32(env.Int("DATABASE_MAX_CONNECTIONS", 40)),
			MinConnections:  int32(env.Int("DATABASE_MIN_CONNECTIONS", 4)),
			MaxConnLifetime: env.Duration("DATABASE_MAX_CONN_LIFETIME", 30*time.Minute),
		},
		Redis: RedisConfig{
			Host:     env.String("REDIS_HOST", "localhost"),
			Password: env.String("REDIS_PASSWORD", ""),
			Port:     env.Int("REDIS_PORT", 6379),
			User:     env.String("REDIS_USER", "default"),
			DB:       env.Int("REDIS_DB", 1),
			Channel:  env.String("REDIS_CHAT_CHANNEL", "chat:events:v1"),
		},
		JWT:          JWTConfig{Secret: env.String("JWT_SECRET", "")},
		AuthGRPCURL:  env.String("AUTH_GRPC_URL", "127.0.0.1:50051"),
		UsersGRPCURL: env.String("USERS_GRPC_URL", "127.0.0.1:50052"),
		Media: MediaConfig{
			BaseURL: env.String("MEDIA_SERVICE_URL", "http://localhost:8081"),
		},
	}

	if cfg.JWT.Secret == "" {
		return nil, errors.New("JWT_SECRET is required")
	}
	if cfg.DB.MaxConnections < 1 || cfg.DB.MinConnections < 0 ||
		cfg.DB.MinConnections > cfg.DB.MaxConnections {
		return nil, errors.New("invalid database connection pool limits")
	}
	return cfg, nil
}
