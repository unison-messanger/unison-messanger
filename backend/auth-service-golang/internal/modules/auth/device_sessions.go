package auth

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

type DeviceSession struct {
	ID         string
	UserAgent  string
	CreatedAt  time.Time
	LastSeenAt time.Time
	Current    bool
}

type sessionTokenIssuer interface {
	IssueForSession(domain.Account, string) (TokenPair, error)
}

func deviceSessionKey(userID, id string) string { return "auth:device:" + userID + ":" + id }

func deviceSessionIndex(userID string) string { return "auth:devices:" + userID }

// A session is valid only while its Redis record exists. The index tracks the
// same absolute expiry so expired records can be pruned without scanning Redis.
var writeDeviceSession = redis.NewScript(`
    local record, index = KEYS[1], KEYS[2]
    local id, now, expires = ARGV[1], tonumber(ARGV[2]), tonumber(ARGV[3])
    local previous, next, agent, legacy_expiry = ARGV[4], ARGV[5], ARGV[6], tonumber(ARGV[7])
    local current = redis.call("HGET", record, "refresh")
    if previous == "" or legacy_expiry > 0 then
        if current then return 0 end
        redis.call("ZREMRANGEBYSCORE", index, "-inf", now)
        if redis.call("ZCARD", index) >= 50 then return 0 end
        if legacy_expiry > 0 then
            if legacy_expiry <= now then return 0 end
            if not redis.call("SET", previous, "1", "PXAT", legacy_expiry, "NX") then return 0 end
        end
        redis.call("HSET", record, "agent", agent, "created", now)
    elseif previous ~= current then
        return 0
    end
    redis.call("HSET", record, "refresh", next, "seen", now)
    redis.call("PEXPIREAT", record, expires)
    redis.call("ZADD", index, expires, id)
    local latest = redis.call("ZREVRANGE", index, 0, 0, "WITHSCORES")
    redis.call("PEXPIREAT", index, latest[2])
    return 1
`)

// registerDeviceSession atomically verifies the previous refresh token and
// replaces its digest. A concurrently revoked session cannot be recreated.
func (s *TokenBlacklist) registerDeviceSession(
	ctx context.Context, refresh TokenClaims, previous, next, userAgent string,
) error {
	return s.writeDeviceSession(ctx, refresh, previous, next, userAgent, 0)
}

func (s *TokenBlacklist) writeDeviceSession(
	ctx context.Context, refresh TokenClaims, previous, next, userAgent string, legacyExpiry int64,
) error {
	agent := []rune(strings.TrimSpace(userAgent))
	if len(agent) > 200 {
		agent = agent[:200]
	}
	var previousKey string
	if previous != "" {
		previousKey = sessionKey(previous)
	}
	written, err := writeDeviceSession.Run(ctx, s.client, []string{
		deviceSessionKey(refresh.UserID, refresh.SessionID), deviceSessionIndex(refresh.UserID),
	}, refresh.SessionID, time.Now().UnixMilli(), refresh.ExpiresAt.UnixMilli(),
		previousKey, sessionKey(next), string(agent), legacyExpiry).Int()
	if err == nil && written != 1 {
		return domain.ErrInvalidCredentials
	}
	return err
}

