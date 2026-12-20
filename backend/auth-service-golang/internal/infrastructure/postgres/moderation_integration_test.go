package postgres

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

func TestModerationLifecyclePostgres(t *testing.T) {
	databaseURL := os.Getenv("AUTH_TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set AUTH_TEST_DATABASE_URL for PostgreSQL moderation tests")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	conn, err := pgx.Connect(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close(context.Background())
	tx, err := conn.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(context.Background())
	schema := pgx.Identifier{"moderation_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")}.Sanitize()
	if _, err := tx.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, "SET LOCAL search_path TO "+schema); err != nil {
		t.Fatal(err)
	}
	if err := ApplyMigrations(ctx, tx); err != nil {
		t.Fatal(err)
	}

	accounts := NewAccountRepository(tx)
	repo := NewModerationRepository(tx)
	now := time.Now()
	for index, id := range []string{"moderator", "reported"} {
		phone := []string{"+79990000001", "+79990000002"}[index]
		if _, err := accounts.Create(ctx, domain.Account{
			ID: id, Region: "RU", Phone: phone, IsPhoneVerified: true, CreatedAt: now, UpdatedAt: now,
		}); err != nil {
			t.Fatal(err)
		}
	}
	reportID := uuid.NewString()
	for _, id := range []string{reportID, uuid.NewString()} {
		reported, err := repo.CreateReport(ctx, id, "moderator", "reported", "spam")
		if reported != reportID || err != nil {
			t.Fatalf("report = %q (%v), want existing report %q", reported, err, reportID)
		}
	}
	if reports, err := repo.ListReports(ctx, "", true, 10); err != nil || len(reports) != 1 {
		t.Fatalf("open reports = %v, %v", reports, err)
	}
	if result, err := repo.ReviewReport(ctx, reportID, "moderator", "confirmed"); err != nil || result != "confirmed" {
		t.Fatalf("report review = %q, %v", result, err)
	}
	if result, err := repo.ReviewReport(ctx, reportID, "moderator", "dismissed"); err != nil || result != "confirmed" {
		t.Fatalf("repeated report review = %q, %v", result, err)
	}
	if blocked, err := repo.ChangeAccount(ctx, "reported", "moderator", "block"); err != nil || !blocked {
		t.Fatalf("block = %v, %v", blocked, err)
	}
	if active, err := repo.IsActive(ctx, "reported"); err != nil || active {
		t.Fatalf("blocked account active = %v, %v", active, err)
	}
	candidates := []string{"moderator", "reported", "missing"}
	if ids, err := repo.ActiveAccountIDs(ctx, candidates); err != nil || len(ids) != 1 || ids[0] != "moderator" {
		t.Fatalf("active accounts after block = %v, %v", ids, err)
	}
	if _, err := accounts.FindByPhone(ctx, "+79990000002"); !errors.Is(err, domain.ErrAccountNotFound) {
		t.Fatalf("blocked account login = %v, want account not found", err)
	}
	if accounts, err := repo.ListAccounts(ctx, "", "repor", 10); err != nil || len(accounts) != 1 || accounts[0].Status != "blocked" {
		t.Fatalf("blocked account list = %v, %v", accounts, err)
	}
	if unblocked, err := repo.ChangeAccount(ctx, "reported", "moderator", "unblock"); err != nil || !unblocked {
		t.Fatalf("unblock = %v, %v", unblocked, err)
	}
	if active, err := repo.IsActive(ctx, "reported"); err != nil || !active {
		t.Fatalf("unblocked account active = %v, %v", active, err)
	}
	if ids, err := repo.ActiveAccountIDs(ctx, candidates); err != nil || len(ids) != 2 {
		t.Fatalf("active accounts after unblock = %v, %v", ids, err)
	}
	if removed, err := repo.ChangeAccount(ctx, "reported", "moderator", "delete"); err != nil || !removed {
		t.Fatalf("delete = %v, %v", removed, err)
	}
	if active, err := repo.IsActive(ctx, "reported"); err != nil || active {
		t.Fatalf("deleted account active = %v, %v", active, err)
	}
	if ids, err := repo.ActiveAccountIDs(ctx, candidates); err != nil || len(ids) != 1 || ids[0] != "moderator" {
		t.Fatalf("active accounts after deletion = %v, %v", ids, err)
	}
	if events, err := repo.ListAuditEvents(ctx, 0, 10); err != nil || len(events) != 7 || events[0].Action != "account.delete" {
		t.Fatalf("audit events = %v, %v", events, err)
	}
}
