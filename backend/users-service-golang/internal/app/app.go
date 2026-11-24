package app

import (
	"context"
	"fmt"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/config"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	grpcserver "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/grpc"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/media"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/postgres"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository"
	avatarservice "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/service/avatars"
	settingsservice "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/service/settings"
	userservice "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/service/users"
)

func Run(ctx context.Context, cfg *config.Config) error {
	startup, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	pool, err := postgres.Connect(startup, cfg.Database)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := postgres.CheckSchema(startup, pool); err != nil {
		return err
	}
	cancel()

	log := logger.New().With("service", "users-service-golang")
	log.Info("connected to PostgreSQL")

	address, err := cfg.GRPCAddress()
	if err != nil {
		return fmt.Errorf("configure gRPC address: %w", err)
	}
	mediaService, err := media.NewMediaService(cfg.Media.GRPCTarget, cfg.Media.PublicURL, cfg.JWT.Secret)
	if err != nil {
		return err
	}
	defer mediaService.Close()

	repo := repository.New(pool)
	server, err := newServer(address, repo, mediaService, log)
	if err != nil {
		return err
	}
	stopMediaDeletionWorker := startMediaDeletionWorker(ctx, repo, mediaService, log)
	defer stopMediaDeletionWorker()
	log.Info("gRPC server listening", "address", server.Addr().String())
	return server.Start(ctx, cfg.Server.ShutdownTimeout)
}

func newServer(address string, repo *repository.Repository, mediaService *media.MediaService, log logger.Logger) (*grpcserver.GRPCServer, error) {
	users := userservice.NewUsersService(repo)
	avatars := avatarservice.NewAvatarsService(repo, users, mediaService, log)
	settings := settingsservice.NewSettingsService(repo)
	handler := grpcserver.NewUsersHandler(users, avatars, settings, mediaService.PublicURL, log)
	return grpcserver.NewGRPCServer(address, handler)
}
