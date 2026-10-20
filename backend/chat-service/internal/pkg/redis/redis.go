package myredis

import (
	"context"
	"fmt"
	"time"

	"github.com/crucified999/chat-service/internal/pkg/config"
	goredis "github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/common-go/redis"
)

type CacheInterface = redis.CacheInterface

type RedisClient = redis.Client

func NewRedisClient(cfg *config.Config, log logger.Logger) (*RedisClient, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	return redis.New(ctx, &goredis.Options{
		Addr:     fmt.Sprintf("%s:%d", cfg.Redis.Host, cfg.Redis.Port),
		Username: cfg.Redis.User,
		Password: cfg.Redis.Password,
		DB:       cfg.Redis.DB,
		PoolSize: 20,
	}, log)
}
