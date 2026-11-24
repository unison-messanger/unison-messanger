package postgres

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
	sharedpostgres "github.com/unison-messanger/unison-messanger/backend/common-go/postgres"
)

// Connect opens a concurrency-safe PostgreSQL pool and verifies connectivity.
func Connect(ctx context.Context, connString string) (*pgxpool.Pool, error) {
	cfg, err := sharedpostgres.ParseConfig(connString)
	if err != nil {
		return nil, fmt.Errorf("configure postgres pool: %w", err)
	}
	return sharedpostgres.Connect(ctx, cfg)
}
