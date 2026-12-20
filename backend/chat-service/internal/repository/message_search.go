package repository

import (
	"context"
	"errors"
	"time"

	"github.com/crucified999/chat-service/internal/models"
	"github.com/jackc/pgx/v5"
)

const searchVisibility = `room_id = $1 AND deleted_at IS NULL
    AND (expires_at IS NULL OR expires_at > statement_timestamp())
    AND NOT EXISTS (SELECT 1 FROM chat_message_hides h WHERE h.message_id = message.id AND h.user_id = $2)`

func (r *MessageRepository) SearchStats(ctx context.Context, roomID, userID string) (models.MessageSearchStats, error) {
	var result models.MessageSearchStats
	err := r.db.Pool.QueryRow(ctx, `
        SELECT GREATEST(0, COALESCE((SELECT total FROM chat_room_message_counts WHERE room_id = $1), 0)
            - (SELECT COUNT(*) FROM chat_messages WHERE room_id = $1 AND deleted_at IS NULL
                AND expires_at <= statement_timestamp())
            - (SELECT COUNT(*) FROM chat_message_hides h JOIN chat_messages m ON m.id = h.message_id
                WHERE h.user_id = $2 AND m.room_id = $1 AND m.deleted_at IS NULL
                AND (m.expires_at IS NULL OR m.expires_at > statement_timestamp()))),
        (SELECT created_at FROM chat_messages message WHERE `+searchVisibility+` ORDER BY created_at, id LIMIT 1),
        (SELECT created_at FROM chat_messages message WHERE `+searchVisibility+` ORDER BY created_at DESC, id DESC LIMIT 1),
        (SELECT expires_at FROM chat_messages message WHERE `+searchVisibility+`
            AND expires_at IS NOT NULL ORDER BY expires_at LIMIT 1)
    `, roomID, userID).Scan(&result.Total, &result.FirstMessageAt, &result.LastMessageAt, &result.NextExpiryAt)
	return result, err
}

// Context reads only a bounded window around an indexed message/date anchor.
func (r *MessageRepository) Context(ctx context.Context, roomID, userID, messageID string, at *time.Time) (models.MessageContext, error) {
	var result models.MessageContext
	var createdAt time.Time
	var err error
	if messageID != "" {
		err = r.db.Pool.QueryRow(ctx, `SELECT id, created_at FROM chat_messages message
            WHERE `+searchVisibility+` AND id = $3`, roomID, userID, messageID).Scan(&result.AnchorID, &createdAt)
	} else {
		err = r.db.Pool.QueryRow(ctx, `SELECT id, created_at FROM chat_messages message
            WHERE `+searchVisibility+` AND created_at >= $3 ORDER BY created_at, id LIMIT 1`,
			roomID, userID, at).Scan(&result.AnchorID, &createdAt)
		if errors.Is(err, pgx.ErrNoRows) {
			err = r.db.Pool.QueryRow(ctx, `SELECT id, created_at FROM chat_messages message
                WHERE `+searchVisibility+` AND created_at < $3 ORDER BY created_at DESC, id DESC LIMIT 1`,
				roomID, userID, at).Scan(&result.AnchorID, &createdAt)
		}
	}
	if err != nil {
		return result, err
	}
	rows, err := r.db.Pool.Query(ctx, `
        (SELECT `+messageColumns+` FROM chat_messages message WHERE `+searchVisibility+`
            AND (created_at, id) <= ($3, $4::uuid) ORDER BY created_at DESC, id DESC LIMIT 51)
        UNION ALL
        (SELECT `+messageColumns+` FROM chat_messages message WHERE `+searchVisibility+`
            AND (created_at, id) > ($3, $4::uuid) ORDER BY created_at, id LIMIT 49)
        ORDER BY created_at DESC, id DESC
    `, roomID, userID, createdAt, result.AnchorID)
	if err != nil {
		return result, err
	}
	result.Items, err = r.collectMessages(ctx, rows, roomID, userID, 100)
	return result, err
}
