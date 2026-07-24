package repository

import "github.com/crucified999/chat-service/internal/pkg/database"

type RoomRepository struct {
	*database.BaseRepository
}

func NewRoomRepository(db *database.Database) *RoomRepository {
	return &RoomRepository{
		BaseRepository: database.NewBaseRepository(db.Pool),
	}
}

func (rr *RoomRepository) GetRoomParticipants(roomId string) ([]string, error) {
	return nil, nil
}
