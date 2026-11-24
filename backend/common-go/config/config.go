package config

import (
	"fmt"
	"net"
	"net/url"
	"strconv"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
	"github.com/unison-messanger/unison-messanger/backend/common-go/postgres"
)

type Config struct {
	Database *DatabaseConfig
	Redis    *RedisConfig
	JWT      *JWTConfig
	GRPC     *GRPCConfig
	RMQ      *RMQConfig
	Server   *ServerConfig
	Media    *MediaConfig
	Custom   map[string]interface{}
}

type DatabaseConfig struct {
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
	Port     int
	User     string
	Password string
	DB       int
	Channel  string
}

type JWTConfig struct {
	Secret           string
	AccessExpiresIn  string
	RefreshExpiresIn string
}

type GRPCConfig struct {
	Host string
	Port int
}

type RMQConfig struct {
	URL   string
	Queue string
}

type ServerConfig struct {
	Address           string
	PublicBaseURL     string
	AllowedOrigins    []string
	ReadHeaderTimeout time.Duration
	ShutdownTimeout   time.Duration
}

type MediaConfig struct {
	GRPCTarget string
	PublicURL  string
}

type Option func(*Config) error

func NewConfig(options ...Option) (*Config, error) {

	if err := env.LoadDotEnv(); err != nil {
		return nil, fmt.Errorf("failed to load .env: %w", err)
	}

	cfg := &Config{
		Custom: make(map[string]interface{}),
	}

	// Применяем все опции
	for _, opt := range options {
		if err := opt(cfg); err != nil {
			return nil, err
		}
	}

	return cfg, nil
}

// DSN builds a connection URL with the requested SSL mode.
func (c *DatabaseConfig) DSN(sslMode string) string {
	address := net.JoinHostPort(c.Host, strconv.Itoa(c.Port))
	return postgres.DSN(address, c.DBName, url.UserPassword(c.User, c.Password), sslMode)
}

func (c *Config) RedisAddress() (string, error) {
	if c.Redis == nil {
		return "", fmt.Errorf("There is no Redis in config")
	}
	return net.JoinHostPort(c.Redis.Host, strconv.Itoa(c.Redis.Port)), nil
}

func (c *Config) GRPCAddress() (string, error) {
	if c.GRPC == nil {
		return "", fmt.Errorf("There is no GRPC in config")
	}
	return net.JoinHostPort(c.GRPC.Host, strconv.Itoa(c.GRPC.Port)), nil
}
