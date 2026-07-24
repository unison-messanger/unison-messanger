package database 

import (
	"context"
	
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// BaseRepository предоставляет базовые методы для репозиториев
type BaseRepository struct {
	pool *pgxpool.Pool
}

func NewBaseRepository(pool *pgxpool.Pool) *BaseRepository {
	return &BaseRepository{pool: pool}
}

// QueryRow выполняет запрос и возвращает одну строку
func (r *BaseRepository) QueryRow(ctx context.Context, sql string, args ...interface{}) pgx.Row {
	return r.pool.QueryRow(ctx, sql, args...)
}

// Query выполняет запрос и возвращает строки
func (r *BaseRepository) Query(ctx context.Context, sql string, args ...interface{}) (pgx.Rows, error) {
	return r.pool.Query(ctx, sql, args...)
}

// Exec выполняет запрос без возврата строк
func (r *BaseRepository) Exec(ctx context.Context, sql string, args ...interface{}) error {
	_, err := r.pool.Exec(ctx, sql, args...)
	return err
}