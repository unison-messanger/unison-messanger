package grpcserver

import (
	"context"
	"errors"
	"strings"

	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/media"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type UserService interface {
	GetUser(ctx context.Context, userID string) (domain.User, error)
	CreateUser(ctx context.Context, user domain.User) (domain.User, error)
	UpdateUser(ctx context.Context, userID string, update domain.UserUpdate) (domain.User, error)
	DeleteUser(ctx context.Context, userID string) error
	SearchUsers(ctx context.Context, query, excludeUserID string, limit int) ([]domain.User, error)
}

type UsersHandler struct {
	usersv1.UnimplementedUsersServiceServer
	users     UserService
	avatars   AvatarService
	settings  SettingsService
	publicURL func(string) string
	log       logger.Logger
}

func NewUsersHandler(users UserService, avatars AvatarService, settings SettingsService, publicURL func(string) string, log logger.Logger) *UsersHandler {
	return &UsersHandler{users: users, avatars: avatars, settings: settings, publicURL: publicURL, log: log}
}

func (h *UsersHandler) GetUser(ctx context.Context, req *usersv1.GetUserRequest) (*usersv1.UserProfile, error) {
	if strings.TrimSpace(req.GetUserId()) == "" {
		return nil, status.Error(codes.InvalidArgument, "user_id is required")
	}
	user, err := h.users.GetUser(ctx, req.GetUserId())
	if err != nil {
		return nil, h.rpcError("GetUser", err)
	}
	return h.toProfile(user), nil
}

func (h *UsersHandler) CreateProfile(ctx context.Context, req *usersv1.CreateProfileRequest) (*usersv1.UserProfile, error) {
	if strings.TrimSpace(req.GetUserId()) == "" {
		return nil, status.Error(codes.InvalidArgument, "user_id is required")
	}
	if req.GetUsername() == "" || req.GetDisplayName() == "" {
		return nil, status.Error(codes.InvalidArgument, "username and displayName are required")
	}
	user, err := h.users.CreateUser(ctx, domain.User{
		ID:          req.GetUserId(),
		UserName:    req.GetUsername(),
		DisplayName: req.GetDisplayName(),
		Bio:         req.GetBio(),
	})
	if err != nil {
		return nil, h.rpcError("CreateProfile", err)
	}
	return h.toProfile(user), nil
}

func (h *UsersHandler) UpdateProfile(ctx context.Context, req *usersv1.UpdateProfileRequest) (*usersv1.UserProfile, error) {
	if strings.TrimSpace(req.GetUserId()) == "" {
		return nil, status.Error(codes.InvalidArgument, "user_id is required")
	}
	user, err := h.users.UpdateUser(ctx, req.GetUserId(), domain.UserUpdate{
		UserName:    req.Username,
		DisplayName: req.DisplayName,
		Bio:         req.Bio,
	})
	if err != nil {
		return nil, h.rpcError("UpdateProfile", err)
	}
	return h.toProfile(user), nil
}

func (h *UsersHandler) DeleteProfile(ctx context.Context, req *usersv1.DeleteProfileRequest) (*usersv1.DeleteProfileResponse, error) {
	if strings.TrimSpace(req.GetUserId()) == "" {
		return nil, status.Error(codes.InvalidArgument, "user_id is required")
	}
	if err := h.users.DeleteUser(ctx, req.GetUserId()); err != nil {
		return nil, h.rpcError("DeleteProfile", err)
	}
	return &usersv1.DeleteProfileResponse{Ok: true}, nil
}

func (h *UsersHandler) SearchUsers(ctx context.Context, req *usersv1.SearchUsersRequest) (*usersv1.SearchUsersResponse, error) {
	users, err := h.users.SearchUsers(ctx, req.GetQuery(), req.GetUserId(), int(req.GetLimit()))
	if err != nil {
		return nil, h.rpcError("SearchUsers", err)
	}
	items := make([]*usersv1.UserProfile, 0, len(users))
	for _, user := range users {
		items = append(items, h.toProfile(user))
	}
	return &usersv1.SearchUsersResponse{Items: items}, nil
}

func (h *UsersHandler) toProfile(user domain.User) *usersv1.UserProfile {
	const timestampFormat = "2006-01-02T15:04:05.000Z07:00"
	avatars := make([]*usersv1.Avatar, 0, len(user.Avatars))
	for _, avatar := range user.Avatars {
		url := avatar.Url
		if avatar.Key != "" && h.publicURL != nil {
			if override := h.publicURL(avatar.Key); override != "" {
				url = override
			}
		}
		avatars = append(avatars, &usersv1.Avatar{
			Id:        avatar.ID,
			Url:       url,
			CreatedAt: avatar.CreatedAt.UTC().Format(timestampFormat),
		})
	}
	return &usersv1.UserProfile{
		Id:          user.ID,
		Username:    user.UserName,
		DisplayName: user.DisplayName,
		Bio:         user.Bio,
		CreatedAt:   user.CreatedAt.UTC().Format(timestampFormat),
		UpdatedAt:   user.UpdatedAt.UTC().Format(timestampFormat),
		Avatars:     avatars,
	}
}

func (h *UsersHandler) rpcError(method string, err error) error {
	switch {
	case errors.Is(err, context.Canceled):
		return status.FromContextError(context.Canceled).Err()
	case errors.Is(err, context.DeadlineExceeded):
		return status.FromContextError(context.DeadlineExceeded).Err()
	case errors.Is(err, domain.ErrInvalidAvatar):
		return status.Error(codes.InvalidArgument, "Invalid avatar file")
	case errors.Is(err, domain.ErrUserNotFound):
		return status.Error(codes.NotFound, "User profile not found")
	case errors.Is(err, domain.ErrUserAlreadyExists):
		return status.Error(codes.AlreadyExists, "User profile already exists")
	case errors.Is(err, domain.ErrUsernameTaken):
		return status.Error(codes.AlreadyExists, "Username is already taken")
	case errors.Is(err, domain.ErrAvatarNotFound):
		return status.Error(codes.NotFound, "Avatar not found")
	case errors.Is(err, domain.ErrAvatarLimitReached):
		return status.Errorf(codes.ResourceExhausted, "Maximum of %d avatars allowed", domain.MaxAvatarsPerUser)
	case errors.Is(err, domain.ErrInvalidSettings):
		return status.Error(codes.InvalidArgument, err.Error())
	case errors.Is(err, media.ErrUnavailable):
		h.log.Error("users RPC failed", "method", method, "error", err)
		return status.Error(codes.Unavailable, "Media service unavailable")
	default:
		h.log.Error("users RPC failed", "method", method, "error", err)
		return status.Error(codes.Internal, "Users service failed")
	}
}
