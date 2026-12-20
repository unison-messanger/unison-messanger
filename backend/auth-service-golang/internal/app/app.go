package app

import (
	"context"
	"errors"
	"fmt"
	"time"

	goredis "github.com/redis/go-redis/v9"
	grpcserver "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/grpc"
	rmq "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/messaging"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/postgres"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/redis"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	authjwt "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/jwt"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/moderation"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/otp"
	"github.com/unison-messanger/unison-messanger/backend/common-go/config"
	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"google.golang.org/grpc"
)

func redisOptions(cfg *config.Config) (*goredis.Options, error) {
	addr, err := cfg.RedisAddress()
	if err != nil {
		return nil, err
	}
	return &goredis.Options{
		Addr:     addr,
		Username: cfg.Redis.User,
		Password: cfg.Redis.Password,
		DB:       cfg.Redis.DB,
	}, nil
}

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

	options, err := redisOptions(cfg)
	if err != nil {
		return fmt.Errorf("configure Redis: %w", err)
	}

	cache, err := redis.NewRedisClient(startupCtx, options)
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

	factors, err := auth.NewFactorStore(database, cache.Client, cfg.JWT.Secret)
	if err != nil {
		return fmt.Errorf("configure second factor: %w", err)
	}
	sessions := auth.NewTokenBlacklist(cache.Client)
	authService := auth.New(postgres.NewAccountRepository(database), auth.Dependencies{
		OTP:           otp.NewService(cache.Client),
		Tokens:        tokens,
		Sessions:      sessions,
		Notifier:      queue,
		SecondFactors: factors,
	})

	grpcAddress, err := cfg.GRPCAddress()
	if err != nil {
		return fmt.Errorf("Error: %s", err)
	}

	moderationController := moderation.New(
		postgres.NewModerationRepository(database), tokens, sessions,
		env.SplitCSV(env.String("ADMIN_USER_IDS", "")), logger.NewText("[MODERATION]"),
	)
	grpcServer, err := grpcserver.NewGRPCServer(grpcAddress, authService,
		grpc.ChainUnaryInterceptor(moderationController.AuditAuthRPCs))
	if err != nil {
		return err
	}
	grpcServer.RegisterModeration(moderationController)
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
