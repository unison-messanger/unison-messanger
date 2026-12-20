package repository

import (
	"context"
	"errors"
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

const messageColumns = "id, room_id, sender_id, client_id, content, kind, created_at, edited_at, deleted_at, expires_at, encrypted_content"

func scanMessage(row pgx.Row, message *models.Message) error {
	return row.Scan(
		&message.ID, &message.RoomID, &message.SenderID, &message.ClientID,
		&message.Content, &message.Kind, &message.CreatedAt, &message.EditedAt, &message.DeletedAt,
		&message.ExpiresAt, &message.EncryptedContent,
	)
}

func (r *MessageRepository) Save(
	ctx context.Context,
	roomID, senderID string,
	input models.SendMessageInput,
	recipients models.EncryptionRecipients,
) (models.Message, error) {
	var message models.Message
	err := r.db.Transaction(ctx, func(tx pgx.Tx) error {
		if _, _, err := lockRoomForMember(ctx, tx, roomID, senderID); err != nil {
			return err
		}
		if input.ClientID != nil {
			err := scanMessage(tx.QueryRow(ctx, `
				SELECT `+messageColumns+` FROM chat_messages
				WHERE room_id = $1 AND sender_id = $2 AND client_id = $3
			`, roomID, senderID, *input.ClientID), &message)
			if err == nil {
				var visible bool
				if err := tx.QueryRow(ctx, `
					SELECT deleted_at IS NULL
						AND (expires_at IS NULL OR expires_at > statement_timestamp())
						AND NOT EXISTS (SELECT 1 FROM chat_message_hides WHERE message_id = $1 AND user_id = $2)
					FROM chat_messages WHERE id = $1
				`, message.ID, senderID).Scan(&visible); err != nil {
					return err
				}
				if !visible || message.EncryptedContent == nil {
					return pgx.ErrNoRows
				}
				attachments, err := loadAttachmentsTx(ctx, tx, []string{message.ID})
				message.Attachments = attachments[message.ID]
				return err
			}
			if !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
		}

		if err := verifyEncryptionRecipients(ctx, tx, roomID, senderID, recipients); err != nil {
			return err
		}
		err := scanMessage(tx.QueryRow(ctx, `
			INSERT INTO chat_messages (id, room_id, sender_id, client_id, content, kind, encrypted_content, sender_key_id, created_at, expires_at)
			SELECT $1, id, $3, $4, '', $5, $6, $7, statement_timestamp(),
				statement_timestamp() + NULLIF(message_ttl_seconds, 0) * INTERVAL '1 second'
			FROM chat_rooms WHERE id = $2
			RETURNING `+messageColumns,
			uuid.NewString(), roomID, senderID, input.ClientID, input.Kind, input.EncryptedContent, recipients.SenderKeyID), &message)
		if err != nil {
			return err
		}

		message.Attachments = make([]models.MessageAttachment, 0, len(input.Attachments))
		for index, item := range input.Attachments {
			var claimedKey string
			err := tx.QueryRow(ctx, `
				DELETE FROM chat_room_uploads WHERE media_key = $1 AND room_id = $2 AND owner_id = $3 AND size_bytes = $4
				RETURNING media_key
			`, item.MediaKey, roomID, senderID, item.SizeBytes).Scan(&claimedKey)
			if err != nil {
				return err
			}
			attachment := models.MessageAttachment{
				ID:        uuid.NewString(),
				Kind:      item.Kind,
				MediaKey:  item.MediaKey,
				MimeType:  item.MimeType,
				SizeBytes: item.SizeBytes,
				FileName:  item.FileName,
				SortOrder: int16(index),
			}
			if _, err := tx.Exec(ctx, `
				INSERT INTO chat_message_attachments (id, message_id, kind, media_key, mime_type, size_bytes, file_name, sort_order)
				VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
			`, attachment.ID, message.ID, attachment.Kind, attachment.MediaKey, attachment.MimeType,
				attachment.SizeBytes, attachment.FileName, attachment.SortOrder); err != nil {
				return err
			}
			message.Attachments = append(message.Attachments, attachment)
		}
		_, err = tx.Exec(ctx, "UPDATE chat_rooms SET updated_at = GREATEST(updated_at, $2) WHERE id = $1", roomID, message.CreatedAt)
		return err
	})

	if err != nil {
		return models.Message{}, fmt.Errorf("save message: %w", err)
	}
	return message, nil
}

func (r *MessageRepository) Edit(
	ctx context.Context,
	roomID, senderID, messageID, encryptedContent string,
	recipients models.EncryptionRecipients,
) (models.Message, error) {
	var message models.Message
	err := r.db.Transaction(ctx, func(tx pgx.Tx) error {
		if _, _, err := lockRoomForMember(ctx, tx, roomID, senderID); err != nil {
			return err
		}
		var currentSender, kind string
		err := tx.QueryRow(ctx, `
			SELECT sender_id, kind FROM chat_messages message
			WHERE room_id = $1 AND id = $2 AND deleted_at IS NULL
			  AND (expires_at IS NULL OR expires_at > statement_timestamp())
			  AND NOT EXISTS (
				SELECT 1 FROM chat_message_hides h WHERE h.message_id = message.id AND h.user_id = $3
			  )
			FOR UPDATE
		`, roomID, messageID, senderID).Scan(&currentSender, &kind)
		if err != nil {
			return err
		}
		if currentSender != senderID || kind != models.MessageKindText {
			return ErrAccessDenied
		}
		if err := verifyEncryptionRecipients(ctx, tx, roomID, senderID, recipients); err != nil {
			return err
		}
		// Waiting for the room or device locks can outlast the message TTL.
		// Check the deadline again at write time, independently of transaction start.
		return scanMessage(tx.QueryRow(ctx, `
			UPDATE chat_messages SET content = '', encrypted_content = $3, sender_key_id = $4, edited_at = statement_timestamp()
			WHERE room_id = $1 AND id = $2
			  AND (expires_at IS NULL OR expires_at > statement_timestamp())
			RETURNING `+messageColumns,
			roomID, messageID, encryptedContent, recipients.SenderKeyID), &message)
	})
	return message, err
}

func (r *MessageRepository) List(
	ctx context.Context,
	roomID, userID string,
	limit int,
	beforeTime *time.Time,
	beforeID *string,
) ([]models.Message, error) {
	rows, err := r.db.Pool.Query(ctx, `
        SELECT `+messageColumns+`
        FROM chat_messages message
        WHERE room_id = $1 AND ($3::timestamptz IS NULL OR (created_at, id) < ($3, $4::uuid))
          AND deleted_at IS NULL
          AND (expires_at IS NULL OR expires_at > NOW())
          AND EXISTS (
              SELECT 1 FROM chat_room_members WHERE room_id = $1 AND user_id = $5
          )
          AND NOT EXISTS (
              SELECT 1 FROM chat_message_hides h
              WHERE h.message_id = message.id AND h.user_id = $5
          )
        ORDER BY created_at DESC, id DESC LIMIT $2
    `, roomID, limit, beforeTime, beforeID, userID)
	if err != nil {
		return nil, fmt.Errorf("list messages: %w", err)
	}
	return r.collectMessages(ctx, rows, roomID, userID, limit)
}

func (r *MessageRepository) collectMessages(ctx context.Context, rows pgx.Rows, roomID, userID string, limit int) ([]models.Message, error) {
	defer rows.Close()
	result := make([]models.Message, 0, limit)
	ids := make([]string, 0, limit)
	for rows.Next() {
		var message models.Message
		if err := scanMessage(rows, &message); err != nil {
			return nil, fmt.Errorf("scan message: %w", err)
		}
		result = append(result, message)
		ids = append(ids, message.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(ids) == 0 {
		return result, nil
	}

	byMessageAttachments, err := r.loadAttachments(ctx, ids)
	if err != nil {
		return nil, err
	}
	for index := range result {
		result[index].Attachments = byMessageAttachments[result[index].ID]
	}

	byMessageReactions, err := r.loadReactions(ctx, ids)
	if err != nil {
		return nil, err
	}
	for index := range result {
		result[index].Reactions = byMessageReactions[result[index].ID]
	}

	byReplyTo, err := r.loadReplyTo(ctx, roomID, userID, ids)
	if err != nil {
		return nil, err
	}
	for index := range result {
		if replyTo, ok := byReplyTo[result[index].ID]; ok {
			result[index].ReplyTo = &replyTo
		}
	}
	return result, nil
}

func (r *MessageRepository) Hide(ctx context.Context, roomID, userID, messageID string) error {
	var id string
	return r.db.Pool.QueryRow(ctx, `
        WITH target AS (
            SELECT id, deleted_at FROM chat_messages
            WHERE id = $1 AND room_id = $2
              AND (expires_at IS NULL OR expires_at > NOW())
              AND EXISTS (SELECT 1 FROM chat_room_members WHERE room_id = $2 AND user_id = $3)
        ), hidden AS (
            INSERT INTO chat_message_hides (message_id, user_id)
            SELECT id, $3 FROM target WHERE deleted_at IS NULL
            ON CONFLICT (message_id, user_id) DO NOTHING
        )
        SELECT id FROM target
    `, messageID, roomID, userID).Scan(&id)
}

func (r *MessageRepository) DeleteForEveryone(ctx context.Context, roomID, userID, messageID string) error {
	return r.db.Transaction(ctx, func(tx pgx.Tx) error {
		roomType, _, err := lockRoomForMember(ctx, tx, roomID, userID)
		if err != nil {
			return err
		}
		var senderID, creatorID string
		if err := tx.QueryRow(ctx, `
			SELECT m.sender_id, r.created_by
			FROM chat_messages m JOIN chat_rooms r ON r.id = m.room_id
			WHERE m.id = $1 AND m.room_id = $2 FOR UPDATE OF m
		`, messageID, roomID).Scan(&senderID, &creatorID); err != nil {
			return err
		}
		// Use the original group creator, not an assigned moderation role.
		isGroupCreator := roomType == models.RoomTypeGroup && creatorID == userID
		if senderID != userID && roomType != models.RoomTypeDirect && !isGroupCreator {
			return ErrAccessDenied
		}
		return redactMessages(ctx, tx, []string{messageID})
	})
}

func (r *MessageRepository) VisibleParticipants(ctx context.Context, roomID, messageID string) ([]string, error) {
	rows, err := r.db.Pool.Query(ctx, `
        SELECT member.user_id
        FROM chat_messages message
        JOIN chat_room_members member ON member.room_id = message.room_id
        WHERE message.room_id = $1 AND message.id = $2 AND message.deleted_at IS NULL
          AND (message.expires_at IS NULL OR message.expires_at > NOW())
          AND NOT EXISTS (
              SELECT 1 FROM chat_message_hides h
              WHERE h.message_id = message.id AND h.user_id = member.user_id
          )
    `, roomID, messageID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// Keep the target and membership stable until the write finishes. A deletion
// already holding the message lock must commit before we check visibility.
// Check the deadline after acquiring the lock, not at transaction start.
const visibleReactionTarget = `
	WITH target AS (
		SELECT m.id, m.expires_at FROM chat_messages m
		JOIN chat_room_members member ON member.room_id = m.room_id AND member.user_id = $2
		WHERE m.id = $1 AND m.room_id = $4 AND m.deleted_at IS NULL
		  AND NOT EXISTS (
			SELECT 1 FROM chat_message_hides h WHERE h.message_id = m.id AND h.user_id = $2
		  )
		FOR SHARE OF m, member
	), visible AS (
		SELECT id FROM target WHERE expires_at IS NULL OR expires_at > clock_timestamp()
	)`

func (r *MessageRepository) AddReaction(
	ctx context.Context,
	roomID, userID, messageID, reactionStr string,
) (models.MessageReaction, error) {
	var reaction models.MessageReaction

	err := r.db.Pool.QueryRow(ctx, visibleReactionTarget+`
		INSERT INTO chat_message_reactions (message_id, user_id, reaction)
		SELECT id, $2, $3 FROM visible
		ON CONFLICT (message_id, user_id) DO UPDATE
		SET reaction = EXCLUDED.reaction, created_at = clock_timestamp()
		RETURNING message_id, user_id, reaction, created_at`,
		messageID, userID, reactionStr, roomID,
	).Scan(&reaction.MessageID, &reaction.UserID, &reaction.Reaction, &reaction.CreatedAt)
	return reaction, err
}

func (r *MessageRepository) RemoveReaction(
	ctx context.Context,
	roomID, userID, messageID, reactionStr string,
) (bool, error) {
	var changed bool
	err := r.db.Pool.QueryRow(ctx, visibleReactionTarget+`, removed AS (
			DELETE FROM chat_message_reactions
			WHERE message_id IN (SELECT id FROM visible) AND user_id = $2 AND reaction = $3
			RETURNING message_id
		)
		SELECT EXISTS (SELECT 1 FROM removed) FROM visible
	`, messageID, userID, reactionStr, roomID).Scan(&changed)
	return changed, err
}

func (r *MessageRepository) AddReply(
	ctx context.Context,
	roomID, userID, messageID, replyID string,
) (models.MessageReply, error) {
	var reply models.MessageReply
	err := r.db.Pool.QueryRow(ctx, `
		WITH targets AS (
			SELECT m.id, m.expires_at FROM chat_messages m
			JOIN chat_room_members member ON member.room_id = m.room_id AND member.user_id = $4
			WHERE m.id IN ($1, $2) AND m.room_id = $3 AND m.deleted_at IS NULL
			  AND (m.id = $1 OR m.sender_id = $4)
			  AND NOT EXISTS (
				SELECT 1 FROM chat_message_hides h
				WHERE h.message_id = m.id AND h.user_id = $4
			  )
			ORDER BY m.id FOR SHARE OF m, member
		)
		INSERT INTO chat_message_replies (message_id, reply_id)
		SELECT $1::uuid, $2::uuid FROM targets
		HAVING COUNT(*) = 2 AND COALESCE(MIN(expires_at), 'infinity') > clock_timestamp()
		RETURNING message_id, reply_id, created_at
	`, messageID, replyID, roomID, userID).Scan(&reply.MessageID, &reply.ReplyID, &reply.CreatedAt)
	return reply, err
}

func (r *MessageRepository) GetAttachment(
	ctx context.Context,
	roomID, userID, attachmentID string,
) (models.MessageAttachment, error) {
	var attachment models.MessageAttachment
	err := r.db.Pool.QueryRow(ctx, `
        SELECT a.id, a.kind, a.media_key, a.mime_type, a.size_bytes,
               a.file_name, a.duration_ms, a.width, a.height, a.sort_order
        FROM chat_message_attachments a
        JOIN chat_messages m ON m.id = a.message_id
        WHERE a.id = $1 AND m.room_id = $2 AND m.deleted_at IS NULL
          AND (m.expires_at IS NULL OR m.expires_at > NOW())
          AND EXISTS (SELECT 1 FROM chat_room_members WHERE room_id = $2 AND user_id = $3)
          AND NOT EXISTS (
              SELECT 1 FROM chat_message_hides h
              WHERE h.message_id = m.id AND h.user_id = $3
          )
    `, attachmentID, roomID, userID).Scan(
		&attachment.ID, &attachment.Kind, &attachment.MediaKey, &attachment.MimeType,
		&attachment.SizeBytes, &attachment.FileName, &attachment.DurationMs,
		&attachment.Width, &attachment.Height, &attachment.SortOrder,
	)
	if err != nil {
		return models.MessageAttachment{}, err
	}
	return attachment, nil
}

func (r *MessageRepository) MarkRead(ctx context.Context, roomID, userID, messageID string) (time.Time, error) {
	var readAt time.Time
	err := r.db.Pool.QueryRow(ctx, `
        UPDATE chat_room_members member SET last_read_at = GREATEST(member.last_read_at, message.created_at)
        FROM chat_messages message
        WHERE member.room_id=$1 AND member.user_id=$2 AND message.id=$3 AND message.room_id=member.room_id
          AND message.deleted_at IS NULL
          AND (message.expires_at IS NULL OR message.expires_at > NOW())
          AND NOT EXISTS (
              SELECT 1 FROM chat_message_hides h
              WHERE h.message_id = message.id AND h.user_id = $2
          )
        RETURNING member.last_read_at
    `, roomID, userID, messageID).Scan(&readAt)
	if err != nil {
		return time.Time{}, err
	}
	return readAt, nil
}

func (r *MessageRepository) loadAttachments(
	ctx context.Context,
	messageIDs []string,
) (map[string][]models.MessageAttachment, error) {
	rows, err := r.db.Pool.Query(ctx, `
        SELECT message_id, id, kind, media_key, mime_type, size_bytes,
               file_name, duration_ms, width, height, sort_order
        FROM chat_message_attachments
        WHERE message_id = ANY($1::uuid[])
        ORDER BY sort_order ASC, id ASC
    `, messageIDs)
	if err != nil {
		return nil, fmt.Errorf("list attachments: %w", err)
	}
	defer rows.Close()

	result := make(map[string][]models.MessageAttachment, len(messageIDs))
	for rows.Next() {
		var messageID string
		var attachment models.MessageAttachment
		if err := rows.Scan(
			&messageID, &attachment.ID, &attachment.Kind, &attachment.MediaKey,
			&attachment.MimeType, &attachment.SizeBytes, &attachment.FileName,
			&attachment.DurationMs, &attachment.Width, &attachment.Height,
			&attachment.SortOrder,
		); err != nil {
			return nil, fmt.Errorf("scan attachment: %w", err)
		}
		result[messageID] = append(result[messageID], attachment)
	}
	return result, rows.Err()
}

func loadAttachmentsTx(
	ctx context.Context,
	tx pgx.Tx,
	messageIDs []string,
) (map[string][]models.MessageAttachment, error) {
	rows, err := tx.Query(ctx, `
        SELECT message_id, id, kind, media_key, mime_type, size_bytes,
               file_name, duration_ms, width, height, sort_order
        FROM chat_message_attachments
        WHERE message_id = ANY($1::uuid[])
        ORDER BY sort_order ASC, id ASC
    `, messageIDs)
	if err != nil {
		return nil, fmt.Errorf("list attachments: %w", err)
	}
	defer rows.Close()

	result := make(map[string][]models.MessageAttachment, len(messageIDs))
	for rows.Next() {
		var messageID string
		var attachment models.MessageAttachment
		if err := rows.Scan(
			&messageID, &attachment.ID, &attachment.Kind, &attachment.MediaKey,
			&attachment.MimeType, &attachment.SizeBytes, &attachment.FileName,
			&attachment.DurationMs, &attachment.Width, &attachment.Height,
			&attachment.SortOrder,
		); err != nil {
			return nil, fmt.Errorf("scan attachment: %w", err)
		}
		result[messageID] = append(result[messageID], attachment)
	}
	return result, rows.Err()
}

func (r *MessageRepository) loadReplyTo(
	ctx context.Context,
	roomID, userID string,
	messageIDs []string,
) (map[string]models.MessageReplyTo, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT r.reply_id, r.message_id, m.sender_id, m.content, m.encrypted_content, m.expires_at
		FROM chat_message_replies r
		JOIN chat_messages m ON m.id = r.message_id
		WHERE r.reply_id = ANY($1::uuid[]) AND m.room_id = $2 AND m.deleted_at IS NULL
		  AND (m.expires_at IS NULL OR m.expires_at > NOW())
		  AND NOT EXISTS (
			SELECT 1 FROM chat_message_hides h
			WHERE h.message_id = m.id AND h.user_id = $3
		  )
	`, messageIDs, roomID, userID)
	if err != nil {
		return nil, fmt.Errorf("list reply_to: %w", err)
	}
	defer rows.Close()

	result := make(map[string]models.MessageReplyTo, len(messageIDs))
	for rows.Next() {
		var replyID string
		var replyTo models.MessageReplyTo
		if err := rows.Scan(
			&replyID, &replyTo.MessageID, &replyTo.SenderID, &replyTo.Content, &replyTo.EncryptedContent, &replyTo.ExpiresAt,
		); err != nil {
			return nil, fmt.Errorf("scan reply_to: %w", err)
		}
		result[replyID] = replyTo
	}
	return result, rows.Err()
}

func (r *MessageRepository) loadReactions(
	ctx context.Context,
	messageIDs []string,
) (map[string][]models.MessageReaction, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT message_id, user_id, reaction, created_at
		FROM chat_message_reactions
		WHERE message_id = ANY($1::uuid[])
		ORDER BY created_at ASC
	`, messageIDs)
	if err != nil {
		return nil, fmt.Errorf("list reactions: %w", err)
	}
	defer rows.Close()

	result := make(map[string][]models.MessageReaction, len(messageIDs))
	for rows.Next() {
		var messageID string
		var reaction models.MessageReaction
		if err := rows.Scan(&messageID, &reaction.UserID, &reaction.Reaction, &reaction.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan reaction: %w", err)
		}
		reaction.MessageID = messageID
		result[messageID] = append(result[messageID], reaction)
	}
	return result, rows.Err()
}
