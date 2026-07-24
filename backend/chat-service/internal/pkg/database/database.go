package database

import (
	"context"
	"fmt"
	"time"

	"github.com/crucified999/chat-service/internal/pkg/logger"
	"github.com/crucified999/chat-service/internal/pkg/config"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Database struct {
	Pool   *pgxpool.Pool
	logger logger.Logger
}

// NewDatabase создает новое подключение к PostgreSQL
func NewDatabase(cfg *config.Config, logger logger.Logger) (*Database, error) {
	connStr := fmt.Sprintf(
		"postgres://%s:%s@%s:%d/%s?sslmode=%s",
		cfg.DB.User, cfg.DB.Password, cfg.DB.Host, cfg.DB.Port, cfg.DB.DBName, cfg.DB.SslMode,
	)

	poolConfig, err := pgxpool.ParseConfig(connStr)
	if err != nil {
		return nil, fmt.Errorf("[DATABASE] parse config: %w", err)
	}

	poolConfig.HealthCheckPeriod = time.Minute * 5

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pool, err := pgxpool.NewWithConfig(context.Background(), poolConfig)
	if err != nil {
		return nil, fmt.Errorf("[DATABASE] create connection pool: %w", err)
	}

	if err := pool.Ping(ctx); err != nil {
		return nil, fmt.Errorf("[DATABASE] ping database: %w", err)
	}

	logger.Info("[DATABASE] PostgreSQL connections was successfully established")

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

// Transaction выполняет функцию в транзакции
func (db *Database) Transaction(ctx context.Context, fn func(context.Context) error) error {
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

	if err := fn(ctx); err != nil {
		if rbErr := tx.Rollback(ctx); rbErr != nil {
			db.logger.Error("[DATABASE] rollback transaction error", err)
		}
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("[DATABASE] commit transaction: %w", err)
	}

	return nil
}
