package repository

import (
	"context"

	"github.com/jackc/pgx/v5"
)

func (r *MessageRepository) RegisterUpload(ctx context.Context, roomID, userID, mediaKey string, size int64) error {
	return r.db.Transaction(ctx, func(tx pgx.Tx) error {
		if _, _, err := lockRoomForMember(ctx, tx, roomID, userID); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			INSERT INTO chat_room_uploads (media_key, room_id, owner_id, size_bytes)
			VALUES ($1, $2, $3, $4)
		`, mediaKey, roomID, userID, size)
		return err
	})
}

func (r *MessageRepository) ExpireMessages(ctx context.Context) error {
	return r.db.Transaction(ctx, func(tx pgx.Tx) error {
		rows, err := tx.Query(ctx, `
			SELECT id::text FROM chat_messages
			WHERE expires_at <= NOW() AND deleted_at IS NULL
			ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
		`)
		if err != nil {
			return err
		}
		ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			return err
		}
		if len(ids) > 0 {
			if err := redactMessages(ctx, tx, ids); err != nil {
				return err
			}
		}
		// Failed or abandoned sends leave an unclaimed upload. Queue it after one day.
		_, err = tx.Exec(ctx, `
			WITH expired AS (
				SELECT media_key FROM chat_room_uploads
				WHERE uploaded_at < NOW() - INTERVAL '1 day'
				ORDER BY uploaded_at LIMIT 100 FOR UPDATE SKIP LOCKED
			), removed AS (
				DELETE FROM chat_room_uploads
				WHERE media_key IN (SELECT media_key FROM expired)
				RETURNING media_key, owner_id
			)
			INSERT INTO chat_expired_media (media_key, owner_id)
			SELECT media_key, owner_id FROM removed ON CONFLICT (media_key) DO NOTHING
		`)
		return err
	})
}

// Keep message tombstones for deduplication, while scrubbing content and queueing
// unreferenced media for deletion in the same transaction.
func redactMessages(ctx context.Context, tx pgx.Tx, ids []string) error {
	if _, err := tx.Exec(ctx, `
		UPDATE chat_messages SET deleted_at = COALESCE(deleted_at, NOW()), content = '', encrypted_content = NULL, sender_key_id = NULL
		WHERE id = ANY($1::uuid[])
	`, ids); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		WITH removed AS (
			DELETE FROM chat_message_attachments WHERE message_id = ANY($1::uuid[])
			RETURNING media_key, message_id
		)
		INSERT INTO chat_expired_media (media_key, owner_id)
		SELECT removed.media_key, message.sender_id
		FROM removed JOIN chat_messages message ON message.id = removed.message_id
		WHERE NOT EXISTS (
			SELECT 1 FROM chat_message_attachments other
			JOIN chat_messages other_message ON other_message.id = other.message_id
			WHERE other.media_key = removed.media_key AND other_message.deleted_at IS NULL
		)
		ON CONFLICT (media_key) DO NOTHING
	`, ids); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `DELETE FROM chat_message_reactions WHERE message_id = ANY($1::uuid[])`, ids)
	return err
}

func (r *MessageRepository) ClaimExpiredMedia(ctx context.Context) (string, string, error) {
	var key, ownerID string
	err := r.db.Pool.QueryRow(ctx, `
		WITH available AS (
			SELECT media_key FROM chat_expired_media
			WHERE next_attempt_at <= NOW()
			ORDER BY next_attempt_at LIMIT 1 FOR UPDATE SKIP LOCKED
		)
		UPDATE chat_expired_media job SET next_attempt_at = NOW() + INTERVAL '5 minutes'
		FROM available
		WHERE job.media_key = available.media_key
		RETURNING job.media_key, job.owner_id
	`).Scan(&key, &ownerID)
	return key, ownerID, err
}

func (r *MessageRepository) FinishExpiredMedia(ctx context.Context, key string) error {
	_, err := r.db.Pool.Exec(ctx, `DELETE FROM chat_expired_media WHERE media_key = $1`, key)
	return err
}
