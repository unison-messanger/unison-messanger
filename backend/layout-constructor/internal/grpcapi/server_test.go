package grpcapi

import (
	"context"
	"errors"
	"fmt"
	"net"
	"strings"
	"testing"
	"time"

	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/layout"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"
	"google.golang.org/grpc/test/bufconn"
	"google.golang.org/protobuf/proto"
)

type serviceFunc func(context.Context, *layoutv1.GetLayoutRequest) (*layoutv1.GetLayoutResponse, error)

func (f serviceFunc) GetLayout(ctx context.Context, request *layoutv1.GetLayoutRequest) (*layoutv1.GetLayoutResponse, error) {
	return f(ctx, request)
}

func clientFor(t *testing.T, service LayoutService) layoutv1.LayoutServiceClient {
	t.Helper()
	listener := bufconn.Listen(1024 * 1024)
	server := grpc.NewServer()
	layoutv1.RegisterLayoutServiceServer(server, NewServer(service, nil))
	t.Cleanup(func() {
		server.Stop()
		_ = listener.Close()
	})
	go func() {
		if err := server.Serve(listener); err != nil && !errors.Is(err, grpc.ErrServerStopped) {
			t.Errorf("Serve: %v", err)
		}
	}()
	connection, err := grpc.NewClient("passthrough:///layout-test",
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithContextDialer(func(context.Context, string) (net.Conn, error) { return listener.Dial() }),
	)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = connection.Close() })
	return layoutv1.NewLayoutServiceClient(connection)
}

func TestGetLayoutOverGRPC(t *testing.T) {
	wantRequest := &layoutv1.GetLayoutRequest{Screen: layoutv1.Screen_SCREEN_AUTH, SchemaVersion: 1, Locale: "ru-RU"}
	wantResponse := &layoutv1.GetLayoutResponse{
		SchemaVersion: 1, Revision: "auth-ru-1", Locale: "ru",
		Content: &layoutv1.GetLayoutResponse_Auth{Auth: &layoutv1.AuthLayout{PageTitle: "Вход | Unison"}},
	}
	client := clientFor(t, serviceFunc(func(_ context.Context, request *layoutv1.GetLayoutRequest) (*layoutv1.GetLayoutResponse, error) {
		if !proto.Equal(request, wantRequest) {
			t.Errorf("request = %v, want %v", request, wantRequest)
		}
		return wantResponse, nil
	}))
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	response, err := client.GetLayout(ctx, wantRequest)
	if err != nil || !proto.Equal(response, wantResponse) {
		t.Fatalf("GetLayout = %v, %v", response, err)
	}
}

func TestGetLayoutGRPCErrorMappingDoesNotExposeStorageDetails(t *testing.T) {
	const secret = "postgres://admin:password@private-db/layouts"
	for _, tc := range []struct {
		name string
		err  error
		code codes.Code
	}{
		{"invalid request", fmt.Errorf("%w: %s", layout.ErrInvalidRequest, secret), codes.InvalidArgument},
		{"not found", fmt.Errorf("%w: %s", layout.ErrNotFound, secret), codes.NotFound},
		{"invalid content", fmt.Errorf("%w: %s", layout.ErrInvalidContent, secret), codes.Internal},
		{"storage outage", fmt.Errorf("%w: %s", layout.ErrUnavailable, secret), codes.Unavailable},
		{"unexpected", errors.New(secret), codes.Internal},
		{"canceled", fmt.Errorf("%w: %s", context.Canceled, secret), codes.Canceled},
		{"deadline", fmt.Errorf("%w: %s", context.DeadlineExceeded, secret), codes.DeadlineExceeded},
	} {
		t.Run(tc.name, func(t *testing.T) {
			client := clientFor(t, serviceFunc(func(context.Context, *layoutv1.GetLayoutRequest) (*layoutv1.GetLayoutResponse, error) {
				return nil, tc.err
			}))
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			response, err := client.GetLayout(ctx, &layoutv1.GetLayoutRequest{Screen: layoutv1.Screen_SCREEN_AUTH, SchemaVersion: 1})
			if response != nil || status.Code(err) != tc.code {
				t.Fatalf("GetLayout = %v, %v; want code %v", response, err, tc.code)
			}
			// Context errors are standardized as well: wrapped transport causes
			// must not leak connection strings from application errors.
			if strings.Contains(err.Error(), secret) {
				t.Fatalf("gRPC error leaked internal details: %v", err)
			}
		})
	}
}
