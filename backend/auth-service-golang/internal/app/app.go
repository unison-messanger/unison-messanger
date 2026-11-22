package app

import (
	"context"
	"errors"
	"fmt"
	"time"

	goredis "github.com/redis/go-redis/v9"
	// "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/config"
	"github.com/unison-messanger/unison-messanger/backend/common-go/config"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/grpc"
	rmq "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/messaging"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/postgres"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/redis"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	authjwt "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/jwt"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/otp"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

// Run assembles the modules, serves gRPC and closes resources in reverse order.
func Run(ctx context.Context, cfg *config.Config) (result error) {
	tokens, err := authjwt.New(cfg.JWT.Secret, cfg.JWT.AccessExpiresIn, cfg.JWT.RefreshExpiresIn)
	if err != nil {
		return fmt.Errorf("configure JWT: %w", err)
	}

	startupCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	dbDsn, err := cfg.DBDSN()
	if err != nil {
		return fmt.Errorf("Error: %s", err)
	}

	database, err := postgres.Connect(startupCtx, dbDsn)
	if err != nil {
		return err
	}
	databaseLog := logger.NewText("[DATABASE]")
	databaseLog.Info("Successfully connected to database")
	defer func() {
		databaseLog.Info("Closing database connection")
		database.Close()
	}()

	redisAddress, err := cfg.RedisAddress()
	if err != nil {
		return fmt.Errorf("Error: %s", err)
	}

	cache, err := redis.NewRedisClient(startupCtx, &goredis.Options{
		Addr: redisAddress, Username: cfg.Redis.User, Password: cfg.Redis.Password,
	})
	if err != nil {
		return err
	}
	defer func() { result = errors.Join(result, cache.Close()) }()

	queue, err := rmq.NewRMQClient(startupCtx, cfg.RMQ.URL, cfg.RMQ.Queue)
	if err != nil {
		return err
	}
	defer func() { result = errors.Join(result, queue.Close()) }()
	cancel()

	authService := auth.New(postgres.NewAccountRepository(database), auth.Dependencies{
		OTP:      otp.NewService(cache.Client),
		Tokens:   tokens,
		Sessions: auth.NewTokenBlacklist(cache.Client),
		Notifier: queue,
	})

	grpcAddress, err := cfg.GRPCAddress()
	if err != nil {
		return fmt.Errorf("Error: %s", err)
	}

	grpcServer, err := grpcserver.NewGRPCServer(grpcAddress, authService)
	if err != nil {
		return err
	}
	defer func() {
		closeCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		result = errors.Join(result, grpcServer.Stop(closeCtx))
	}()

	serveErr := make(chan error, 1)
	go func() { serveErr <- grpcServer.Start() }()

	select {
	case <-ctx.Done():
		return nil
	case err := <-serveErr:
		return err
	case err := <-queue.NotifyClose():
		if ctx.Err() != nil {
			return nil
		}
		if err != nil {
			return fmt.Errorf("rabbitmq connection lost: %w", err)
		}
		return errors.New("rabbitmq channel closed unexpectedly")
	}
}
