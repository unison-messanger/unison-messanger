package seeds

import (
	"strings"
	"testing"

	"google.golang.org/protobuf/encoding/protojson"
)

func TestDocumentsContainAllPublicationsWithConfiguredMediaURLs(t *testing.T) {
	documents, err := Documents("https://cdn.example.test/assets/")
	if err != nil {
		t.Fatal(err)
	}
	if len(documents) != 4 {
		t.Fatalf("got %d publications, want 4", len(documents))
	}
	seen := make(map[string]bool)
	for _, document := range documents {
		var screen string
		switch {
		case document.GetAuth() != nil:
			screen = "auth"
			if brand := document.GetAuth().GetBrand(); brand.GetTitle() != "STREAM" || brand.GetAlt() != "STREAM" ||
				!strings.Contains(document.GetAuth().GetPageTitle(), "STREAM") {
				t.Fatal("login screen must use the STREAM name")
			}
			image := document.GetAuth().GetBrand().GetImage()
			if image.Light != "https://cdn.example.test/assets/files/bdui/logo/unison-logo-light.svg" ||
				image.Dark != "https://cdn.example.test/assets/files/bdui/logo/unison-logo-dark.svg" {
				t.Fatalf("brand image has incorrect CDN paths: %v", image)
			}
		case document.GetHome() != nil:
			screen = "home"
			items := document.GetHome().GetBottomNavigation().GetItems()
			if len(items) != 3 || items[0].Link != "/contacts" || items[1].Link != "/" || items[2].Link != "/settings" {
				t.Fatalf("unexpected initial navigation: %v", items)
			}
			for _, item := range items {
				image := item.GetImage()
				prefix := "https://cdn.example.test/assets/files/bdui/bottom-sheet/" + item.Id
				if image.Light != prefix+"-light.svg" || image.Dark != prefix+"-dark.svg" {
					t.Fatalf("navigation image has incorrect CDN paths: %v", image)
				}
			}
		default:
			t.Fatal("publication has no screen content")
		}
		key := screen + "/" + document.Locale
		if seen[key] {
			t.Fatalf("duplicate publication %s", key)
		}
		seen[key] = true
		if document.SchemaVersion != 1 || document.Revision == "" {
			t.Fatalf("publication %s has incomplete metadata", key)
		}
		encoded, err := protojson.Marshal(document)
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(encoded), "localhost") {
			t.Fatalf("publication %s retained a fixture origin", key)
		}
	}
	for _, key := range []string{"auth/ru", "auth/en", "home/ru", "home/en"} {
		if !seen[key] {
			t.Errorf("missing publication %s", key)
		}
	}
}

func TestDocumentsAreIndependent(t *testing.T) {
	first, err := Documents("https://first.example.test")
	if err != nil {
		t.Fatal(err)
	}
	second, err := Documents("https://second.example.test/prefix")
	if err != nil {
		t.Fatal(err)
	}
	first[0].GetAuth().Brand.Title = "Edited"
	first[0].GetAuth().Brand.Image.Light = "https://edited.example.test/image.svg"
	if second[0].GetAuth().Brand.Title != "STREAM" {
		t.Fatal("mutation affected another Documents call")
	}
	if first[2].GetAuth().Brand.Title != "STREAM" {
		t.Fatal("mutation affected another publication in the same result")
	}
	if got := second[0].GetAuth().Brand.Image.Light; got != "https://second.example.test/prefix/files/bdui/logo/unison-logo-light.svg" {
		t.Fatalf("independent media base was lost: %s", got)
	}
}

func TestDocumentsRejectInvalidMediaBase(t *testing.T) {
	for _, base := range []string{"", "/media", "ftp://cdn.example.test", "https://user:secret@cdn.example.test", "https://:8081", "https://bad host"} {
		t.Run(base, func(t *testing.T) {
			if _, err := Documents(base); err == nil {
				t.Fatal("invalid MEDIA_PUBLIC_URL was accepted")
			}
		})
	}
}
