// Package app assembles the database-backed gRPC service and health endpoints.
package app

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/httpx"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/config"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/grpcapi"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/layout"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/postgres"
	"google.golang.org/grpc"
	"google.golang.org/grpc/health"
	healthv1 "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/reflection"
)

const layoutServiceName = "layout.v1.LayoutService"

func Run(ctx context.Context, cfg *config.Config, log logger.Logger) error {
	startup, cancelStartup := context.WithTimeout(ctx, cfg.Database.ConnectTimeout)
	pool, err := postgres.Connect(startup, cfg.Database.DSN)
	if err != nil {
		cancelStartup()
		return err
	}
	defer pool.Close()
	if err := postgres.CheckSchema(startup, pool); err != nil {
		cancelStartup()
		return err
	}
	cancelStartup()

	grpcListener, err := net.Listen("tcp", cfg.GRPCAddress)
	if err != nil {
		return fmt.Errorf("listen for layout gRPC: %w", err)
	}
	defer grpcListener.Close()
	httpListener, err := net.Listen("tcp", cfg.HTTPAddress)
	if err != nil {
		return fmt.Errorf("listen for layout health HTTP: %w", err)
	}
	defer httpListener.Close()

	server := grpc.NewServer(
		grpc.UnaryInterceptor(requestDeadline(cfg.RequestTimeout)),
		grpc.MaxRecvMsgSize(64*1024), grpc.MaxSendMsgSize(1024*1024),
	)
	service := layout.NewService(postgres.NewRepository(pool))
	layoutv1.RegisterLayoutServiceServer(server, grpcapi.NewServer(service, log))
	healthServer := health.NewServer()
	healthv1.RegisterHealthServer(server, healthServer)
	reflection.Register(server)
	check := func(ctx context.Context) error { return postgres.CheckSchema(ctx, pool) }
	httpServer := &http.Server{
		Handler:           healthHandler(check, cfg.RequestTimeout),
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 5 * time.Second,
		WriteTimeout: cfg.RequestTimeout + time.Second, IdleTimeout: 30 * time.Second,
	}

	monitorContext, cancelMonitor := context.WithCancel(ctx)
	defer cancelMonitor()
	setHealth(healthServer, true)
	go monitorHealth(monitorContext, healthServer, check, cfg.RequestTimeout)
	// Shutdown servers before closing their database pool.
	defer func() {
		cancelMonitor()
		healthServer.Shutdown()
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := httpServer.Shutdown(shutdown); err != nil {
			log.Warn("health HTTP shutdown exceeded deadline", "error", err)
			_ = httpServer.Close()
		}
		done := make(chan struct{})
		go func() { server.GracefulStop(); close(done) }()
		select {
		case <-done:
		case <-shutdown.Done():
			server.Stop()
		}
	}()

	failures := make(chan error, 2)
	go func() {
		err := server.Serve(grpcListener)
		if errors.Is(err, grpc.ErrServerStopped) {
			err = nil
		}
		failures <- err
	}()
	go func() {
		err := httpServer.Serve(httpListener)
		if errors.Is(err, http.ErrServerClosed) {
			err = nil
		}
		failures <- err
	}()
	log.Info("layout-constructor started", "grpc", grpcListener.Addr().String(), "health", httpListener.Addr().String())
	select {
	case <-ctx.Done():
		return nil
	case err := <-failures:
		return err
	}
}

func requestDeadline(timeout time.Duration) grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error) {
		ctx, cancel := context.WithTimeout(ctx, timeout)
		defer cancel()
		return handler(ctx, req)
	}
}

func healthHandler(check func(context.Context) error, timeout time.Duration) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health/live", func(w http.ResponseWriter, _ *http.Request) {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /health/ready", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), timeout)
		defer cancel()
		if check(ctx) != nil {
			httpx.WriteJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "not_ready"})
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ready"})
	})
	return mux
}

func setHealth(server *health.Server, ready bool) {
	status := healthv1.HealthCheckResponse_NOT_SERVING
	if ready {
		status = healthv1.HealthCheckResponse_SERVING
	}
	server.SetServingStatus("", status)
	server.SetServingStatus(layoutServiceName, status)
}

func monitorHealth(ctx context.Context, server *health.Server, check func(context.Context) error, timeout time.Duration) {
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			checkContext, cancel := context.WithTimeout(ctx, timeout)
			err := check(checkContext)
			cancel()
			setHealth(server, err == nil)
		}
	}
}
