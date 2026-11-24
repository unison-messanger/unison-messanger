package media

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	mediav1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/media/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

const mediaTimeout = 2 * time.Minute

var (
	ErrUnavailable          = errors.New("media service unavailable")
	ErrUploadOutcomeUnknown = errors.New("media upload may have stored the object")
)

type MediaService struct {
	connection *grpc.ClientConn
	client     mediav1.MediaServiceClient
	publicURL  string
	jwtSecret  []byte
}

type UploadResult struct {
	Key string
	URL string
}

type serviceClaims struct {
	UserID string `json:"userId"`
	Scope  string `json:"scope"`
	jwt.RegisteredClaims
}

func NewMediaService(target, publicURL, jwtSecret string) (*MediaService, error) {
	target = strings.TrimSpace(target)
	if target == "" {
		return nil, errors.New("media gRPC target is required")
	}
	if strings.TrimSpace(jwtSecret) == "" {
		return nil, errors.New("media JWT secret is required")
	}
	publicURL = strings.TrimRight(strings.TrimSpace(publicURL), "/")
	if publicURL != "" {
		base, err := url.Parse(publicURL)
		if err != nil || base.Hostname() == "" || base.User != nil || base.RawQuery != "" ||
			base.ForceQuery || base.Fragment != "" || (base.Scheme != "http" && base.Scheme != "https") {
			return nil, errors.New("MEDIA_PUBLIC_URL must be an absolute HTTP(S) base URL")
		}
	}

	connection, err := grpc.NewClient(target, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		return nil, fmt.Errorf("configure media gRPC client: %w", err)
	}

	return &MediaService{
		connection: connection,
		client:     mediav1.NewMediaServiceClient(connection),
		publicURL:  publicURL,
		jwtSecret:  []byte(jwtSecret),
	}, nil
}

func (m *MediaService) Close() error {
	return m.connection.Close()
}

func (m *MediaService) Upload(ctx context.Context, userID, key, filename, contentType string, content []byte) (UploadResult, error) {
	if err := ctx.Err(); err != nil {
		return UploadResult{}, err
	}
	callCtx, cancel := context.WithTimeout(ctx, mediaTimeout)
	defer cancel()
	callCtx, err := m.authorize(callCtx, userID)
	if err != nil {
		return UploadResult{}, err
	}

	response, err := m.client.Upload(callCtx, &mediav1.UploadRequest{
		UserId:      userID,
		Key:         key,
		Filename:    filename,
		ContentType: contentType,
		Content:     content,
	})
	if err != nil {
		uploadErr := fmt.Errorf("upload media: %w", rpcError(ctx, err))
		switch status.Code(err) {
		case codes.InvalidArgument, codes.NotFound, codes.AlreadyExists, codes.PermissionDenied,
			codes.ResourceExhausted, codes.FailedPrecondition, codes.Unimplemented, codes.Unauthenticated:
			return UploadResult{}, uploadErr
		default:
			return UploadResult{}, errors.Join(ErrUploadOutcomeUnknown, uploadErr)
		}
	}
	if response.GetKey() != key || key == "" {
		return UploadResult{}, fmt.Errorf("%w: media upload returned an unexpected key", ErrUploadOutcomeUnknown)
	}

	publicURL := m.PublicURL(key)
	if publicURL == "" {
		publicURL = response.GetUrl()
	}
	if publicURL == "" {
		return UploadResult{}, fmt.Errorf("%w: media upload returned an empty URL", ErrUploadOutcomeUnknown)
	}
	return UploadResult{Key: key, URL: publicURL}, nil
}

func (m *MediaService) Delete(ctx context.Context, userID, key string) error {
	callCtx, cancel := context.WithTimeout(ctx, mediaTimeout)
	defer cancel()
	callCtx, err := m.authorize(callCtx, userID)
	if err != nil {
		return err
	}

	_, err = m.client.Delete(callCtx, &mediav1.DeleteRequest{UserId: userID, Key: key})
	if err != nil && status.Code(err) != codes.NotFound {
		return fmt.Errorf("delete media: %w", rpcError(ctx, err))
	}
	return nil
}

func (m *MediaService) PublicURL(key string) string {
	if m.publicURL == "" || key == "" {
		return ""
	}
	objectURL := url.URL{Path: "/files/" + strings.TrimLeft(key, "/")}
	return m.publicURL + objectURL.EscapedPath()
}

func (m *MediaService) authorize(ctx context.Context, userID string) (context.Context, error) {
	now := time.Now()
	claims := serviceClaims{
		UserID: userID,
		Scope:  "media:service",
		RegisteredClaims: jwt.RegisteredClaims{
			ID:        rand.Text(),
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(mediaTimeout)),
		},
	}
	ticket, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(m.jwtSecret)
	if err != nil {
		return nil, fmt.Errorf("sign media service ticket: %w", err)
	}
	md, ok := metadata.FromOutgoingContext(ctx)
	if !ok {
		md = metadata.MD{}
	}
	md.Set("authorization", "Bearer "+ticket)
	return metadata.NewOutgoingContext(ctx, md), nil
}

func rpcError(ctx context.Context, err error) error {
	if ctxErr := ctx.Err(); ctxErr != nil {
		return ctxErr
	}
	switch status.Code(err) {
	case codes.Unavailable, codes.DeadlineExceeded:
		return fmt.Errorf("%w: %v", ErrUnavailable, err)
	default:
		return err
	}
}
