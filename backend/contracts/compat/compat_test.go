package compat_test

import (
	"context"
	"encoding/json"
	"net"
	"reflect"
	"testing"
	"time"

	authv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1"
	autheventsv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/events/auth/v1"
	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/test/bufconn"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
)

type authServer struct {
	authv1.UnimplementedAuthServiceServer
	received chan proto.Message
}

func (s *authServer) SendOtp(_ context.Context, req *authv1.SendOtpRequest) (*authv1.SendOtpResponse, error) {
	s.received <- req
	return &authv1.SendOtpResponse{}, nil
}

func (s *authServer) VerifyOtp(_ context.Context, req *authv1.VerifyOtpRequest) (*authv1.VerifyOtpResponse, error) {
	s.received <- req
	return &authv1.VerifyOtpResponse{AccessToken: "access", RefreshToken: "refresh"}, nil
}

func (s *authServer) Refresh(_ context.Context, req *authv1.RefreshRequest) (*authv1.RefreshResponse, error) {
	s.received <- req
	return &authv1.RefreshResponse{AccessToken: "new-access", RefreshToken: "new-refresh"}, nil
}

func (s *authServer) Logout(_ context.Context, req *authv1.LogoutRequest) (*authv1.LogoutResponse, error) {
	s.received <- req
	return &authv1.LogoutResponse{}, nil
}

func TestAuthRPCs(t *testing.T) {
	listener := bufconn.Listen(1024 * 1024)
	server := grpc.NewServer()
	implementation := &authServer{received: make(chan proto.Message, 4)}
	authv1.RegisterAuthServiceServer(server, implementation)
	go func() { _ = server.Serve(listener) }()
	t.Cleanup(func() {
		server.Stop()
		_ = listener.Close()
	})

	conn, err := grpc.NewClient("passthrough:///contracts-test",
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithContextDialer(func(ctx context.Context, _ string) (net.Conn, error) {
			return listener.DialContext(ctx)
		}),
	)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	client := authv1.NewAuthServiceClient(conn)

	tests := []struct {
		name string
		req  proto.Message
		want proto.Message
		call func(context.Context) (proto.Message, error)
	}{
		{
			name: "SendOtp/default false",
			req:  &authv1.SendOtpRequest{Region: "RU", Phone: "+79990000000"},
			want: &authv1.SendOtpResponse{},
			call: func(ctx context.Context) (proto.Message, error) {
				return client.SendOtp(ctx, &authv1.SendOtpRequest{Region: "RU", Phone: "+79990000000"})
			},
		},
		{
			name: "VerifyOtp/tokens",
			req:  &authv1.VerifyOtpRequest{Phone: "+79990000000", Code: "012345"},
			want: &authv1.VerifyOtpResponse{AccessToken: "access", RefreshToken: "refresh"},
			call: func(ctx context.Context) (proto.Message, error) {
				return client.VerifyOtp(ctx, &authv1.VerifyOtpRequest{Phone: "+79990000000", Code: "012345"})
			},
		},
		{
			name: "Refresh/tokens",
			req:  &authv1.RefreshRequest{RefreshToken: "refresh"},
			want: &authv1.RefreshResponse{AccessToken: "new-access", RefreshToken: "new-refresh"},
			call: func(ctx context.Context) (proto.Message, error) {
				return client.Refresh(ctx, &authv1.RefreshRequest{RefreshToken: "refresh"})
			},
		},
		{
			name: "Logout/default false",
			req:  &authv1.LogoutRequest{AccessToken: "new-access", RefreshToken: "new-refresh"},
			want: &authv1.LogoutResponse{},
			call: func(ctx context.Context) (proto.Message, error) {
				return client.Logout(ctx, &authv1.LogoutRequest{AccessToken: "new-access", RefreshToken: "new-refresh"})
			},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			got, err := tt.call(ctx)
			if err != nil {
				t.Fatal(err)
			}
			if !proto.Equal(got, tt.want) {
				t.Fatalf("response = %v, want %v", got, tt.want)
			}
			select {
			case received := <-implementation.received:
				if !proto.Equal(received, tt.req) {
					t.Fatalf("request = %v, want %v", received, tt.req)
				}
			case <-ctx.Done():
				t.Fatal("server did not receive the request")
			}
		})
	}
}

