package chat

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"fmt"

	"github.com/crucified999/chat-service/internal/models"
)

const (
	maxEncryptedContentLength = 384 * 1024
	maxEncryptedRecipients    = 256 * 4
	gcmIVLength               = 12
	gcmOverhead               = 16
	aesKeyLength              = 32
)

var base64URL = base64.RawURLEncoding.Strict()

func (s *Service) RegisterEncryptionKey(ctx context.Context, userID, keyID, publicKey string) error {
	if !validUserID(userID) || !validPublicKey(keyID, publicKey) {
		return fmt.Errorf("%w: invalid public encryption key", ErrInvalidInput)
	}
	return mapRepositoryError(s.rooms.RegisterEncryptionKey(ctx, models.EncryptionKey{
		UserID:    userID,
		KeyID:     keyID,
		PublicKey: publicKey,
	}))
}

func (s *Service) ListOwnEncryptionKeys(ctx context.Context, userID string) ([]models.EncryptionKey, error) {
	keys, err := s.rooms.ListOwnEncryptionKeys(ctx, userID)
	return keys, mapRepositoryError(err)
}

func (s *Service) RevokeEncryptionKey(ctx context.Context, userID, keyID string) error {
	if !encodedBytes(keyID, sha256.Size) {
		return fmt.Errorf("%w: invalid public encryption key id", ErrInvalidInput)
	}
	return mapRepositoryError(s.rooms.RevokeEncryptionKey(ctx, userID, keyID))
}

func (s *Service) GetRoomEncryptionKeys(ctx context.Context, userID, roomID string) (models.EncryptionDirectory, error) {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.EncryptionDirectory{}, err
	}
	directory, err := s.rooms.EncryptionDirectory(ctx, roomID, userID)
	return directory, mapRepositoryError(err)
}

func validPublicKey(keyID, publicKey string) bool {
	if len(publicKey) != 122 || len(keyID) != 43 {
		return false
	}
	decoded, err := base64URL.DecodeString(publicKey)
	if err != nil {
		return false
	}
	digest := sha256.Sum256(decoded)
	if base64URL.EncodeToString(digest[:]) != keyID {
		return false
	}
	parsed, err := x509.ParsePKIXPublicKey(decoded)
	if err != nil {
		return false
	}
	key, ok := parsed.(*ecdsa.PublicKey)
	if !ok || key.Curve != elliptic.P256() {
		return false
	}
	canonical, err := x509.MarshalPKIXPublicKey(key)
	return err == nil && bytes.Equal(canonical, decoded)
}

type encryptedRecipient struct {
	KeyID string `json:"keyId"`
	IV    string `json:"iv"`
	Key   string `json:"key"`
}

type encryptedEnvelope struct {
	Version         int                  `json:"v"`
	SenderKeyID     string               `json:"senderKeyId"`
	SenderPublicKey string               `json:"senderPublicKey"`
	Recipients      []encryptedRecipient `json:"recipients"`
	IV              string               `json:"iv"`
	Data            string               `json:"data"`
}

func validateEncryptedContent(content string, encrypted *string) (models.EncryptionRecipients, error) {
	invalid := fmt.Errorf("%w: invalid encrypted message", ErrInvalidInput)
	if content != "" || encrypted == nil || len(*encrypted) > maxEncryptedContentLength {
		return models.EncryptionRecipients{}, invalid
	}
	raw, err := base64URL.DecodeString(*encrypted)
	if err != nil {
		return models.EncryptionRecipients{}, invalid
	}
	var envelope encryptedEnvelope
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	err = decoder.Decode(&envelope)
	if err != nil ||
		!json.Valid(raw) ||
		envelope.Version != 1 ||
		!validPublicKey(envelope.SenderKeyID, envelope.SenderPublicKey) ||
		len(envelope.Recipients) == 0 ||
		len(envelope.Recipients) > maxEncryptedRecipients ||
		!encodedBytes(envelope.IV, gcmIVLength) {
		return models.EncryptionRecipients{}, invalid
	}

	data, err := base64URL.DecodeString(envelope.Data)
	if err != nil || len(data) <= gcmOverhead {
		return models.EncryptionRecipients{}, invalid
	}
	result := models.EncryptionRecipients{
		SenderKeyID: envelope.SenderKeyID,
		KeyIDs:      make(map[string]struct{}, len(envelope.Recipients)),
	}
	for _, recipient := range envelope.Recipients {
		if !encodedBytes(recipient.KeyID, sha256.Size) ||
			!encodedBytes(recipient.IV, gcmIVLength) ||
			!encodedBytes(recipient.Key, aesKeyLength+gcmOverhead) {
			return models.EncryptionRecipients{}, invalid
		}
		if _, exists := result.KeyIDs[recipient.KeyID]; exists {
			return models.EncryptionRecipients{}, invalid
		}
		result.KeyIDs[recipient.KeyID] = struct{}{}
	}
	return result, nil
}

func encodedBytes(value string, size int) bool {
	if len(value) != base64URL.EncodedLen(size) {
		return false
	}
	decoded, err := base64URL.DecodeString(value)
	return err == nil && len(decoded) == size
}
