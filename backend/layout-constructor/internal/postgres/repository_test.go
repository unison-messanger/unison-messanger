package postgres

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/layout"
	"google.golang.org/protobuf/encoding/protojson"
)

type rowFunc func(...any) error

func (f rowFunc) Scan(dest ...any) error { return f(dest...) }

type repositoryDatabase struct {
	query func(context.Context, string, ...any) pgx.Row
	exec  func(context.Context, string, ...any) (pgconn.CommandTag, error)
}

func (db repositoryDatabase) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	return db.query(ctx, sql, args...)
}

func (db repositoryDatabase) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	return db.exec(ctx, sql, args...)
}

func TestFindRejectsCorruptStoredContent(t *testing.T) {
	for _, content := range []string{
		`{"unknownDraftField":"private stored text"}`,
		`{}`,
		`{"bottomNavigation":{"items":[]}}`,
	} {
		t.Run(content, func(t *testing.T) {
			db := repositoryDatabase{query: func(context.Context, string, ...any) pgx.Row {
				return rowFunc(func(dest ...any) error {
					*dest[0].(*uint32) = 1
					*dest[1].(*string) = "home-en-1"
					*dest[2].(*string) = "en"
					*dest[3].(*[]byte) = []byte(content)
					return nil
				})
			}}
			response, err := NewRepository(db).Find(context.Background(), layoutv1.Screen_SCREEN_HOME, 1, "en")
			if response != nil || !errors.Is(err, layout.ErrInvalidContent) {
				t.Fatalf("Find = %v, %v; want nil, ErrInvalidContent", response, err)
			}
			if strings.Contains(err.Error(), "private stored text") {
				t.Fatal("stored document leaked into error")
			}
		})
	}
}

func TestFindMapsMissingDocumentAndPreservesDatabaseErrors(t *testing.T) {
	failure := errors.New("database temporarily unavailable")
	for _, cause := range []error{pgx.ErrNoRows, failure, context.Canceled} {
		db := repositoryDatabase{query: func(context.Context, string, ...any) pgx.Row {
			return rowFunc(func(...any) error { return cause })
		}}
		response, err := NewRepository(db).Find(context.Background(), layoutv1.Screen_SCREEN_HOME, 1, "ru")
		want := cause
		if errors.Is(cause, pgx.ErrNoRows) {
			want = layout.ErrNotFound
		}
		if response != nil || !errors.Is(err, want) {
			t.Fatalf("Find = %v, %v; want nil, %v", response, err, want)
		}
	}
}

func TestPublishRejectsInvalidContentBeforeWriting(t *testing.T) {
	db := repositoryDatabase{exec: func(context.Context, string, ...any) (pgconn.CommandTag, error) {
		t.Fatal("invalid layout reached PostgreSQL")
		return pgconn.CommandTag{}, nil
	}}
	for _, response := range []*layoutv1.GetLayoutResponse{nil, {}, {Content: &layoutv1.GetLayoutResponse_Home{}}} {
		if err := NewRepository(db).Upsert(context.Background(), response); !errors.Is(err, layout.ErrInvalidContent) {
			t.Fatalf("Upsert error = %v, want ErrInvalidContent", err)
		}
		if created, err := NewRepository(db).CreateIfAbsent(context.Background(), response); created || !errors.Is(err, layout.ErrInvalidContent) {
			t.Fatalf("CreateIfAbsent = %v, %v; want false, ErrInvalidContent", created, err)
		}
	}
}

func TestUpsertReturnsRevisionConflict(t *testing.T) {
	db := repositoryDatabase{exec: func(context.Context, string, ...any) (pgconn.CommandTag, error) {
		return pgconn.NewCommandTag("INSERT 0 0"), nil
	}}
	if err := NewRepository(db).Upsert(context.Background(), fixture(t, "en", "home")); !errors.Is(err, ErrRevisionConflict) {
		t.Fatalf("Upsert error = %v, want ErrRevisionConflict", err)
	}
}

func fixture(t *testing.T, locale, screen string) *layoutv1.GetLayoutResponse {
	t.Helper()
	content, err := os.ReadFile(filepath.Join("..", "..", "..", "contracts", "layouts", "v1", "examples", locale, screen+".json"))
	if err != nil {
		t.Fatal(err)
	}
	response := &layoutv1.GetLayoutResponse{}
	if err := protojson.Unmarshal(content, response); err != nil {
		t.Fatal(err)
	}
	return response
}
