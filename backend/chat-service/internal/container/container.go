package container

import (
	"github.com/crucified999/chat-service/internal/pkg/config"
	"github.com/crucified999/chat-service/internal/pkg/database"
	"github.com/crucified999/chat-service/internal/pkg/logger"
	myredis "github.com/crucified999/chat-service/internal/pkg/redis"
	"github.com/crucified999/chat-service/internal/repository"
)

type Container struct {
	Config *config.Config
	DB     *database.Database
	Redis  *myredis.RedisClient
	Logger logger.Logger
}

func NewContainer(cfg *config.Config) (*Container, error) {
	appLogger := logger.NewLogger()

	db, err := database.NewDatabase(cfg, appLogger)

	if err != nil {
		appLogger.Error("[CONTAINER] Failed to connect to database", "err", err)
		return nil, err
	}

	redis, err := myredis.NewRedisClient(cfg, appLogger)

	if err != nil {
		appLogger.Error("[CONTAINER] Failed to connect to redis", "err", err)
		return nil, err
	}

	/* messageRepo = */
	repository.NewMessageRepository(db)
	/* roomRepo = */ repository.NewRoomRepository(db)

	return &Container{
		Config: cfg,
		DB:     db,
		Redis:  redis,
		Logger: appLogger,
	}, nil
}
