// Command auth-server serves deterministic responses for cross-language contract tests.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"os"

	authv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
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

func run() error {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return fmt.Errorf("listen: %w", err)
	}
	defer listener.Close()

	server := grpc.NewServer()
	authv1.RegisterAuthServiceServer(server, &authServer{})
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
