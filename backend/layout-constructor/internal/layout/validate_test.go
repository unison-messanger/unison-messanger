package layout

import (
	"errors"
	"strings"
	"testing"

	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
)

func TestValidateCanonicalFixtures(t *testing.T) {
	for _, locale := range []string{"ru", "en"} {
		for name, screen := range map[string]layoutv1.Screen{"auth": layoutv1.Screen_SCREEN_AUTH, "home": layoutv1.Screen_SCREEN_HOME} {
			t.Run(locale+"/"+name, func(t *testing.T) {
				if err := Validate(screen, fixture(t, locale, name)); err != nil {
					t.Fatal(err)
				}
			})
		}
	}
}

func TestValidateRejectsMalformedAuth(t *testing.T) {
	for _, tc := range []struct {
		name   string
		mutate func(*layoutv1.GetLayoutResponse)
	}{
		{"version", func(r *layoutv1.GetLayoutResponse) { r.SchemaVersion = 0 }},
		{"blank revision", func(r *layoutv1.GetLayoutResponse) { r.Revision = " " }},
		{"long revision", func(r *layoutv1.GetLayoutResponse) { r.Revision = strings.Repeat("a", 129) }},
		{"invalid revision", func(r *layoutv1.GetLayoutResponse) { r.Revision = "версия-1" }},
		{"regional locale", func(r *layoutv1.GetLayoutResponse) { r.Locale = "ru-RU" }},
		{"no branch", func(r *layoutv1.GetLayoutResponse) { r.Content = nil }},
		{"nil auth", func(r *layoutv1.GetLayoutResponse) { r.Content = &layoutv1.GetLayoutResponse_Auth{} }},
		{"nil branch pointer", func(r *layoutv1.GetLayoutResponse) { r.Content = (*layoutv1.GetLayoutResponse_Auth)(nil) }},
		{"blank title", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().PageTitle = "\t " }},
		{"long text", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().PageTitle = strings.Repeat("я", 4097) }},
		{"control character", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().PageTitle = "text\x00" }},
		{"missing brand", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Brand = nil }},
		{"missing image", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Brand.Image = nil }},
		{"missing phone", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Phone = nil }},
		{"missing submit", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Phone.Submit = nil }},
		{"missing country", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().CountrySelect = nil }},
		{"missing code", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code = nil }},
		{"missing back", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code.Back = nil }},
		{"missing resend", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code.Resend = nil }},
		{"missing messages", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Messages = nil }},
		{"invalid phone key", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Phone.Key = "email" }},
		{"invalid country key", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().CountrySelect.Key = "countries" }},
		{"invalid code key", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code.Key = "otp" }},
		{"invalid submit key", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Phone.Submit.Key = "https://handler" }},
		{"invalid back key", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code.Back.Key = "back" }},
		{"invalid resend key", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code.Resend.Key = "resend" }},
		{"no seconds", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code.Resend.CountdownLabel = "Resend" }},
		{"duplicate seconds", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code.Resend.CountdownLabel = "{seconds} {seconds}" }},
		{"other variable", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code.Resend.CountdownLabel = "{seconds} {minutes}" }},
		{"unmatched brace", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Code.Resend.CountdownLabel = "{seconds}}" }},
		{"relative image", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Brand.Image.Dark = "/image.svg" }},
		{"script image", func(r *layoutv1.GetLayoutResponse) { r.GetAuth().Brand.Image.Light = "javascript:alert(1)" }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			response := fixture(t, "ru", "auth")
			tc.mutate(response)
			if err := Validate(layoutv1.Screen_SCREEN_AUTH, response); !errors.Is(err, ErrInvalidContent) {
				t.Fatalf("Validate = %v; want invalid content", err)
			}
		})
	}
	if err := Validate(layoutv1.Screen_SCREEN_AUTH, nil); !errors.Is(err, ErrInvalidContent) {
		t.Fatalf("Validate(nil) = %v", err)
	}
}

func TestValidateRejectsMalformedNavigation(t *testing.T) {
	for _, tc := range []struct {
		name   string
		mutate func(*layoutv1.HomeLayout)
	}{
		{"missing navigation", func(home *layoutv1.HomeLayout) { home.BottomNavigation = nil }},
		{"empty navigation", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items = nil }},
		{"too many items", func(home *layoutv1.HomeLayout) {
			home.BottomNavigation.Items = append(home.BottomNavigation.Items, home.BottomNavigation.Items[0])
		}},
		{"nil item", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[0] = nil }},
		{"duplicate id", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[1] = home.BottomNavigation.Items[0] }},
		{"unknown id", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[0].Id = "admin" }},
		{"wrong route", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[0].Link = "/settings" }},
		{"external route", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[0].Link = "https://example.com" }},
		{"missing label", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[0].Label = nil }},
		{"blank label", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[0].Label.Value = " " }},
		{"missing colors", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[0].Label.Color = nil }},
		{"short color", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[0].Label.Color.Light = "#fff" }},
		{"expression color", func(home *layoutv1.HomeLayout) { home.BottomNavigation.Items[0].Label.Color.Dark = "url(script)" }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			response := fixture(t, "ru", "home")
			tc.mutate(response.GetHome())
			if err := Validate(layoutv1.Screen_SCREEN_HOME, response); !errors.Is(err, ErrInvalidContent) {
				t.Fatalf("Validate = %v; want invalid content", err)
			}
		})
	}
}

func TestValidateAllowsNavigationSubsetAndOrder(t *testing.T) {
	response := fixture(t, "en", "home")
	items := response.GetHome().BottomNavigation.Items
	response.GetHome().BottomNavigation.Items = []*layoutv1.NavigationItem{items[3], items[0]}
	if err := Validate(layoutv1.Screen_SCREEN_HOME, response); err != nil {
		t.Fatal(err)
	}
}

func TestValidateMediaURL(t *testing.T) {
	for _, value := range []string{
		"https://media.example.com/files/logo.svg", "http://localhost:8081/files/logo.svg", "http://127.0.0.1:8081/logo.svg",
		"https://[::1]:8081/logo.svg", "https://media.example.com./logo.svg?version=1", "https://media.example.com:65535/logo.svg",
	} {
		if err := ValidateMediaURL(value); err != nil {
			t.Errorf("ValidateMediaURL(%q) = %v", value, err)
		}
	}
	for _, value := range []string{
		"", "/files/logo.svg", "//media.example.com/logo.svg", "data:image/svg+xml,...", "javascript:alert(1)",
		"https:logo.svg", "https:///logo.svg", "https://user:password@media.example.com/logo.svg", "https://media.example.com:/logo.svg",
		"https://media.example.com:65536/logo.svg", "https://media.example.com:0/logo.svg", "https://media.example.com:notaport/logo.svg",
		"https://media.example.com/logo space.svg", " https://media.example.com/logo.svg", "https://-bad.example/logo.svg",
		"https://bad..example/logo.svg", "https://media.example.com\\@other.example/logo.svg", "https://[example.com]/logo.svg",
	} {
		if err := ValidateMediaURL(value); err == nil {
			t.Errorf("ValidateMediaURL(%q) unexpectedly passed", value)
		}
	}
}
