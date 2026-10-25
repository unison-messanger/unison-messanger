package env_test

import (
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/env"
)

func TestString(t *testing.T) {
	const name = "UNISON_COMMON_TEST_STRING"
	for _, tt := range []struct {
		name  string
		value string
		unset bool
		want  string
	}{
		{name: "unset", unset: true, want: "fallback"},
		{name: "empty", want: "fallback"},
		{name: "value", value: "configured", want: "configured"},
		{name: "preserves whitespace", value: "  configured  ", want: "  configured  "},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv(name, tt.value)
			if tt.unset {
				if err := os.Unsetenv(name); err != nil {
					t.Fatal(err)
				}
			}
			if got := env.String(name, "fallback"); got != tt.want {
				t.Fatalf("String() = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestInt(t *testing.T) {
	const name = "UNISON_COMMON_TEST_INT"
	for _, tt := range []struct {
		value string
		want  int
	}{
		{value: "", want: 42},
		{value: "invalid", want: 42},
		{value: "1.5", want: 42},
		{value: " 12 ", want: 42},
		{value: "999999999999999999999999999999999999", want: 42},
		{value: "12", want: 12},
		{value: "0", want: 0},
		{value: "-5", want: -5},
	} {
		t.Run(tt.value, func(t *testing.T) {
			t.Setenv(name, tt.value)
			if got := env.Int(name, 42); got != tt.want {
				t.Fatalf("Int() = %d, want %d", got, tt.want)
			}
		})
	}
}

func TestDuration(t *testing.T) {
	const name = "UNISON_COMMON_TEST_DURATION"
	for _, tt := range []struct {
		value string
		want  time.Duration
	}{
		{value: "", want: time.Minute},
		{value: "invalid", want: time.Minute},
		{value: "10", want: time.Minute},
		{value: " 2s ", want: time.Minute},
		{value: "999999999999999999999999999999h", want: time.Minute},
		{value: "1m30s", want: 90 * time.Second},
		{value: "0", want: 0},
		{value: "-5s", want: -5 * time.Second},
	} {
		t.Run(tt.value, func(t *testing.T) {
			t.Setenv(name, tt.value)
			if got := env.Duration(name, time.Minute); got != tt.want {
				t.Fatalf("Duration() = %s, want %s", got, tt.want)
			}
		})
	}
}

func TestSplitCSV(t *testing.T) {
	for _, tt := range []struct {
		value string
		want  []string
	}{
		{value: ""},
		{value: " , \t,\n "},
		{value: "http://localhost:3000", want: []string{"http://localhost:3000"}},
		{value: " https://one.example , , https://two.example,\t", want: []string{"https://one.example", "https://two.example"}},
		{value: "one,one", want: []string{"one", "one"}},
	} {
		t.Run(tt.value, func(t *testing.T) {
			if got := env.SplitCSV(tt.value); !reflect.DeepEqual(got, tt.want) {
				t.Fatalf("SplitCSV() = %#v, want %#v", got, tt.want)
			}
		})
	}
}

func TestLoadDotEnvOptional(t *testing.T) {
	const name = "UNISON_COMMON_TEST_DOTENV_LOADED"
	t.Setenv(name, "")
	if err := os.Unsetenv(name); err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	filename := filepath.Join(dir, "loaded.env")
	writeDotEnv(t, filename, name+"=from-file\n")
	if err := env.LoadDotEnv(filepath.Join(dir, "missing.env"), filename); err != nil {
		t.Fatal(err)
	}
	if got := os.Getenv(name); got != "from-file" {
		t.Fatalf("loaded value = %q, want from-file", got)
	}
}

func TestLoadDotEnvPreservesProcessEnvironment(t *testing.T) {
	const name = "UNISON_COMMON_TEST_DOTENV_PRESERVED"
	for _, value := range []string{"from-process", ""} {
		t.Run(value, func(t *testing.T) {
			t.Setenv(name, value)
			filename := filepath.Join(t.TempDir(), "process.env")
			writeDotEnv(t, filename, name+"=from-file\n")
			if err := env.LoadDotEnv(filename); err != nil {
				t.Fatal(err)
			}
			if got := os.Getenv(name); got != value {
				t.Fatalf("process value = %q, want %q", got, value)
			}
		})
	}
}

func TestLoadDotEnvRejectsMalformedFile(t *testing.T) {
	dir := t.TempDir()
	filename := filepath.Join(dir, "malformed.env")
	writeDotEnv(t, filename, "UNISON_COMMON_TEST_DOTENV_MALFORMED=\"unterminated\n")
	err := env.LoadDotEnv(filepath.Join(dir, "missing.env"), filename)
	if err == nil || !strings.HasPrefix(err.Error(), "load .env: ") {
		t.Fatalf("LoadDotEnv() error = %v, want wrapped parsing error", err)
	}
}

func TestLoadDotEnvRejectsReadErrors(t *testing.T) {
	err := env.LoadDotEnv(t.TempDir())
	var pathErr *os.PathError
	if !errors.As(err, &pathErr) || !strings.HasPrefix(err.Error(), "load .env: ") {
		t.Fatalf("LoadDotEnv() error = %v, want wrapped read error", err)
	}
}

func writeDotEnv(t *testing.T, filename, content string) {
	t.Helper()
	if err := os.WriteFile(filename, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
}
