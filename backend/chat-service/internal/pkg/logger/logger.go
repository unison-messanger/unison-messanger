package logger

import (
	"log/slog"
	"os"
)

type Logger interface {
	Debug(message string, args ...any)
	Info(message string, args ...any)
	Warn(message string, args ...any)
	Error(message string, args ...any)
	With(args ...any) Logger
}

type SlogAdapter struct {
	l *slog.Logger
}

func NewLogger() Logger {
	handler := slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelDebug,
	})

	return &SlogAdapter{
		l: slog.New(handler),
	}
}

func (sa *SlogAdapter) Debug(message string, args ...any) {
	sa.l.Debug(message, args...)
}

func (sa *SlogAdapter) Info(message string, args ...any) {
	sa.l.Info(message, args...)
}

func (sa *SlogAdapter) Warn(message string, args ...any) {
	sa.l.Warn(message, args...)
}

func (sa *SlogAdapter) Error(message string, args ...any) {
	sa.l.Error(message, args...)
}

func (sa *SlogAdapter) With(args ...any) Logger {
	return &SlogAdapter{
		l: sa.l.With(args...),
	}
}
