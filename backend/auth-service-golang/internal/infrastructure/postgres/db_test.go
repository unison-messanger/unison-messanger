package postgres

import (
	"context"
	"errors"
	"testing"
)

func TestConnectRejectsInvalidDSN(t *testing.T) {
	pool, err := Connect(context.Background(), "postgres://%zz")
	if err == nil {
		pool.Close()
		t.Fatal("Connect succeeded with an invalid DSN")
	}
	if pool != nil {
		pool.Close()
		t.Fatal("Connect returned a pool after startup failed")
	}
}

func TestConnectHonorsCanceledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	pool, err := Connect(ctx, "postgres://localhost/auth?sslmode=disable")
	if pool != nil {
		pool.Close()
		t.Fatal("Connect returned a pool after startup was canceled")
	}
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("Connect error = %v, want context.Canceled", err)
	}
}
