// Package redis provides the shared Redis cache client used by backend services.
package redis

import (
	"context"
	"fmt"
	"time"

	goredis "github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

type CacheInterface interface {
	Get(ctx context.Context, key string) (string, error)
	Set(ctx context.Context, key string, value any, expiration time.Duration) error
	Delete(ctx context.Context, keys ...string) error
	Exists(ctx context.Context, keys ...string) (bool, error)
	Close() error
	Ping(ctx context.Context) error
}

type Client struct {
	*goredis.Client
	log logger.Logger
}

// New connects to Redis and verifies the connection before returning a client.
func New(ctx context.Context, options *goredis.Options, log logger.Logger) (*Client, error) {
	client := goredis.NewClient(options)
	if err := client.Ping(ctx).Err(); err != nil {
		_ = client.Close()
		return nil, fmt.Errorf("redis ping failed: %w", err)
	}
	
	log.Info("Redis connection pool established", "address", options.Addr, "db", options.DB)
	return &Client{Client: client, log: log}, nil
}

// Get returns an empty string without an error when the key does not exist.
func (c *Client) Get(ctx context.Context, key string) (string, error) {
	value, err := c.Client.Get(ctx, key).Result()
	if err == goredis.Nil {
		return "", nil
	}
	return value, err
}

func (c *Client) Set(ctx context.Context, key string, value any, expiration time.Duration) error {
	return c.Client.Set(ctx, key, value, expiration).Err()
}

func (c *Client) Delete(ctx context.Context, keys ...string) error {
	return c.Client.Del(ctx, keys...).Err()
}

func (c *Client) Exists(ctx context.Context, keys ...string) (bool, error) {
	count, err := c.Client.Exists(ctx, keys...).Result()
	return count > 0, err
}

func (c *Client) Ping(ctx context.Context) error {
	return c.Client.Ping(ctx).Err()
}

func (c *Client) Close() error {
	if err := c.Client.Close(); err != nil {
		c.log.Error("[REDIS] Closing connections has failed", "err", err)
		return err
	}
	c.log.Info("Redis connection closed")
	return nil
}
