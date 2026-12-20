package moderation

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	moderationv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/moderation/v1"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

const pageSize = 50

type Repository interface {
	IsActive(ctx context.Context, userID string) (bool, error)
	ActiveAccountIDs(ctx context.Context, userIDs []string) ([]string, error)
	ListAccounts(ctx context.Context, cursor, query string, limit int) ([]domain.ModerationAccount, error)
	ChangeAccount(ctx context.Context, userID, actorID, action string) (bool, error)
	CreateReport(ctx context.Context, reportID, actorID, targetID, reason string) (string, error)
	ListReports(ctx context.Context, cursor string, pendingOnly bool, limit int) ([]domain.AbuseReport, error)
	ReviewReport(ctx context.Context, id, actorID, outcome string) (string, error)
	ListAuditEvents(ctx context.Context, cursor int64, limit int) ([]domain.SecurityAuditEvent, error)
	RecordAuditEvent(ctx context.Context, event domain.SecurityAuditEvent) error
}

type AccessVerifier interface {
	VerifyAccess(raw string) (auth.TokenClaims, error)
}

type Controller struct {
	moderationv1.UnimplementedModerationServiceServer
	repo     Repository
	tokens   AccessVerifier
	sessions auth.SessionStore
	admins   map[string]struct{}
	log      logger.Logger
}

func New(repo Repository, tokens AccessVerifier, sessions auth.SessionStore, adminIDs []string, log logger.Logger) *Controller {
	admins := make(map[string]struct{}, len(adminIDs))
	for _, id := range adminIDs {
		admins[id] = struct{}{}
	}
	return &Controller{repo: repo, tokens: tokens, sessions: sessions, admins: admins, log: log}
}

func (c *Controller) CheckAccess(ctx context.Context, request *moderationv1.CheckAccessRequest) (*moderationv1.CheckAccessResponse, error) {
	id, err := c.authorize(ctx, request.GetAccessToken())
	if err != nil {
		return nil, err
	}
	response := &moderationv1.CheckAccessResponse{UserId: id, Admin: c.isAdmin(id)}
	if candidates := request.GetCandidates(); candidates != nil {
		ids := candidates.GetUserIds()
		if len(ids) == 0 || len(ids) > pageSize {
			return nil, status.Error(codes.InvalidArgument, "invalid account batch size")
		}
		for _, candidate := range ids {
			if !validUserID(candidate) {
				return nil, status.Error(codes.InvalidArgument, "invalid account ID")
			}
		}
		active, err := c.repo.ActiveAccountIDs(ctx, ids)
		if err != nil {
			return nil, c.internal("check active accounts", err)
		}
		response.ActiveAccounts = &moderationv1.AccountIds{UserIds: active}
	}
	return response, nil
}

func (c *Controller) CreateReport(ctx context.Context, request *moderationv1.CreateReportRequest) (*moderationv1.CreateReportResponse, error) {
	actorID, err := c.authorize(ctx, request.GetAccessToken())
	if err != nil {
		return nil, err
	}
	targetID, reason := request.GetTargetUserId(), request.GetReason()
	if !validUserID(targetID) || targetID == actorID || (reason != "spam" && reason != "harassment" && reason != "other") {
		return nil, status.Error(codes.InvalidArgument, "invalid abuse report")
	}
	value, err := uuid.NewV7()
	if err != nil {
		return nil, c.internal("generate report ID", err)
	}
	id, err := c.repo.CreateReport(ctx, value.String(), actorID, targetID, reason)
	if err != nil {
		return nil, c.internal("create report", err)
	}
	if id == "" {
		return nil, status.Error(codes.NotFound, "reported user not found")
	}
	return &moderationv1.CreateReportResponse{Id: id}, nil
}

func (c *Controller) ListAccounts(ctx context.Context, request *moderationv1.ListAccountsRequest) (*moderationv1.ListAccountsResponse, error) {
	if _, err := c.authorizeAdmin(ctx, request.GetAccessToken()); err != nil {
		return nil, err
	}
	cursor, query := request.GetCursor(), strings.TrimSpace(request.GetQuery())
	if len(query) > 128 || (cursor != "" && !validUserID(cursor)) {
		return nil, status.Error(codes.InvalidArgument, "invalid account query")
	}
	list, err := c.repo.ListAccounts(ctx, cursor, query, pageSize+1)
	if err != nil {
		return nil, c.internal("list accounts", err)
	}
	response := &moderationv1.ListAccountsResponse{}
	if len(list) > pageSize {
		response.NextCursor = list[pageSize-1].ID
		list = list[:pageSize]
	}
	for _, row := range list {
		response.Accounts = append(response.Accounts, &moderationv1.AccountSummary{
			Id: row.ID, Phone: row.Phone, Status: row.Status,
			Admin: c.isAdmin(row.ID), CreatedAt: date(row.CreatedAt),
		})
	}
	return response, nil
}

func (c *Controller) ChangeAccount(ctx context.Context, request *moderationv1.ChangeAccountRequest) (*moderationv1.ChangeAccountResponse, error) {
	actorID, err := c.authorizeAdmin(ctx, request.GetAccessToken())
	if err != nil {
		return nil, err
	}
	userID, action := request.GetUserId(), request.GetAction()
	if !validUserID(userID) || (action != "block" && action != "unblock" && action != "delete") {
		return nil, status.Error(codes.InvalidArgument, "invalid account action")
	}
	if c.isAdmin(userID) {
		return nil, status.Error(codes.PermissionDenied, "configured administrator accounts are protected")
	}
	found, err := c.repo.ChangeAccount(ctx, userID, actorID, action)
	if err != nil {
		return nil, c.internal("change account", err)
	}
	if !found {
		return nil, status.Error(codes.NotFound, "account not found")
	}
	return &moderationv1.ChangeAccountResponse{}, nil
}

