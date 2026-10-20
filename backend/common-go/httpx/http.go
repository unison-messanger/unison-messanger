// Package httpx contains the HTTP response and CORS behavior shared by services.
package httpx

import (
	"encoding/json"
	"net/http"
	"strings"
)

// CORSOptions configures a service's CORS policy. A wildcard origin only matches
// arbitrary origins when AllowWildcard is explicitly enabled.
type CORSOptions struct {
	AllowedOrigins   []string
	AllowedMethods   []string
	AllowedHeaders   []string
	ExposedHeaders   []string
	AllowCredentials bool
	AllowWildcard    bool
}

// CORS adds the configured headers for allowed origins and handles preflight
// requests. Other requests always continue to the wrapped handler.
func CORS(options CORSOptions, next http.Handler) http.Handler {
	origins := make(map[string]struct{}, len(options.AllowedOrigins))
	for _, origin := range options.AllowedOrigins {
		origins[origin] = struct{}{}
	}
	_, wildcardConfigured := origins["*"]
	allowAll := options.AllowWildcard && wildcardConfigured
	methods := strings.Join(options.AllowedMethods, ", ")
	headers := strings.Join(options.AllowedHeaders, ", ")
	exposed := strings.Join(options.ExposedHeaders, ", ")
	credentials := options.AllowCredentials

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		_, allowed := origins[origin]
		if origin != "" && (allowAll || allowed) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			addVaryOrigin(w.Header())
			if credentials {
				w.Header().Set("Access-Control-Allow-Credentials", "true")
			}
			if headers != "" {
				w.Header().Set("Access-Control-Allow-Headers", headers)
			}
			if methods != "" {
				w.Header().Set("Access-Control-Allow-Methods", methods)
			}
			if exposed != "" {
				w.Header().Set("Access-Control-Expose-Headers", exposed)
			}
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func addVaryOrigin(headers http.Header) {
	for _, value := range headers.Values("Vary") {
		for _, field := range strings.Split(value, ",") {
			field = strings.TrimSpace(field)
			if field == "*" || strings.EqualFold(field, "Origin") {
				return
			}
		}
	}
	headers.Add("Vary", "Origin")
}

// WriteJSON writes a JSON response with the given HTTP status.
func WriteJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
