package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/postgres"
	"github.com/unison-messanger/unison-messanger/backend/common-go/config"
)

func run(ctx context.Context) error {
	cfg, err := config.NewConfig(config.WithDatabaseDefaults("unison_messanger_auth", 5433))
	if err != nil {
		return fmt.Errorf("load database config: %w", err)
	}

	dbDsn, err := cfg.DBDSN()
	if err != nil {
		return err
	}

	database, err := postgres.Connect(ctx, dbDsn)
	if err != nil {
		return err
	}
	defer database.Close()
	return postgres.ApplyMigrations(ctx, database)
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	if err := run(ctx); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Println("Auth database migrations applied")
}
