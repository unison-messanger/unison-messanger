package myredis

import (
	"context"
	"fmt"
	"time"

	"github.com/crucified999/chat-service/internal/pkg/config"
	"github.com/crucified999/chat-service/internal/pkg/logger"
	"github.com/redis/go-redis/v9"
)

type RedisClient struct {
	*redis.Client
	log logger.Logger
}

type CacheInterface interface {
	Get(ctx context.Context, key string) (string, error)
	Set(ctx context.Context, key string, value interface{}, expiration time.Duration) error
	Delete(ctx context.Context, keys ...string) error
	Exists(ctx context.Context, keys ...string) (bool, error)
	Close() error
	Ping(ctx context.Context) error
}

func NewRedisClient(cfg *config.Config, log logger.Logger) (*RedisClient, error) {
	return newSingleClient(cfg, log)
}

func newSingleClient(cfg *config.Config, log logger.Logger) (*RedisClient, error) {
	options := &redis.Options{
		Addr:     fmt.Sprintf("%s:%d", cfg.Redis.Host, cfg.Redis.Port),
		Username: cfg.Redis.User,
		Password: cfg.Redis.Password,
		DB:       cfg.Redis.DB,
		PoolSize: 20,
	}

	client := redis.NewClient(options)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := client.Ping(ctx).Err(); err != nil {
		_ = client.Close()
		return nil, fmt.Errorf("redis ping failed: %w", err)
	}
	log.Info("Redis connection pool established", "address", options.Addr, "db", options.DB)

	return &RedisClient{
		Client: client,
		log:    log,
	}, nil
}

// Get получает значение по ключу
func (c *RedisClient) Get(ctx context.Context, key string) (string, error) {
	val, err := c.Client.Get(ctx, key).Result()
	if err == redis.Nil {
		return "", nil
	}
	return val, err
}

// Set сохраняет значение
func (c *RedisClient) Set(ctx context.Context, key string, value interface{}, expiration time.Duration) error {
	return c.Client.Set(ctx, key, value, expiration).Err()
}

// Delete удаляет ключи
func (c *RedisClient) Delete(ctx context.Context, keys ...string) error {
	return c.Client.Del(ctx, keys...).Err()
}

// Exists проверяет существование ключей
func (c *RedisClient) Exists(ctx context.Context, keys ...string) (bool, error) {
	count, err := c.Client.Exists(ctx, keys...).Result()
	return count > 0, err
}

// Close закрывает соединение
func (c *RedisClient) Close() error {
	if err := c.Client.Close(); err != nil {
		c.log.Error("[REDIS] Closing connections has failed", "err", err)
		return err
	}

	c.log.Info("Redis connection closed")

	return nil
}

// Ping проверяет доступность Redis
func (c *RedisClient) Ping(ctx context.Context) error {
	return c.Client.Ping(ctx).Err()
}
