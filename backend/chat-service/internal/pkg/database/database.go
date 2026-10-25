package database

import (
	"context"
	"fmt"
	"time"

	"github.com/crucified999/chat-service/internal/pkg/config"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

type Database struct {
	Pool   *pgxpool.Pool
	logger logger.Logger
}

// NewDatabase создает новое подключение к PostgreSQL
func NewDatabase(cfg *config.Config, logger logger.Logger) (*Database, error) {
	connStr := fmt.Sprintf(
		"postgres://%s:%s@%s:%d/%s?sslmode=%s",
		cfg.DB.User, cfg.DB.Password, cfg.DB.Host, cfg.DB.Port, cfg.DB.DBName, cfg.DB.SSLMode,
	)

	poolConfig, err := pgxpool.ParseConfig(connStr)
	if err != nil {
		return nil, fmt.Errorf("[DATABASE] parse config: %w", err)
	}

	poolConfig.MaxConns = cfg.DB.MaxConnections
	poolConfig.MinConns = cfg.DB.MinConnections
	poolConfig.MaxConnLifetime = cfg.DB.MaxConnLifetime
	poolConfig.MaxConnIdleTime = 5 * time.Minute
	poolConfig.HealthCheckPeriod = 30 * time.Second

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pool, err := pgxpool.NewWithConfig(ctx, poolConfig)
	if err != nil {
		return nil, fmt.Errorf("[DATABASE] create connection pool: %w", err)
	}

	if err := pool.Ping(ctx); err != nil {
		return nil, fmt.Errorf("[DATABASE] ping database: %w", err)
	}

	logger.Info("PostgreSQL connection pool established",
		"max_connections", poolConfig.MaxConns,
		"min_connections", poolConfig.MinConns,
	)

	return &Database{
		Pool:   pool,
		logger: logger,
	}, nil
}

// Close закрывает соединение с базой данных
func (db *Database) Close() {
	db.Pool.Close()
	db.logger.Info("[DATABASE] PostgreSQL connection closed")
}

// HealthCheck проверяет доступность БД
func (db *Database) HealthCheck(ctx context.Context) error {
	return db.Pool.Ping(ctx)
}

// Transaction executes fn atomically and always rolls a failed transaction back.
func (db *Database) Transaction(ctx context.Context, fn func(pgx.Tx) error) error {
	tx, err := db.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("[DATABASE] begin transaction: %w", err)
	}

	defer func() {
		if p := recover(); p != nil {
			_ = tx.Rollback(ctx)
			panic(p)
		}
	}()

	if err := fn(tx); err != nil {
		if rbErr := tx.Rollback(ctx); rbErr != nil {
			db.logger.Error("database rollback failed", "err", rbErr)
		}
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("[DATABASE] commit transaction: %w", err)
	}

	return nil
}
