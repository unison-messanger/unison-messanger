package container

import (
	"github.com/crucified999/chat-service/internal/pkg/config"
	"github.com/crucified999/chat-service/internal/pkg/database"
	myredis "github.com/crucified999/chat-service/internal/pkg/redis"
	"github.com/crucified999/chat-service/internal/repository"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

type Container struct {
	Config      *config.Config
	DB          *database.Database
	Redis       *myredis.RedisClient
	MessageRepo *repository.MessageRepository
	RoomRepo    *repository.RoomRepository
	Logger      logger.Logger
}

func NewContainer(cfg *config.Config) (*Container, error) {
	appLogger := logger.New()

	db, err := database.NewDatabase(cfg, appLogger)

	if err != nil {
		appLogger.Error("[CONTAINER] Failed to connect to database", "err", err)
		return nil, err
	}

	redis, err := myredis.NewRedisClient(cfg, appLogger)

	if err != nil {
		db.Close()
		appLogger.Error("[CONTAINER] Failed to connect to redis", "err", err)
		return nil, err
	}

	return &Container{
		Config:      cfg,
		DB:          db,
		Redis:       redis,
		MessageRepo: repository.NewMessageRepository(db),
		RoomRepo:    repository.NewRoomRepository(db, redis),
		Logger:      appLogger,
	}, nil
}

func (c *Container) Close() {
	if err := c.Redis.Close(); err != nil {
		c.Logger.Error("failed to close Redis", "err", err)
	}
	c.DB.Close()
}
