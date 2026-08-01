package chat

import (
	"testing"
	"time"
)

func TestMessageCursorRoundTrip(t *testing.T) {
	createdAt := time.Date(2026, 7, 26, 12, 30, 0, 123, time.UTC)
	id := "f50d459a-0553-427d-88f6-330033cd3b1e"

	decodedTime, decodedID, err := decodeCursor(encodeCursor(createdAt, id))
	if err != nil {
		t.Fatalf("decode cursor: %v", err)
	}
	if decodedTime == nil || !decodedTime.Equal(createdAt) {
		t.Fatalf("unexpected timestamp: %v", decodedTime)
	}
	if decodedID == nil || *decodedID != id {
		t.Fatalf("unexpected id: %v", decodedID)
	}
}

func TestDecodeCursorRejectsMalformedValue(t *testing.T) {
	if _, _, err := decodeCursor("not-a-cursor"); err == nil {
		t.Fatal("expected malformed cursor to be rejected")
	}
}

func TestNormalizeLimit(t *testing.T) {
	tests := []struct {
		value int
		want  int
	}{
		{value: 0, want: 50},
		{value: -1, want: 50},
		{value: 25, want: 25},
		{value: 101, want: 100},
	}
	for _, test := range tests {
		if got := normalizeLimit(test.value, 50, 100); got != test.want {
			t.Fatalf("normalizeLimit(%d) = %d, want %d", test.value, got, test.want)
		}
	}
}

func TestValidUserIDAcceptsNanoID(t *testing.T) {
	if !validUserID("V1StGXR8_Z5jdHi6B-myT") {
		t.Fatal("expected nanoid user id to be accepted")
	}
	for _, value := range []string{"", " user", "user id", "user\nid"} {
		if validUserID(value) {
			t.Fatalf("expected %q to be rejected", value)
		}
	}
}
