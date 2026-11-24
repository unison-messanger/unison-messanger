package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/unison-messanger/unison-messanger/backend/common-go/config"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/app"
)

func run(ctx context.Context) error {
	cfg, err := config.NewConfig(
		config.WithDatabase(),
		config.WithServer(),
		config.WithGRPC(50052),
		config.WithJWT(),
		config.WithMedia(),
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
