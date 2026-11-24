package config

import (
	"fmt"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
)

type Config struct {
	HTTPPort          string
	GRPCAddress       string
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
	if err := env.LoadDotEnv(); err != nil {
		return nil, err
	}

	httpPort := env.String("HTTP_PORT", "8081")
	cfg := &Config{
		HTTPPort:          httpPort,
		GRPCAddress:       env.String("MEDIA_GRPC_ADDRESS", "127.0.0.1:50056"),
		PublicBaseURL:     env.String("PUBLIC_BASE_URL", "http://localhost:"+httpPort),
		S3Endpoint:        env.String("S3_ENDPOINT", ""),
		S3AccessKeyID:     env.String("S3_ACCESS_KEY_ID", ""),
		S3SecretAccessKey: env.String("S3_SECRET_ACCESS_KEY", ""),
		S3Region:          env.String("S3_REGION", ""),
		S3BucketName:      env.String("S3_BUCKET_NAME", ""),
		JWTSecret:         env.String("JWT_SECRET", "dev-only-change-me"),
		AllowedOrigins:    env.SplitCSV(env.String("ALLOWED_ORIGINS", "http://localhost:3000")),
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
		"JWT_SECRET":           c.JWTSecret,
	}

	for name, value := range required {
		if value == "" {
			return fmt.Errorf("missing required env: %s", name)
		}
	}

	return nil
}
