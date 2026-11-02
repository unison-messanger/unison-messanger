package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/layout"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
)

// ErrRevisionConflict means that different content was published using an
// existing revision. Publishers must assign a new revision when content changes.
var ErrRevisionConflict = errors.New("layout revision already identifies different content")

// Database is implemented by pgxpool.Pool, pgx.Conn and pgx.Tx.
type Database interface {
	QueryRow(context.Context, string, ...any) pgx.Row
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

// Repository persists protobuf presentation models, without a parallel API model.
type Repository struct {
	database Database
	table    string
}

func NewRepository(database Database) *Repository {
	return newRepository(database, defaultSchema)
}

func newRepository(database Database, schema string) *Repository {
	return &Repository{database: database, table: pgx.Identifier{schema, "layout_documents"}.Sanitize()}
}

func (r *Repository) Find(ctx context.Context, screen layoutv1.Screen, schemaVersion uint32, locale string) (*layoutv1.GetLayoutResponse, error) {
	screenName, err := screenKey(screen)
	if err != nil {
		return nil, err
	}
	response := &layoutv1.GetLayoutResponse{}
	var content []byte
	err = r.database.QueryRow(ctx, "SELECT schema_version, revision, locale, content FROM "+r.table+
		" WHERE screen = $1 AND schema_version = $2 AND locale = $3", screenName, schemaVersion, locale).
		Scan(&response.SchemaVersion, &response.Revision, &response.Locale, &content)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("find layout: %w", layout.ErrNotFound)
	}
	if err != nil {
		return nil, fmt.Errorf("read layout document: %w", err)
	}
	var payload proto.Message
	switch screen {
	case layoutv1.Screen_SCREEN_AUTH:
		auth := &layoutv1.AuthLayout{}
		response.Content = &layoutv1.GetLayoutResponse_Auth{Auth: auth}
		payload = auth
	case layoutv1.Screen_SCREEN_HOME:
		home := &layoutv1.HomeLayout{}
		response.Content = &layoutv1.GetLayoutResponse_Home{Home: home}
		payload = home
	}
	if err := protojson.Unmarshal(content, payload); err != nil {
		// Stored UI content can contain private drafts. Keep the document and
		// decoder detail out of errors returned through service logs or gRPC.
		return nil, fmt.Errorf("decode layout document: %w", layout.ErrInvalidContent)
	}
	if err := layout.Validate(screen, response); err != nil {
		return nil, fmt.Errorf("validate stored layout document: %w", layout.ErrInvalidContent)
	}
	return response, nil
}

// Upsert is used by explicit import/seed commands. A single conditional statement
// protects revision consistency even when concurrent publishers update one key.
func (r *Repository) Upsert(ctx context.Context, response *layoutv1.GetLayoutResponse) error {
	screenName, content, err := prepareDocument(response)
	if err != nil {
		return err
	}
	tag, err := r.database.Exec(ctx, "INSERT INTO "+r.table+` AS existing
		(screen, schema_version, locale, revision, content)
		VALUES ($1, $2, $3, $4, $5::jsonb)
		ON CONFLICT (screen, schema_version, locale) DO UPDATE
		SET revision = EXCLUDED.revision, content = EXCLUDED.content,
		    updated_at = CASE WHEN existing.revision <> EXCLUDED.revision OR existing.content <> EXCLUDED.content
		        THEN clock_timestamp() ELSE existing.updated_at END
		WHERE existing.revision <> EXCLUDED.revision OR existing.content = EXCLUDED.content`,
		screenName, response.SchemaVersion, response.Locale, response.Revision, content)
	if err != nil {
		return fmt.Errorf("publish layout document: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrRevisionConflict
	}
	return nil
}

// CreateIfAbsent initializes a missing layout and never overwrites published
// content. It returns whether a row was inserted.
func (r *Repository) CreateIfAbsent(ctx context.Context, response *layoutv1.GetLayoutResponse) (bool, error) {
	screenName, content, err := prepareDocument(response)
	if err != nil {
		return false, err
	}
	tag, err := r.database.Exec(ctx, "INSERT INTO "+r.table+`
		(screen, schema_version, locale, revision, content)
		VALUES ($1, $2, $3, $4, $5::jsonb)
		ON CONFLICT (screen, schema_version, locale) DO NOTHING`,
		screenName, response.SchemaVersion, response.Locale, response.Revision, content)
	if err != nil {
		return false, fmt.Errorf("initialize layout document: %w", err)
	}
	return tag.RowsAffected() == 1, nil
}

func prepareDocument(response *layoutv1.GetLayoutResponse) (string, []byte, error) {
	var screen layoutv1.Screen
	var payload proto.Message
	switch content := response.GetContent().(type) {
	case *layoutv1.GetLayoutResponse_Auth:
		if content == nil {
			return "", nil, fmt.Errorf("publish layout document: %w", layout.ErrInvalidContent)
		}
		screen, payload = layoutv1.Screen_SCREEN_AUTH, content.Auth
	case *layoutv1.GetLayoutResponse_Home:
		if content == nil {
			return "", nil, fmt.Errorf("publish layout document: %w", layout.ErrInvalidContent)
		}
		screen, payload = layoutv1.Screen_SCREEN_HOME, content.Home
	default:
		return "", nil, fmt.Errorf("publish layout document: %w", layout.ErrInvalidContent)
	}
	if err := layout.Validate(screen, response); err != nil {
		return "", nil, fmt.Errorf("validate layout document: %w", err)
	}
	content, err := protojson.Marshal(payload)
	if err != nil {
		return "", nil, fmt.Errorf("encode layout document: %w", layout.ErrInvalidContent)
	}
	screenName, _ := screenKey(screen)
	return screenName, content, nil
}

func screenKey(screen layoutv1.Screen) (string, error) {
	switch screen {
	case layoutv1.Screen_SCREEN_AUTH:
		return "auth", nil
	case layoutv1.Screen_SCREEN_HOME:
		return "home", nil
	default:
		return "", fmt.Errorf("unsupported stored layout screen: %w", layout.ErrInvalidContent)
	}
}
