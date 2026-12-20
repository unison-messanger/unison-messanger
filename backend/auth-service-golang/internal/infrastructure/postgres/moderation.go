package postgres

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

type moderationDatabase interface {
	QueryRower
	Query(ctx context.Context, query string, args ...any) (pgx.Rows, error)
	Exec(ctx context.Context, query string, args ...any) (pgconn.CommandTag, error)
}

type ModerationRepository struct {
	db moderationDatabase
}

func NewModerationRepository(db moderationDatabase) *ModerationRepository {
	return &ModerationRepository{db: db}
}

func (r *ModerationRepository) IsActive(ctx context.Context, userID string) (bool, error) {
	var active bool
	err := r.db.QueryRow(ctx, `
		SELECT EXISTS (SELECT 1 FROM accounts
		WHERE id = $1 AND blocked_at IS NULL AND is_phone_verified)
	`, userID).Scan(&active)
	return active, err
}

func (r *ModerationRepository) ActiveAccountIDs(ctx context.Context, userIDs []string) ([]string, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id FROM accounts
		WHERE id = ANY($1::text[]) AND blocked_at IS NULL AND is_phone_verified
	`, userIDs)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

func (r *ModerationRepository) ListAccounts(ctx context.Context, cursor, query string, limit int) ([]domain.ModerationAccount, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id, phone,
			CASE WHEN blocked_at IS NOT NULL THEN 'blocked'
				WHEN is_phone_verified THEN 'active' ELSE 'unverified' END,
			created_at
		FROM accounts
		WHERE id > $1 AND ($2 = '' OR starts_with(id, $2) OR starts_with(phone, $2))
		ORDER BY id LIMIT $3
	`, cursor, query, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.ModerationAccount, error) {
		var account domain.ModerationAccount
		err := row.Scan(&account.ID, &account.Phone, &account.Status, &account.CreatedAt)
		return account, err
	})
}

func (r *ModerationRepository) ChangeAccount(ctx context.Context, userID, actorID, action string) (bool, error) {
	query := `
		WITH changed AS (
			UPDATE accounts SET blocked_at = CASE WHEN $3 = 'block' THEN CURRENT_TIMESTAMP ELSE NULL END,
				updated_at = CURRENT_TIMESTAMP
			WHERE id = $1 AND (blocked_at IS NULL) = ($3 = 'block')
			RETURNING id
		), audited AS (
			INSERT INTO security_audit_events (source, action, actor_id, target_id)
			SELECT 'moderation', 'account.' || $3, $2, id FROM changed
		)
		SELECT EXISTS (SELECT 1 FROM accounts WHERE id = $1)
	`
	if action == "delete" {
		query = `
			WITH changed AS (DELETE FROM accounts WHERE id = $1 RETURNING id),
			audited AS (
				INSERT INTO security_audit_events (source, action, actor_id, target_id)
				SELECT 'moderation', 'account.' || $3, $2, id FROM changed
			)
			SELECT EXISTS (SELECT 1 FROM changed)
		`
	}
	var found bool
	err := r.db.QueryRow(ctx, query, userID, actorID, action).Scan(&found)
	return found, err
}

func (r *ModerationRepository) CreateReport(ctx context.Context, reportID, actorID, targetID, reason string) (string, error) {
	var id string
	err := r.db.QueryRow(ctx, `
		WITH reported AS (
			INSERT INTO abuse_reports (id, reporter_id, target_user_id, reason)
			SELECT $1::uuid, $2, id, $4 FROM accounts WHERE id = $3 AND is_phone_verified
			ON CONFLICT (reporter_id, target_user_id, reason) WHERE outcome IS NULL
			DO UPDATE SET reporter_id = excluded.reporter_id
			RETURNING id, id = $1::uuid AS inserted
		), audited AS (
			INSERT INTO security_audit_events (source, action, actor_id, target_id)
			SELECT 'moderation', 'report.created', $2, id::text FROM reported WHERE inserted
		)
		SELECT id::text FROM reported
	`, reportID, actorID, targetID, reason).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return id, err
}

func (r *ModerationRepository) ListReports(ctx context.Context, cursor string, pendingOnly bool, limit int) ([]domain.AbuseReport, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id::text, reporter_id, target_user_id, reason, COALESCE(outcome, ''),
			created_at, reviewed_at, COALESCE(reviewed_by, '')
		FROM abuse_reports
		WHERE (NULLIF($1, '')::uuid IS NULL OR id < NULLIF($1, '')::uuid)
			AND (NOT $2 OR outcome IS NULL)
		ORDER BY id DESC LIMIT $3
	`, cursor, pendingOnly, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.AbuseReport, error) {
		var report domain.AbuseReport
		err := row.Scan(&report.ID, &report.ReporterID, &report.TargetUserID, &report.Reason,
			&report.Outcome, &report.CreatedAt, &report.ReviewedAt, &report.ReviewedBy)
		return report, err
	})
}

func (r *ModerationRepository) ReviewReport(ctx context.Context, id, actorID, outcome string) (string, error) {
	var saved string
	err := r.db.QueryRow(ctx, `
		WITH target AS (
			SELECT id, outcome FROM abuse_reports WHERE id = $1::uuid FOR UPDATE
		), reviewed AS (
			UPDATE abuse_reports SET outcome = $3, reviewed_at = CURRENT_TIMESTAMP, reviewed_by = $2
			FROM target WHERE abuse_reports.id = target.id AND target.outcome IS NULL
			RETURNING abuse_reports.id, abuse_reports.outcome
		), audited AS (
			INSERT INTO security_audit_events (source, action, actor_id, target_id)
			SELECT 'moderation', 'report.' || outcome, $2, id::text FROM reviewed
		)
		SELECT COALESCE((SELECT outcome FROM reviewed), (SELECT outcome FROM target), '')
	`, id, actorID, outcome).Scan(&saved)
	return saved, err
}

func (r *ModerationRepository) ListAuditEvents(ctx context.Context, cursor int64, limit int) ([]domain.SecurityAuditEvent, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id, source, action, actor_id, target_id, created_at
		FROM security_audit_events WHERE ($1 = 0 OR id < $1)
		ORDER BY id DESC LIMIT $2
	`, cursor, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.SecurityAuditEvent, error) {
		var event domain.SecurityAuditEvent
		err := row.Scan(&event.ID, &event.Source, &event.Action, &event.ActorID, &event.TargetID, &event.CreatedAt)
		return event, err
	})
}

func (r *ModerationRepository) RecordAuditEvent(ctx context.Context, event domain.SecurityAuditEvent) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO security_audit_events (source, action, actor_id, target_id) VALUES ($1, $2, $3, $4)
	`, event.Source, event.Action, event.ActorID, event.TargetID)
	return err
}
