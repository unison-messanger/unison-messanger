package grpcserver

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"reflect"
	"testing"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	authv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
	reflectionv1 "google.golang.org/grpc/reflection/grpc_reflection_v1"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/proto"
)

const testTimeout = 5 * time.Second

func newTestServer(t *testing.T, options ...grpc.ServerOption) (*GRPCServer, <-chan error) {
	t.Helper()
	return newAuthTestServer(t, &stubAuthService{}, options...)
}

func newAuthTestServer(t *testing.T, service auth.Application, options ...grpc.ServerOption) (*GRPCServer, <-chan error) {
	t.Helper()
	server, err := NewGRPCServer("127.0.0.1:0", service, options...)
	if err != nil {
		t.Fatalf("create server: %v", err)
	}
	serveErr := make(chan error, 1)
	serveDone := make(chan struct{})
	go func() {
		serveErr <- server.Start()
		close(serveDone)
	}()
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), testTimeout)
		defer cancel()
		if err := server.Stop(ctx); err != nil {
			t.Errorf("stop server: %v", err)
		}
		select {
		case <-serveDone:
		case <-ctx.Done():
			t.Error("server did not stop during cleanup")
		}
	})
	return server, serveErr
}

func newTestClient(t *testing.T, address string) authv1.AuthServiceClient {
	t.Helper()
	conn, err := grpc.NewClient(address, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		t.Fatalf("create client: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	return authv1.NewAuthServiceClient(conn)
}

func awaitServe(t *testing.T, serveErr <-chan error) {
	t.Helper()
	select {
	case err := <-serveErr:
		if err != nil {
			t.Errorf("serve returned an error after shutdown: %v", err)
		}
	case <-time.After(testTimeout):
		t.Fatal("server did not stop")
	}
}

func assertAddressReleased(t *testing.T, address string) {
	t.Helper()
	listener, err := net.Listen("tcp", address)
	if err != nil {
		t.Fatalf("server did not release %s: %v", address, err)
	}
	_ = listener.Close()
}

type serviceCall struct {
	method string
	args   []string
}

type stubAuthService struct {
	err    error
	tokens auth.TokenPair
	calls  chan serviceCall
}

func (s *stubAuthService) record(method string, args ...string) {
	if s.calls != nil {
		s.calls <- serviceCall{method: method, args: args}
	}
}

func (s *stubAuthService) SendOTP(_ context.Context, region, phone string) error {
	s.record("SendOtp", region, phone)
	return s.err
}

func (s *stubAuthService) VerifyOTP(_ context.Context, phone, code string) (auth.TokenPair, error) {
	s.record("VerifyOtp", phone, code)
	return s.tokens, s.err
}

func (s *stubAuthService) Refresh(_ context.Context, refresh string) (auth.TokenPair, error) {
	s.record("Refresh", refresh)
	return s.tokens, s.err
}

func (s *stubAuthService) Logout(_ context.Context, access, refresh string) error {
	s.record("Logout", access, refresh)
	return s.err
}

func TestAuthMethodsForwardToService(t *testing.T) {
	pair := auth.TokenPair{AccessToken: "issued-access", RefreshToken: "issued-refresh"}
	service := &stubAuthService{tokens: pair, calls: make(chan serviceCall, 4)}
	server, serveErr := newAuthTestServer(t, service)
	client := newTestClient(t, server.listener.Addr().String())
	tests := []struct {
		name string
		args []string
		call func(context.Context) (proto.Message, error)
		want proto.Message
	}{
		{
			name: "SendOtp", args: []string{"RU", "+79990000000"},
			call: func(ctx context.Context) (proto.Message, error) {
				return client.SendOtp(ctx, &authv1.SendOtpRequest{Region: "RU", Phone: "+79990000000"})
			},
			want: &authv1.SendOtpResponse{Ok: true},
		},
		{
			name: "VerifyOtp", args: []string{"+79990000000", "012345"},
			call: func(ctx context.Context) (proto.Message, error) {
				return client.VerifyOtp(ctx, &authv1.VerifyOtpRequest{Phone: "+79990000000", Code: "012345"})
			},
			want: &authv1.VerifyOtpResponse{AccessToken: pair.AccessToken, RefreshToken: pair.RefreshToken},
		},
		{
			name: "Refresh", args: []string{"refresh"},
			call: func(ctx context.Context) (proto.Message, error) {
				return client.Refresh(ctx, &authv1.RefreshRequest{RefreshToken: "refresh"})
			},
			want: &authv1.RefreshResponse{AccessToken: pair.AccessToken, RefreshToken: pair.RefreshToken},
		},
		{
			name: "Logout", args: []string{"access", "refresh"},
			call: func(ctx context.Context) (proto.Message, error) {
				return client.Logout(ctx, &authv1.LogoutRequest{AccessToken: "access", RefreshToken: "refresh"})
			},
			want: &authv1.LogoutResponse{Ok: true},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(context.Background(), testTimeout)
			defer cancel()
			response, err := tt.call(ctx)
			if err != nil {
				t.Fatalf("RPC error = %v", err)
			}
			if !proto.Equal(response, tt.want) {
				t.Fatalf("response = %v, want %v", response, tt.want)
			}
			select {
			case call := <-service.calls:
				if call.method != tt.name || !reflect.DeepEqual(call.args, tt.args) {
					t.Fatalf("service call = %#v, want %s(%q)", call, tt.name, tt.args)
				}
			case <-ctx.Done():
				t.Fatal("RPC did not call the auth service")
			}
		})
	}
	ctx, cancel := context.WithTimeout(context.Background(), testTimeout)
	defer cancel()
	if err := server.Stop(ctx); err != nil {
		t.Fatalf("stop server: %v", err)
	}
	awaitServe(t, serveErr)
	assertAddressReleased(t, server.listener.Addr().String())
}

func TestReflectionListsAuthService(t *testing.T) {
	server, _ := newTestServer(t)
	conn, err := grpc.NewClient(server.listener.Addr().String(), grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	ctx, cancel := context.WithTimeout(context.Background(), testTimeout)
	defer cancel()
	stream, err := reflectionv1.NewServerReflectionClient(conn).ServerReflectionInfo(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer stream.CloseSend()
	if err := stream.Send(&reflectionv1.ServerReflectionRequest{MessageRequest: &reflectionv1.ServerReflectionRequest_ListServices{ListServices: ""}}); err != nil {
		t.Fatal(err)
	}
	response, err := stream.Recv()
	if err != nil {
		t.Fatal(err)
	}
	for _, service := range response.GetListServicesResponse().GetService() {
		if service.GetName() == "auth.v1.AuthService" {
			return
		}
	}
	t.Fatalf("reflection did not list auth.v1.AuthService: %v", response)
}

func TestNewGRPCServerRejectsNilService(t *testing.T) {
	if server, err := NewGRPCServer("127.0.0.1:0", nil); err == nil || server != nil {
		t.Fatalf("nil auth service accepted: server = %v, error = %v", server, err)
	}
}

func TestNewGRPCServerRejectsOccupiedAddress(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("reserve address: %v", err)
	}
	t.Cleanup(func() { _ = listener.Close() })
	server, err := NewGRPCServer(listener.Addr().String(), &stubAuthService{})
	if err == nil {
		ctx, cancel := context.WithTimeout(context.Background(), testTimeout)
		defer cancel()
		_ = server.Stop(ctx)
		t.Fatal("creating a server on an occupied address succeeded")
	}
}

func TestStopBeforeStartReleasesAddress(t *testing.T) {
	server, err := NewGRPCServer("127.0.0.1:0", &stubAuthService{})
	if err != nil {
		t.Fatalf("create server: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), testTimeout)
	defer cancel()
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), testTimeout)
		defer cleanupCancel()
		_ = server.Stop(cleanupCtx)
	})
	if err := server.Stop(ctx); err != nil {
		t.Fatalf("stop server before start: %v", err)
	}
	assertAddressReleased(t, server.listener.Addr().String())
}

