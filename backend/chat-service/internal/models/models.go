package models

import "time"

const (
	RoomTypeDirect = "direct"
	RoomTypeGroup  = "group"

	MessageKindText  = "text"
	MessageKindImage = "image"
	MessageKindFile  = "file"
	MessageKindVoice = "voice"
)

type MessageAttachment struct {
	ID         string  `json:"id"`
	Kind       string  `json:"kind"`
	MediaKey   string  `json:"media_key"`
	URL        *string `json:"url,omitempty"`
	MimeType   string  `json:"mime_type"`
	SizeBytes  int64   `json:"size_bytes"`
	FileName   *string `json:"file_name,omitempty"`
	DurationMs *int    `json:"duration_ms,omitempty"`
	Width      *int    `json:"width,omitempty"`
	Height     *int    `json:"height,omitempty"`
	SortOrder  int16   `json:"sort_order"`
}

type Message struct {
	ID          string              `json:"id"`
	RoomID      string              `json:"room_id"`
	SenderID    string              `json:"sender_id"`
	ClientID    *string             `json:"client_id,omitempty"`
	Content     string              `json:"content"`
	Kind        string              `json:"kind"`
	Attachments []MessageAttachment `json:"attachments,omitempty"`
	CreatedAt   time.Time           `json:"created_at"`
	EditedAt    *time.Time          `json:"edited_at,omitempty"`
	DeletedAt   *time.Time          `json:"deleted_at,omitempty"`
}

type SendMessageInput struct {
	ClientID *string `json:"client_id,omitempty"`
	Content  string  `json:"content"`
	Kind     string  `json:"kind"`
}

type Room struct {
	ID          string     `json:"id"`
	Type        string     `json:"type"`
	Name        *string    `json:"name,omitempty"`
	CreatedBy   string     `json:"created_by"`
	MemberIDs   []string   `json:"member_ids"`
	LastMessage *Message   `json:"last_message,omitempty"`
	UnreadCount int64      `json:"unread_count"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
	LastReadAt  *time.Time `json:"last_read_at,omitempty"`
}

type CreateRoomInput struct {
	Type      string   `json:"type"`
	Name      *string  `json:"name,omitempty"`
	MemberIDs []string `json:"member_ids"`
}

type MessagePage struct {
	Items      []Message `json:"items"`
	NextCursor string    `json:"next_cursor,omitempty"`
}

type RoomPage struct {
	Items []Room `json:"items"`
}
