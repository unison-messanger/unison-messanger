package api

import (
	"bytes"
	"context"
	"errors"
	"io"
	"path"
	"strings"

	"github.com/crucified999/s3-storage/internal/storage"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/common-go/token"
	mediav1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/media/v1"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

type objectStore interface {
	Upload(ctx context.Context, key string, body io.Reader, contentType string, size int64) (*storage.UploadResult, error)
	Delete(ctx context.Context, key string) error
}

type GRPCHandler struct {
	mediav1.UnimplementedMediaServiceServer
	store  objectStore
	log    logger.Logger
	secret []byte
}

func NewGRPCHandler(store objectStore, log logger.Logger, jwtSecret string) *GRPCHandler {
	return &GRPCHandler{
		store:  store,
		log:    log.With("component", "grpc"),
		secret: []byte(jwtSecret),
	}
}

func (h *GRPCHandler) Upload(ctx context.Context, req *mediav1.UploadRequest) (*mediav1.UploadResponse, error) {
	if err := h.authorize(ctx, req.GetUserId()); err != nil {
		return nil, err
	}
	content := req.GetContent()
	if len(content) > MaxUploadSize {
		return nil, status.Error(codes.ResourceExhausted, "file exceeds 32 MiB")
	}
	key, err := uploadKey(req.GetKey(), req.GetFilename())
	if errors.Is(err, errInvalidKey) || errors.Is(err, errUploadPrefix) {
		return nil, status.Error(codes.InvalidArgument, err.Error())
	}
	if err != nil {
		h.log.Error("failed to generate key", "err", err)
		return nil, status.Error(codes.Internal, "failed to generate file key")
	}
	if err := validateObjectKey(key, req.GetUserId()); err != nil {
		return nil, err
	}
	contentType := req.GetContentType()
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	result, err := h.store.Upload(ctx, key, bytes.NewReader(content), contentType, int64(len(content)))
	if err != nil {
		h.log.Error("upload failed", "key", key, "err", err)
		return nil, status.Error(codes.Internal, "failed to upload file")
	}
	return &mediav1.UploadResponse{
		Key:         result.Key,
		Url:         result.URL,
		ContentType: result.ContentType,
		Size:        result.Size,
	}, nil
}

func (h *GRPCHandler) Delete(ctx context.Context, req *mediav1.DeleteRequest) (*mediav1.DeleteResponse, error) {
	if err := h.authorize(ctx, req.GetUserId()); err != nil {
		return nil, err
	}
	key := strings.Trim(req.GetKey(), "/")
	if err := validateObjectKey(key, req.GetUserId()); err != nil {
		return nil, err
	}
	if err := h.store.Delete(ctx, key); err != nil {
		h.log.Error("delete failed", "key", key, "err", err)
		return nil, status.Error(codes.Internal, "failed to delete file")
	}
	return &mediav1.DeleteResponse{}, nil
}

func (h *GRPCHandler) authorize(ctx context.Context, userID string) error {
	headers := metadata.ValueFromIncomingContext(ctx, "authorization")
	if len(headers) != 1 {
		return status.Error(codes.Unauthenticated, "authorization required")
	}
	claims, ok := verifyToken(token.Bearer(headers[0]), h.secret)
	if !ok {
		return status.Error(codes.Unauthenticated, "invalid media token")
	}
	if userID == "" {
		return status.Error(codes.InvalidArgument, "user_id is required")
	}
	if claims.Scope != mediaServiceScope || claims.UserID != userID {
		return status.Error(codes.PermissionDenied, "media token does not authorize the request")
	}
	return nil
}

func validateObjectKey(key, userID string) error {
	if _, ok := normalizeKey(key); !ok || path.Clean(key) != key {
		return status.Error(codes.InvalidArgument, "invalid key")
	}
	if avatarPath, ok := strings.CutPrefix(key, "avatars/"); ok {
		owner, _, hasFilename := strings.Cut(avatarPath, "/")
		if !hasFilename {
			return status.Error(codes.InvalidArgument, "avatar key requires a filename")
		}
		if owner != userID {
			return status.Error(codes.PermissionDenied, "avatar key does not belong to the requesting user")
		}
	}
	return nil
}
