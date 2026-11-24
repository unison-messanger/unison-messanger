package grpcserver

import (
	"context"
	"strings"

	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type AvatarService interface {
	UploadAvatar(ctx context.Context, userID, filename, contentType string, content []byte) (domain.User, error)
	DeleteAvatar(ctx context.Context, userID, avatarID string) (domain.User, error)
}

func (h *UsersHandler) UploadAvatar(ctx context.Context, req *usersv1.UploadAvatarRequest) (*usersv1.UserProfile, error) {
	if strings.TrimSpace(req.GetUserId()) == "" {
		return nil, status.Error(codes.InvalidArgument, "user_id is required")
	}
	user, err := h.avatars.UploadAvatar(ctx, req.GetUserId(), req.GetFilename(), req.GetMimeType(), req.GetContent())
	if err != nil {
		return nil, h.rpcError("UploadAvatar", err)
	}
	return h.toProfile(user), nil
}

func (h *UsersHandler) DeleteAvatar(ctx context.Context, req *usersv1.DeleteAvatarRequest) (*usersv1.UserProfile, error) {
	if strings.TrimSpace(req.GetUserId()) == "" || strings.TrimSpace(req.GetAvatarId()) == "" {
		return nil, status.Error(codes.InvalidArgument, "user_id and avatar_id are required")
	}
	user, err := h.avatars.DeleteAvatar(ctx, req.GetUserId(), req.GetAvatarId())
	if err != nil {
		return nil, h.rpcError("DeleteAvatar", err)
	}
	return h.toProfile(user), nil
}
