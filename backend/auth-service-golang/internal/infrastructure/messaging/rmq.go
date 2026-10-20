package messaging

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"strings"
	"sync"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	autheventsv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/events/auth/v1"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
)

const operationTimeout = 5 * time.Second

type RMQClient struct {
	conn      *amqp.Connection
	channel   *amqp.Channel
	transport net.Conn
	queue     string
	log       logger.Logger
	closed    <-chan *amqp.Error
	returns   <-chan amqp.Return
	publish   chan struct{}
	closeOnce sync.Once
	closeErr  error
}

// NewRMQClient connects to RabbitMQ and declares the notification queue.
func NewRMQClient(ctx context.Context, url, queue string) (*RMQClient, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if strings.TrimSpace(queue) == "" {
		return nil, errors.New("rabbitmq queue must not be empty")
	}

	ctx, cancel := context.WithTimeout(ctx, operationTimeout)
	defer cancel()

	var transport net.Conn
	stop := func() bool { return true }
	ready := false
	defer func() {
		stop()
		if !ready && transport != nil {
			_ = transport.Close()
		}
	}()

	conn, err := amqp.DialConfig(url, amqp.Config{
		Dial: func(network, address string) (net.Conn, error) {
			socket, err := (&net.Dialer{}).DialContext(ctx, network, address)
			if err != nil {
				return nil, err
			}
			transport = socket
			// Keep cancellation active through the handshake and queue setup.
			stop = context.AfterFunc(ctx, func() { _ = socket.Close() })
			return socket, nil
		},
	})
	if err != nil {
		if ctx.Err() != nil {
			err = ctx.Err()
		}
		return nil, fmt.Errorf("connect to rabbitmq: %w", err)
	}

	channel, err := conn.Channel()
	if err != nil {
		return nil, fmt.Errorf("open rabbitmq channel: %w", err)
	}
	if _, err := channel.QueueDeclare(queue, true, false, false, false, nil); err != nil {
		return nil, fmt.Errorf("declare rabbitmq queue: %w", err)
	}
	if err := channel.Confirm(false); err != nil {
		return nil, fmt.Errorf("enable rabbitmq publisher confirms: %w", err)
	}
	stop()
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	client := &RMQClient{
		conn:      conn,
		channel:   channel,
		transport: transport,
		queue:     queue,
		log:       logger.NewText("[RMQ]"),
		closed:    channel.NotifyClose(make(chan *amqp.Error, 1)),
		returns:   channel.NotifyReturn(make(chan amqp.Return, 1)),
		publish:   make(chan struct{}, 1),
	}
	client.publish <- struct{}{}
	ready = true
	client.log.Info("RabbitMQ connection established", "queue", queue)
	return client, nil
}

// Publish sends a NestJS event packet and waits for the broker's confirmation.
// A timeout during publishing closes the connection: delivery is then uncertain,
// so messages are never retried automatically.
func (c *RMQClient) Publish(ctx context.Context, pattern string, data proto.Message) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if strings.TrimSpace(pattern) == "" {
		return errors.New("rabbitmq event pattern must not be empty")
	}
	if data == nil || !data.ProtoReflect().IsValid() {
		return errors.New("rabbitmq event payload must not be nil")
	}
	payload, err := protojson.Marshal(data)
	if err != nil {
		return fmt.Errorf("marshal rabbitmq payload: %w", err)
	}
	body, err := json.Marshal(struct {
		Pattern string          `json:"pattern"`
		Data    json.RawMessage `json:"data"`
	}{Pattern: pattern, Data: payload})
	if err != nil {
		return fmt.Errorf("marshal rabbitmq event: %w", err)
	}

	ctx, cancel := context.WithTimeout(ctx, operationTimeout)
	defer cancel()
	// Serialize mandatory publishes so returned messages belong to this call.
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-c.publish:
	}
	defer func() { c.publish <- struct{}{} }()
	if err := ctx.Err(); err != nil {
		return err
	}

	// amqp091-go cannot interrupt an in-flight socket write via context alone.
	stop := context.AfterFunc(ctx, func() { _ = c.transport.Close() })
	defer stop()
	confirmation, err := c.channel.PublishWithDeferredConfirmWithContext(ctx, "", c.queue, true, false, amqp.Publishing{
		ContentType:  "application/json",
		DeliveryMode: amqp.Persistent,
		Body:         body,
	})
	if err != nil {
		_ = c.transport.Close()
		if ctx.Err() != nil {
			err = ctx.Err()
		}
		return fmt.Errorf("publish rabbitmq event: %w", err)
	}
	acked, err := confirmation.WaitContext(ctx)
	if err != nil {
		_ = c.transport.Close()
		return fmt.Errorf("wait for rabbitmq confirmation: %w", err)
	}
	if !acked {
		return errors.New("rabbitmq did not acknowledge event")
	}
	select {
	case returned := <-c.returns:
		return fmt.Errorf("rabbitmq returned event: %d %s", returned.ReplyCode, returned.ReplyText)
	default:
		return nil
	}
}

func (c *RMQClient) OTPRequested(ctx context.Context, data *autheventsv1.OtpRequestedEvent) error {
	return c.Publish(ctx, "auth.otp.requested", data)
}

// NotifyClose reports channel failures, including connection loss.
func (c *RMQClient) NotifyClose() <-chan *amqp.Error {
	return c.closed
}

func (c *RMQClient) Close() error {
	c.closeOnce.Do(func() {
		c.closeErr = c.conn.CloseDeadline(time.Now().Add(operationTimeout))
		if errors.Is(c.closeErr, amqp.ErrClosed) {
			c.closeErr = nil
		}
		c.log.Info("RabbitMQ connection closed")
	})
	return c.closeErr
}