func TestStopDeadlineCancelsActiveRPC(t *testing.T) {
	started := make(chan struct{})
	cancelled := make(chan struct{})
	server, serveErr := newTestServer(t, grpc.UnaryInterceptor(func(ctx context.Context, _ any, _ *grpc.UnaryServerInfo, _ grpc.UnaryHandler) (any, error) {
		close(started)
		<-ctx.Done()
		close(cancelled)
		return nil, status.FromContextError(ctx.Err()).Err()
	}))
	client := newTestClient(t, server.listener.Addr().String())
	rpcCtx, cancelRPC := context.WithTimeout(context.Background(), testTimeout)
	defer cancelRPC()
	rpcErr := make(chan error, 1)
	go func() {
		_, err := client.SendOtp(rpcCtx, &authv1.SendOtpRequest{})
		rpcErr <- err
	}()
	select {
	case <-started:
	case <-rpcCtx.Done():
		t.Fatal("RPC did not reach the server")
	}

	stopCtx, cancelStop := context.WithDeadline(context.Background(), time.Now().Add(-time.Second))
	defer cancelStop()
	if err := server.Stop(stopCtx); !errors.Is(err, context.DeadlineExceeded) {
		t.Errorf("stop error = %v, want context.DeadlineExceeded", err)
	}
	select {
	case <-cancelled:
	case <-rpcCtx.Done():
		t.Fatal("forced shutdown did not cancel the server RPC")
	}
	select {
	case err := <-rpcErr:
		if err == nil {
			t.Error("RPC succeeded after forced shutdown")
		}
	case <-rpcCtx.Done():
		t.Fatal("client RPC did not finish after forced shutdown")
	}
	awaitServe(t, serveErr)
	assertAddressReleased(t, server.listener.Addr().String())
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

func TestGracefulStopLogsOnceWithoutError(t *testing.T) {
	server, err := NewGRPCServer("127.0.0.1:0", &stubAuthService{})
	if err != nil {
		t.Fatalf("create server: %v", err)
	}
	var output bytes.Buffer
	server.logger = logger.NewWithHandler(slog.NewJSONHandler(&output, nil))
	serveErr := make(chan error, 1)
	go func() { serveErr <- server.Start() }()
	stopped := false
	t.Cleanup(func() {
		if stopped {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), testTimeout)
		defer cancel()
		if err := server.Stop(ctx); err != nil {
			t.Errorf("stop server during cleanup: %v", err)
		}
		awaitServe(t, serveErr)
	})
	client := newTestClient(t, server.listener.Addr().String())
	rpcCtx, cancelRPC := context.WithTimeout(context.Background(), testTimeout)
	defer cancelRPC()
	if _, err := client.SendOtp(rpcCtx, &authv1.SendOtpRequest{}); err != nil {
		t.Fatalf("RPC error = %v", err)
	}

	stopCtx, cancelStop := context.WithTimeout(context.Background(), testTimeout)
	defer cancelStop()
	if err := server.Stop(stopCtx); err != nil {
		t.Fatalf("graceful stop: %v", err)
	}
	awaitServe(t, serveErr)
	stopped = true

	var stoppedMessages int
	for _, record := range readTestLogs(t, &output) {
		if record.Level == "ERROR" {
			t.Errorf("graceful shutdown logged an error: %+v", record)
		}
		if record.Message == "grpc server stopped" {
			stoppedMessages++
		}
	}
	if stoppedMessages != 1 {
		t.Errorf("stopped log count = %d, want 1", stoppedMessages)
	}
}