func (s *TokenBlacklist) deviceSessions(ctx context.Context, userID, current string) ([]DeviceSession, error) {
	index := deviceSessionIndex(userID)
	if err := s.client.ZRemRangeByScore(ctx, index, "-inf", strconv.FormatInt(time.Now().UnixMilli(), 10)).Err(); err != nil {
		return nil, err
	}
	ids, err := s.client.ZRevRange(ctx, index, 0, 49).Result()
	if err != nil {
		return nil, err
	}
	records := make([]*redis.MapStringStringCmd, len(ids))
	_, err = s.client.Pipelined(ctx, func(pipe redis.Pipeliner) error {
		for i, id := range ids {
			records[i] = pipe.HGetAll(ctx, deviceSessionKey(userID, id))
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	sessions := make([]DeviceSession, 0, len(records))
	for i, record := range records {
		values := record.Val()
		created, err := strconv.ParseInt(values["created"], 10, 64)
		if err != nil {
			continue
		}
		seen, err := strconv.ParseInt(values["seen"], 10, 64)
		if err != nil {
			continue
		}
		sessions = append(sessions, DeviceSession{
			ID: ids[i], UserAgent: values["agent"], CreatedAt: time.UnixMilli(created).UTC(),
			LastSeenAt: time.UnixMilli(seen).UTC(), Current: ids[i] == current,
		})
	}
	return sessions, nil
}

func (s *TokenBlacklist) revokeDeviceSession(ctx context.Context, userID, id string) error {
	_, err := s.client.TxPipelined(ctx, func(pipe redis.Pipeliner) error {
		pipe.Del(ctx, deviceSessionKey(userID, id))
		pipe.ZRem(ctx, deviceSessionIndex(userID), id)
		return nil
	})
	return err
}

var revokeSessionWithRefresh = redis.NewScript(`
    if redis.call("HGET", KEYS[1], "refresh") == ARGV[2] then
        redis.call("DEL", KEYS[1])
        redis.call("ZREM", KEYS[2], ARGV[1])
    end
    return 1
`)

func (s *TokenBlacklist) revokeSessionWithRefresh(ctx context.Context, claims TokenClaims, raw string) error {
	return revokeSessionWithRefresh.Run(ctx, s.client, []string{
		deviceSessionKey(claims.UserID, claims.SessionID), deviceSessionIndex(claims.UserID),
	}, claims.SessionID, sessionKey(raw)).Err()
}

func (s *Service) issueSession(ctx context.Context, account domain.Account, userAgent string) (TokenPair, error) {
	store, ok := s.deps.Sessions.(*TokenBlacklist)
	issuer, supportsSessions := s.deps.Tokens.(sessionTokenIssuer)
	if !ok || !supportsSessions {
		return s.deps.Tokens.Issue(account)
	}
	pair, err := issuer.IssueForSession(account, uuid.NewString())
	if err != nil {
		return TokenPair{}, err
	}
	claims, err := s.deps.Tokens.VerifyRefresh(pair.RefreshToken)
	if err != nil {
		return TokenPair{}, err
	}
	if err := store.registerDeviceSession(ctx, claims, "", pair.RefreshToken, userAgent); err != nil {
		return TokenPair{}, err
	}
	return pair, nil
}

func (s *Service) rotateDeviceSession(
	ctx context.Context, account domain.Account, previous TokenClaims, rawToken string,
	store *TokenBlacklist, issuer sessionTokenIssuer,
) (TokenPair, error) {
	sessionID := previous.SessionID
	var legacyExpiry int64
	if sessionID == "" {
		// Upgrade an older refresh token into a managed device without requiring
		// another login. The Redis write consumes that token and creates the
		// device together so concurrent requests cannot leave orphan sessions.
		sessionID = uuid.NewString()
		legacyExpiry = previous.ExpiresAt.UnixMilli()
	}
	pair, err := issuer.IssueForSession(account, sessionID)
	if err != nil {
		return TokenPair{}, err
	}
	claims, err := s.deps.Tokens.VerifyRefresh(pair.RefreshToken)
	if err != nil {
		return TokenPair{}, err
	}
	if err := store.writeDeviceSession(ctx, claims, rawToken, pair.RefreshToken, "", legacyExpiry); err != nil {
		return TokenPair{}, err
	}
	return pair, nil
}

func (s *Service) ListSessions(ctx context.Context, raw string) ([]DeviceSession, error) {
	claims, err := s.authenticatedAccount(ctx, raw)
	if err != nil {
		return nil, err
	}
	store, ok := s.deps.Sessions.(*TokenBlacklist)
	if !ok {
		return nil, ErrSecondFactorState
	}
	return store.deviceSessions(ctx, claims.UserID, claims.SessionID)
}

func (s *Service) RevokeSession(ctx context.Context, raw, id string) error {
	if uuid.Validate(id) != nil {
		return ErrInvalidInput
	}
	claims, err := s.authenticatedAccount(ctx, raw)
	if err != nil {
		return err
	}
	store, ok := s.deps.Sessions.(*TokenBlacklist)
	if !ok {
		return ErrSecondFactorState
	}
	return store.revokeDeviceSession(ctx, claims.UserID, id)
}
