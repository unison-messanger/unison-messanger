// Package grpcapi adapts the layout application service to its gRPC contract.
package grpcapi

import (
	"context"
	"errors"

	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/layout"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type LayoutService interface {
	GetLayout(context.Context, *layoutv1.GetLayoutRequest) (*layoutv1.GetLayoutResponse, error)
}

type Server struct {
	layoutv1.UnimplementedLayoutServiceServer
	service LayoutService
	log     logger.Logger
}

func NewServer(service LayoutService, log logger.Logger) *Server {
	return &Server{service: service, log: log}
}

func (s *Server) GetLayout(ctx context.Context, request *layoutv1.GetLayoutRequest) (*layoutv1.GetLayoutResponse, error) {
	response, err := s.service.GetLayout(ctx, request)
	if err == nil {
		return response, nil
	}
	switch {
	case errors.Is(err, context.Canceled):
		return nil, status.FromContextError(context.Canceled).Err()
	case errors.Is(err, context.DeadlineExceeded):
		return nil, status.FromContextError(context.DeadlineExceeded).Err()
	case errors.Is(err, layout.ErrInvalidRequest):
		return nil, status.Error(codes.InvalidArgument, "screen must be auth or home and schema_version must be 1")
	case errors.Is(err, layout.ErrNotFound):
		return nil, status.Error(codes.NotFound, "layout is not published")
	case errors.Is(err, layout.ErrInvalidContent):
		s.logError(request, err)
		return nil, status.Error(codes.Internal, "published layout is invalid")
	case errors.Is(err, layout.ErrUnavailable):
		s.logError(request, err)
		return nil, status.Error(codes.Unavailable, "layout storage is unavailable")
	default:
		s.logError(request, err)
		return nil, status.Error(codes.Internal, "could not load layout")
	}
}

func (s *Server) logError(request *layoutv1.GetLayoutRequest, err error) {
	if s.log != nil {
		s.log.Error("GetLayout failed", "screen", request.GetScreen().String(), "schema_version", request.GetSchemaVersion(), "error", err)
	}
}
