package repository

import (
	"github.com/crucified999/chat-service/internal/domain/ws"
	"github.com/crucified999/chat-service/internal/pkg/database"
)

type MessageRepository struct {
	*database.BaseRepository
}

func NewMessageRepository(db *database.Database) *MessageRepository {
	return &MessageRepository{
		BaseRepository: database.NewBaseRepository(db.Pool),
	}
}

func (mr *MessageRepository) SaveMessage(msg ws.WsEvent) error {
	return nil
}

func (mr *MessageRepository) MarkMessageAsRead(msgId string) error {
	return nil
}
