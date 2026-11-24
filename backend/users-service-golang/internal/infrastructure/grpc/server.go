package grpcserver

import (
	"context"
	"errors"
	"fmt"
	"net"
	"time"

	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"google.golang.org/grpc"
	"google.golang.org/grpc/reflection"
)

type GRPCServer struct {
	server   *grpc.Server
	listener net.Listener
}

func NewGRPCServer(address string, service usersv1.UsersServiceServer) (*GRPCServer, error) {
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return nil, fmt.Errorf("listen for gRPC on %s: %w", address, err)
	}

	server := grpc.NewServer(grpc.MaxRecvMsgSize(domain.MaxAvatarSize + (4 << 10)))
	usersv1.RegisterUsersServiceServer(server, service)
	reflection.Register(server)
	return &GRPCServer{server: server, listener: listener}, nil
}

func (s *GRPCServer) Addr() net.Addr {
	return s.listener.Addr()
}

// Start serves gRPC until the context is canceled or the listener fails.
func (s *GRPCServer) Start(ctx context.Context, shutdownTimeout time.Duration) error {
	defer s.listener.Close()

	serveErr := make(chan error, 1)
	go func() { serveErr <- s.server.Serve(s.listener) }()

	var err error
	select {
	case <-ctx.Done():
	case err = <-serveErr:
		if err != nil {
			err = fmt.Errorf("serve gRPC: %w", err)
		}
	}
	return errors.Join(err, s.stop(shutdownTimeout))
}

func (s *GRPCServer) stop(timeout time.Duration) error {
	done := make(chan struct{})
	go func() {
		s.server.GracefulStop()
		close(done)
	}()

	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case <-done:
		return nil
	case <-timer.C:
		// Stop can wait for a stalled connection handshake.
		go s.server.Stop()
		return fmt.Errorf("stop gRPC: %w", context.DeadlineExceeded)
	}
}
