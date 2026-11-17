package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/tanker-service/internal/httpapi"
	"github.com/unison-messanger/unison-messanger/backend/tanker-service/internal/postgres"
)

func main() {
	log := logger.New().With("service", "tanker-service")
	if err := run(log); err != nil {
		log.Error("tanker-service stopped", "error", err)
		os.Exit(1)
	}
}

func run(log logger.Logger) error {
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
	repository := postgres.NewRepository(pool)
	startup, cancelStartup := context.WithTimeout(ctx, 3*time.Second)
	_, err = repository.Locales(startup)
	cancelStartup()
	if err != nil {
		return fmt.Errorf("check tanker locale data; run make migrate and make seed: %w", err)
	}

	server := &http.Server{
		Addr:              env.String("TANKER_HTTP_ADDRESS", "127.0.0.1:8084"),
		Handler:           httpapi.New(repository),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	done := make(chan error, 1)
	go func() {
		log.Info("tanker-service starting", "address", server.Addr)
		done <- server.ListenAndServe()
	}()
	select {
	case err := <-done:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		return server.Shutdown(shutdownCtx)
	}
}
