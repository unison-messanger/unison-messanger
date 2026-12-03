package chat

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/json"
	"errors"
	"strings"
	"testing"
)

func TestValidateEncryptedContent(t *testing.T) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	publicKey, err := x509.MarshalPKIXPublicKey(&key.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	keyDigest := sha256.Sum256(publicKey)
	keyID := base64URL.EncodeToString(keyDigest[:])
	iv := base64URL.EncodeToString(make([]byte, gcmIVLength))
	wrappedKey := base64URL.EncodeToString(make([]byte, aesKeyLength+gcmOverhead))
	recipient := encryptedRecipient{KeyID: keyID, IV: iv, Key: wrappedKey}
	valid := encryptedEnvelope{
		Version:         1,
		SenderKeyID:     keyID,
		SenderPublicKey: base64URL.EncodeToString(publicKey),
		Recipients:      []encryptedRecipient{recipient},
		IV:              iv,
		Data:            base64URL.EncodeToString(make([]byte, gcmOverhead+1)),
	}
	t.Run("version one envelope", func(t *testing.T) {
		encoded := encodeTestEnvelope(t, valid)
		recipients, err := validateEncryptedContent("", &encoded)
		if err != nil || recipients.SenderKeyID != keyID || len(recipients.KeyIDs) != 1 {
			t.Fatalf("validateEncryptedContent = %+v, %v", recipients, err)
		}
	})
	t.Run("plaintext", func(t *testing.T) {
		encoded := encodeTestEnvelope(t, valid)
		if _, err := validateEncryptedContent("hello", &encoded); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("expected plaintext rejection, got %v", err)
		}
	})
	t.Run("duplicate recipient", func(t *testing.T) {
		duplicate := valid
		duplicate.Recipients = []encryptedRecipient{recipient, recipient}
		encoded := encodeTestEnvelope(t, duplicate)
		if _, err := validateEncryptedContent("", &encoded); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("expected duplicate recipient rejection, got %v", err)
		}
	})
	t.Run("tampered key fingerprint", func(t *testing.T) {
		tampered := valid
		tampered.SenderKeyID = strings.Repeat("a", len(keyID))
		encoded := encodeTestEnvelope(t, tampered)
		if _, err := validateEncryptedContent("", &encoded); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("expected fingerprint mismatch rejection, got %v", err)
		}
	})
}

func encodeTestEnvelope(t *testing.T, envelope encryptedEnvelope) string {
	t.Helper()
	encoded, err := json.Marshal(envelope)
	if err != nil {
		t.Fatal(err)
	}
	return base64URL.EncodeToString(encoded)
}