type failingAcceptListener struct {
	net.Listener
	err error
}

func (l failingAcceptListener) Accept() (net.Conn, error) {
	return nil, l.err
}

func TestUnexpectedServeFailureReturnsAndLogsError(t *testing.T) {
	server, err := NewGRPCServer("127.0.0.1:0", &stubAuthService{})
	if err != nil {
		t.Fatalf("create server: %v", err)
	}
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), testTimeout)
		defer cancel()
		if err := server.Stop(ctx); err != nil {
			t.Errorf("stop server: %v", err)
		}
	})
	unexpected := errors.New("unexpected listener failure")
	server.listener = failingAcceptListener{Listener: server.listener, err: unexpected}
	var output bytes.Buffer
	server.logger = logger.NewWithHandler(slog.NewJSONHandler(&output, nil))

	if err := server.Start(); err != unexpected {
		t.Errorf("serve error = %v, want original error %v", err, unexpected)
	}
	records := readTestLogs(t, &output)
	if len(records) != 2 {
		t.Fatalf("server logs = %+v, want running and error records", records)
	}
	if got := records[1]; got.Level != "ERROR" || got.Message != "grpc server failed to serve" || got.Error != unexpected.Error() {
		t.Errorf("server error log = %+v, want ERROR with the serve failure", got)
	}
}
