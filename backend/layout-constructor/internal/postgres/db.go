package postgres

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"regexp"
	"strings"
	"syscall"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Connect opens a concurrency-safe pool and verifies connectivity. The caller
// supplies a startup deadline. Connection errors deliberately omit the DSN,
// which can contain database credentials.
func Connect(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, errors.New("configure PostgreSQL pool: invalid database configuration")
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, databaseConnectError(err, cfg)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		if ctx.Err() != nil {
			return nil, fmt.Errorf("connect to PostgreSQL: %w", ctx.Err())
		}
		return nil, databaseConnectError(err, cfg)
	}
	return pool, nil
}

// databaseConnectError classifies failures without copying driver messages,
// details or hints: these may contain connection strings or credentials.
// Context sentinels are the only underlying causes preserved in returned errors.
func databaseConnectError(err error, cfg *pgxpool.Config) error {
	if errors.Is(err, context.Canceled) {
		return fmt.Errorf("connect to PostgreSQL: %w", context.Canceled)
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return fmt.Errorf("connect to PostgreSQL: %w", context.DeadlineExceeded)
	}
	var postgresError *pgconn.PgError
	if errors.As(err, &postgresError) {
		switch postgresError.Code {
		case "3D000":
			return fmt.Errorf("connect to PostgreSQL: %s does not exist; create the database before running migrations", databaseTarget(cfg))
		case "28P01":
			return errors.New("connect to PostgreSQL: password authentication failed; check DATABASE_PASSWORD or the credentials in POSTGRES_URI")
		case "28000":
			return errors.New("connect to PostgreSQL: authentication rejected; check the configured database user and PostgreSQL authentication rules (pg_hba.conf)")
		case "42501":
			return fmt.Errorf("connect to PostgreSQL: insufficient privileges for %s; check the configured user's CONNECT permission", databaseTarget(cfg))
		case "53300":
			return errors.New("connect to PostgreSQL: too many connections; free connections or increase PostgreSQL connection limits")
		}
	}
	if errors.Is(err, syscall.ECONNREFUSED) {
		return errors.New("connect to PostgreSQL: connection refused; check that PostgreSQL is running and DATABASE_HOST/DATABASE_PORT or POSTGRES_URI point to its listening address")
	}
	if errors.Is(err, syscall.ENETUNREACH) || errors.Is(err, syscall.EHOSTUNREACH) {
		return errors.New("connect to PostgreSQL: database host is unreachable; check the configured address and network access")
	}
	var dnsError *net.DNSError
	if errors.As(err, &dnsError) {
		return errors.New("connect to PostgreSQL: database hostname could not be resolved; check DATABASE_HOST or POSTGRES_URI and DNS availability")
	}
	var certificateError *tls.CertificateVerificationError
	var authorityError x509.UnknownAuthorityError
	var hostnameError x509.HostnameError
	var invalidCertificate x509.CertificateInvalidError
	var tlsHeaderError tls.RecordHeaderError
	if errors.As(err, &certificateError) || errors.As(err, &authorityError) || errors.As(err, &hostnameError) ||
		errors.As(err, &invalidCertificate) || errors.As(err, &tlsHeaderError) {
		return errors.New("connect to PostgreSQL: TLS handshake or certificate verification failed; check PostgreSQL TLS configuration and the certificate settings in POSTGRES_URI")
	}
	var networkError net.Error
	if errors.As(err, &networkError) && networkError.Timeout() {
		return errors.New("connect to PostgreSQL: connection timed out; check the configured address and network availability")
	}
	return errors.New("connect to PostgreSQL: database unavailable; check PostgreSQL status and the configured connection settings")
}

var safeDatabaseName = regexp.MustCompile(`^[A-Za-z0-9_.-]{1,128}$`)

func databaseTarget(cfg *pgxpool.Config) string {
	if cfg == nil || cfg.ConnConfig == nil {
		return "the configured database"
	}
	name, password := cfg.ConnConfig.Database, cfg.ConnConfig.Password
	if !safeDatabaseName.MatchString(name) || (password != "" && strings.Contains(name, password)) {
		return "the configured database"
	}
	return fmt.Sprintf("database %q", name)
}
