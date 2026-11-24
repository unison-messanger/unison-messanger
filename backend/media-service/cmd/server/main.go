package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/crucified999/s3-storage/internal/api"
	"github.com/crucified999/s3-storage/internal/config"
	"github.com/crucified999/s3-storage/internal/storage"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	mediav1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/media/v1"
	"google.golang.org/grpc"
)

func main() {
	log := logger.New()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, log); err != nil {
		log.Error("[MAIN] server failed", "err", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, log logger.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}

	store := storage.New(cfg, log)
	handler := api.NewHandler(store, log, cfg.JWTSecret, cfg.AllowedOrigins)

	httpServer := &http.Server{
		Handler:           handler.Routes(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	grpcServer := grpc.NewServer(grpc.MaxRecvMsgSize(api.MaxUploadSize + (4 << 10)))
	mediav1.RegisterMediaServiceServer(grpcServer, api.NewGRPCHandler(store, log, cfg.JWTSecret))

	httpListener, err := net.Listen("tcp", ":"+cfg.HTTPPort)
	if err != nil {
		return fmt.Errorf("listen for HTTP: %w", err)
	}
	defer httpListener.Close()
	grpcListener, err := net.Listen("tcp", cfg.GRPCAddress)
	if err != nil {
		return fmt.Errorf("listen for gRPC: %w", err)
	}
	defer grpcListener.Close()

	log.Info("[MAIN] media-service started", "http", httpListener.Addr().String(), "grpc", grpcListener.Addr().String(), "bucket", cfg.S3BucketName)
	if err := serve(ctx, httpServer, httpListener, grpcServer, grpcListener); err != nil {
		return err
	}
	log.Info("[MAIN] server stopped")
	return nil
}

func serve(ctx context.Context, httpServer *http.Server, httpListener net.Listener, grpcServer *grpc.Server, grpcListener net.Listener) error {
	serveErrors := make(chan error, 2)
	go func() {
		if err := httpServer.Serve(httpListener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serveErrors <- fmt.Errorf("serve HTTP: %w", err)
		}
	}()
	go func() {
		if err := grpcServer.Serve(grpcListener); err != nil && !errors.Is(err, grpc.ErrServerStopped) {
			serveErrors <- fmt.Errorf("serve gRPC: %w", err)
		}
	}()

	var serveErr error
	select {
	case <-ctx.Done():
	case serveErr = <-serveErrors:
	}

	shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	grpcStopped := make(chan struct{})
	go func() {
		grpcServer.GracefulStop()
		close(grpcStopped)
	}()

	httpErr := httpServer.Shutdown(shutdown)
	if httpErr != nil {
		_ = httpServer.Close()
		httpErr = fmt.Errorf("stop HTTP: %w", httpErr)
	}

	select {
	case <-grpcStopped:
		return errors.Join(serveErr, httpErr)
	case <-shutdown.Done():
		go grpcServer.Stop()
		return errors.Join(serveErr, httpErr, fmt.Errorf("stop gRPC: %w", shutdown.Err()))
	}
}
