package grpc_lib

import (
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

var (
	ErrCanceled             = status.Error(codes.Canceled, "request canceled")
	ErrDeadlineExceeded     = status.Error(codes.DeadlineExceeded, "request deadline exceeded")
	ErrInvalidInput         = status.Error(codes.InvalidArgument, "invalid request")
	ErrInvalidCredentials   = status.Error(codes.Unauthenticated, "invalid or expired credentials")
	ErrOTPRateLimited       = status.Error(codes.ResourceExhausted, "OTP can be requested once per minute")
	ErrAccountNotFound      = status.Error(codes.NotFound, "account not found")
	ErrAccountAlreadyExists = status.Error(codes.AlreadyExists, "account already exists")
)
