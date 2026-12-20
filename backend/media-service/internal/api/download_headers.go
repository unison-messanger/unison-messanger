package api

import (
	"fmt"
	"net/http"
	"path"
	"strings"

	"github.com/crucified999/s3-storage/internal/storage"
)

const (
	authReleasePrefix = "bdui/microfrontends/auth/releases/"
	authLatestKey     = "bdui/microfrontends/auth/latest.json"
)

// authReleaseFile recognizes complete, versioned auth asset keys only.
func authReleaseFile(key string) (string, bool) {
	if !strings.HasPrefix(key, authReleasePrefix) || path.Clean(key) != key || strings.Contains(key, "\\") {
		return "", false
	}
	release, file, ok := strings.Cut(strings.TrimPrefix(key, authReleasePrefix), "/")
	if !ok || release == "" || file == "" {
		return "", false
	}
	return file, true
}

func isAuthBrowserAsset(file string) bool {
	switch strings.ToLower(path.Ext(file)) {
	case ".js", ".mjs", ".css", ".json", ".map", ".woff", ".woff2", ".ttf", ".eot",
		".svg", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".txt":
		return true
	default:
		return false
	}
}

func setDownloadHeaders(headers http.Header, key, contentType string, size int64, forceDownload bool) {
	authLatest := key == authLatestKey
	if authLatest {
		contentType = "application/json"
	}
	if contentType != "" {
		headers.Set("Content-Type", contentType)
	}
	file, authRelease := authReleaseFile(key)
	disposition := "inline"
	if forceDownload || (isDocumentContentType(contentType) && !authLatest && !(authRelease && isAuthBrowserAsset(file))) {
		disposition = "attachment"
	}
	headers.Set("Content-Disposition", fmt.Sprintf(`%s; filename="%s"`, disposition, storage.SanitizeKey(key)))
	if size > 0 {
		headers.Set("Content-Length", fmt.Sprintf("%d", size))
	}
	headers.Set("X-Content-Type-Options", "nosniff")

	switch {
	case authLatest:
		headers.Set("Cache-Control", "no-store")
	case authRelease && (file == "remoteEntry.js" || file == "release-manifest.json"):
		headers.Set("Cache-Control", "no-store")
	case authRelease:
		headers.Set("Cache-Control", "public, max-age=31536000, immutable")
	case strings.HasPrefix(key, "bdui/"):
		headers.Set("Cache-Control", "public, max-age=604800")
	case strings.HasPrefix(key, "avatars/"):
		headers.Set("Cache-Control", "no-store")
	default:
		headers.Set("Cache-Control", "private, max-age=3600")
	}
}
