package redis

import (
	"context"

	goredis "github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	sharedredis "github.com/unison-messanger/unison-messanger/backend/common-go/redis"
)

type Redis = sharedredis.CacheInterface

type RedisClient = sharedredis.Client

func NewRedisClient(ctx context.Context, options *goredis.Options) (*RedisClient, error) {
	return sharedredis.New(ctx, options, logger.NewText("[REDIS]"))
}
