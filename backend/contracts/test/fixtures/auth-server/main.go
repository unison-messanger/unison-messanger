// Command auth-server serves deterministic responses for cross-language contract tests.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"strings"

	authv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1"
	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/encoding/protojson"
)

type authServer struct {
	authv1.UnimplementedAuthServiceServer
}

func (*authServer) SendOtp(_ context.Context, req *authv1.SendOtpRequest) (*authv1.SendOtpResponse, error) {
	if req.Region != "RU" || req.Phone != "+79990000000" {
		return nil, status.Error(codes.InvalidArgument, "unexpected SendOtp region or phone")
	}
	return &authv1.SendOtpResponse{Ok: true}, nil
}

func (*authServer) VerifyOtp(_ context.Context, req *authv1.VerifyOtpRequest) (*authv1.VerifyOtpResponse, error) {
	if req.Phone != "+79990000000" || req.Code != "012345" {
		return nil, status.Error(codes.InvalidArgument, "unexpected VerifyOtp phone or code")
	}
	return &authv1.VerifyOtpResponse{AccessToken: "access", RefreshToken: "refresh"}, nil
}

func (*authServer) Refresh(_ context.Context, req *authv1.RefreshRequest) (*authv1.RefreshResponse, error) {
	if req.RefreshToken != "refresh" {
		return nil, status.Error(codes.InvalidArgument, "unexpected Refresh refresh_token")
	}
	return &authv1.RefreshResponse{AccessToken: "new-access", RefreshToken: "new-refresh"}, nil
}

func (*authServer) Logout(_ context.Context, req *authv1.LogoutRequest) (*authv1.LogoutResponse, error) {
	if req.AccessToken != "new-access" || req.RefreshToken != "new-refresh" {
		return nil, status.Error(codes.InvalidArgument, "unexpected Logout access_token or refresh_token")
	}
	return &authv1.LogoutResponse{}, nil
}

type layoutServer struct {
	layoutv1.UnimplementedLayoutServiceServer
	fixturesDir string
}

func (s *layoutServer) GetLayout(_ context.Context, req *layoutv1.GetLayoutRequest) (*layoutv1.GetLayoutResponse, error) {
	if req.SchemaVersion != 1 {
		return nil, status.Error(codes.InvalidArgument, "unsupported layout schema version")
	}
	var screen string
	switch req.Screen {
	case layoutv1.Screen_SCREEN_AUTH:
		screen = "auth"
	case layoutv1.Screen_SCREEN_HOME:
		screen = "home"
	default:
		return nil, status.Error(codes.InvalidArgument, "unsupported layout screen")
	}
	// This deterministic fixture demonstrates locale handling; the real service is separate.
	locale := strings.SplitN(strings.ToLower(strings.TrimSpace(req.Locale)), "-", 2)[0]
	if locale != "ru" && locale != "en" {
		locale = "ru"
	}
	fixture, err := os.ReadFile(filepath.Join(s.fixturesDir, locale, screen+".json"))
	if err != nil {
		return nil, status.Errorf(codes.Internal, "read layout fixture: %v", err)
	}
	response := new(layoutv1.GetLayoutResponse)
	if err := protojson.Unmarshal(fixture, response); err != nil {
		return nil, status.Errorf(codes.Internal, "decode layout fixture: %v", err)
	}
	return response, nil
}

func run() error {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return fmt.Errorf("listen: %w", err)
	}
	defer listener.Close()

	server := grpc.NewServer()
	authv1.RegisterAuthServiceServer(server, &authServer{})
	layoutv1.RegisterLayoutServiceServer(server, &layoutServer{fixturesDir: os.Getenv("LAYOUT_FIXTURES_DIR")})
	if err := json.NewEncoder(os.Stdout).Encode(struct {
		Address string `json:"address"`
	}{Address: listener.Addr().String()}); err != nil {
		return fmt.Errorf("write server address: %w", err)
	}
	if err := server.Serve(listener); err != nil && !errors.Is(err, grpc.ErrServerStopped) {
		return fmt.Errorf("serve: %w", err)
	}
	return nil
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