func (c *Controller) ListReports(ctx context.Context, request *moderationv1.ListReportsRequest) (*moderationv1.ListReportsResponse, error) {
	if _, err := c.authorizeAdmin(ctx, request.GetAccessToken()); err != nil {
		return nil, err
	}
	cursor := request.GetCursor()
	if cursor != "" && uuid.Validate(cursor) != nil {
		return nil, status.Error(codes.InvalidArgument, "invalid report cursor")
	}
	list, err := c.repo.ListReports(ctx, cursor, request.GetPendingOnly(), pageSize+1)
	if err != nil {
		return nil, c.internal("list reports", err)
	}
	response := &moderationv1.ListReportsResponse{}
	if len(list) > pageSize {
		response.NextCursor = list[pageSize-1].ID
		list = list[:pageSize]
	}
	for _, row := range list {
		entry := &moderationv1.ReportSummary{
			Id: row.ID, ReporterId: row.ReporterID, TargetUserId: row.TargetUserID,
			Reason: row.Reason, Outcome: row.Outcome, CreatedAt: date(row.CreatedAt),
			ReviewedBy: row.ReviewedBy,
		}
		if row.ReviewedAt != nil {
			entry.ReviewedAt = date(*row.ReviewedAt)
		}
		response.Reports = append(response.Reports, entry)
	}
	return response, nil
}

func (c *Controller) ReviewReport(ctx context.Context, request *moderationv1.ReviewReportRequest) (*moderationv1.ReviewReportResponse, error) {
	actorID, err := c.authorizeAdmin(ctx, request.GetAccessToken())
	if err != nil {
		return nil, err
	}
	id, outcome := request.GetReportId(), request.GetOutcome()
	if uuid.Validate(id) != nil || (outcome != "confirmed" && outcome != "dismissed") {
		return nil, status.Error(codes.InvalidArgument, "invalid moderation decision")
	}
	saved, err := c.repo.ReviewReport(ctx, id, actorID, outcome)
	if err != nil {
		return nil, c.internal("review report", err)
	}
	if saved == "" {
		return nil, status.Error(codes.NotFound, "report not found")
	}
	if saved != outcome {
		return nil, status.Error(codes.Aborted, "another moderation decision has already been saved")
	}
	return &moderationv1.ReviewReportResponse{}, nil
}

func (c *Controller) ListAuditEvents(ctx context.Context, request *moderationv1.ListAuditEventsRequest) (*moderationv1.ListAuditEventsResponse, error) {
	if _, err := c.authorizeAdmin(ctx, request.GetAccessToken()); err != nil {
		return nil, err
	}
	var cursor int64
	if raw := request.GetCursor(); raw != "" {
		value, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || value <= 0 {
			return nil, status.Error(codes.InvalidArgument, "invalid audit cursor")
		}
		cursor = value
	}
	list, err := c.repo.ListAuditEvents(ctx, cursor, pageSize+1)
	if err != nil {
		return nil, c.internal("list audit events", err)
	}
	response := &moderationv1.ListAuditEventsResponse{}
	if len(list) > pageSize {
		response.NextCursor = strconv.FormatInt(list[pageSize-1].ID, 10)
		list = list[:pageSize]
	}
	for _, row := range list {
		response.Events = append(response.Events, &moderationv1.AuditEvent{
			Id: strconv.FormatInt(row.ID, 10), Source: row.Source, Action: row.Action,
			ActorId: row.ActorID, TargetId: row.TargetID, CreatedAt: date(row.CreatedAt),
		})
	}
	return response, nil
}

func (c *Controller) authorize(ctx context.Context, raw string) (string, error) {
	claims, err := c.tokens.VerifyAccess(raw)
	if err != nil {
		return "", status.Error(codes.Unauthenticated, "invalid access token")
	}
	revoked, err := c.sessions.IsRevoked(ctx, raw)
	if err != nil {
		return "", c.internal("check token revocation", err)
	}
	if revoked {
		return "", status.Error(codes.Unauthenticated, "access token has been revoked")
	}
	active, err := c.repo.IsActive(ctx, claims.UserID)
	if err != nil {
		return "", c.internal("check account status", err)
	}
	if !active {
		return "", status.Error(codes.Unauthenticated, "account is inactive")
	}
	return claims.UserID, nil
}

func (c *Controller) authorizeAdmin(ctx context.Context, raw string) (string, error) {
	id, err := c.authorize(ctx, raw)
	if err != nil {
		return "", err
	}
	if !c.isAdmin(id) {
		return "", status.Error(codes.PermissionDenied, "administrator access required")
	}
	return id, nil
}

func (c *Controller) isAdmin(id string) bool {
	_, exists := c.admins[id]
	return exists
}

func (c *Controller) internal(operation string, err error) error {
	switch {
	case errors.Is(err, context.Canceled):
		return status.Error(codes.Canceled, "request canceled")
	case errors.Is(err, context.DeadlineExceeded):
		return status.Error(codes.DeadlineExceeded, "request deadline exceeded")
	default:
		c.log.Error("moderation operation failed", "operation", operation, "error", err)
		return status.Error(codes.Internal, "moderation operation failed")
	}
}

func validUserID(id string) bool {
	if len(id) == 0 || len(id) > 128 {
		return false
	}
	for _, char := range id {
		if char != '-' && char != '_' && !(char >= '0' && char <= '9') &&
			!(char >= 'a' && char <= 'z') && !(char >= 'A' && char <= 'Z') {
			return false
		}
	}
	return true
}

func date(value time.Time) string {
	return value.UTC().Format(time.RFC3339)
}
