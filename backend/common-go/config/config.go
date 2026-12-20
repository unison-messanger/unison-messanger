package config

import (
	"fmt"
	"net"
	"net/url"
	"strconv"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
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
	URI             string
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
	BaseURL string
}

type Option func(*Config) error

func NewConfig(options ...Option) (*Config, error) {
	if err := env.LoadDotEnv(); err != nil {
		// Parser errors can include the entire offending line, including secrets.
		return nil, fmt.Errorf("failed to load .env")
	}

	cfg := &Config{
		Custom: make(map[string]interface{}),
	}

	for _, opt := range options {
		if err := opt(cfg); err != nil {
			return nil, err
		}
	}

	return cfg, nil
}

func (c *Config) DBDSN() (string, error) {
	if c.Database == nil {
		return "", fmt.Errorf("database is not configured")
	}
	if c.Database.URI != "" {
		return c.Database.URI, nil
	}

	dsn := url.URL{
		Scheme:  "postgresql",
		User:    url.UserPassword(c.Database.User, c.Database.Password),
		Host:    net.JoinHostPort(c.Database.Host, strconv.Itoa(c.Database.Port)),
		Path:    "/" + c.Database.DBName,
		RawPath: "/" + url.PathEscape(c.Database.DBName),
	}
	if c.Database.SSLMode != "" {
		dsn.RawQuery = url.Values{"sslmode": {c.Database.SSLMode}}.Encode()
	}
	return dsn.String(), nil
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
