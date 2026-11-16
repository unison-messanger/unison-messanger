package repository

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/crucified999/chat-service/internal/models"
	"github.com/crucified999/chat-service/internal/pkg/database"
	myredis "github.com/crucified999/chat-service/internal/pkg/redis"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const memberCacheTTL = 5 * time.Minute

type RoomRepository struct {
	db    *database.Database
	redis *myredis.RedisClient
}

func NewRoomRepository(db *database.Database, redis *myredis.RedisClient) *RoomRepository {
	return &RoomRepository{db: db, redis: redis}
}

func (r *RoomRepository) Create(
	ctx context.Context,
	creatorID string,
	input models.CreateRoomInput,
) (models.Room, error) {
	roomID := uuid.NewString()
	memberIDs := append([]string(nil), input.MemberIDs...)
	memberIDs = append(memberIDs, creatorID)
	memberIDs = uniqueStrings(memberIDs)

	var directKey *string
	if input.Type == models.RoomTypeDirect {
		sort.Strings(memberIDs)
		value := strings.Join(memberIDs, ":")
		directKey = &value
	}

	err := r.db.Transaction(ctx, func(tx pgx.Tx) error {
		if directKey != nil {
			if err := tx.QueryRow(ctx, `
				INSERT INTO chat_rooms (id, type, name, direct_key, created_by)
				VALUES ($1, $2, NULL, $3, $4)
				ON CONFLICT (direct_key) WHERE direct_key IS NOT NULL
				DO UPDATE SET direct_key = EXCLUDED.direct_key
				RETURNING id
			`, roomID, input.Type, *directKey, creatorID).Scan(&roomID); err != nil {
				return err
			}
		} else {
			if _, err := tx.Exec(ctx, `
				INSERT INTO chat_rooms (id, type, name, created_by)
				VALUES ($1, $2, $3, $4)
			`, roomID, input.Type, input.Name, creatorID); err != nil {
				return err
			}
		}

		for _, memberID := range memberIDs {
			role := "member"
			if memberID == creatorID {
				role = "owner"
			}
			if _, err := tx.Exec(ctx, `
				INSERT INTO chat_room_members (room_id, user_id, role)
				VALUES ($1, $2, $3)
				ON CONFLICT (room_id, user_id) DO NOTHING
			`, roomID, memberID, role); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return models.Room{}, fmt.Errorf("create room: %w", err)
	}
	_ = r.redis.Del(ctx, memberCacheKey(roomID)).Err()
	return r.Get(ctx, roomID, creatorID)
}

func (r *RoomRepository) Get(
	ctx context.Context,
	roomID string,
	userID string,
) (models.Room, error) {
	rows, err := r.list(ctx, userID, 1, roomID)
	if err != nil {
		return models.Room{}, err
	}
	if len(rows) == 0 {
		return models.Room{}, pgx.ErrNoRows
	}
	return rows[0], nil
}

func (r *RoomRepository) List(
	ctx context.Context,
	userID string,
	limit int,
) ([]models.Room, error) {
	return r.list(ctx, userID, limit, "")
}

func (r *RoomRepository) list(
	ctx context.Context,
	userID string,
	limit int,
	roomID string,
) ([]models.Room, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT
			r.id, r.type, r.name, r.created_by, r.created_at, r.updated_at,
			mine.last_read_at,
			(
				SELECT peer.last_read_at
				FROM chat_room_members peer
				WHERE peer.room_id = r.id
				  AND peer.user_id <> $1
				ORDER BY peer.user_id
				LIMIT 1
			) AS peer_last_read_at,
			ARRAY_AGG(m.user_id::text ORDER BY m.user_id),
			last_msg.id, last_msg.sender_id, last_msg.client_id,
			last_msg.content, last_msg.kind, last_msg.created_at,
			last_msg.edited_at, last_msg.deleted_at,
			(
				SELECT COUNT(*)
				FROM chat_messages unread
				WHERE unread.room_id = r.id
				  AND unread.created_at > mine.last_read_at
				  AND unread.sender_id <> $1
				  AND unread.deleted_at IS NULL
				  AND NOT EXISTS (
					SELECT 1 FROM chat_message_hides h
					WHERE h.message_id = unread.id AND h.user_id = $1
				  )
			) AS unread_count
		FROM chat_rooms r
		JOIN chat_room_members mine ON mine.room_id = r.id AND mine.user_id = $1
		JOIN chat_room_members m ON m.room_id = r.id
		LEFT JOIN LATERAL (
			SELECT id, sender_id, client_id, content, kind,
				created_at, edited_at, deleted_at
			FROM chat_messages message
			WHERE message.room_id = r.id AND message.deleted_at IS NULL
			  AND NOT EXISTS (
				SELECT 1 FROM chat_message_hides h
				WHERE h.message_id = message.id AND h.user_id = $1
			  )
			ORDER BY created_at DESC, id DESC
			LIMIT 1
		) last_msg ON TRUE
		WHERE ($3::uuid IS NULL OR r.id = $3)
		GROUP BY r.id, mine.last_read_at, last_msg.id, last_msg.sender_id,
			last_msg.client_id, last_msg.content, last_msg.kind,
			last_msg.created_at, last_msg.edited_at, last_msg.deleted_at
		ORDER BY COALESCE(last_msg.created_at, r.created_at) DESC
		LIMIT $2
	`, userID, limit, nullableUUID(roomID))
	if err != nil {
		return nil, fmt.Errorf("list rooms: %w", err)
	}
	defer rows.Close()

	result := make([]models.Room, 0, limit)
	for rows.Next() {
		var room models.Room
		var lastID, lastSender, lastClient, lastContent, lastKind *string
		var lastCreated, lastEdited, lastDeleted *time.Time
		if err := rows.Scan(
			&room.ID, &room.Type, &room.Name, &room.CreatedBy,
			&room.CreatedAt, &room.UpdatedAt, &room.LastReadAt, &room.PeerLastReadAt,
			&room.MemberIDs, &lastID, &lastSender, &lastClient,
			&lastContent, &lastKind, &lastCreated, &lastEdited, &lastDeleted,
			&room.UnreadCount,
		); err != nil {
			return nil, fmt.Errorf("scan room: %w", err)
		}
		if lastID != nil {
			room.LastMessage = &models.Message{
				ID:        *lastID,
				RoomID:    room.ID,
				SenderID:  valueOrEmpty(lastSender),
				ClientID:  lastClient,
				Content:   valueOrEmpty(lastContent),
				Kind:      valueOrEmpty(lastKind),
				CreatedAt: valueOrZero(lastCreated),
				EditedAt:  lastEdited,
				DeletedAt: lastDeleted,
			}
		}
		result = append(result, room)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate rooms: %w", err)
	}
	return result, nil
}

func (r *RoomRepository) GetType(ctx context.Context, roomID string) (string, error) {
	var roomType string
	err := r.db.Pool.QueryRow(ctx, "SELECT type FROM chat_rooms WHERE id = $1", roomID).Scan(&roomType)
	return roomType, err
}

func (r *RoomRepository) IsMember(ctx context.Context, roomID, userID string) (bool, error) {
	members, err := r.GetRoomParticipants(ctx, roomID)
	if err != nil {
		return false, err
	}
	for _, memberID := range members {
		if memberID == userID {
			return true, nil
		}
	}
	return false, nil
}

func (r *RoomRepository) ListContactIDs(ctx context.Context, userID string) ([]string, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT DISTINCT m.user_id::text
		FROM chat_room_members mine
		JOIN chat_room_members m ON m.room_id = mine.room_id
		WHERE mine.user_id = $1 AND m.user_id <> $1
	`, userID)
	if err != nil {
		return nil, fmt.Errorf("list contact ids: %w", err)
	}
	defer rows.Close()

	var result []string
	for rows.Next() {
		var contactID string
		if err := rows.Scan(&contactID); err != nil {
			return nil, err
		}
		result = append(result, contactID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}

func (r *RoomRepository) GetRoomParticipants(
	ctx context.Context,
	roomID string,
) ([]string, error) {
	key := memberCacheKey(roomID)
	if cached, err := r.redis.SMembers(ctx, key).Result(); err == nil && len(cached) > 0 {
		return cached, nil
	}

	rows, err := r.db.Pool.Query(ctx,
		"SELECT user_id::text FROM chat_room_members WHERE room_id = $1",
		roomID,
	)
	if err != nil {
		return nil, fmt.Errorf("get room participants: %w", err)
	}
	defer rows.Close()

	var result []string
	for rows.Next() {
		var userID string
		if err := rows.Scan(&userID); err != nil {
			return nil, err
		}
		result = append(result, userID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(result) > 0 {
		values := make([]any, len(result))
		for index := range result {
			values[index] = result[index]
		}
		pipeline := r.redis.Pipeline()
		pipeline.SAdd(ctx, key, values...)
		pipeline.Expire(ctx, key, memberCacheTTL)
		_, _ = pipeline.Exec(ctx)
	}
	return result, nil
}

func uniqueStrings(values []string) []string {
	seen := make(map[string]struct{}, len(values))
	result := make([]string, 0, len(values))
	for _, value := range values {
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
	}
	return result
}

func nullableUUID(value string) any {
	if value == "" {
		return nil
	}
	return value
}

func valueOrEmpty(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

func valueOrZero(value *time.Time) time.Time {
	if value == nil {
		return time.Time{}
	}
	return *value
}

func memberCacheKey(roomID string) string {
	return "chat:room:" + roomID + ":members"
}
