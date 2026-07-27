package repository

import (
	"context"
	"fmt"
	"time"

	"github.com/crucified999/chat-service/internal/models"
	"github.com/crucified999/chat-service/internal/pkg/database"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type MessageRepository struct{ db *database.Database }

func NewMessageRepository(db *database.Database) *MessageRepository {
	return &MessageRepository{db: db}
}

func (r *MessageRepository) Save(
	ctx context.Context,
	roomID, senderID string,
	input models.SendMessageInput,
) (models.Message, error) {
	message := models.Message{
		ID:       uuid.NewString(),
		RoomID:   roomID,
		SenderID: senderID,
		ClientID: input.ClientID,
		Content:  input.Content,
		Kind:     input.Kind,
	}
	err := r.db.Transaction(ctx, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx, `
            INSERT INTO chat_messages (id, room_id, sender_id, client_id, content, kind)
            VALUES ($1,$2,$3,$4,$5,$6)
            ON CONFLICT (room_id, sender_id, client_id) WHERE client_id IS NOT NULL
            DO UPDATE SET client_id = EXCLUDED.client_id
            RETURNING id, room_id, sender_id, client_id, content, kind, created_at, edited_at, deleted_at
        `, message.ID, roomID, senderID, input.ClientID, input.Content, input.Kind).Scan(
			&message.ID, &message.RoomID, &message.SenderID, &message.ClientID,
			&message.Content, &message.Kind, &message.CreatedAt, &message.EditedAt, &message.DeletedAt,
		); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, "UPDATE chat_rooms SET updated_at = $2 WHERE id = $1", roomID, message.CreatedAt)
		return err
	})
	if err != nil {
		return models.Message{}, fmt.Errorf("save message: %w", err)
	}
	return message, nil
}

func (r *MessageRepository) List(
	ctx context.Context,
	roomID string,
	limit int,
	beforeTime *time.Time,
	beforeID *string,
) ([]models.Message, error) {
	rows, err := r.db.Pool.Query(ctx, `
        SELECT id, room_id, sender_id, client_id, content, kind, created_at, edited_at, deleted_at
        FROM chat_messages
        WHERE room_id = $1 AND ($3::timestamptz IS NULL OR (created_at, id) < ($3, $4::uuid))
        ORDER BY created_at DESC, id DESC LIMIT $2
    `, roomID, limit, beforeTime, beforeID)
	if err != nil {
		return nil, fmt.Errorf("list messages: %w", err)
	}
	defer rows.Close()
	result := make([]models.Message, 0, limit)
	for rows.Next() {
		var message models.Message
		if err := rows.Scan(
			&message.ID, &message.RoomID, &message.SenderID, &message.ClientID,
			&message.Content, &message.Kind, &message.CreatedAt, &message.EditedAt, &message.DeletedAt,
		); err != nil {
			return nil, fmt.Errorf("scan message: %w", err)
		}
		result = append(result, message)
	}
	return result, rows.Err()
}

func (r *MessageRepository) MarkRead(ctx context.Context, roomID, userID, messageID string) (time.Time, error) {
	var readAt time.Time
	err := r.db.Pool.QueryRow(ctx, `
        UPDATE chat_room_members member SET last_read_at = GREATEST(member.last_read_at, message.created_at)
        FROM chat_messages message
        WHERE member.room_id=$1 AND member.user_id=$2 AND message.id=$3 AND message.room_id=member.room_id
        RETURNING member.last_read_at
    `, roomID, userID, messageID).Scan(&readAt)
	if err != nil {
		return time.Time{}, err
	}
	return readAt, nil
}
