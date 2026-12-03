package repository

import (
	"context"
	"errors"
	"time"

	"github.com/crucified999/chat-service/internal/models"
	"github.com/jackc/pgx/v5"
)

const maxKeysPerUser = 4

var (
	ErrKeysChanged    = errors.New("room encryption keys changed or a member has no device key")
	ErrDeviceKeyLimit = errors.New("device key limit reached")
	ErrKeyRevoked     = errors.New("device key was revoked")
)

func (r *RoomRepository) RegisterEncryptionKey(ctx context.Context, key models.EncryptionKey) error {
	return r.db.Transaction(ctx, func(tx pgx.Tx) error {
		if err := lockEncryptionUser(ctx, tx, key.UserID); err != nil {
			return err
		}
		var foundOwner, foundPublicKey string
		var revokedAt *time.Time
		err := tx.QueryRow(ctx, `
			SELECT user_id, public_key, revoked_at FROM chat_encryption_keys WHERE key_id = $1
		`, key.KeyID).Scan(&foundOwner, &foundPublicKey, &revokedAt)
		if err == nil {
			if foundOwner != key.UserID || foundPublicKey != key.PublicKey {
				return ErrAccessDenied
			}
			if revokedAt != nil {
				return ErrKeyRevoked
			}
			return nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		var count int
		if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM chat_encryption_keys WHERE user_id = $1 AND revoked_at IS NULL`, key.UserID).Scan(&count); err != nil {
			return err
		}
		if count >= maxKeysPerUser {
			return ErrDeviceKeyLimit
		}
		var keyID string
		err = tx.QueryRow(ctx, `
			INSERT INTO chat_encryption_keys (user_id, key_id, public_key) VALUES ($1, $2, $3)
			ON CONFLICT (key_id) DO NOTHING RETURNING key_id
		`, key.UserID, key.KeyID, key.PublicKey).Scan(&keyID)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrAccessDenied
		}
		return err
	})
}

func lockEncryptionUser(ctx context.Context, tx pgx.Tx, userID string) error {
	_, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, userID)
	return err
}

func (r *RoomRepository) ListOwnEncryptionKeys(ctx context.Context, userID string) ([]models.EncryptionKey, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT user_id, key_id, public_key, created_at FROM chat_encryption_keys
		WHERE user_id = $1 AND revoked_at IS NULL
		ORDER BY created_at, key_id
	`, userID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, collectEncryptionKey)
}

func (r *RoomRepository) RevokeEncryptionKey(ctx context.Context, userID, keyID string) error {
	return r.db.Transaction(ctx, func(tx pgx.Tx) error {
		if err := lockEncryptionUser(ctx, tx, userID); err != nil {
			return err
		}
		var removed string
		return tx.QueryRow(ctx, `
			UPDATE chat_encryption_keys SET revoked_at = COALESCE(revoked_at, NOW())
			WHERE user_id = $1 AND key_id = $2
			RETURNING key_id
		`, userID, keyID).Scan(&removed)
	})
}

func collectEncryptionKey(row pgx.CollectableRow) (models.EncryptionKey, error) {
	var key models.EncryptionKey
	err := row.Scan(&key.UserID, &key.KeyID, &key.PublicKey, &key.CreatedAt)
	return key, err
}

func (r *RoomRepository) EncryptionDirectory(ctx context.Context, roomID, userID string) (models.EncryptionDirectory, error) {
	directory, err := encryptionDirectory(ctx, r.db.Pool, roomID, userID)
	if err != nil {
		return models.EncryptionDirectory{}, err
	}
	rows, err := r.db.Pool.Query(ctx, `
		SELECT DISTINCT device.user_id, device.key_id, device.public_key, device.created_at
		FROM chat_messages message
		JOIN chat_encryption_keys device ON device.key_id = message.sender_key_id
		JOIN chat_room_members mine ON mine.room_id = message.room_id AND mine.user_id = $2
		WHERE message.room_id = $1
			AND message.deleted_at IS NULL
			AND (message.expires_at IS NULL OR message.expires_at > NOW())
			AND (device.revoked_at IS NOT NULL OR NOT EXISTS (
				SELECT 1 FROM chat_room_members active WHERE active.room_id = $1 AND active.user_id = device.user_id
			))
			AND NOT EXISTS (
				SELECT 1 FROM chat_message_hides h WHERE h.message_id = message.id AND h.user_id = $2
			)
		ORDER BY device.user_id, device.key_id
	`, roomID, userID)
	if err != nil {
		return models.EncryptionDirectory{}, err
	}
	directory.HistoricalKeys, err = pgx.CollectRows(rows, collectEncryptionKey)
	return directory, err
}

type queryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

func encryptionDirectory(ctx context.Context, db queryer, roomID, userID string) (models.EncryptionDirectory, error) {
	rows, err := db.Query(ctx, `
		SELECT member.user_id, device.key_id, device.public_key, device.created_at
		FROM chat_room_members member
		LEFT JOIN chat_encryption_keys device ON device.user_id = member.user_id AND device.revoked_at IS NULL
		WHERE member.room_id = $1 AND EXISTS (
			SELECT 1 FROM chat_room_members WHERE room_id = $1 AND user_id = $2
		)
		ORDER BY member.user_id, device.key_id
	`, roomID, userID)
	if err != nil {
		return models.EncryptionDirectory{}, err
	}
	defer rows.Close()

	result := models.EncryptionDirectory{MemberIDs: []string{}, Keys: []models.EncryptionKey{}}
	for rows.Next() {
		var memberID string
		var keyID, publicKey *string
		var createdAt *time.Time
		if err := rows.Scan(&memberID, &keyID, &publicKey, &createdAt); err != nil {
			return models.EncryptionDirectory{}, err
		}
		if size := len(result.MemberIDs); size == 0 || result.MemberIDs[size-1] != memberID {
			result.MemberIDs = append(result.MemberIDs, memberID)
		}
		if keyID != nil {
			result.Keys = append(result.Keys, models.EncryptionKey{UserID: memberID, KeyID: *keyID, PublicKey: *publicKey, CreatedAt: *createdAt})
		}
	}
	if err := rows.Err(); err != nil {
		return models.EncryptionDirectory{}, err
	}
	if len(result.MemberIDs) == 0 {
		return models.EncryptionDirectory{}, ErrAccessDenied
	}
	return result, nil
}

// Require a wrapped content key for every device currently in the room.
func verifyEncryptionRecipients(ctx context.Context, tx pgx.Tx, roomID, userID string, recipients models.EncryptionRecipients) error {
	// Serialize recipient validation with key registration and revocation. The
	// calling transaction holds the room lock so the participant list is stable.
	if _, err := tx.Exec(ctx, `
		SELECT pg_advisory_xact_lock_shared(hashtextextended(user_id, 0))
		FROM chat_room_members WHERE room_id = $1 ORDER BY user_id
	`, roomID); err != nil {
		return err
	}
	directory, err := encryptionDirectory(ctx, tx, roomID, userID)
	if err != nil {
		return err
	}

	if len(directory.Keys) != len(recipients.KeyIDs) {
		return ErrKeysChanged
	}
	coveredUsers := make(map[string]struct{}, len(directory.MemberIDs))
	senderFound := false
	for _, key := range directory.Keys {
		if _, ok := recipients.KeyIDs[key.KeyID]; !ok {
			return ErrKeysChanged
		}
		coveredUsers[key.UserID] = struct{}{}
		if key.KeyID == recipients.SenderKeyID && key.UserID == userID {
			senderFound = true
		}
	}
	if !senderFound || len(coveredUsers) != len(directory.MemberIDs) {
		return ErrKeysChanged
	}
	return nil
}
