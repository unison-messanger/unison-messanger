package avatars_service

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"path"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/media"
	avatars_repository "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/avatars"
)

const uploadCleanupTimeout = 5 * time.Second

type UserReader interface {
	GetUser(ctx context.Context, userID string) (domain.User, error)
}

type AvatarStorage interface {
	Upload(ctx context.Context, userID, key, filename, contentType string, content []byte) (media.UploadResult, error)
	Delete(ctx context.Context, userID, key string) error
}

type AvatarsService struct {
	repository avatars_repository.AvatarRepository
	users      UserReader
	media      AvatarStorage
	log        logger.Logger
}

func NewAvatarsService(repo avatars_repository.AvatarRepository, users UserReader, media AvatarStorage, log logger.Logger) *AvatarsService {
	return &AvatarsService{repository: repo, users: users, media: media, log: log}
}

func (s *AvatarsService) UploadAvatar(ctx context.Context, userID, filename, contentType string, content []byte) (domain.User, error) {
	if len(content) > domain.MaxAvatarSize {
		return domain.User{}, fmt.Errorf("%w: file exceeds 32 MiB", domain.ErrInvalidAvatar)
	}
	extension := strings.ToLower(path.Ext(filename))
	if !validImage(extension, contentType, content) || userID == "." || strings.ContainsAny(userID, "/\\") || strings.Contains(userID, "..") {
		return domain.User{}, domain.ErrInvalidAvatar
	}

	user, err := s.users.GetUser(ctx, userID)
	if err != nil {
		return domain.User{}, err
	}
	if len(user.Avatars) >= domain.MaxAvatarsPerUser {
		return domain.User{}, domain.ErrAvatarLimitReached
	}

	id, err := uuid.NewRandom()
	if err != nil {
		return domain.User{}, fmt.Errorf("generate avatar key: %w", err)
	}
	key := "avatars/" + userID + "/" + id.String() + extension
	uploaded, err := s.media.Upload(ctx, userID, key, filename, contentType, content)
	if err != nil {
		if errors.Is(err, media.ErrUploadOutcomeUnknown) {
			cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), uploadCleanupTimeout)
			defer cancel()
			s.removeUpload(cleanup, userID, key)
		}
		return domain.User{}, err
	}
	user, err = s.repository.AddAvatar(ctx, userID, uploaded.Key, uploaded.URL)
	if err == nil {
		return user, nil
	}
	return s.recoverUpload(ctx, userID, uploaded.Key, err)
}

func (s *AvatarsService) DeleteAvatar(ctx context.Context, userID, avatarID string) (domain.User, error) {
	return s.repository.DeleteAvatar(ctx, userID, avatarID)
}

func (s *AvatarsService) recoverUpload(ctx context.Context, userID, key string, addErr error) (domain.User, error) {
	cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), uploadCleanupTimeout)
	defer cancel()

	// A failed commit response may still have a committed avatar row.
	if !errors.Is(addErr, domain.ErrAvatarLimitReached) && !errors.Is(addErr, domain.ErrUserNotFound) {
		user, err := s.repository.GetUserAfterAvatarWrite(cleanup, userID)
		if err != nil && !errors.Is(err, domain.ErrUserNotFound) {
			s.log.Error("could not check uploaded avatar", "key", key, "error", err)
			return domain.User{}, addErr
		}
		for _, avatar := range user.Avatars {
			if avatar.Key == key {
				return user, nil
			}
		}
	}
	s.removeUpload(cleanup, userID, key)
	return domain.User{}, addErr
}

func (s *AvatarsService) removeUpload(ctx context.Context, userID, key string) {
	if err := s.media.Delete(ctx, userID, key); err != nil {
		s.log.Error("could not remove uploaded avatar", "key", key, "error", err)
	}
}

func validImage(extension, contentType string, content []byte) bool {
	if contentType != http.DetectContentType(content) {
		return false
	}
	switch extension {
	case ".jpg", ".jpeg":
		return contentType == "image/jpeg"
	case ".png":
		return contentType == "image/png"
	case ".webp":
		return contentType == "image/webp"
	case ".gif":
		return contentType == "image/gif"
	default:
		return false
	}
}
