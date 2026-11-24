// Package config loads settings for layout-constructor and its management commands.
package config

import (
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
	sharedpostgres "github.com/unison-messanger/unison-messanger/backend/common-go/postgres"
)

type Database struct {
	DSN            string
	ConnectTimeout time.Duration
}

type Config struct {
	Database       Database
	GRPCAddress    string
	HTTPAddress    string
	RequestTimeout time.Duration
}

func New() (*Config, error) {
	if err := loadEnv(); err != nil {
		return nil, err
	}
	return Load(os.LookupEnv)
}

// NewDatabase loads only settings needed by migration, seed and import commands.
func NewDatabase() (*Database, error) {
	if err := loadEnv(); err != nil {
		return nil, err
	}
	return LoadDatabase(os.LookupEnv)
}

func loadEnv() error {
	if err := env.LoadDotEnv(); err != nil {
		// Dotenv parser errors can include the offending line and its credentials.
		return errors.New("could not load .env configuration")
	}
	return nil
}

func Load(lookup func(string) (string, bool)) (*Config, error) {
	database, err := LoadDatabase(lookup)
	if err != nil {
		return nil, err
	}
	grpcAddress, err := address(lookup, "GRPC", "127.0.0.1", "50053")
	if err != nil {
		return nil, err
	}
	httpAddress, err := address(lookup, "HTTP", "127.0.0.1", "8083")
	if err != nil {
		return nil, err
	}
	requestTimeout, err := duration(lookup, "REQUEST_TIMEOUT", "3s")
	if err != nil {
		return nil, err
	}
	return &Config{Database: *database, GRPCAddress: grpcAddress, HTTPAddress: httpAddress, RequestTimeout: requestTimeout}, nil
}

func LoadDatabase(lookup func(string) (string, bool)) (*Database, error) {
	if lookup == nil {
		return nil, errors.New("configuration lookup is required")
	}
	connectTimeout, err := duration(lookup, "DB_CONNECT_TIMEOUT", "10s")
	if err != nil {
		return nil, err
	}
	if dsn, exists := lookup("POSTGRES_URI"); exists {
		parsed, err := url.Parse(dsn)
		if err != nil || parsed == nil ||
			(parsed.Scheme != "postgres" && parsed.Scheme != "postgresql") ||
			parsed.Hostname() == "" || strings.Trim(parsed.Path, "/ ") == "" || parsed.Fragment != "" {
			return nil, errors.New("POSTGRES_URI must be a PostgreSQL URL with a host and database")
		}
		if parsed.Port() != "" {
			if _, err := port("POSTGRES_URI port", parsed.Port()); err != nil {
				return nil, err
			}
		}
		return &Database{DSN: dsn, ConnectTimeout: connectTimeout}, nil
	}
	user := value(lookup, "DATABASE_USER", "postgres")
	name := value(lookup, "DATABASE_NAME", "unison_messanger_layout")
	if strings.TrimSpace(user) == "" || strings.TrimSpace(name) == "" {
		return nil, errors.New("DATABASE_USER and DATABASE_NAME must not be blank")
	}
	dbAddress, err := address(lookup, "DATABASE", "localhost", "5433")
	if err != nil {
		return nil, err
	}
	credentials := url.UserPassword(user, value(lookup, "DATABASE_PASSWORD", ""))
	dsn := sharedpostgres.DSN(dbAddress, name, credentials, "")
	return &Database{DSN: dsn, ConnectTimeout: connectTimeout}, nil
}

func value(lookup func(string) (string, bool), name, fallback string) string {
	if v, ok := lookup(name); ok {
		return v
	}
	return fallback
}

func duration(lookup func(string) (string, bool), name, fallback string) (time.Duration, error) {
	d, err := time.ParseDuration(value(lookup, name, fallback))
	if err != nil || d <= 0 {
		return 0, fmt.Errorf("%s must be a positive duration", name)
	}
	return d, nil
}

var hostname = regexp.MustCompile("^[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$")

func address(lookup func(string) (string, bool), prefix, defaultHost, defaultPort string) (string, error) {
	host := value(lookup, prefix+"_HOST", defaultHost)
	if net.ParseIP(host) == nil && !hostname.MatchString(host) {
		return "", fmt.Errorf("%s_HOST must be an IP address or hostname", prefix)
	}
	p, err := port(prefix+"_PORT", value(lookup, prefix+"_PORT", defaultPort))
	if err != nil {
		return "", err
	}
	return net.JoinHostPort(host, strconv.Itoa(p)), nil
}

func port(name, raw string) (int, error) {
	p, err := strconv.Atoi(raw)
	if err != nil || p < 1 || p > 65535 {
		return 0, fmt.Errorf("%s must be between 1 and 65535", name)
	}
	return p, nil
}
