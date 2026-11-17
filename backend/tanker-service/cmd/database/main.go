package main

import (
	"context"
	"errors"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/tanker-service/internal/postgres"
)

func main() {
	log := logger.New().With("service", "tanker-service")
	if err := run(os.Args[1:]); err != nil {
		log.Error("database command failed", "error", err)
		os.Exit(1)
	}
	log.Info("database command completed", "command", os.Args[1])
}

func run(args []string) error {
	if len(args) != 1 || (args[0] != "migrate" && args[0] != "seed") {
		return errors.New("usage: go run ./cmd/database migrate|seed")
	}
	if err := env.LoadDotEnv(); err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	pool, err := postgres.Open(ctx)
	if err != nil {
		return err
	}
	defer pool.Close()

	operation, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	if args[0] == "migrate" {
		return postgres.ApplyMigrations(operation, pool)
	}
	return postgres.Seed(operation, pool, os.DirFS("catalogs"))
}
