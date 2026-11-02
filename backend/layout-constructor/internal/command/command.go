// Package command provides explicit database maintenance operations for the service.
package command

import (
	"context"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/config"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/layout"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/postgres"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/seeds"
	"google.golang.org/protobuf/encoding/protojson"
)

func connect(ctx context.Context) (*pgxpool.Pool, error) {
	cfg, err := config.NewDatabase()
	if err != nil {
		return nil, err
	}
	startup, cancel := context.WithTimeout(ctx, cfg.ConnectTimeout)
	defer cancel()
	return postgres.Connect(startup, cfg.DSN)
}

func Migrate(ctx context.Context) error {
	pool, err := connect(ctx)
	if err != nil {
		return err
	}
	defer pool.Close()
	return postgres.ApplyMigrations(ctx, pool)
}

// Seed inserts missing publications only, preserving all existing database edits.
func Seed(ctx context.Context) (int, error) {
	// Load dotenv before reading MEDIA_PUBLIC_URL, as the other commands do.
	cfg, err := config.NewDatabase()
	if err != nil {
		return 0, err
	}
	mediaPublicURL, exists := os.LookupEnv("MEDIA_PUBLIC_URL")
	if !exists {
		mediaPublicURL = "http://localhost:8081"
	}
	documents, err := seeds.Documents(mediaPublicURL)
	if err != nil {
		return 0, err
	}
	startup, cancel := context.WithTimeout(ctx, cfg.ConnectTimeout)
	pool, err := postgres.Connect(startup, cfg.DSN)
	cancel()
	if err != nil {
		return 0, err
	}
	defer pool.Close()
	if err := postgres.CheckSchema(ctx, pool); err != nil {
		return 0, err
	}
	// All four initial publications appear together, or none do.
	tx, err := pool.Begin(ctx)
	if err != nil {
		return 0, fmt.Errorf("begin initial layout publication: %w", err)
	}
	defer func() {
		cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		_ = tx.Rollback(cleanup)
	}()
	repository := postgres.NewRepository(tx)
	inserted := 0
	for _, document := range documents {
		created, err := repository.CreateIfAbsent(ctx, document)
		if err != nil {
			return 0, err
		}
		if created {
			inserted++
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, fmt.Errorf("commit initial layout publication: %w", err)
	}
	return inserted, nil
}

func Import(ctx context.Context, path string) error {
	document, err := ReadDocument(path)
	if err != nil {
		return err
	}
	pool, err := connect(ctx)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := postgres.CheckSchema(ctx, pool); err != nil {
		return err
	}
	return postgres.NewRepository(pool).Upsert(ctx, document)
}

// ReadDocument uses the generated Protobuf model and rejects unknown JSON fields.
func ReadDocument(path string) (*layoutv1.GetLayoutResponse, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("open layout document: %w", err)
	}
	defer file.Close()
	const limit = 1024 * 1024
	data, err := io.ReadAll(io.LimitReader(file, limit+1))
	if err != nil {
		return nil, fmt.Errorf("read layout document: %w", err)
	}
	if len(data) > limit {
		return nil, fmt.Errorf("layout document exceeds 1 MiB")
	}
	document := new(layoutv1.GetLayoutResponse)
	if err := protojson.Unmarshal(data, document); err != nil {
		return nil, fmt.Errorf("document is not valid GetLayoutResponse Protobuf JSON")
	}
	var screen layoutv1.Screen
	switch document.GetContent().(type) {
	case *layoutv1.GetLayoutResponse_Auth:
		screen = layoutv1.Screen_SCREEN_AUTH
	case *layoutv1.GetLayoutResponse_Home:
		screen = layoutv1.Screen_SCREEN_HOME
	default:
		return nil, fmt.Errorf("layout document must contain auth or home")
	}
	if err := layout.Validate(screen, document); err != nil {
		return nil, err
	}
	return document, nil
}
