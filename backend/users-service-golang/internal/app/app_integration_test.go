package app

import (
	"context"
	"net"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/common-go/token"
	mediav1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/media/v1"
	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/media"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/postgres"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/proto"
)

func TestUsersGRPCLifecycle(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	repo := repository.New(integrationPool(t, ctx))
	mediaServer := &testMediaServer{objects: make(map[string]struct{})}
	mediaClient, err := media.NewMediaService(serveTestMedia(t, mediaServer), "https://media.example.test", testMediaSecret)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = mediaClient.Close() })

	log := logger.New()
	server, err := newServer("127.0.0.1:0", repo, mediaClient, log)
	if err != nil {
		t.Fatal(err)
	}
	serverCtx, stop := context.WithCancel(context.Background())
	t.Cleanup(startMediaDeletionWorker(serverCtx, repo, mediaClient, log))
	stopped := make(chan error, 1)
	go func() { stopped <- server.Start(serverCtx, time.Second) }()
	t.Cleanup(func() {
		stop()
		if err := <-stopped; err != nil {
			t.Error(err)
		}
	})
	connection, err := grpc.NewClient(server.Addr().String(), grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = connection.Close() })
	client := usersv1.NewUsersServiceClient(connection)

	const userID = "integration-user"
	getRequest := &usersv1.GetUserRequest{UserId: userID}
	_, err = client.GetUser(ctx, getRequest)
	requireRPCCode(t, err, codes.NotFound)
	create := &usersv1.CreateProfileRequest{
		UserId: userID, Username: "marina", DisplayName: "Marina S", Bio: proto.String("Initial bio"),
	}
	created, err := client.CreateProfile(ctx, create)
	if err != nil || created.GetUsername() != "marina" || created.GetBio() != "Initial bio" {
		t.Fatalf("create profile = %v, %v", created, err)
	}
	_, err = client.CreateProfile(ctx, create)
	requireRPCCode(t, err, codes.AlreadyExists)
	_, err = client.CreateProfile(ctx, &usersv1.CreateProfileRequest{
		UserId: "searching-user", Username: "marina2", DisplayName: "Marina L",
	})
	if err != nil {
		t.Fatal(err)
	}
	results, err := client.SearchUsers(ctx, &usersv1.SearchUsersRequest{UserId: "searching-user", Query: " MARINA "})
	if err != nil || len(results.GetItems()) != 1 || results.GetItems()[0].GetId() != userID {
		t.Fatalf("search profiles = %v, %v", results, err)
	}
	updated, err := client.UpdateProfile(ctx, &usersv1.UpdateProfileRequest{UserId: userID, Bio: proto.String("")})
	if err != nil || updated.GetBio() != "" || updated.GetUsername() != "marina" {
		t.Fatalf("update profile = %v, %v", updated, err)
	}

	settingsRequest := &usersv1.GetSettingsRequest{UserId: userID}
	defaults, err := client.GetSettings(ctx, settingsRequest)
	if err != nil || defaults.GetLocaleLanguage() != "SYSTEM" || defaults.GetPhone() != "EVERYBODY" {
		t.Fatalf("default settings = %v, %v", defaults, err)
	}
	settings, err := client.UpdateSettings(ctx, &usersv1.UpdateSettingsRequest{
		UserId: userID, LocaleLanguage: proto.String("ru"), Phone: proto.String("NOBODY"),
	})
	if err != nil || settings.GetLocaleLanguage() != "ru" || settings.GetPhone() != "NOBODY" || settings.GetTheme() != defaults.GetTheme() {
		t.Fatalf("update settings = %v, %v", settings, err)
	}
	stored, err := client.GetSettings(ctx, settingsRequest)
	if err != nil || !proto.Equal(stored, settings) {
		t.Fatalf("persisted settings = %v, %v", stored, err)
	}

	// Exercise both gRPC legs above their default 4 MiB receive limit.
	image := make([]byte, 5<<20)
	copy(image, []byte{0xff, 0xd8, 0xff, 0xe0})
	upload := &usersv1.UploadAvatarRequest{UserId: userID, Filename: "avatar.jpg", MimeType: "image/jpeg", Content: image}
	first, err := client.UploadAvatar(ctx, upload)
	if err != nil || len(first.GetAvatars()) != 1 || !strings.HasPrefix(first.GetAvatars()[0].GetUrl(), "https://media.example.test/files/avatars/"+userID+"/") {
		t.Fatalf("first upload = %v, %v", first, err)
	}
	upload.Content = image[:4]
	second, err := client.UploadAvatar(ctx, upload)
	if err != nil || len(second.GetAvatars()) != 2 || second.GetAvatars()[0].GetId() != first.GetAvatars()[0].GetId() {
		t.Fatalf("second upload = %v, %v", second, err)
	}
	upload.Filename = "ambiguous.jpg"
	_, err = client.UploadAvatar(ctx, upload)
	requireRPCCode(t, err, codes.Unavailable)
	if count := mediaServer.objectCount(); count != 2 {
		t.Fatalf("object count after upload recovery = %d, want 2", count)
	}

	deleteAvatar := &usersv1.DeleteAvatarRequest{UserId: "searching-user", AvatarId: second.GetAvatars()[1].GetId()}
	_, err = client.DeleteAvatar(ctx, deleteAvatar)
	requireRPCCode(t, err, codes.NotFound)
	deleteAvatar.UserId = userID
	profile, err := client.DeleteAvatar(ctx, deleteAvatar)
	if err != nil || len(profile.GetAvatars()) != 1 || !proto.Equal(profile.GetAvatars()[0], first.GetAvatars()[0]) {
		t.Fatalf("delete current avatar = %v, %v", profile, err)
	}
	waitForObjectCount(t, ctx, mediaServer, 1)
	upload.Filename = "avatar.jpg"
	if _, err := client.UploadAvatar(ctx, upload); err != nil {
		t.Fatal(err)
	}
	mediaServer.mu.Lock()
	mediaServer.failDelete = true
	mediaServer.mu.Unlock()
	deleted, err := client.DeleteProfile(ctx, &usersv1.DeleteProfileRequest{UserId: userID})
	if err != nil || !deleted.GetOk() {
		t.Fatalf("delete profile = %v, %v", deleted, err)
	}
	_, err = client.GetUser(ctx, getRequest)
	requireRPCCode(t, err, codes.NotFound)
	_, err = client.GetSettings(ctx, settingsRequest)
	requireRPCCode(t, err, codes.NotFound)
	waitForObjectCount(t, ctx, mediaServer, 0)
}

