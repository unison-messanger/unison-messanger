package app

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"google.golang.org/grpc"
)

func TestHealthSeparatesLivenessFromDatabaseReadiness(t *testing.T) {
	handler := healthHandler(func(context.Context) error { return errors.New("private PostgreSQL error") }, time.Second)
	for path, want := range map[string]int{"/health/live": http.StatusOK, "/health/ready": http.StatusServiceUnavailable} {
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
		if recorder.Code != want || strings.Contains(recorder.Body.String(), "PostgreSQL") {
			t.Fatalf("%s returned %d: %s", path, recorder.Code, recorder.Body)
		}
	}
}

func TestReadinessUsesBoundedContext(t *testing.T) {
	handler := healthHandler(func(ctx context.Context) error { <-ctx.Done(); return ctx.Err() }, time.Millisecond)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/health/ready", nil))
	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("want 503 on readiness timeout, got %d", recorder.Code)
	}
}

func TestRequestDeadlinePreservesEarlierClientDeadline(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	clientDeadline, _ := ctx.Deadline()
	_, err := requestDeadline(time.Second)(ctx, nil, &grpc.UnaryServerInfo{}, func(ctx context.Context, _ any) (any, error) {
		deadline, ok := ctx.Deadline()
		if !ok || deadline.After(clientDeadline) {
			t.Error("server extended the client deadline")
		}
		return nil, nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