func TestAuthTokenProtoFieldNames(t *testing.T) {
	// Go names are idiomatic CamelCase, while existing consumers keep the original
	// snake_case protobuf names and field numbers.
	tests := []struct {
		message proto.Message
		fields  map[protoreflect.Name]protoreflect.FieldNumber
	}{
		{&authv1.VerifyOtpResponse{}, map[protoreflect.Name]protoreflect.FieldNumber{"access_token": 1, "refresh_token": 2}},
		{&authv1.RefreshRequest{}, map[protoreflect.Name]protoreflect.FieldNumber{"refresh_token": 1}},
		{&authv1.RefreshResponse{}, map[protoreflect.Name]protoreflect.FieldNumber{"access_token": 1, "refresh_token": 2}},
		{&authv1.LogoutRequest{}, map[protoreflect.Name]protoreflect.FieldNumber{"access_token": 1, "refresh_token": 2}},
	}
	for _, tt := range tests {
		descriptor := tt.message.ProtoReflect().Descriptor()
		for name, number := range tt.fields {
			field := descriptor.Fields().ByName(name)
			if field == nil || field.Number() != number {
				t.Errorf("%s.%s must retain protobuf field number %d", descriptor.FullName(), name, number)
			}
		}
	}
}

func TestUpdateProfileOptionalStringPresence(t *testing.T) {
	tests := []struct {
		name string
		req  *usersv1.UpdateProfileRequest
	}{
		{"absent", &usersv1.UpdateProfileRequest{UserId: "user-1"}},
		{"explicit empty", &usersv1.UpdateProfileRequest{UserId: "user-1", Username: proto.String(""), DisplayName: proto.String(""), Bio: proto.String("")}},
		{"nonempty", &usersv1.UpdateProfileRequest{UserId: "user-1", Username: proto.String("alice"), DisplayName: proto.String("Alice"), Bio: proto.String("Hello")}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			wire, err := proto.Marshal(tt.req)
			if err != nil {
				t.Fatal(err)
			}
			got := new(usersv1.UpdateProfileRequest)
			if err := proto.Unmarshal(wire, got); err != nil {
				t.Fatal(err)
			}
			for _, name := range []protoreflect.Name{"username", "display_name", "bio"} {
				field := got.ProtoReflect().Descriptor().Fields().ByName(name)
				if !field.HasPresence() || got.ProtoReflect().Has(field) != tt.req.ProtoReflect().Has(field) {
					t.Errorf("%s lost optional presence after binary round trip", name)
				}
			}
			if !proto.Equal(got, tt.req) {
				t.Fatalf("round trip = %v, want %v", got, tt.req)
			}
		})
	}
}

func TestOtpRequestedJSONCompatibility(t *testing.T) {
	want := &autheventsv1.OtpRequestedEvent{Phone: "+79990000000", Code: "012345"}
	existingPayload := []byte(`{"phone":"+79990000000","code":"012345"}`)
	got := new(autheventsv1.OtpRequestedEvent)
	if err := protojson.Unmarshal(existingPayload, got); err != nil {
		t.Fatal(err)
	}
	if !proto.Equal(got, want) {
		t.Fatalf("existing JSON decoded to %v, want %v", got, want)
	}
	encoded, err := protojson.Marshal(want)
	if err != nil {
		t.Fatal(err)
	}
	var payload map[string]string
	if err := json.Unmarshal(encoded, &payload); err != nil {
		t.Fatal(err)
	}
	if expected := map[string]string{"phone": "+79990000000", "code": "012345"}; !reflect.DeepEqual(payload, expected) {
		t.Fatalf("JSON payload = %v, want %v", payload, expected)
	}
}
