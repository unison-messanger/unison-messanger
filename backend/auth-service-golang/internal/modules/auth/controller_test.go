package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"google.golang.org/genproto/googleapis/rpc/errdetails"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func TestControllerReportsRemainingOTPCooldown(t *testing.T) {
	handler := NewController(&controllerStub{err: &domain.OTPRateLimitError{RetryAfter: 43 * time.Second}}, logger.NewText("test"))
	_, err := handler.SendOtp(context.Background(), nil)
	rpcStatus := status.Convert(err)
	if rpcStatus.Code() != codes.ResourceExhausted || rpcStatus.Message() != "OTP can be requested once per minute. Retry after 43 seconds" {
		t.Fatalf("unexpected cooldown error: %v", err)
	}
	details := rpcStatus.Details()
	if len(details) != 1 {
		t.Fatalf("retry details = %v", details)
	}
	retry, ok := details[0].(*errdetails.RetryInfo)
	if !ok || retry.RetryDelay.AsDuration() != 43*time.Second {
		t.Fatalf("retry delay = %v", details[0])
	}
}

type controllerStub struct{ err error }

func (s *controllerStub) SendOTP(context.Context, string, string) error { return s.err }
func (s *controllerStub) VerifyOTP(context.Context, string, string) (TokenPair, error) {
	return TokenPair{}, s.err
}
func (s *controllerStub) Refresh(context.Context, string) (TokenPair, error) {
	return TokenPair{}, s.err
}
func (s *controllerStub) Logout(context.Context, string, string) error { return s.err }

func TestAuthMethodsMapErrors(t *testing.T) {
	for _, tt := range []struct {
		name string
		err  error
		code codes.Code
	}{
		{name: "invalid input", err: ErrInvalidInput, code: codes.InvalidArgument},
		{name: "credentials", err: domain.ErrInvalidCredentials, code: codes.Unauthenticated},
		{name: "rate limited", err: domain.ErrOTPRateLimited, code: codes.ResourceExhausted},
		{name: "not found", err: domain.ErrAccountNotFound, code: codes.NotFound},
		{name: "already exists", err: domain.ErrAccountAlreadyExists, code: codes.AlreadyExists},
		{name: "canceled", err: context.Canceled, code: codes.Canceled},
		{name: "deadline", err: context.DeadlineExceeded, code: codes.DeadlineExceeded},
		{name: "internal", err: errors.New("private database failure"), code: codes.Internal},
	} {
		t.Run(tt.name, func(t *testing.T) {
			service := &controllerStub{err: fmt.Errorf("service operation: %w", tt.err)}
			var output bytes.Buffer
			handler := &Controller{service: service, logger: logger.NewWithHandler(slog.NewJSONHandler(&output, nil))}
			for _, method := range []struct {
				name string
				call func() error
			}{
				{name: "SendOtp", call: func() error { _, err := handler.SendOtp(context.Background(), nil); return err }},
				{name: "VerifyOtp", call: func() error { _, err := handler.VerifyOtp(context.Background(), nil); return err }},
				{name: "Refresh", call: func() error { _, err := handler.Refresh(context.Background(), nil); return err }},
				{name: "Logout", call: func() error { _, err := handler.Logout(context.Background(), nil); return err }},
			} {
				t.Run(method.name, func(t *testing.T) {
					err := method.call()
					if status.Code(err) != tt.code {
						t.Fatalf("RPC error = %v, want %s", err, tt.code)
					}
					if tt.code == codes.Internal && status.Convert(err).Message() != "authentication service failed" {
						t.Fatalf("internal RPC error exposed service details: %v", err)
					}
				})
			}
			records := readTestLogs(t, &output)
			if tt.code == codes.Internal {
				if len(records) != 4 {
					t.Fatalf("unexpected failure log count = %d, want one per RPC", len(records))
				}
			} else if len(records) != 0 {
				t.Fatalf("expected application errors were logged: %v", records)
			}
		})
	}
}

type testLogRecord struct {
	Level   string `json:"level"`
	Message string `json:"msg"`
	Error   string `json:"error"`
}

func readTestLogs(t *testing.T, output *bytes.Buffer) []testLogRecord {
	t.Helper()
	decoder := json.NewDecoder(bytes.NewReader(output.Bytes()))
	var records []testLogRecord
	for {
		var record testLogRecord
		if err := decoder.Decode(&record); errors.Is(err, io.EOF) {
			return records
		} else if err != nil {
			t.Fatalf("decode server log: %v", err)
		}
		records = append(records, record)
	}
}
