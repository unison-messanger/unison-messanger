package auth

import (
	"context"
	"errors"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	authv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1"
	"google.golang.org/genproto/googleapis/rpc/errdetails"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/types/known/durationpb"
)

// Application describes the application operations exposed by the transport.
type Application interface {
	SendOTP(ctx context.Context, region, phone string) error
	VerifyOTP(ctx context.Context, phone, code string) (TokenPair, error)
	Refresh(ctx context.Context, refresh string) (TokenPair, error)
	Logout(ctx context.Context, access, refresh string) error
}

// Controller adapts the auth application to the shared gRPC contract.
type Controller struct {
	authv1.UnimplementedAuthServiceServer
	service Application
	logger  logger.Logger
}

func NewController(service Application, log logger.Logger) *Controller {
	return &Controller{service: service, logger: log}
}

func (h *Controller) SendOtp(ctx context.Context, request *authv1.SendOtpRequest) (*authv1.SendOtpResponse, error) {
	if err := h.service.SendOTP(ctx, request.GetRegion(), request.GetPhone()); err != nil {
		return nil, h.rpcError("SendOtp", err)
	}
	return &authv1.SendOtpResponse{Ok: true}, nil
}

func (h *Controller) VerifyOtp(ctx context.Context, request *authv1.VerifyOtpRequest) (*authv1.VerifyOtpResponse, error) {
	pair, err := h.service.VerifyOTP(ctx, request.GetPhone(), request.GetCode())
	if err != nil {
		return nil, h.rpcError("VerifyOtp", err)
	}
	return &authv1.VerifyOtpResponse{AccessToken: pair.AccessToken, RefreshToken: pair.RefreshToken}, nil
}

func (h *Controller) Refresh(ctx context.Context, request *authv1.RefreshRequest) (*authv1.RefreshResponse, error) {
	pair, err := h.service.Refresh(ctx, request.GetRefreshToken())
	if err != nil {
		return nil, h.rpcError("Refresh", err)
	}
	return &authv1.RefreshResponse{AccessToken: pair.AccessToken, RefreshToken: pair.RefreshToken}, nil
}

func (h *Controller) Logout(ctx context.Context, request *authv1.LogoutRequest) (*authv1.LogoutResponse, error) {
	if err := h.service.Logout(ctx, request.GetAccessToken(), request.GetRefreshToken()); err != nil {
		return nil, h.rpcError("Logout", err)
	}
	return &authv1.LogoutResponse{Ok: true}, nil
}

func (h *Controller) rpcError(method string, err error) error {
	switch {
	case errors.Is(err, context.Canceled):
		return status.Error(codes.Canceled, "request canceled")
	case errors.Is(err, context.DeadlineExceeded):
		return status.Error(codes.DeadlineExceeded, "request deadline exceeded")
	case errors.Is(err, ErrInvalidInput):
		return status.Error(codes.InvalidArgument, "invalid request")
	case errors.Is(err, domain.ErrInvalidCredentials):
		return status.Error(codes.Unauthenticated, "invalid or expired credentials")
	case errors.Is(err, domain.ErrOTPRateLimited):
		var limited *domain.OTPRateLimitError
		if errors.As(err, &limited) {
			rpcStatus := status.New(codes.ResourceExhausted, limited.Error())
			withRetry, detailErr := rpcStatus.WithDetails(&errdetails.RetryInfo{RetryDelay: durationpb.New(limited.RetryAfter)})
			if detailErr == nil {
				return withRetry.Err()
			}
			return rpcStatus.Err()
		}
		return status.Error(codes.ResourceExhausted, "OTP can be requested once per minute")
	case errors.Is(err, domain.ErrAccountNotFound):
		return status.Error(codes.NotFound, "account not found")
	case errors.Is(err, domain.ErrAccountAlreadyExists):
		return status.Error(codes.AlreadyExists, "account already exists")
	default:
		h.logger.Error("auth RPC failed", "method", method, "error", err)
		return status.Error(codes.Internal, "authentication service failed")
	}
}
