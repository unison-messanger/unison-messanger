package users_service

import (
	"context"
	"strings"

	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	users_repository "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/users"
)

const maxSearchResults = 20

type UsersService struct {
	repository users_repository.UsersRepository
}

func NewUsersService(repo users_repository.UsersRepository) *UsersService {
	return &UsersService{repository: repo}
}

func (s *UsersService) GetUser(ctx context.Context, userID string) (domain.User, error) {
	return s.repository.GetUser(ctx, userID)
}

func (s *UsersService) CreateUser(ctx context.Context, user domain.User) (domain.User, error) {
	return s.repository.CreateUser(ctx, user)
}

func (s *UsersService) UpdateUser(ctx context.Context, userID string, update domain.UserUpdate) (domain.User, error) {
	return s.repository.UpdateUser(ctx, userID, update)
}

func (s *UsersService) SearchUsers(ctx context.Context, query, excludeUserID string, limit int) ([]domain.User, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, nil
	}
	if limit <= 0 || limit > maxSearchResults {
		limit = maxSearchResults
	}
	return s.repository.SearchUsers(ctx, query, excludeUserID, limit)
}

func (s *UsersService) DeleteUser(ctx context.Context, userID string) error {
	return s.repository.DeleteUser(ctx, userID)
}
