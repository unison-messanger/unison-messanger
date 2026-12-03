package auth

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base32"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

var ErrSecondFactorState = errors.New("second factor state changed")

type SecondFactorResult struct {
	Enabled       bool
	SetupSecret   string
	RecoveryCodes []string
}

type SecondFactors interface {
	Status(ctx context.Context, userID string) (bool, error)
	Manage(ctx context.Context, userID, action, code string) (SecondFactorResult, error)
	IssueChallenge(ctx context.Context, phone string) (string, error)
	ChallengePhone(ctx context.Context, challenge string) (string, error)
	Consume(ctx context.Context, userID, code string) error
	CompleteChallenge(ctx context.Context, challenge string) error
}

type FactorStore struct {
	db          *pgxpool.Pool
	cache       redis.UniversalClient
	aead        cipher.AEAD
	recoveryKey []byte
	now         func() time.Time
}

func NewFactorStore(db *pgxpool.Pool, cache redis.UniversalClient, secret string) (*FactorStore, error) {
	derive := func(label string) []byte {
		hash := hmac.New(sha256.New, []byte(secret))
		hash.Write([]byte(label))
		return hash.Sum(nil)
	}
	block, err := aes.NewCipher(derive("stream/auth/totp/v1"))
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &FactorStore{db: db, cache: cache, aead: aead,
		recoveryKey: derive("stream/auth/recovery/v1"), now: time.Now}, nil
}

func (s *FactorStore) Status(ctx context.Context, userID string) (bool, error) {
	var enabled bool
	err := s.db.QueryRow(ctx, `SELECT enabled FROM account_second_factors WHERE account_id=$1`, userID).Scan(&enabled)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return enabled, err
}

func (s *FactorStore) Manage(ctx context.Context, userID, action, code string) (SecondFactorResult, error) {
	switch action {
	case "status":
		enabled, err := s.Status(ctx, userID)
		return SecondFactorResult{Enabled: enabled}, err
	case "start":
		return s.start(ctx, userID)
	case "confirm":
		return s.confirm(ctx, userID, code)
	case "disable":
		if err := s.limitDisableAttempts(ctx, userID); err != nil {
			return SecondFactorResult{}, err
		}
		return SecondFactorResult{}, s.useFactor(ctx, userID, code, true)
	default:
		return SecondFactorResult{}, ErrInvalidInput
	}
}

func (s *FactorStore) start(ctx context.Context, userID string) (SecondFactorResult, error) {
	secret := randomBytes(20)
	nonce := randomBytes(s.aead.NonceSize())
	sealed := s.aead.Seal(nonce, nonce, secret, []byte(userID))
	tag, err := s.db.Exec(ctx, `
		INSERT INTO account_second_factors (account_id, sealed_secret, setup_expires_at)
		VALUES ($1,$2,$3)
		ON CONFLICT (account_id) DO UPDATE SET sealed_secret=$2, setup_expires_at=$3
		WHERE NOT account_second_factors.enabled
	`, userID, sealed, s.now().Add(10*time.Minute))
	if err == nil && tag.RowsAffected() != 1 {
		err = ErrSecondFactorState
	}
	if err != nil {
		return SecondFactorResult{}, err
	}
	return SecondFactorResult{SetupSecret: base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(secret)}, nil
}

func (s *FactorStore) confirm(ctx context.Context, userID, code string) (SecondFactorResult, error) {
	var sealed []byte
	err := s.db.QueryRow(ctx, `
		SELECT sealed_secret FROM account_second_factors
		WHERE account_id=$1 AND NOT enabled AND setup_expires_at > NOW()
	`, userID).Scan(&sealed)
	if errors.Is(err, pgx.ErrNoRows) {
		return SecondFactorResult{}, ErrSecondFactorState
	}
	if err != nil {
		return SecondFactorResult{}, err
	}
	step, err := s.matchTOTP(userID, sealed, code)
	if err != nil {
		return SecondFactorResult{}, err
	}

	codes := make([]string, 8)
	digests := make([][]byte, len(codes))
	for i := range codes {
		codes[i] = hex.EncodeToString(randomBytes(8))
		digests[i] = s.recoveryDigest(userID, codes[i])
	}
	tag, err := s.db.Exec(ctx, `
		UPDATE account_second_factors SET enabled=TRUE, last_step=$3, recovery_digests=$4
		WHERE account_id=$1 AND sealed_secret=$2 AND NOT enabled AND setup_expires_at > NOW()
	`, userID, sealed, step, digests)
	if err == nil && tag.RowsAffected() != 1 {
		err = ErrSecondFactorState
	}
	if err != nil {
		return SecondFactorResult{}, err
	}
	return SecondFactorResult{Enabled: true, RecoveryCodes: codes}, nil
}

func (s *FactorStore) Consume(ctx context.Context, userID, code string) error {
	return s.useFactor(ctx, userID, code, false)
}

