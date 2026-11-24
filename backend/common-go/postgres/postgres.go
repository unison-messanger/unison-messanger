// Package postgres provides shared PostgreSQL connection setup for backend services.
package postgres

import (
	"context"
	"errors"
	"fmt"
	"net/url"

	"github.com/jackc/pgx/v5/pgxpool"
)

// DSN builds a PostgreSQL URL. An empty sslMode uses the driver's default.
func DSN(address, database string, credentials *url.Userinfo, sslMode string) string {
	connection := url.URL{
		Scheme:  "postgresql",
		User:    credentials,
		Host:    address,
		Path:    "/" + database,
		RawPath: "/" + url.PathEscape(database),
	}
	if sslMode != "" {
		connection.RawQuery = url.Values{"sslmode": {sslMode}}.Encode()
	}
	return connection.String()
}

// ParseConfig returns a pool configuration. Parse errors omit the input DSN,
// since a malformed connection string can expose credentials in driver errors.
func ParseConfig(dsn string) (*pgxpool.Config, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, errors.New("invalid PostgreSQL configuration")
	}
	return cfg, nil
}

// Connect opens a pool and pings PostgreSQL. The caller supplies a config from
// ParseConfig and a startup deadline, and takes ownership of the pool on success.
func Connect(ctx context.Context, cfg *pgxpool.Config) (*pgxpool.Pool, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("initialize PostgreSQL pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		if ctxErr := ctx.Err(); ctxErr != nil {
			err = ctxErr
		}
		return nil, fmt.Errorf("connect to PostgreSQL: %w", err)
	}
	return pool, nil
}
