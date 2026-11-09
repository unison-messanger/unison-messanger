package layout

import (
	"fmt"
	"net"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
)

var (
	revisionPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`)
	colorPattern    = regexp.MustCompile(`^#[A-Fa-f0-9]{6}$`)
	hostLabel       = regexp.MustCompile(`^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$`)
)

// Validate checks semantic requirements that proto3 cannot express, directly on
// the generated contract. All failures wrap ErrInvalidContent.
func Validate(screen layoutv1.Screen, response *layoutv1.GetLayoutResponse) error {
	if response == nil {
		return invalid("layout", "is required")
	}
	if response.SchemaVersion != 1 {
		return invalid("schema_version", "must be 1")
	}
	if !revisionPattern.MatchString(response.Revision) {
		return invalid("revision", "must be 1..128 ASCII letters, digits, dots, underscores or hyphens, starting with a letter or digit")
	}
	if response.Locale != "ru" && response.Locale != "en" {
		return invalid("locale", "must be ru or en")
	}
	switch screen {
	case layoutv1.Screen_SCREEN_AUTH:
		branch, ok := response.Content.(*layoutv1.GetLayoutResponse_Auth)
		if !ok || branch == nil || branch.Auth == nil {
			return invalid("auth", "must match the requested screen and be present")
		}
		return validateAuth(branch.Auth)
	case layoutv1.Screen_SCREEN_HOME:
		branch, ok := response.Content.(*layoutv1.GetLayoutResponse_Home)
		if !ok || branch == nil || branch.Home == nil {
			return invalid("home", "must match the requested screen and be present")
		}
		return validateHome(branch.Home)
	default:
		return invalid("screen", "must be auth or home")
	}
}

func validateAuth(auth *layoutv1.AuthLayout) error {
	brand, phone, country, code, messages := auth.GetBrand(), auth.GetPhone(), auth.GetCountrySelect(), auth.GetCode(), auth.GetMessages()
	keys := []struct{ field, value, want string }{
		{"auth.phone.key", phone.GetKey(), "phone"},
		{"auth.phone.submit.key", phone.GetSubmit().GetKey(), "sendOtp"},
		{"auth.country_select.key", country.GetKey(), "country"},
		{"auth.code.key", code.GetKey(), "code"},
		{"auth.code.back.key", code.GetBack().GetKey(), "editPhone"},
		{"auth.code.resend.key", code.GetResend().GetKey(), "resendCode"},
	}
	for _, key := range keys {
		if key.value != key.want {
			return invalid(key.field, "must be "+key.want)
		}
	}
	texts := []struct{ field, value string }{
		{"auth.page_title", auth.GetPageTitle()},
		{"auth.brand.title", brand.GetTitle()},
		{"auth.brand.alt", brand.GetAlt()},
		{"auth.phone.label", phone.GetLabel()},
		{"auth.phone.placeholder", phone.GetPlaceholder()},
		{"auth.phone.hint", phone.GetHint()},
		{"auth.phone.submit.label", phone.GetSubmit().GetLabel()},
		{"auth.country_select.search_placeholder", country.GetSearchPlaceholder()},
		{"auth.country_select.empty_message", country.GetEmptyMessage()},
		{"auth.country_select.open_label", country.GetOpenLabel()},
		{"auth.country_select.close_label", country.GetCloseLabel()},
		{"auth.code.label", code.GetLabel()},
		{"auth.code.hint", code.GetHint()},
		{"auth.code.back.label", code.GetBack().GetLabel()},
		{"auth.code.resend.label", code.GetResend().GetLabel()},
		{"auth.code.resend.countdown_label", code.GetResend().GetCountdownLabel()},
		{"auth.messages.send_code_error", messages.GetSendCodeError()},
		{"auth.messages.invalid_code", messages.GetInvalidCode()},
		{"auth.messages.invalid_phone", messages.GetInvalidPhone()},
		{"auth.messages.network_error", messages.GetNetworkError()},
		{"auth.messages.verify_error", messages.GetVerifyError()},
		{"auth.messages.otp_rate_limited", messages.GetOtpRateLimited()},
	}
	for _, field := range texts {
		if err := validateText(field.field, field.value); err != nil {
			return err
		}
	}
	countdown := code.GetResend().GetCountdownLabel()
	if strings.Count(countdown, "{seconds}") != 1 || strings.ContainsAny(strings.Replace(countdown, "{seconds}", "", 1), "{}") {
		return invalid("auth.code.resend.countdown_label", "must contain exactly one {seconds} and no other braces")
	}
	return validateImage("auth.brand.image", brand.GetImage())
}

