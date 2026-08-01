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
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (room_id, sender_id, client_id) WHERE client_id IS NOT NULL
            DO UPDATE SET client_id = EXCLUDED.client_id
            RETURNING id, room_id, sender_id, client_id, content, kind, created_at, edited_at, deleted_at
        `, message.ID, roomID, senderID, input.ClientID, input.Content, input.Kind).Scan(
			&message.ID, &message.RoomID, &message.SenderID, &message.ClientID,
			&message.Content, &message.Kind, &message.CreatedAt, &message.EditedAt, &message.DeletedAt,
		); err != nil {
			return err
		}

		attachments := make([]models.MessageAttachment, 0, len(input.Attachments))
		existingAttachments, err := loadAttachmentsTx(ctx, tx, []string{message.ID})
		if err != nil {
			return err
		}
		if len(existingAttachments[message.ID]) > 0 {
			message.Attachments = existingAttachments[message.ID]
		} else {
			for index, item := range input.Attachments {
				attachment := models.MessageAttachment{
					ID:         uuid.NewString(),
					Kind:       item.Kind,
					MediaKey:   item.MediaKey,
					MimeType:   item.MimeType,
					SizeBytes:  item.SizeBytes,
					FileName:   item.FileName,
					DurationMs: item.DurationMs,
					Width:      item.Width,
					Height:     item.Height,
					SortOrder:  int16(index),
				}
				if _, err := tx.Exec(ctx, `
                INSERT INTO chat_message_attachments (
                    id, message_id, kind, media_key, mime_type, size_bytes,
                    file_name, duration_ms, width, height, sort_order
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
            `, attachment.ID, message.ID, attachment.Kind, attachment.MediaKey,
					attachment.MimeType, attachment.SizeBytes, attachment.FileName,
					attachment.DurationMs, attachment.Width, attachment.Height,
					attachment.SortOrder,
				); err != nil {
					return err
				}
				attachments = append(attachments, attachment)
			}
			message.Attachments = attachments
		}

		reactions := make([]models.MessageReaction, 0, len(input.Reactions))
		existingReactions, err := r.loadReactionsTx(ctx, tx, []string{message.ID})
		if err != nil {
			return err
		}
		if len(existingReactions[message.ID]) > 0 {
			message.Reactions = existingReactions[message.ID]
		} else {
			for _, reaction := range input.Reactions {
				reaction := models.MessageReaction{
					UserID:    reaction.UserID,
					Reaction:  reaction.Reaction,
					CreatedAt: time.Now(),
				}
				_, err := tx.Exec(ctx, "INSERT INTO chat_message_reactions (message_id, user_id, reaction) VALUES ($1, $2, $3)", message.ID, reaction.UserID, reaction.Reaction)
				if err != nil {
					return err
				}
				reactions = append(reactions, reaction)
			}
			message.Reactions = reactions
		}

		_, err = tx.Exec(ctx, "UPDATE chat_rooms SET updated_at = $2 WHERE id = $1", roomID, message.CreatedAt)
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
	ids := make([]string, 0, limit)
	for rows.Next() {
		var message models.Message
		if err := rows.Scan(
			&message.ID, &message.RoomID, &message.SenderID, &message.ClientID,
			&message.Content, &message.Kind, &message.CreatedAt, &message.EditedAt, &message.DeletedAt,
		); err != nil {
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

	byReplyTo, err := r.loadReplyTo(ctx, ids)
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

func (r *MessageRepository) AddReaction(
	ctx context.Context,
	roomID, userID, messageID, reactionStr string,
) (models.MessageReaction, error) {
	var reaction models.MessageReaction

	err := r.db.Transaction(ctx, func(tx pgx.Tx) error {
		return tx.QueryRow(ctx,
			`INSERT INTO chat_message_reactions (message_id, user_id, reaction)
			VALUES ($1, $2, $3)
			ON CONFLICT (message_id, user_id) DO UPDATE
			SET reaction = EXCLUDED.reaction,
			    created_at = NOW()
			RETURNING message_id, user_id, reaction, created_at`,
			messageID, userID, reactionStr,
		).Scan(&reaction.MessageID, &reaction.UserID, &reaction.Reaction, &reaction.CreatedAt)
	})

	if err != nil {
		return models.MessageReaction{}, err
	}
	return reaction, nil
}

func (r *MessageRepository) RemoveReaction(
	ctx context.Context,
	roomID, userID, messageID, reactionStr string,
) error {
	err := r.db.Transaction(ctx, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, "DELETE FROM chat_message_reactions WHERE message_id = $1 AND user_id = $2 AND reaction = $3", messageID, userID, reactionStr)
		return err
	})
	return err
}

func (r *MessageRepository) AddReply(
	ctx context.Context,
	roomID, userID, messageID, replyID string,
) (models.MessageReply, error) {
	var reply models.MessageReply
	err := r.db.Transaction(ctx, func(tx pgx.Tx) error {
		return tx.QueryRow(ctx, "INSERT INTO chat_message_replies (message_id, reply_id) VALUES ($1, $2) RETURNING message_id, reply_id, created_at", messageID, replyID).Scan(&reply.MessageID, &reply.ReplyID, &reply.CreatedAt)
	})
	return reply, err
}

func (r *MessageRepository) GetAttachment(
	ctx context.Context,
	roomID, attachmentID string,
) (models.MessageAttachment, error) {
	var attachment models.MessageAttachment
	err := r.db.Pool.QueryRow(ctx, `
        SELECT a.id, a.kind, a.media_key, a.mime_type, a.size_bytes,
               a.file_name, a.duration_ms, a.width, a.height, a.sort_order
        FROM chat_message_attachments a
        JOIN chat_messages m ON m.id = a.message_id
        WHERE a.id = $1 AND m.room_id = $2 AND m.deleted_at IS NULL
    `, attachmentID, roomID).Scan(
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
	messageIDs []string,
) (map[string]models.MessageReplyTo, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT r.reply_id, r.message_id, m.sender_id, m.content
		FROM chat_message_replies r
		JOIN chat_messages m ON m.id = r.message_id
		WHERE r.reply_id = ANY($1::uuid[])
	`, messageIDs)
	if err != nil {
		return nil, fmt.Errorf("list reply_to: %w", err)
	}
	defer rows.Close()

	result := make(map[string]models.MessageReplyTo, len(messageIDs))
	for rows.Next() {
		var replyID string
		var replyTo models.MessageReplyTo
		if err := rows.Scan(
			&replyID, &replyTo.MessageID, &replyTo.SenderID, &replyTo.Content,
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

func (r *MessageRepository) loadReactionsTx(
	ctx context.Context,
	tx pgx.Tx,
	messageIDs []string,
) (map[string][]models.MessageReaction, error) {
	rows, err := tx.Query(ctx, `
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
