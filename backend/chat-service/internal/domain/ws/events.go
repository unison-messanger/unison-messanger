package ws

type MessageType string

const (
	TypeChat MessageType = "chat"

	TypeTyping MessageType = "typing"

	TypeStatus MessageType = "status"

	TypeRead MessageType = "read"
)

type WsEvent struct {
	Type      MessageType `json:"type"`
	SenderId  string      `json:"sender_id,omitempty"`
	TargetId  string      `json:"target_id,omitempty"`
	Content   string      `json:"content,omitempty"`
	MessageId string      `json:"message_id,omitempty"`
	Timestamp int64       `json:"timestamp,omitempty"`
}
