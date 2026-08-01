package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	Server ServerConfig
	DB     DBConfig
	Redis  RedisConfig
	JWT    JWTConfig
	Media  MediaConfig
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
	if err := godotenv.Load(); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("load .env: %w", err)
	}

	cfg := &Config{
		Server: ServerConfig{
			Address:           getEnv("SERVER_ADDRESS", ":8080"),
			PublicBaseURL:     getEnv("PUBLIC_BASE_URL", "http://localhost:8080"),
			AllowedOrigins:    splitCSV(getEnv("ALLOWED_ORIGINS", "http://localhost:3000")),
			ReadHeaderTimeout: getEnvAsDuration("READ_HEADER_TIMEOUT", 5*time.Second),
			ShutdownTimeout:   getEnvAsDuration("SHUTDOWN_TIMEOUT", 15*time.Second),
		},
		DB: DBConfig{
			Host:            getEnv("DATABASE_HOST", "localhost"),
			Port:            getEnvAsInt("DATABASE_PORT", 5433),
			User:            getEnv("DATABASE_USER", "postgres"),
			Password:        getEnv("DATABASE_PASSWORD", ""),
			DBName:          getEnv("DATABASE_NAME", "unison_messanger_chats"),
			SSLMode:         getEnv("DATABASE_SSL_MODE", "disable"),
			MaxConnections:  int32(getEnvAsInt("DATABASE_MAX_CONNECTIONS", 40)),
			MinConnections:  int32(getEnvAsInt("DATABASE_MIN_CONNECTIONS", 4)),
			MaxConnLifetime: getEnvAsDuration("DATABASE_MAX_CONN_LIFETIME", 30*time.Minute),
		},
		Redis: RedisConfig{
			Host:     getEnv("REDIS_HOST", "localhost"),
			Password: getEnv("REDIS_PASSWORD", ""),
			Port:     getEnvAsInt("REDIS_PORT", 6379),
			User:     getEnv("REDIS_USER", "default"),
			DB:       getEnvAsInt("REDIS_DB", 1),
			Channel:  getEnv("REDIS_CHAT_CHANNEL", "chat:events:v1"),
		},
		JWT: JWTConfig{Secret: os.Getenv("JWT_SECRET")},
		Media: MediaConfig{
			BaseURL: getEnv("MEDIA_SERVICE_URL", "http://localhost:8081"),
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

func getEnv(envName string, defaultValue string) string {
	if envValue := os.Getenv(envName); envValue != "" {
		return envValue
	}

	return defaultValue
}

func getEnvAsInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intValue, err := strconv.Atoi(value); err == nil {
			return intValue
		}
	}
	return defaultValue
}

func getEnvAsDuration(key string, defaultValue time.Duration) time.Duration {
	value := os.Getenv(key)
	if value == "" {
		return defaultValue
	}
	duration, err := time.ParseDuration(value)
	if err != nil {
		return defaultValue
	}
	return duration
}

func splitCSV(value string) []string {
	var result []string
	for _, item := range strings.Split(value, ",") {
		if item = strings.TrimSpace(item); item != "" {
			result = append(result, item)
		}
	}
	return result
}
