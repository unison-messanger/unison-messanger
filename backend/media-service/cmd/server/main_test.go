package main

import (
	"context"
	"net"
	"net/http"
	"testing"
	"time"

	"github.com/crucified999/s3-storage/internal/api"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	mediav1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/media/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"
	"google.golang.org/grpc/test/bufconn"
)

func TestServeHTTPAndGRPCUntilCanceled(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	log := logger.New()
	httpListener := bufconn.Listen(1 << 16)
	defer httpListener.Close()
	grpcListener := bufconn.Listen(1 << 16)
	defer grpcListener.Close()
	httpServer := &http.Server{Handler: api.NewHandler(nil, log, "secret", nil).Routes()}
	grpcServer := grpc.NewServer()
	mediav1.RegisterMediaServiceServer(grpcServer, api.NewGRPCHandler(nil, log, "secret"))
	stopped := make(chan error, 1)
	go func() { stopped <- serve(ctx, httpServer, httpListener, grpcServer, grpcListener) }()

	transport := &http.Transport{
		DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			return httpListener.DialContext(ctx)
		},
	}
	defer transport.CloseIdleConnections()
	client := &http.Client{Transport: transport}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://media/health", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("HTTP health: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("HTTP health status = %d, want %d", resp.StatusCode, http.StatusOK)
	}

	conn, err := grpc.NewClient("passthrough:///media",
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithContextDialer(func(ctx context.Context, _ string) (net.Conn, error) {
			return grpcListener.DialContext(ctx)
		}),
	)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	_, err = mediav1.NewMediaServiceClient(conn).Delete(ctx, &mediav1.DeleteRequest{UserId: "user-a", Key: "avatars/user-a/a.png"})
	if status.Code(err) != codes.Unauthenticated {
		t.Fatalf("gRPC delete without credentials: %v", err)
	}

	cancel()
	select {
	case err := <-stopped:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("both servers should stop when the context is canceled")
	}
}
