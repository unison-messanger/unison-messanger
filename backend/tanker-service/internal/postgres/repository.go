package postgres

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
)

func Open(ctx context.Context) (*pgxpool.Pool, error) {
	dsn, exists := os.LookupEnv("POSTGRES_URI")
	if !exists {
		name := env.String("DATABASE_NAME", "unison_messanger_tanker")
		dsn = (&url.URL{
			Scheme: "postgresql",
			User:   url.UserPassword(env.String("DATABASE_USER", "postgres"), os.Getenv("DATABASE_PASSWORD")),
			Host:   net.JoinHostPort(env.String("DATABASE_HOST", "localhost"), env.String("DATABASE_PORT", "5433")),
			Path:   "/" + name, RawPath: "/" + url.PathEscape(name),
		}).String()
	}
	if dsn == "" {
		return nil, errors.New("POSTGRES_URI must not be empty")
	}
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, errors.New("invalid PostgreSQL configuration; check POSTGRES_URI or DATABASE_* settings")
	}
	startup, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	pool, err := pgxpool.NewWithConfig(startup, config)
	if err != nil {
		return nil, errors.New("could not initialize PostgreSQL pool")
	}
	if err := pool.Ping(startup); err != nil {
		pool.Close()
		if startup.Err() != nil {
			return nil, fmt.Errorf("connect to PostgreSQL: %w", startup.Err())
		}
		return nil, errors.New("could not connect to PostgreSQL; check the configured server, database and credentials")
	}
	return pool, nil
}

type Locale struct {
	Locale string `json:"locale"`
	Label  string `json:"label"`
}

type Locales struct {
	DefaultLocale string   `json:"defaultLocale"`
	Locales       []Locale `json:"locales"`
}

type querier interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

type Repository struct {
	db querier
}

func NewRepository(db querier) *Repository {
	return &Repository{db: db}
}

func (r *Repository) Locales(ctx context.Context) (Locales, error) {
	const query = `
		SELECT selected.code, (
			SELECT jsonb_agg(jsonb_build_object('locale', code, 'label', label) ORDER BY is_default DESC, code)
			FROM tanker.locales
		)
		FROM tanker.locales AS selected
		WHERE selected.is_default`
	var result Locales
	err := r.db.QueryRow(ctx, query).Scan(&result.DefaultLocale, &result.Locales)
	return result, err
}

func (r *Repository) Translation(ctx context.Context, namespace, locale, key string) (string, error) {
	const query = `
		SELECT t.value
		FROM tanker.translations AS t
		WHERE t.namespace = $1 AND t.key = $3
			AND EXISTS (SELECT 1 FROM tanker.locales WHERE code = $2)
			AND t.locale IN ($2, (SELECT code FROM tanker.locales WHERE is_default))
		ORDER BY (t.locale = $2) DESC
		LIMIT 1`
	var value string
	err := r.db.QueryRow(ctx, query, namespace, locale, key).Scan(&value)
	return value, err
}

func (r *Repository) Dictionary(ctx context.Context, namespace, locale string) (map[string]string, error) {
	const query = `
		SELECT COALESCE((
			SELECT jsonb_object_agg(key, value)
			FROM (
				SELECT DISTINCT ON (key) key, value
				FROM tanker.translations
				WHERE namespace = $1 AND locale IN ($2, (SELECT code FROM tanker.locales WHERE is_default))
				ORDER BY key, (locale = $2) DESC
			) AS preferred
		), '{}'::jsonb)
		WHERE EXISTS (SELECT 1 FROM tanker.namespaces WHERE name = $1)
			AND EXISTS (SELECT 1 FROM tanker.locales WHERE code = $2)`
	var messages map[string]string
	err := r.db.QueryRow(ctx, query, namespace, locale).Scan(&messages)
	return messages, err
}
