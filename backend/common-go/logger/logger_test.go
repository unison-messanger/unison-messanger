package logger

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"strings"
	"testing"
)

func TestStructuredAttributesAndGroupsDoNotMutateParent(t *testing.T) {
	var output bytes.Buffer
	parent := NewWithHandler(slog.NewJSONHandler(&output, nil)).With("service", "chat")
	child := parent.WithGroup("request").With("user_id", "user-a")
	child.Info("child", "method", "GET")
	parent.Info("parent")

	decoder := json.NewDecoder(&output)
	var childEntry, parentEntry map[string]any
	if err := decoder.Decode(&childEntry); err != nil {
		t.Fatal(err)
	}
	if err := decoder.Decode(&parentEntry); err != nil {
		t.Fatal(err)
	}
	request, ok := childEntry["request"].(map[string]any)
	if !ok || request["user_id"] != "user-a" || request["method"] != "GET" || childEntry["service"] != "chat" {
		t.Fatalf("missing structured attributes: %v", childEntry)
	}
	if _, ok := parentEntry["request"]; ok || parentEntry["service"] != "chat" {
		t.Fatalf("child mutated parent: %v", parentEntry)
	}
}

func TestLevelsAndHandlerFiltering(t *testing.T) {
	var output bytes.Buffer
	log := NewWithHandler(slog.NewJSONHandler(&output, &slog.HandlerOptions{Level: slog.LevelInfo}))
	log.Debug("hidden")
	log.Info("info")
	log.Warn("warn")
	log.Error("error")
	if strings.Contains(output.String(), "hidden") {
		t.Fatal("debug message bypassed handler level")
	}
	decoder := json.NewDecoder(&output)
	for _, level := range []string{"INFO", "WARN", "ERROR"} {
		var entry map[string]any
		if err := decoder.Decode(&entry); err != nil {
			t.Fatal(err)
		}
		if entry["level"] != level {
			t.Fatalf("got level %v, want %s", entry["level"], level)
		}
	}
}
