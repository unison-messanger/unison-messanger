package storage

import (
	"context"
	"fmt"
	"io"
	"net/url"
	"path"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	awss3 "github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/crucified999/s3-storage/internal/config"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

type Object struct {
	Body        io.ReadCloser
	ContentType string
	Size        int64
}

type UploadResult struct {
	Key         string `json:"key"`
	URL         string `json:"url"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
}

type Storage struct {
	client        *awss3.Client
	bucket        string
	endpoint      string
	publicBaseURL string
	log           logger.Logger
}

func New(cfg *config.Config, log logger.Logger) *Storage {
	endpoint := normalizeEndpoint(cfg.S3Endpoint)

	awsCfg := aws.Config{
		Region: cfg.S3Region,
		Credentials: credentials.NewStaticCredentialsProvider(
			cfg.S3AccessKeyID,
			cfg.S3SecretAccessKey,
			"",
		),
	}

	client := awss3.NewFromConfig(awsCfg, func(o *awss3.Options) {
		o.BaseEndpoint = aws.String(endpoint)
		o.UsePathStyle = true
	})

	return &Storage{
		client:        client,
		bucket:        cfg.S3BucketName,
		endpoint:      endpoint,
		publicBaseURL: strings.TrimRight(strings.TrimSpace(cfg.PublicBaseURL), "/"),
		log:           log.With("component", "storage"),
	}
}

func (s *Storage) Upload(ctx context.Context, key string, body io.Reader, contentType string, size int64) (*UploadResult, error) {
	input := &awss3.PutObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(key),
		Body:   body,
	}
	if contentType != "" {
		input.ContentType = aws.String(contentType)
	}
	if size > 0 {
		input.ContentLength = aws.Int64(size)
	}

	if _, err := s.client.PutObject(ctx, input); err != nil {
		s.log.Error("[STORAGE] upload failed", "key", key, "err", err)
		return nil, fmt.Errorf("upload object: %w", err)
	}

	s.log.Info("[STORAGE] uploaded", "key", key, "size", size)

	return &UploadResult{
		Key:         key,
		URL:         s.ObjectURL(key),
		ContentType: contentType,
		Size:        size,
	}, nil
}

func (s *Storage) Download(ctx context.Context, key string) (*Object, error) {
	resp, err := s.client.GetObject(ctx, &awss3.GetObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(key),
	})
	if err != nil {
		s.log.Error("[STORAGE] download failed", "key", key, "err", err)
		return nil, fmt.Errorf("download object: %w", err)
	}

	obj := &Object{
		Body: resp.Body,
	}
	if resp.ContentType != nil {
		obj.ContentType = *resp.ContentType
	}
	if resp.ContentLength != nil {
		obj.Size = *resp.ContentLength
	}

	return obj, nil
}

func (s *Storage) Delete(ctx context.Context, key string) error {
	if _, err := s.client.DeleteObject(ctx, &awss3.DeleteObjectInput{
		Bucket: aws.String(s.bucket),
		Key:    aws.String(key),
	}); err != nil {
		s.log.Error("[STORAGE] delete failed", "key", key, "err", err)
		return fmt.Errorf("delete object: %w", err)
	}

	s.log.Info("[STORAGE] deleted", "key", key)
	return nil
}

func (s *Storage) ObjectURL(key string) string {
	objectPath := url.URL{Path: strings.TrimLeft(key, "/")}
	return s.publicBaseURL + "/files/" + objectPath.EscapedPath()
}

func SanitizeKey(filename string) string {
	name := path.Base(strings.ReplaceAll(filename, "\\", "/"))
	name = strings.TrimSpace(name)
	if name == "" || name == "." || name == ".." {
		return "file"
	}
	return name
}

func normalizeEndpoint(endpoint string) string {
	endpoint = strings.TrimSpace(endpoint)
	if endpoint == "" {
		return endpoint
	}
	if !strings.HasPrefix(endpoint, "http://") && !strings.HasPrefix(endpoint, "https://") {
		return "https://" + endpoint
	}
	return endpoint
}
