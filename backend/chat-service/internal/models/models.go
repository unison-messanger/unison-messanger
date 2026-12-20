package models

import "time"

const (
	RoomTypeDirect = "direct"
	RoomTypeGroup  = "group"
	RoomRoleOwner  = "owner"
	RoomRoleAdmin  = "admin"
	RoomRoleMember = "member"

	MaxMessageTTLSeconds = 30 * 24 * 60 * 60

	MessageKindText  = "text"
	MessageKindImage = "image"
	MessageKindVideo = "video"
	MessageKindFile  = "file"
	MessageKindVoice = "voice"

	MessageDeleteScopeSelf     = "self"
	MessageDeleteScopeEveryone = "everyone"

	MaxAttachmentBytes = 32 << 20 // 32 MiB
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

type AttachmentInput struct {
	Kind       string  `json:"kind"`
	MediaKey   string  `json:"media_key"`
	MimeType   string  `json:"mime_type"`
	SizeBytes  int64   `json:"size_bytes"`
	FileName   *string `json:"file_name,omitempty"`
	DurationMs *int    `json:"duration_ms,omitempty"`
	Width      *int    `json:"width,omitempty"`
	Height     *int    `json:"height,omitempty"`
}

type Message struct {
	ID               string              `json:"id"`
	RoomID           string              `json:"room_id"`
	SenderID         string              `json:"sender_id"`
	ClientID         *string             `json:"client_id,omitempty"`
	Content          string              `json:"content"`
	EncryptedContent *string             `json:"encrypted_content,omitempty"`
	Kind             string              `json:"kind"`
	Attachments      []MessageAttachment `json:"attachments,omitempty"`
	Reactions        []MessageReaction   `json:"reactions,omitempty"`
	Replies          []MessageReply      `json:"replies,omitempty"`
	ReplyTo          *MessageReplyTo     `json:"reply_to,omitempty"`
	CreatedAt        time.Time           `json:"created_at"`
	EditedAt         *time.Time          `json:"edited_at,omitempty"`
	DeletedAt        *time.Time          `json:"deleted_at,omitempty"`
	ExpiresAt        *time.Time          `json:"expires_at,omitempty"`
}

type MessageReply struct {
	MessageID string    `json:"message_id"`
	ReplyID   string    `json:"reply_id"`
	CreatedAt time.Time `json:"created_at"`
}

type MessageReplyTo struct {
	ExpiresAt        *time.Time `json:"expires_at,omitempty"`
	MessageID        string     `json:"message_id"`
	SenderID         string     `json:"sender_id"`
	Content          string     `json:"content"`
	EncryptedContent *string    `json:"encrypted_content,omitempty"`
}

type MessageReaction struct {
	MessageID string    `json:"message_id"`
	UserID    string    `json:"user_id"`
	Reaction  string    `json:"reaction"`
	CreatedAt time.Time `json:"created_at"`
}

type SendMessageInput struct {
	ClientID         *string           `json:"client_id,omitempty"`
	Content          string            `json:"content"`
	EncryptedContent *string           `json:"encrypted_content,omitempty"`
	Kind             string            `json:"kind"`
	Attachments      []AttachmentInput `json:"attachments,omitempty"`
	Reactions        []MessageReaction `json:"reactions,omitempty"`
}

type UploadMediaResult struct {
	MediaKey   string  `json:"media_key"`
	URL        string  `json:"url"`
	Kind       string  `json:"kind"`
	MimeType   string  `json:"mime_type"`
	SizeBytes  int64   `json:"size_bytes"`
	FileName   *string `json:"file_name,omitempty"`
	Width      *int    `json:"width,omitempty"`
	Height     *int    `json:"height,omitempty"`
	DurationMs *int    `json:"duration_ms,omitempty"`
}

type EncryptionKey struct {
	UserID    string    `json:"user_id"`
	KeyID     string    `json:"key_id"`
	PublicKey string    `json:"public_key"`
	CreatedAt time.Time `json:"created_at"`
}

type EncryptionDirectory struct {
	MemberIDs      []string        `json:"member_ids"`
	Keys           []EncryptionKey `json:"keys"`
	HistoricalKeys []EncryptionKey `json:"historical_keys"`
}

type EncryptionRecipients struct {
	SenderKeyID string
	KeyIDs      map[string]struct{}
}

type RoomMember struct {
	UserID string `json:"user_id"`
	Role   string `json:"role"`
}

type Room struct {
	ID                string       `json:"id"`
	Type              string       `json:"type"`
	Name              *string      `json:"name,omitempty"`
	CreatedBy         string       `json:"created_by"`
	MemberIDs         []string     `json:"member_ids"`
	Members           []RoomMember `json:"members"`
	MessageTTLSeconds int          `json:"message_ttl_seconds"`
	LastMessage       *Message     `json:"last_message,omitempty"`
	UnreadCount       int64        `json:"unread_count"`
	CreatedAt         time.Time    `json:"created_at"`
	UpdatedAt         time.Time    `json:"updated_at"`
	LastReadAt        *time.Time   `json:"last_read_at,omitempty"`
	PeerLastReadAt    *time.Time   `json:"peer_last_read_at,omitempty"`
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

type MessageSearchStats struct {
	Total          int64      `json:"total"`
	FirstMessageAt *time.Time `json:"first_message_at,omitempty"`
	LastMessageAt  *time.Time `json:"last_message_at,omitempty"`
	NextExpiryAt   *time.Time `json:"next_expiry_at,omitempty"`
}

type MessageContext struct {
	Items    []Message `json:"items"`
	AnchorID string    `json:"anchor_id"`
}

type RoomPage struct {
	Items      []Room `json:"items"`
	NextCursor string `json:"next_cursor,omitempty"`
}
