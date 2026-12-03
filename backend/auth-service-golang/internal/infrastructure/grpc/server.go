package grpcserver

import (
	"context"
	"errors"
	"fmt"
	"net"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	authv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1"
	moderationv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/moderation/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/reflection"
)

type GRPCServer struct {
	server   *grpc.Server
	listener net.Listener
	logger   logger.Logger
}

func NewGRPCServer(address string, service auth.Application, options ...grpc.ServerOption) (*GRPCServer, error) {
	if service == nil {
		return nil, errors.New("create grpc server: auth service is required")
	}
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return nil, fmt.Errorf("listen for grpc: %w", err)
	}

	server := grpc.NewServer(options...)
	log := logger.NewText("[GRPCServer]")
	authv1.RegisterAuthServiceServer(server, auth.NewController(service, log))
	reflection.Register(server)
	return &GRPCServer{server: server, listener: listener, logger: log}, nil
}

func (s *GRPCServer) RegisterModeration(controller moderationv1.ModerationServiceServer) {
	moderationv1.RegisterModerationServiceServer(s.server, controller)
}

func (s *GRPCServer) Start() error {
	s.logger.Info("grpc server is running", "address", s.listener.Addr().String())
	err := s.server.Serve(s.listener)
	if err == nil || errors.Is(err, grpc.ErrServerStopped) || errors.Is(err, net.ErrClosed) || errors.Is(err, context.Canceled) {
		return nil
	}
	s.logger.Error("grpc server failed to serve", "error", err)
	return err
}

func (s *GRPCServer) Stop(ctx context.Context) error {
	defer s.listener.Close()
	done := make(chan struct{})
	go func() {
		s.server.GracefulStop()
		close(done)
	}()

	select {
	case <-done:
		s.logger.Info("grpc server stopped")
		return nil
	case <-ctx.Done():
		// gRPC shutdown can wait for handshakes or handlers even after Stop.
		go s.server.Stop()
		s.logger.Error("grpc server failed to stop", "error", ctx.Err())
		return ctx.Err()
	}
}
