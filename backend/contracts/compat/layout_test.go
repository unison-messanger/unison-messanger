package compat_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
)

func TestLayoutFixtureRoundTrips(t *testing.T) {
	for _, locale := range []string{"ru", "en"} {
		for _, screen := range []string{"auth", "home"} {
			t.Run(locale+"/"+screen, func(t *testing.T) {
				fixture, err := os.ReadFile(filepath.Join("..", "layouts", "v1", "examples", locale, screen+".json"))
				if err != nil {
					t.Fatal(err)
				}
				layout := new(layoutv1.GetLayoutResponse)
				// Unknown fields and conflicting oneof branches must not be silently discarded.
				if err := protojson.Unmarshal(fixture, layout); err != nil {
					t.Fatalf("fixture is not canonical GetLayoutResponse JSON: %v", err)
				}
				if layout.SchemaVersion != 1 || layout.Locale != locale || layout.Revision == "" {
					t.Fatalf("unexpected layout metadata: %v", layout)
				}
				if screen == "auth" {
					assertAuthLayout(t, layout)
				} else {
					assertHomeLayout(t, layout)
				}

				wire, err := proto.Marshal(layout)
				if err != nil {
					t.Fatal(err)
				}
				fromWire := new(layoutv1.GetLayoutResponse)
				if err := proto.Unmarshal(wire, fromWire); err != nil {
					t.Fatal(err)
				}
				if !proto.Equal(fromWire, layout) {
					t.Fatalf("binary round trip changed layout: got %v, want %v", fromWire, layout)
				}

				encoded, err := protojson.Marshal(fromWire)
				if err != nil {
					t.Fatal(err)
				}
				fromJSON := new(layoutv1.GetLayoutResponse)
				if err := protojson.Unmarshal(encoded, fromJSON); err != nil {
					t.Fatal(err)
				}
				if !proto.Equal(fromJSON, layout) {
					t.Fatalf("protobuf JSON round trip changed layout: got %v, want %v", fromJSON, layout)
				}
				var gotJSON, wantJSON any
				if err := json.Unmarshal(encoded, &gotJSON); err != nil {
					t.Fatal(err)
				}
				if err := json.Unmarshal(fixture, &wantJSON); err != nil {
					t.Fatal(err)
				}
				if !reflect.DeepEqual(gotJSON, wantJSON) {
					t.Fatalf("protobuf JSON changed fixture fields: got %s, want %s", encoded, fixture)
				}
			})
		}
	}
}

func assertAuthLayout(t *testing.T, response *layoutv1.GetLayoutResponse) {
	t.Helper()
	branch, ok := response.Content.(*layoutv1.GetLayoutResponse_Auth)
	if !ok || branch.Auth == nil || response.GetHome() != nil {
		t.Fatalf("content must contain only auth: %T", response.Content)
	}
	auth := branch.Auth
	if auth.GetPhone().GetKey() != "phone" || auth.GetPhone().GetSubmit().GetKey() != "sendOtp" ||
		auth.GetCountrySelect().GetKey() != "country" || auth.GetCode().GetKey() != "code" ||
		auth.GetCode().GetBack().GetKey() != "editPhone" || auth.GetCode().GetResend().GetKey() != "resendCode" {
		t.Fatalf("stable auth field/action keys changed: %v", auth)
	}
	if strings.Count(auth.GetCode().GetResend().GetCountdownLabel(), "{seconds}") != 1 {
		t.Fatalf("countdown must preserve its seconds placeholder: %q", auth.GetCode().GetResend().GetCountdownLabel())
	}
	wantImage := &layoutv1.ThemedImage{
		Light: "http://localhost:8081/files/bdui/logo/unison-logo-light.svg",
		Dark:  "http://localhost:8081/files/bdui/logo/unison-logo-dark.svg",
	}
	if !proto.Equal(auth.GetBrand().GetImage(), wantImage) {
		t.Fatalf("themed brand image = %v, want %v", auth.GetBrand().GetImage(), wantImage)
	}
}

func assertHomeLayout(t *testing.T, response *layoutv1.GetLayoutResponse) {
	t.Helper()
	branch, ok := response.Content.(*layoutv1.GetLayoutResponse_Home)
	if !ok || branch.Home == nil || response.GetAuth() != nil {
		t.Fatalf("content must contain only home: %T", response.Content)
	}
	items := branch.Home.GetBottomNavigation().GetItems()
	wantIDs := []string{"contacts", "calls", "chats", "settings"}
	wantLinks := []string{"/contacts", "/calls", "/", "/settings"}
	if len(items) != len(wantIDs) {
		t.Fatalf("navigation has %d items, want %d", len(items), len(wantIDs))
	}
	for index, item := range items {
		if item.Id != wantIDs[index] || item.Link != wantLinks[index] {
			t.Errorf("navigation item %d = %q -> %q, want %q -> %q", index, item.Id, item.Link, wantIDs[index], wantLinks[index])
		}
		wantImage := &layoutv1.ThemedImage{
			Light: "http://localhost:8081/files/bdui/bottom-sheet/" + item.Id + "-light.svg",
			Dark:  "http://localhost:8081/files/bdui/bottom-sheet/" + item.Id + "-dark.svg",
		}
		if !proto.Equal(item.GetImage(), wantImage) {
			t.Errorf("navigation image = %v, want %v", item.GetImage(), wantImage)
		}
		wantColor := &layoutv1.ThemedColor{Light: "#111111", Dark: "#FFFFFF"}
		if !proto.Equal(item.GetLabel().GetColor(), wantColor) || item.GetLabel().GetValue() == "" {
			t.Errorf("navigation label must preserve its text and themed colors: %v", item.GetLabel())
		}
	}
}
