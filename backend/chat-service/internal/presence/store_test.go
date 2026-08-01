package presence

import (
	"context"
	"testing"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
)

func TestTouchOnlineAndLeaveTransitions(t *testing.T) {
	store := newTestStore(t)
	ctx := context.Background()

	becameOnline, err := store.TouchOnline(ctx, "user-1", "sess-a")
	if err != nil {
		t.Fatalf("touch online: %v", err)
	}
	if !becameOnline {
		t.Fatal("expected first session to mark user online")
	}

	becameOnline, err = store.TouchOnline(ctx, "user-1", "sess-b")
	if err != nil {
		t.Fatalf("touch second session: %v", err)
	}
	if becameOnline {
		t.Fatal("expected second session not to re-mark online")
	}

	becameOffline, _, err := store.Leave(ctx, "user-1", "sess-a")
	if err != nil {
		t.Fatalf("leave first session: %v", err)
	}
	if becameOffline {
		t.Fatal("expected user to stay online with remaining session")
	}

	becameOffline, lastSeen, err := store.Leave(ctx, "user-1", "sess-b")
	if err != nil {
		t.Fatalf("leave last session: %v", err)
	}
	if !becameOffline {
		t.Fatal("expected last session to mark user offline")
	}
	if lastSeen.IsZero() {
		t.Fatal("expected last_seen timestamp")
	}

	status, err := store.Get(ctx, "user-1")
	if err != nil {
		t.Fatalf("get status: %v", err)
	}
	if status.Online {
		t.Fatal("expected user offline")
	}
	if status.LastSeen == nil || !status.LastSeen.Equal(lastSeen) {
		t.Fatalf("unexpected last_seen: %v", status.LastSeen)
	}
}

func TestLeaveUnknownSessionIsNoop(t *testing.T) {
	store := newTestStore(t)
	ctx := context.Background()

	becameOffline, _, err := store.Leave(ctx, "user-1", "missing")
	if err != nil {
		t.Fatalf("leave unknown: %v", err)
	}
	if becameOffline {
		t.Fatal("expected unknown session leave to be noop")
	}
}

func TestGetMany(t *testing.T) {
	store := newTestStore(t)
	ctx := context.Background()

	if _, err := store.TouchOnline(ctx, "online-user", "sess-1"); err != nil {
		t.Fatal(err)
	}
	if _, err := store.TouchOnline(ctx, "offline-user", "sess-2"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := store.Leave(ctx, "offline-user", "sess-2"); err != nil {
		t.Fatal(err)
	}

	statuses, err := store.GetMany(ctx, []string{"online-user", "offline-user", "never-seen"})
	if err != nil {
		t.Fatalf("get many: %v", err)
	}
	if len(statuses) != 3 {
		t.Fatalf("expected 3 statuses, got %d", len(statuses))
	}
	if !statuses[0].Online || statuses[0].LastSeen != nil {
		t.Fatalf("unexpected online status: %+v", statuses[0])
	}
	if statuses[1].Online || statuses[1].LastSeen == nil {
		t.Fatalf("unexpected offline status: %+v", statuses[1])
	}
	if statuses[2].Online || statuses[2].LastSeen != nil {
		t.Fatalf("unexpected never-seen status: %+v", statuses[2])
	}
}

func newTestStore(t *testing.T) *Store {
	t.Helper()
	server := miniredis.RunT(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	return NewStore(client)
}

func TestTouchOnlineIdempotentSession(t *testing.T) {
	store := newTestStore(t)
	ctx := context.Background()

	becameOnline, err := store.TouchOnline(ctx, "user-1", "sess-a")
	if err != nil || !becameOnline {
		t.Fatalf("first touch: becameOnline=%v err=%v", becameOnline, err)
	}
	becameOnline, err = store.TouchOnline(ctx, "user-1", "sess-a")
	if err != nil {
		t.Fatal(err)
	}
	if becameOnline {
		t.Fatal("re-adding same session must not mark online again")
	}
	// Ensure leave still works once.
	becameOffline, lastSeen, err := store.Leave(ctx, "user-1", "sess-a")
	if err != nil || !becameOffline || lastSeen.IsZero() {
		t.Fatalf("leave: offline=%v lastSeen=%v err=%v", becameOffline, lastSeen, err)
	}
}
