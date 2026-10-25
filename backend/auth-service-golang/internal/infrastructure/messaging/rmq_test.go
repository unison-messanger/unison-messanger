package messaging_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	rmq "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/messaging"
	autheventsv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/events/auth/v1"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
)

func TestNewRMQClientRejectsInvalidConfiguration(t *testing.T) {
	tests := []struct {
		name  string
		url   string
		queue string
	}{
		{name: "malformed URL", url: "://invalid", queue: "auth-rmq-test"},
		{name: "empty queue", url: "amqp://guest:guest@127.0.0.1:5672/"},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(context.Background(), time.Second)
			defer cancel()

			client, err := rmq.NewRMQClient(ctx, test.url, test.queue)
			if client != nil {
				defer client.Close()
			}
			if err == nil {
				t.Fatal("NewRMQClient accepted invalid configuration")
			}
		})
	}
}

func TestNewRMQClientHonorsCanceledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	client, err := rmq.NewRMQClient(ctx, "amqp://guest:guest@127.0.0.1:5672/", "auth-rmq-test")
	if client != nil {
		defer client.Close()
	}
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("NewRMQClient error = %v, want context.Canceled", err)
	}
}

func TestRMQClientIntegration(t *testing.T) {
	url := os.Getenv("RMQ_TEST_URL")
	if url == "" {
		t.Skip("set RMQ_TEST_URL to run RabbitMQ integration tests")
	}

	observer, err := amqp.Dial(url)
	if err != nil {
		t.Fatalf("connect observer: %v", err)
	}
	t.Cleanup(func() { observer.Close() })

	channel, err := observer.Channel()
	if err != nil {
		t.Fatalf("open observer channel: %v", err)
	}
	t.Cleanup(func() { channel.Close() })

	// Every run owns its queue, including when tests run concurrently in CI.
	queue := fmt.Sprintf("auth-rmq-test-%d-%d", os.Getpid(), time.Now().UnixNano())
	t.Cleanup(func() {
		if _, err := channel.QueueDelete(queue, false, false, false); err != nil {
			t.Errorf("delete test queue: %v", err)
		}
	})

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	client, err := rmq.NewRMQClient(ctx, url, queue)
	if err != nil {
		t.Fatalf("initialize RMQ client: %v", err)
	}
	t.Cleanup(func() { client.Close() })

	if _, err := channel.QueueDeclarePassive(queue, true, false, false, false, nil); err != nil {
		t.Fatalf("passively declare durable test queue: %v", err)
	}
	// Redeclaration verifies property equivalence; passive checks may ignore flags.
	if _, err := channel.QueueDeclare(queue, true, false, false, false, nil); err != nil {
		t.Fatalf("test queue properties do not match durable/nonexclusive/nonautodelete: %v", err)
	}

	event := &autheventsv1.OtpRequestedEvent{Phone: "+79990000000", Code: "012345"}
	tests := []struct {
		name    string
		pattern string
		publish func(context.Context) error
	}{
		{
			name:    "generic publish",
			pattern: "auth.integration.probe",
			publish: func(ctx context.Context) error { return client.Publish(ctx, "auth.integration.probe", event) },
		},
		{
			name:    "OTP requested",
			pattern: "auth.otp.requested",
			publish: func(ctx context.Context) error { return client.OTPRequested(ctx, event) },
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if err := test.publish(ctx); err != nil {
				t.Fatalf("publish event: %v", err)
			}

			delivery, ok, err := channel.Get(queue, true)
			if err != nil {
				t.Fatalf("receive event: %v", err)
			}
			if !ok {
				t.Fatal("confirmed publication did not reach the configured queue")
			}
			if delivery.Exchange != "" || delivery.RoutingKey != queue {
				t.Errorf("route = exchange %q, key %q; want default exchange and %q", delivery.Exchange, delivery.RoutingKey, queue)
			}
			if delivery.ContentType != "application/json" {
				t.Errorf("content type = %q, want application/json", delivery.ContentType)
			}
			if delivery.DeliveryMode != amqp.Persistent {
				t.Errorf("delivery mode = %d, want persistent", delivery.DeliveryMode)
			}

			var packet map[string]json.RawMessage
			if err := json.Unmarshal(delivery.Body, &packet); err != nil {
				t.Fatalf("decode NestJS envelope: %v", err)
			}
			if _, exists := packet["id"]; exists {
				t.Error("event envelope contains an RPC id")
			}
			if len(packet) != 2 {
				t.Errorf("envelope has %d keys, want only pattern and data", len(packet))
			}
			var pattern string
			if err := json.Unmarshal(packet["pattern"], &pattern); err != nil {
				t.Fatalf("decode event pattern: %v", err)
			}
			if pattern != test.pattern {
				t.Errorf("pattern = %q, want %q", pattern, test.pattern)
			}
			var received autheventsv1.OtpRequestedEvent
			if err := protojson.Unmarshal(packet["data"], &received); err != nil {
				t.Fatalf("decode event payload: %v", err)
			}
			if !proto.Equal(&received, event) {
				t.Errorf("payload = %v, want %v (including leading-zero code)", &received, event)
			}
		})
	}

	t.Run("canceled publication", func(t *testing.T) {
		ctx, cancel := context.WithCancel(context.Background())
		cancel()
		if err := client.Publish(ctx, "auth.otp.requested", event); !errors.Is(err, context.Canceled) {
			t.Fatalf("Publish error = %v, want context.Canceled", err)
		}
		if _, ok, err := channel.Get(queue, true); err != nil {
			t.Fatalf("check queue after canceled publication: %v", err)
		} else if ok {
			t.Error("canceled publication enqueued an event")
		}
	})

	t.Run("invalid publication", func(t *testing.T) {
		var typedNil *autheventsv1.OtpRequestedEvent
		tests := []struct {
			name    string
			pattern string
			data    proto.Message
		}{
			{name: "nil payload", pattern: "auth.otp.requested"},
			{name: "typed nil payload", pattern: "auth.otp.requested", data: typedNil},
			{name: "empty pattern", data: event},
			{name: "blank pattern", pattern: " \t", data: event},
		}
		for _, test := range tests {
			t.Run(test.name, func(t *testing.T) {
				if err := client.Publish(context.Background(), test.pattern, test.data); err == nil {
					t.Error("Publish accepted invalid input")
				}
			})
		}
		if _, ok, err := channel.Get(queue, true); err != nil {
			t.Fatalf("check queue after invalid publications: %v", err)
		} else if ok {
			t.Error("invalid publication enqueued an event")
		}
	})

	t.Run("unroutable publication and recovery", func(t *testing.T) {
		if _, err := channel.QueueDelete(queue, false, false, false); err != nil {
			t.Fatalf("delete owned queue to make publication unroutable: %v", err)
		}
		// Restore even when an assertion fails, so later subtests and cleanup work.
		t.Cleanup(func() {
			if _, err := channel.QueueDeclare(queue, true, false, false, false, nil); err != nil {
				t.Errorf("restore owned test queue: %v", err)
			}
		})

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := client.OTPRequested(ctx, event); err == nil {
			t.Fatal("mandatory publication succeeded without a destination queue")
		} else if !strings.Contains(err.Error(), "NO_ROUTE") {
			t.Fatalf("unroutable publication error = %v, want broker NO_ROUTE return", err)
		}

		if _, err := channel.QueueDeclare(queue, true, false, false, false, nil); err != nil {
			t.Fatalf("redeclare owned destination queue: %v", err)
		}
		recovered := &autheventsv1.OtpRequestedEvent{Phone: event.Phone, Code: "000007"}
		if err := client.OTPRequested(ctx, recovered); err != nil {
			t.Fatalf("publication after restoring queue failed (possible stale return): %v", err)
		}
		delivery, ok, err := channel.Get(queue, true)
		if err != nil {
			t.Fatalf("receive recovered publication: %v", err)
		}
		if !ok {
			t.Fatal("recovered publication did not reach the restored queue")
		}
		var packet struct {
			Pattern string          `json:"pattern"`
			Data    json.RawMessage `json:"data"`
		}
		if err := json.Unmarshal(delivery.Body, &packet); err != nil {
			t.Fatalf("decode recovered envelope: %v", err)
		}
		var received autheventsv1.OtpRequestedEvent
		if err := protojson.Unmarshal(packet.Data, &received); err != nil {
			t.Fatalf("decode recovered payload: %v", err)
		}
		if packet.Pattern != "auth.otp.requested" || !proto.Equal(&received, recovered) {
			t.Errorf("recovered event = pattern %q, payload %v; want auth.otp.requested and %v", packet.Pattern, &received, recovered)
		}
	})

	t.Run("closed client", func(t *testing.T) {
		if err := client.Close(); err != nil {
			t.Fatalf("close client: %v", err)
		}
		if err := client.Close(); err != nil {
			t.Fatalf("repeated close: %v", err)
		}
		if err := client.Publish(context.Background(), "auth.otp.requested", event); err == nil {
			t.Error("Publish succeeded after Close")
		}
	})
}
