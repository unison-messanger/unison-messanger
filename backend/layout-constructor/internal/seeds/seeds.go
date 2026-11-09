// Package seeds supplies initial publications without making fixtures the runtime
// source of truth. The seed command inserts only publications absent from storage.
package seeds

import (
	"embed"
	"fmt"
	"net/url"
	"strings"

	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/layout"
	"google.golang.org/protobuf/encoding/protojson"
)

//go:embed fixtures/*/*.json
var fixtures embed.FS

// Documents decodes fresh, independent protobuf messages for all initial
// screen/locale publications. Public image URLs use the supplied media base,
// including any path prefix; no requests are made to that address.
func Documents(mediaPublicURL string) ([]*layoutv1.GetLayoutResponse, error) {
	if err := layout.ValidateMediaURL(mediaPublicURL); err != nil {
		return nil, fmt.Errorf("MEDIA_PUBLIC_URL: %w", err)
	}
	base, err := url.Parse(mediaPublicURL)
	if err != nil {
		return nil, fmt.Errorf("parse MEDIA_PUBLIC_URL: %w", err)
	}

	publications := []struct {
		path   string
		screen layoutv1.Screen
	}{
		{"fixtures/ru/auth.json", layoutv1.Screen_SCREEN_AUTH},
		{"fixtures/ru/home.json", layoutv1.Screen_SCREEN_HOME},
		{"fixtures/en/auth.json", layoutv1.Screen_SCREEN_AUTH},
		{"fixtures/en/home.json", layoutv1.Screen_SCREEN_HOME},
	}
	documents := make([]*layoutv1.GetLayoutResponse, 0, len(publications))
	for _, publication := range publications {
		data, err := fixtures.ReadFile(publication.path)
		if err != nil {
			return nil, fmt.Errorf("read %s: %w", publication.path, err)
		}
		document := new(layoutv1.GetLayoutResponse)
		if err := protojson.Unmarshal(data, document); err != nil {
			return nil, fmt.Errorf("decode %s: %w", publication.path, err)
		}
		var images []*layoutv1.ThemedImage
		if auth := document.GetAuth(); auth != nil {
			images = append(images, auth.GetBrand().GetImage())
		}
		if home := document.GetHome(); home != nil {
			for _, item := range home.GetBottomNavigation().GetItems() {
				images = append(images, item.GetImage())
			}
		}
		for _, image := range images {
			if image == nil {
				return nil, fmt.Errorf("%s: image is missing", publication.path)
			}
			for _, value := range []*string{&image.Light, &image.Dark} {
				original, err := url.Parse(*value)
				if err != nil || !strings.HasPrefix(original.Path, "/files/bdui/") {
					return nil, fmt.Errorf("%s: image must use a /files/bdui/ path", publication.path)
				}
				*value = base.JoinPath(strings.TrimPrefix(original.Path, "/")).String()
			}
		}
		if err := layout.Validate(publication.screen, document); err != nil {
			return nil, fmt.Errorf("validate %s: %w", publication.path, err)
		}
		documents = append(documents, document)
	}
	return documents, nil
}
