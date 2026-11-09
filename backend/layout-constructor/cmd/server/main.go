package main

import (
	"context"
	"os"
	"os/signal"
	"syscall"

	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/app"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/config"
)

func main() {
	log := logger.New().With("service", "layout-constructor")
	cfg, err := config.New()
	if err != nil {
		log.Error("invalid configuration", "error", err)
		os.Exit(1)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := app.Run(ctx, cfg, log); err != nil {
		log.Error("layout-constructor stopped", "error", err)
		os.Exit(1)
	}
	log.Info("layout-constructor stopped")
}