func waitForObjectCount(t *testing.T, ctx context.Context, server *testMediaServer, want int) {
	t.Helper()
	ticker := time.NewTicker(50 * time.Millisecond)
	defer ticker.Stop()
	for count := server.objectCount(); count != want; count = server.objectCount() {
		select {
		case <-ctx.Done():
			t.Fatalf("media object count = %d, want %d: %v", count, want, ctx.Err())
		case <-ticker.C:
		}
	}
}

func requireRPCCode(t *testing.T, err error, want codes.Code) {
	t.Helper()
	if status.Code(err) != want {
		t.Fatalf("RPC error = %v, want %s", err, want)
	}
}

func integrationPool(t *testing.T, ctx context.Context) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv("USERS_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("USERS_TEST_DATABASE_URL is required for PostgreSQL integration")
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	admin, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(admin.Close)
	schema := "users_app_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	identifier := pgx.Identifier{schema}.Sanitize()
	if _, err := admin.Exec(ctx, "CREATE SCHEMA "+identifier); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanup, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if _, err := admin.Exec(cleanup, "DROP SCHEMA "+identifier+" CASCADE"); err != nil {
			t.Error(err)
		}
	})
	poolCfg := cfg.Copy()
	poolCfg.ConnConfig.RuntimeParams["search_path"] = schema
	pool, err := pgxpool.NewWithConfig(ctx, poolCfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := postgres.ApplyMigrations(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if err := postgres.CheckSchema(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return pool
}

const testMediaSecret = "users-test-media-secret"

type testMediaServer struct {
	mediav1.UnimplementedMediaServiceServer
	mu         sync.Mutex
	objects    map[string]struct{}
	failDelete bool
}

func serveTestMedia(t *testing.T, handler *testMediaServer) string {
	t.Helper()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	server := grpc.NewServer(grpc.MaxRecvMsgSize(domain.MaxAvatarSize + (4 << 10)))
	mediav1.RegisterMediaServiceServer(server, handler)
	go func() { _ = server.Serve(listener) }()
	t.Cleanup(server.Stop)
	return listener.Addr().String()
}

func (m *testMediaServer) Upload(ctx context.Context, request *mediav1.UploadRequest) (*mediav1.UploadResponse, error) {
	if err := authorizeTestMedia(ctx, request.GetUserId(), request.GetKey()); err != nil {
		return nil, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.objects[request.GetKey()] = struct{}{}
	if request.GetFilename() == "ambiguous.jpg" {
		return nil, status.Error(codes.Unavailable, "response lost after object upload")
	}
	return &mediav1.UploadResponse{Key: request.GetKey()}, nil
}

func (m *testMediaServer) Delete(ctx context.Context, request *mediav1.DeleteRequest) (*mediav1.DeleteResponse, error) {
	if err := authorizeTestMedia(ctx, request.GetUserId(), request.GetKey()); err != nil {
		return nil, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.failDelete {
		m.failDelete = false
		return nil, status.Error(codes.Unavailable, "temporary delete failure")
	}
	delete(m.objects, request.GetKey())
	return &mediav1.DeleteResponse{}, nil
}

func (m *testMediaServer) objectCount() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return len(m.objects)
}

func authorizeTestMedia(ctx context.Context, userID, key string) error {
	headers := metadata.ValueFromIncomingContext(ctx, "authorization")
	if len(headers) != 1 {
		return status.Error(codes.Unauthenticated, "missing authorization")
	}
	var claims struct {
		UserID string `json:"userId"`
		Scope  string `json:"scope"`
		jwt.RegisteredClaims
	}
	if err := token.Verify(token.Bearer(headers[0]), []byte(testMediaSecret), &claims, jwt.WithExpirationRequired()); err != nil {
		return status.Error(codes.Unauthenticated, "invalid authorization")
	}
	if claims.UserID != userID || claims.Scope != "media:service" || !strings.HasPrefix(key, "avatars/"+userID+"/") {
		return status.Error(codes.PermissionDenied, "invalid object owner")
	}
	return nil
}
