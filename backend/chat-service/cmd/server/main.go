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

	"github.com/crucified999/chat-service/internal/auth"
	"github.com/crucified999/chat-service/internal/chat"
	"github.com/crucified999/chat-service/internal/contacts"
	"github.com/crucified999/chat-service/internal/container"
	"github.com/crucified999/chat-service/internal/httpapi"
	"github.com/crucified999/chat-service/internal/media"
	"github.com/crucified999/chat-service/internal/migrations"
	"github.com/crucified999/chat-service/internal/pkg/config"
	"github.com/crucified999/chat-service/internal/presence"
	"github.com/crucified999/chat-service/internal/wsserver"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	moderationv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/moderation/v1"
	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

func main() {
	appLogger := logger.New().With("service", "chat-service")
	if err := run(appLogger); err != nil {
		appLogger.Error("chat-service stopped", "err", err)
		os.Exit(1)
	}
}

func run(appLogger logger.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}

	app, err := container.NewContainer(cfg)
	if err != nil {
		return fmt.Errorf("build container: %w", err)
	}
	defer app.Close()

	startupCtx, startupCancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer startupCancel()
	if err := migrations.Run(startupCtx, app.DB.Pool); err != nil {
		return fmt.Errorf("run database migrations: %w", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	hub := wsserver.NewHub(app.Redis, cfg.Redis.Channel, appLogger)
	if err := hub.Start(ctx); err != nil {
		return fmt.Errorf("start Redis event subscriber: %w", err)
	}
	defer func() {
		if err := hub.Close(); err != nil {
			appLogger.Error("failed to close WebSocket hub", "err", err)
		}
	}()

	authConn, err := grpc.NewClient(cfg.AuthGRPCURL, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		return fmt.Errorf("configure account access client: %w", err)
	}
	defer authConn.Close()
	usersConn, err := grpc.NewClient(cfg.UsersGRPCURL, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		return fmt.Errorf("configure contact directory client: %w", err)
	}
	defer usersConn.Close()
	accounts := moderationv1.NewModerationServiceClient(authConn)
	authenticator := auth.New(cfg.JWT.Secret, app.Redis.Client).WithAccountAccess(func(ctx context.Context, token string) (string, error) {
		response, err := accounts.CheckAccess(ctx, &moderationv1.CheckAccessRequest{AccessToken: token})
		return response.GetUserId(), err
	})
	presenceStore := presence.NewStore(app.Redis.Client)
	mediaClient := media.NewClient(cfg.Media.BaseURL, cfg.JWT.Secret)
	chatService := chat.NewService(
		app.RoomRepo,
		app.MessageRepo,
		presenceStore,
		hub,
		mediaClient,
		cfg.Server.PublicBaseURL,
		chat.WithContacts(contacts.New(usersv1.NewUsersServiceClient(usersConn))),
	)
	go chatService.RunExpirationCleanup(ctx, appLogger)
	wsServer := wsserver.NewWsServer(
		hub,
		authenticator,
		chatService,
		cfg.Server.AllowedOrigins,
		appLogger,
	)
	api := httpapi.New(
		chatService,
		app.DB,
		app.Redis,
		cfg.Server.AllowedOrigins,
		appLogger,
	)
	handler := api.Routes(authenticator, http.HandlerFunc(wsServer.ServeWs))

	server := &http.Server{
		Addr:              cfg.Server.Address,
		Handler:           handler,
		ReadHeaderTimeout: cfg.Server.ReadHeaderTimeout,
		ReadTimeout:       2 * time.Minute,
		WriteTimeout:      2 * time.Minute,
		IdleTimeout:       90 * time.Second,
		MaxHeaderBytes:    16 * 1024,
	}

	errCh := make(chan error, 1)
	go func() {
		appLogger.Info("chat-service listening", "address", cfg.Server.Address)
		errCh <- server.ListenAndServe()
	}()

	select {
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.Server.ShutdownTimeout)
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			return fmt.Errorf("shutdown HTTP server: %w", err)
		}
		return nil
	case err := <-errCh:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return fmt.Errorf("serve HTTP: %w", err)
	}
}
