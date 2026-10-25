// Package logger provides structured logging shared by Go services.
package logger

import (
	"log/slog"
	"os"

	"github.com/lmittmann/tint"
)

type Logger interface {
	Debug(message string, args ...any)
	Info(message string, args ...any)
	Warn(message string, args ...any)
	Error(message string, args ...any)
	With(args ...any) Logger
	WithGroup(name string) Logger
}

type slogAdapter struct {
	l *slog.Logger
}

// New writes JSON logs at debug level and above to stdout.
func New() Logger {
	return NewWithHandler(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelDebug,
	}))
}

// NewText writes colored development logs, respecting NO_COLOR.
// A nonempty prefix is attached as a structured attribute.
func NewText(prefix string) Logger {
	log := NewWithHandler(tint.NewTextHandler(os.Stdout, &tint.Options{
		Level:      slog.LevelDebug,
		TimeFormat: "15:04:05.000",
		NoColor:    os.Getenv("NO_COLOR") != "",
		ReplaceAttr: func(groups []string, attr slog.Attr) slog.Attr {
			if len(groups) == 0 && attr.Key == slog.LevelKey {
				if level, ok := attr.Value.Any().(slog.Level); ok && level == slog.LevelDebug {
					return tint.Attr(12, attr)
				}
			}
			return attr
		},
	}))
	if prefix != "" {
		log = log.With("prefix", prefix)
	}
	return log
}

// NewWithHandler allows services and tests to choose the output and level
// without creating another logger implementation.
func NewWithHandler(handler slog.Handler) Logger {
	return &slogAdapter{l: slog.New(handler)}
}

func (s *slogAdapter) Debug(message string, args ...any) { s.l.Debug(message, args...) }
func (s *slogAdapter) Info(message string, args ...any)  { s.l.Info(message, args...) }
func (s *slogAdapter) Warn(message string, args ...any)  { s.l.Warn(message, args...) }
func (s *slogAdapter) Error(message string, args ...any) { s.l.Error(message, args...) }

func (s *slogAdapter) With(args ...any) Logger {
	return &slogAdapter{l: s.l.With(args...)}
}

func (s *slogAdapter) WithGroup(name string) Logger {
	return &slogAdapter{l: s.l.WithGroup(name)}
}
