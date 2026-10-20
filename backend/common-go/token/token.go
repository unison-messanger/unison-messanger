// Package token verifies the shared JWT format used between Go services.
package token

import (
	"fmt"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

// Verify checks an HS256 signature and validates claims, including a required
// expiration. Options may configure validation (for example, clock skew), but
// cannot disable claims validation or accept another signing algorithm.
func Verify(raw string, secret []byte, claims jwt.Claims, options ...jwt.ParserOption) error {
	parserOptions := append([]jwt.ParserOption(nil), options...)
	parserOptions = append(parserOptions,
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithoutClaimsValidation(),
	)
	parsed, err := jwt.ParseWithClaims(raw, claims, func(*jwt.Token) (any, error) {
		return secret, nil
	}, parserOptions...)
	if err != nil {
		return err
	}
	if parsed == nil || !parsed.Valid {
		return jwt.ErrTokenInvalidClaims
	}

	// Validate separately so a caller's WithoutClaimsValidation option cannot
	// bypass the expiration requirement or other configured claims checks.
	validationOptions := append([]jwt.ParserOption(nil), options...)
	validationOptions = append(validationOptions, jwt.WithExpirationRequired())
	if err := jwt.NewValidator(validationOptions...).Validate(claims); err != nil {
		return fmt.Errorf("%w: %w", jwt.ErrTokenInvalidClaims, err)
	}
	return nil
}

// Bearer extracts a token from a case-sensitive Bearer authorization header.
func Bearer(header string) string {
	const prefix = "Bearer "
	if !strings.HasPrefix(header, prefix) {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(header, prefix))
}
