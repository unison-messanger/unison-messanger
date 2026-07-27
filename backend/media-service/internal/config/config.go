package config

import (
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	HTTPPort          string
	PublicBaseURL     string
	S3Endpoint        string
	S3AccessKeyID     string
	S3SecretAccessKey string
	S3Region          string
	S3BucketName      string
	JWTSecret         string
	AllowedOrigins    []string
}

func Load() (*Config, error) {
	if err := godotenv.Load(); err != nil {
		slog.Warn("[CONFIG] .env not loaded, using environment variables", "err", err)
	}

	httpPort := getEnv("HTTP_PORT", "8081")
	cfg := &Config{
		HTTPPort:          httpPort,
		PublicBaseURL:     getEnv("PUBLIC_BASE_URL", "http://localhost:"+httpPort),
		S3Endpoint:        getEnv("S3_ENDPOINT", ""),
		S3AccessKeyID:     getEnv("S3_ACCESS_KEY_ID", ""),
		S3SecretAccessKey: getEnv("S3_SECRET_ACCESS_KEY", ""),
		S3Region:          getEnv("S3_REGION", ""),
		S3BucketName:      getEnv("S3_BUCKET_NAME", ""),
		JWTSecret:         getEnv("JWT_SECRET", "dev-only-change-me"),
		AllowedOrigins:    splitCSV(getEnv("ALLOWED_ORIGINS", "http://localhost:3000")),
	}

	if err := cfg.validate(); err != nil {
		return nil, err
	}

	return cfg, nil
}

func splitCSV(value string) []string {
	result := []string{}
	for _, item := range strings.Split(value, ",") {
		if item = strings.TrimSpace(item); item != "" {
			result = append(result, item)
		}
	}
	return result
}

func (c *Config) validate() error {
	required := map[string]string{
		"S3_ENDPOINT":          c.S3Endpoint,
		"S3_ACCESS_KEY_ID":     c.S3AccessKeyID,
		"S3_SECRET_ACCESS_KEY": c.S3SecretAccessKey,
		"S3_REGION":            c.S3Region,
		"S3_BUCKET_NAME":       c.S3BucketName,
		"JWT_SECRET":           c.JWTSecret,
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
