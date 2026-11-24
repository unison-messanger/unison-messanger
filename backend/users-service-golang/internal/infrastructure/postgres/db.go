package postgres

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/unison-messanger/unison-messanger/backend/common-go/config"
	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
	sharedpostgres "github.com/unison-messanger/unison-messanger/backend/common-go/postgres"
)

func Connect(ctx context.Context, database *config.DatabaseConfig) (*pgxpool.Pool, error) {
	dsn := env.String("DATABASE_URL", "")
	if dsn == "" {
		dsn = database.DSN(database.SSLMode)
	}
	poolConfig, err := sharedpostgres.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("%w (check DATABASE_URL or DATABASE_* settings)", err)
	}
	poolConfig.MaxConns = database.MaxConnections
	poolConfig.MinConns = database.MinConnections
	poolConfig.MaxConnLifetime = database.MaxConnLifetime
	return sharedpostgres.Connect(ctx, poolConfig)
}
