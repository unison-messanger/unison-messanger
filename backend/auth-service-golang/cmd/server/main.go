package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/app"
	// "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/config"
	"github.com/unison-messanger/unison-messanger/backend/common-go/config"
)

func run(ctx context.Context) error {
	cfg, err := config.NewConfig(
		config.WithDatabase(),
		config.WithRedis(),
		config.WithGRPC(50051),
		config.WithJWT(),
		config.WithRMQ(),
	)

	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}
	return app.Run(ctx, cfg)
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
