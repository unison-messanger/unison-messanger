package repository

import (
	"github.com/jackc/pgx/v5/pgxpool"
	avatars "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/avatars"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/mediadeletions"
	settings "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/settings"
	users "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/users"
)

type Repository struct {
	users.UsersRepository
	avatars.AvatarRepository
	settings.SettingsRepository
	*mediadeletions.Queue
}

func New(pool *pgxpool.Pool) *Repository {
	return &Repository{
		UsersRepository:    users.New(pool),
		AvatarRepository:   avatars.New(pool),
		SettingsRepository: settings.New(pool),
		Queue:              mediadeletions.New(pool),
	}
}
