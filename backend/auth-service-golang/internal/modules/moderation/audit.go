package moderation

import (
	"context"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
	authv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1"
	"google.golang.org/grpc"
)

type tokenResponse interface {
	GetAccessToken() string
}

// AuditAuthRPCs stores only event identifiers and verified account IDs.
func (c *Controller) AuditAuthRPCs(ctx context.Context, request any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error) {
	response, err := handler(ctx, request)
	if err != nil {
		return response, err
	}
	var action string
	switch info.FullMethod {
	case authv1.AuthService_VerifyOtp_FullMethodName:
		action = "auth.signed_in"
	case authv1.AuthService_Refresh_FullMethodName:
		action = "auth.refreshed"
	default:
		return response, nil
	}
	credentials, ok := response.(tokenResponse)
	if !ok || credentials.GetAccessToken() == "" {
		return response, nil
	}
	claims, err := c.tokens.VerifyAccess(credentials.GetAccessToken())
	if err != nil {
		return response, nil
	}
	auditCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Second)
	defer cancel()
	if err := c.repo.RecordAuditEvent(auditCtx, domain.SecurityAuditEvent{
		Source: "auth", Action: action, ActorID: claims.UserID,
	}); err != nil {
		c.log.Warn("could not persist auth activity", "action", action, "error", err)
	}
	return response, nil
}