func validateHome(home *layoutv1.HomeLayout) error {
	items := home.GetBottomNavigation().GetItems()
	if len(items) < 1 || len(items) > 4 {
		return invalid("home.bottom_navigation.items", "must contain 1..4 items")
	}
	routes := map[string]string{"contacts": "/contacts", "calls": "/calls", "chats": "/", "settings": "/settings"}
	seen := make(map[string]bool, len(items))
	for index, item := range items {
		field := fmt.Sprintf("home.bottom_navigation.items[%d]", index)
		if item == nil {
			return invalid(field, "is required")
		}
		route, ok := routes[item.Id]
		if !ok || route != item.Link {
			return invalid(field, "must contain a supported id and its corresponding route")
		}
		if seen[item.Id] {
			return invalid(field+".id", "must be unique")
		}
		seen[item.Id] = true
		if err := validateImage(field+".image", item.Image); err != nil {
			return err
		}
		if err := validateText(field+".label.value", item.GetLabel().GetValue()); err != nil {
			return err
		}
		colors := item.GetLabel().GetColor()
		if !colorPattern.MatchString(colors.GetLight()) || !colorPattern.MatchString(colors.GetDark()) {
			return invalid(field+".label.color", "light and dark must use #RRGGBB")
		}
	}
	return nil
}

func validateText(field, value string) error {
	if strings.TrimSpace(value) == "" || !utf8.ValidString(value) || utf8.RuneCountInString(value) > 4096 {
		return invalid(field, "must contain 1..4096 characters of nonblank UTF-8 text")
	}
	for _, char := range value {
		if unicode.IsControl(char) && char != '\n' && char != '\r' && char != '\t' {
			return invalid(field, "must not contain control characters")
		}
	}
	// Text is never interpreted as markup, a template, or an executable action.
	return nil
}

func validateImage(field string, image *layoutv1.ThemedImage) error {
	if image == nil {
		return invalid(field, "is required")
	}
	if err := ValidateMediaURL(image.Light); err != nil {
		return invalid(field+".light", err.Error())
	}
	if err := ValidateMediaURL(image.Dark); err != nil {
		return invalid(field+".dark", err.Error())
	}
	return nil
}

// ValidateMediaURL checks absolute HTTP(S) media URLs without resolving hosts or
// fetching content. Local development addresses are valid; the configured public
// media origin is responsible for selecting a client-reachable address.
func ValidateMediaURL(value string) error {
	if len(value) == 0 || len(value) > 4096 || strings.ContainsAny(value, "\\ \t\r\n") {
		return fmt.Errorf("must be an absolute HTTP(S) URL without whitespace or backslashes")
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.Opaque != "" || parsed.User != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return fmt.Errorf("must be an absolute HTTP(S) URL without credentials")
	}
	hostname := parsed.Hostname()
	if hostname == "" || strings.HasSuffix(parsed.Host, ":") {
		return fmt.Errorf("must contain a valid host and optional port")
	}
	if port := parsed.Port(); port != "" {
		number, err := strconv.Atoi(port)
		if err != nil || number < 1 || number > 65535 {
			return fmt.Errorf("port must be between 1 and 65535")
		}
	}
	if net.ParseIP(hostname) != nil {
		return nil
	}
	if strings.ContainsAny(parsed.Host, "[]") {
		return fmt.Errorf("bracketed host must be an IP address")
	}
	hostname = strings.TrimSuffix(hostname, ".")
	if len(hostname) > 253 {
		return fmt.Errorf("hostname is too long")
	}
	for _, label := range strings.Split(hostname, ".") {
		if !hostLabel.MatchString(label) {
			return fmt.Errorf("must contain a valid hostname or IP address")
		}
	}
	return nil
}

func invalid(field, reason string) error {
	return fmt.Errorf("%w: %s %s", ErrInvalidContent, field, reason)
}