func (s *FactorStore) useFactor(ctx context.Context, userID, code string, disable bool) error {
	var sealed []byte
	if err := s.db.QueryRow(ctx, `
		SELECT sealed_secret FROM account_second_factors WHERE account_id=$1 AND enabled
	`, userID).Scan(&sealed); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.ErrInvalidCredentials
		}
		return err
	}

	code = strings.ToLower(strings.TrimSpace(code))
	var step int64 = -1
	var digest []byte
	if len(code) == 16 {
		if _, err := hex.DecodeString(code); err != nil {
			return domain.ErrInvalidCredentials
		}
		digest = s.recoveryDigest(userID, code)
	} else {
		var err error
		step, err = s.matchTOTP(userID, sealed, code)
		if err != nil {
			return err
		}
	}
	status, err := s.db.Exec(ctx, `
		UPDATE account_second_factors
		SET enabled=NOT $5,
		    last_step=CASE WHEN $5 THEN -1 ELSE GREATEST(last_step,$3) END,
		    recovery_digests=CASE WHEN $5 THEN '{}'::BYTEA[] ELSE array_remove(recovery_digests,$4) END
		WHERE account_id=$1 AND sealed_secret=$2 AND enabled
		  AND (($3 >= 0 AND last_step < $3) OR $4 = ANY(recovery_digests))
	`, userID, sealed, step, digest, disable)
	if err == nil && status.RowsAffected() != 1 {
		return domain.ErrInvalidCredentials
	}
	return err
}

func (s *FactorStore) matchTOTP(userID string, sealed []byte, code string) (int64, error) {
	if len(code) != 6 || !digits(code) {
		return 0, domain.ErrInvalidCredentials
	}
	nonceSize := s.aead.NonceSize()
	if len(sealed) <= nonceSize {
		return 0, errors.New("invalid stored factor")
	}
	secret, err := s.aead.Open(nil, sealed[:nonceSize], sealed[nonceSize:], []byte(userID))
	if err != nil {
		return 0, err
	}
	step := s.now().Unix() / 30
	for _, delta := range []int64{0, -1, 1} {
		candidate := step + delta
		if subtle.ConstantTimeCompare([]byte(totp(secret, candidate)), []byte(code)) == 1 {
			return candidate, nil
		}
	}
	return 0, domain.ErrInvalidCredentials
}

// RFC 6238 uses HOTP over a 30-second time counter. SHA-1 matches the
// default algorithm supported by authenticator applications.
func totp(secret []byte, counter int64) string {
	var payload [8]byte
	binary.BigEndian.PutUint64(payload[:], uint64(counter))
	mac := hmac.New(sha1.New, secret)
	mac.Write(payload[:])
	digest := mac.Sum(nil)
	offset := digest[len(digest)-1] & 15
	value := binary.BigEndian.Uint32(digest[offset:]) & 0x7fffffff
	return fmt.Sprintf("%06d", value%1_000_000)
}

func (s *FactorStore) recoveryDigest(userID, code string) []byte {
	hash := hmac.New(sha256.New, s.recoveryKey)
	hash.Write([]byte(userID))
	hash.Write([]byte{0})
	hash.Write([]byte(code))
	return hash.Sum(nil)
}

func randomBytes(size int) []byte {
	bytes := make([]byte, size)
	rand.Read(bytes)
	return bytes
}

func challengeKey(id string) string { return "auth:second-factor:" + id }

func (s *FactorStore) IssueChallenge(ctx context.Context, phone string) (string, error) {
	id := base64.RawURLEncoding.EncodeToString(randomBytes(32))
	_, err := s.cache.TxPipelined(ctx, func(pipe redis.Pipeliner) error {
		pipe.HSet(ctx, challengeKey(id), "phone", phone, "attempts", 0)
		pipe.Expire(ctx, challengeKey(id), 5*time.Minute)
		return nil
	})
	return id, err
}

var takeSecondFactorAttempt = redis.NewScript(`
	local phone = redis.call("HGET", KEYS[1], "phone")
	if not phone then return false end
	local attempts = tonumber(redis.call("HGET", KEYS[1], "attempts"))
	if attempts >= 5 then return false end
	redis.call("HINCRBY", KEYS[1], "attempts", 1)
	return phone
`)

func (s *FactorStore) ChallengePhone(ctx context.Context, challenge string) (string, error) {
	if len(challenge) != 43 {
		return "", domain.ErrInvalidCredentials
	}
	phone, err := takeSecondFactorAttempt.Run(ctx, s.cache, []string{challengeKey(challenge)}).Text()
	if errors.Is(err, redis.Nil) {
		return "", domain.ErrInvalidCredentials
	}
	return phone, err
}

func (s *FactorStore) CompleteChallenge(ctx context.Context, challenge string) error {
	removed, err := s.cache.Del(ctx, challengeKey(challenge)).Result()
	if err == nil && removed != 1 {
		return domain.ErrInvalidCredentials
	}
	return err
}

var limitSecondFactorDisable = redis.NewScript(`
    local attempts = redis.call("INCR", KEYS[1])
    if attempts == 1 then redis.call("EXPIRE", KEYS[1], 300) end
    return attempts
`)

func (s *FactorStore) limitDisableAttempts(ctx context.Context, userID string) error {
	attempts, err := limitSecondFactorDisable.Run(ctx, s.cache, []string{"auth:second-factor:disable:" + userID}).Int()
	if err != nil {
		return err
	}
	if attempts > 5 {
		return domain.ErrOTPRateLimited
	}
	return nil
}
