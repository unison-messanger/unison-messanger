package main

import (
	"context"
	"errors"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/crucified999/s3-storage/internal/api"
	"github.com/crucified999/s3-storage/internal/config"
	"github.com/crucified999/s3-storage/internal/storage"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

func main() {
	log := logger.New()

	cfg, err := config.Load()
	if err != nil {
		log.Error("[MAIN] failed to load config", "err", err)
		os.Exit(1)
	}

	store := storage.New(cfg, log)
	handler := api.NewHandler(store, log, cfg.JWTSecret, cfg.AllowedOrigins)

	server := &http.Server{
		Addr:              ":" + cfg.HTTPPort,
		Handler:           handler.Routes(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		log.Info("[MAIN] s3-storage started", "port", cfg.HTTPPort, "bucket", cfg.S3BucketName)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("[MAIN] server failed", "err", err)
			os.Exit(1)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		log.Error("[MAIN] graceful shutdown failed", "err", err)
		os.Exit(1)
	}

	log.Info("[MAIN] server stopped")
}
