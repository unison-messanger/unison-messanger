package postgres

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"os"
	"strings"
	"syscall"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestConnectSanitizesConfigurationErrors(t *testing.T) {
	secret := "database-password-that-must-not-leak"
	pool, err := Connect(context.Background(), "postgres://operator:"+secret+"@%zz/layouts")
	if pool != nil {
		pool.Close()
		t.Fatal("Connect returned a pool after configuration failed")
	}
	if err == nil || strings.Contains(err.Error(), secret) || strings.Contains(err.Error(), "%zz") {
		t.Fatalf("Connect must return a sanitized error, got %v", err)
	}
}

func TestConnectHonorsCanceledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	pool, err := Connect(ctx, "postgres://localhost/layouts")
	if pool != nil {
		pool.Close()
		t.Fatal("Connect returned a pool after cancellation")
	}
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("Connect error = %v, want context.Canceled", err)
	}
}

func TestDatabaseConnectErrorClassifiesFailuresWithoutDriverDetails(t *testing.T) {
	const secret = "database-password-that-must-not-leak"
	cfg, err := pgxpool.ParseConfig("postgresql://operator:" + secret + "@localhost:5433/layouts?sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name string
		err  error
		want string
	}{
		{"missing database", &pgconn.PgError{Code: "3D000", Message: secret, Detail: secret, Hint: secret}, `database "layouts" does not exist; create the database before running migrations`},
		{"invalid password", &pgconn.PgError{Code: "28P01", Message: secret}, "password authentication failed; check DATABASE_PASSWORD"},
		{"invalid authorization", &pgconn.PgError{Code: "28000", Message: secret}, "authentication rejected"},
		{"insufficient privileges", &pgconn.PgError{Code: "42501", Message: secret}, `insufficient privileges for database "layouts"`},
		{"connection limit", &pgconn.PgError{Code: "53300", Message: secret}, "too many connections"},
		{"refused", &net.OpError{Op: "dial", Net: "tcp", Err: &os.SyscallError{Syscall: "connect", Err: syscall.ECONNREFUSED}}, "connection refused"},
		{"network unreachable", &net.OpError{Op: "dial", Net: "tcp", Err: syscall.ENETUNREACH}, "database host is unreachable"},
		{"host unreachable", &net.OpError{Op: "dial", Net: "tcp", Err: syscall.EHOSTUNREACH}, "database host is unreachable"},
		{"DNS", &net.DNSError{Err: secret, Name: secret}, "database hostname could not be resolved"},
		{"network timeout", &net.OpError{Op: "dial", Net: "tcp", Err: os.ErrDeadlineExceeded}, "connection timed out"},
		{"TLS verification", &tls.CertificateVerificationError{Err: errors.New(secret)}, "TLS handshake or certificate verification failed"},
		{"TLS authority", x509.UnknownAuthorityError{Cert: &x509.Certificate{}}, "TLS handshake or certificate verification failed"},
		{"TLS hostname", x509.HostnameError{Certificate: &x509.Certificate{DNSNames: []string{secret}}, Host: secret}, "TLS handshake or certificate verification failed"},
		{"TLS invalid certificate", x509.CertificateInvalidError{Cert: &x509.Certificate{}, Detail: secret}, "TLS handshake or certificate verification failed"},
		{"TLS record", tls.RecordHeaderError{Msg: secret}, "TLS handshake or certificate verification failed"},
		{"unknown database error", &pgconn.PgError{Code: "XX000", Message: secret}, "database unavailable; check PostgreSQL status"},
		{"unknown error", errors.New(secret), "database unavailable; check PostgreSQL status"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			wrapped := fmt.Errorf("driver detail %s: %w", secret, tc.err)
			classified := databaseConnectError(wrapped, cfg)
			if classified == nil || !strings.Contains(classified.Error(), tc.want) {
				t.Fatalf("classified error = %v; want %q", classified, tc.want)
			}
			if strings.Contains(classified.Error(), secret) || strings.Contains(classified.Error(), "postgresql://") || strings.Contains(classified.Error(), "driver detail") {
				t.Fatalf("classified error exposes driver details: %v", classified)
			}
		})
	}
}

func TestDatabaseConnectErrorPreservesOnlyContextCause(t *testing.T) {
	const secret = "private driver detail"
	for _, cause := range []error{context.Canceled, context.DeadlineExceeded} {
		classified := databaseConnectError(fmt.Errorf("%s: %w", secret, cause), nil)
		if !errors.Is(classified, cause) || strings.Contains(classified.Error(), secret) {
			t.Fatalf("context cause was lost or details leaked: %v", classified)
		}
	}
}

func TestDatabaseConnectErrorMasksUnsafeDatabaseMetadata(t *testing.T) {
	const secret = "private-password"
	cfg, err := pgxpool.ParseConfig("postgresql://operator:" + secret + "@localhost/layouts?sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"", "layouts\nprivate info", "postgresql://operator:private-password@localhost/layouts", "layouts_" + secret, strings.Repeat("a", 129)} {
		t.Run(fmt.Sprintf("length %d", len(name)), func(t *testing.T) {
			copy := cfg.Copy()
			copy.ConnConfig.Database = name
			classified := databaseConnectError(&pgconn.PgError{Code: "3D000", Message: secret}, copy)
			if !strings.Contains(classified.Error(), "the configured database does not exist") || strings.Contains(classified.Error(), secret) {
				t.Fatalf("unsafe metadata not masked: %v", classified)
			}
		})
	}
	classified := databaseConnectError(&pgconn.PgError{Code: "3D000"}, nil)
	if !strings.Contains(classified.Error(), "the configured database does not exist") {
		t.Fatalf("nil config not handled safely: %v", classified)
	}
}
