package config

import (
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"strconv"
	"strings"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
)

type DatabaseConfig struct {
	// URL takes precedence over the individual DATABASE_* settings when set.
	URL      string
	User     string
	Password string
	Host     string
	Port     int
	Name     string
}

// DSN returns a PostgreSQL connection URL with correctly escaped credentials.
func (c DatabaseConfig) DSN() string {
	if c.URL != "" {
		return c.URL
	}
	return (&url.URL{
		Scheme:  "postgresql",
		User:    url.UserPassword(c.User, c.Password),
		Host:    net.JoinHostPort(c.Host, strconv.Itoa(c.Port)),
		Path:    "/" + c.Name,
		RawPath: "/" + url.PathEscape(c.Name),
	}).String()
}

// NewDatabaseConfig loads only database settings, for commands such as migrations.
func NewDatabaseConfig() (*DatabaseConfig, error) {
	if err := env.LoadDotEnv(); err != nil {
		return nil, errors.New("could not load .env configuration")
	}
	return LoadDatabase(os.LookupEnv)
}

// LoadDatabase validates database settings without requiring runtime services.
func LoadDatabase(lookup func(string) (string, bool)) (*DatabaseConfig, error) {
	if lookup == nil {
		return nil, errors.New("configuration lookup is required")
	}
	value := func(name, fallback string) string {
		if setting, ok := lookup(name); ok {
			return setting
		}
		return fallback
	}
	cfg := &DatabaseConfig{
		URL:      value("POSTGRES_URI", ""),
		User:     value("DATABASE_USER", "postgres"),
		Password: value("DATABASE_PASSWORD", ""),
		Host:     value("DATABASE_HOST", "localhost"),
		Name:     value("DATABASE_NAME", "unison_messanger_auth"),
	}
	if _, set := lookup("POSTGRES_URI"); set {
		if err := validateDatabaseURL(cfg.URL); err != nil {
			return nil, err
		}
		return cfg, nil
	}
	for _, setting := range []struct{ name, value string }{
		{"DATABASE_USER", cfg.User}, {"DATABASE_NAME", cfg.Name},
	} {
		if strings.TrimSpace(setting.value) == "" {
			return nil, fmt.Errorf("%s must not be blank", setting.name)
		}
	}
	var err error
	if cfg.Host, err = parseHost("DATABASE_HOST", cfg.Host); err != nil {
		return nil, err
	}
	if cfg.Port, err = parsePort("DATABASE_PORT", value("DATABASE_PORT", "5433")); err != nil {
		return nil, err
	}
	return cfg, nil
}
