package chat

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/crucified999/chat-service/internal/migrations"
	"github.com/crucified999/chat-service/internal/models"
	"github.com/crucified999/chat-service/internal/pkg/database"
	"github.com/crucified999/chat-service/internal/repository"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestMessageSearchPostgres(t *testing.T) {
	dsn := os.Getenv("CHAT_TEST_DB_URL")
	if dsn == "" {
		t.Skip("set CHAT_TEST_DB_URL for isolated PostgreSQL search tests")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 120*time.Second)
	defer cancel()
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	admin, err := pgxpool.NewWithConfig(ctx, cfg.Copy())
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close()
	schema := pgx.Identifier{"search_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")}.Sanitize()
	if _, err := admin.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	defer admin.Exec(context.Background(), "DROP SCHEMA "+schema+" CASCADE")
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := migrations.Run(ctx, pool); err != nil {
		t.Fatal(err)
	}
	db := &database.Database{Pool: pool}
	service := NewService(repository.NewRoomRepository(db, nil), repository.NewMessageRepository(db), nil, nil, nil, "")
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}

	for _, kind := range []string{models.RoomTypeDirect, models.RoomTypeGroup} {
		t.Run(kind, func(t *testing.T) {
			room := uuid.NewString()
			var directKey *string
			if kind == models.RoomTypeDirect {
				key := uuid.NewString()
				directKey = &key
			}
			exec("INSERT INTO chat_rooms (id,type,direct_key,created_by) VALUES ($1,$2,$3,'alice')", room, kind, directKey)
			exec("INSERT INTO chat_room_members (room_id,user_id) VALUES ($1,'alice'),($1,'bob')", room)
			ids := make([]string, 6)
			for i := range ids {
				ids[i] = uuid.NewString()
				exec(`INSERT INTO chat_messages (id,room_id,sender_id,content,created_at)
                    VALUES ($1,$2,'alice','test',$3)`, ids[i], room, time.Date(2026, 1, i+1, 12, 0, 0, 0, time.UTC))
			}
			exec("UPDATE chat_messages SET deleted_at=NOW() WHERE id=$1", ids[3])
			exec("UPDATE chat_messages SET expires_at=NOW()-INTERVAL '1 second' WHERE id=$1", ids[4])
			exec("UPDATE chat_messages SET expires_at=NOW()+INTERVAL '1 hour' WHERE id=$1", ids[5])
			exec("INSERT INTO chat_message_hides(message_id,user_id) VALUES ($1,'alice')", ids[2])

			count := func(user string, want int64) {
				t.Helper()
				stats, err := service.MessageSearchStats(ctx, user, room)
				if err != nil || stats.Total != want {
					t.Fatalf("%s count = %d, want %d; error %v", user, stats.Total, want, err)
				}
				if want > 0 && (stats.FirstMessageAt == nil || stats.LastMessageAt == nil) {
					t.Fatal("visible message date bounds missing")
				}
			}
			count("alice", 3)
			count("bob", 4)
			if _, err := service.MessageSearchStats(ctx, "outsider", room); err == nil {
				t.Fatal("non-member read room statistics")
			}
			if _, err := service.MessageContext(ctx, "outsider", room, ids[0], ""); err == nil {
				t.Fatal("non-member read message context")
			}
			if _, err := service.MessageContext(ctx, "alice", room, ids[2], ""); !errors.Is(err, ErrNotFound) {
				t.Fatalf("hidden message context: %v", err)
			}
			if _, err := service.MessageContext(ctx, "bob", room, ids[4], ""); !errors.Is(err, ErrNotFound) {
				t.Fatalf("expired message context: %v", err)
			}
			page, err := service.MessageContext(ctx, "alice", room, "", "2026-01-03T00:00:00Z")
			if err != nil || page.AnchorID != ids[5] || len(page.Items) != 3 {
				t.Fatalf("date context = %+v, error %v", page, err)
			}
			for _, input := range [][2]string{{"", ""}, {ids[0], "2026-01-01T00:00:00Z"}, {"bad-id", ""}, {"", "invalid"}} {
				if _, err := service.MessageContext(ctx, "alice", room, input[0], input[1]); !errors.Is(err, ErrInvalidInput) {
					t.Fatalf("invalid selector accepted: %v", input)
				}
			}

			exec("UPDATE chat_messages SET deleted_at=NOW() WHERE id=$1", ids[1])
			exec("UPDATE chat_messages SET deleted_at=NOW() WHERE id=$1", ids[1])
			count("alice", 2)
			exec("UPDATE chat_messages SET deleted_at=NOW() WHERE id=$1", ids[4])
			count("alice", 2) // Cleanup must not subtract an expired message twice.
			exec("DELETE FROM chat_messages WHERE id=$1", ids[0])
			count("alice", 1)
			exec("UPDATE chat_messages SET deleted_at=NOW() WHERE id=$1", ids[2])
			count("alice", 1) // Already hidden for Alice; Bob's count changes.
			count("bob", 1)

			tx, err := pool.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			if _, err := tx.Exec(ctx, "INSERT INTO chat_messages (id,room_id,sender_id,content) VALUES ($1,$2,'alice','rollback')", uuid.NewString(), room); err != nil {
				t.Fatal(err)
			}
			if err := tx.Rollback(ctx); err != nil {
				t.Fatal(err)
			}
			count("bob", 1)
			var workers sync.WaitGroup
			for i := 0; i < 32; i++ {
				workers.Add(1)
				go func() {
					defer workers.Done()
					if _, err := pool.Exec(ctx, "INSERT INTO chat_messages (id,room_id,sender_id,content) VALUES ($1,$2,'alice','parallel')", uuid.NewString(), room); err != nil {
						t.Error(err)
					}
				}()
			}
			workers.Wait()
			count("alice", 33)
			count("bob", 33)

			exec(`INSERT INTO chat_messages (id,room_id,sender_id,content,created_at)
                SELECT gen_random_uuid(), $1, 'alice', 'bulk',
                    TIMESTAMPTZ '2026-02-01 00:00:00+00' + n * INTERVAL '1 minute'
                FROM generate_series(1,200) n`, room)
			count("alice", 233)
			window, err := service.MessageContext(ctx, "alice", room, "", "2026-02-01T01:40:00Z")
			if err != nil || len(window.Items) != 100 {
				t.Fatalf("bounded context length = %d, want 100; error %v", len(window.Items), err)
			}
			foundAnchor := false
			for i, message := range window.Items {
				foundAnchor = foundAnchor || message.ID == window.AnchorID
				if i > 0 && message.CreatedAt.After(window.Items[i-1].CreatedAt) {
					t.Fatal("context messages are not ordered newest first")
				}
			}
			if !foundAnchor {
				t.Fatal("bounded context does not include its anchor")
			}
		})
	}
}
