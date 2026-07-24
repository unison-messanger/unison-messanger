package config

import (
	"log/slog"
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

type Config struct {
	DB DBConfig
	Redis RedisConfig
}

type DBConfig struct {
	Host     string
	Port     int
	User     string
	Password string
	DBName   string
	SslMode  string
}

type RedisConfig struct {
	Host string
	Password string
	Port int
	User string
}

// REDIS_USER='default'
// REDIS_PASSWORD='123456'
// REDIS_HOST='localhost'
// REDIS_PORT=6379

func Load() (*Config, error) {
	if err := godotenv.Load(); err != nil {
		slog.Error("[CONFIG] failed to load config", "err", err)
		return nil, err
	}

	dbConfig := DBConfig{
		Host:     getEnv("DATABASE_HOST", "localhost"),
		Port:     getEnvAsInt("DATABASE_PORT", 5433),
		User:     getEnv("DATABASE_USER", "postgres"),
		Password: getEnv("DATABASE_PASSWORD", "123456"),
		DBName:   getEnv("DATABASE_NAME", "unison_messanger_chats"),
		SslMode: getEnv("DATABASE_SSL_MODE", "disable"),
	}

	redisConfig := RedisConfig{
		Host: getEnv("REDIS_HOST", "localhost"),
		Password: getEnv("REDIS_PASSWORD", "123456"),
		Port: getEnvAsInt("REDIS_PORT", 6379),
		User: getEnv("REDIS_USER", "default"),
	}

	return &Config{
		DB: dbConfig,
		Redis: redisConfig,
	}, nil
}

func getEnv(envName string, defaultValue string) string {
	if envValue := os.Getenv(envName); envValue != "" {
		return envValue
	}

	return defaultValue
}

func getEnvAsInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intValue, err := strconv.Atoi(value); err == nil {
			return intValue
		}
	}
	return defaultValue
}
