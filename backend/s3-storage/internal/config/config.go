package config

import (
	"fmt"
	"log/slog"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	HTTPPort          string
	S3Endpoint        string
	S3AccessKeyID     string
	S3SecretAccessKey string
	S3Region          string
	S3BucketName      string
}

func Load() (*Config, error) {
	if err := godotenv.Load(); err != nil {
		slog.Warn("[CONFIG] .env not loaded, using environment variables", "err", err)
	}

	cfg := &Config{
		HTTPPort:          getEnv("HTTP_PORT", "8081"),
		S3Endpoint:        getEnv("S3_ENDPOINT", ""),
		S3AccessKeyID:     getEnv("S3_ACCESS_KEY_ID", ""),
		S3SecretAccessKey: getEnv("S3_SECRET_ACCESS_KEY", ""),
		S3Region:          getEnv("S3_REGION", ""),
		S3BucketName:      getEnv("S3_BUCKET_NAME", ""),
	}

	if err := cfg.validate(); err != nil {
		return nil, err
	}

	return cfg, nil
}

func (c *Config) validate() error {
	required := map[string]string{
		"S3_ENDPOINT":          c.S3Endpoint,
		"S3_ACCESS_KEY_ID":     c.S3AccessKeyID,
		"S3_SECRET_ACCESS_KEY": c.S3SecretAccessKey,
		"S3_REGION":            c.S3Region,
		"S3_BUCKET_NAME":       c.S3BucketName,
	}

	for name, value := range required {
		if value == "" {
			return fmt.Errorf("missing required env: %s", name)
		}
	}

	return nil
}

func getEnv(name, defaultValue string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return defaultValue
}
