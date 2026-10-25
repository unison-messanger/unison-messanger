package messaging

import (
	"context"

	autheventsv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/events/auth/v1"
)

// SendOTP adapts the application's notification port to the shared event schema.
func (c *RMQClient) SendOTP(ctx context.Context, phone, code string) error {
	return c.OTPRequested(ctx, &autheventsv1.OtpRequestedEvent{Phone: phone, Code: code})
}
