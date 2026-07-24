package models

const (
	TypePrivate = "private"

	TypeGroup = "group"

	TypeTyping = "typing"

	TypeStatus = "status"
)

type Message struct {
	Type     string `json:"type"`
	SenderId string `json:"senderId,omitempty"`
	TargetId string `json:"targetId,omitempty"`
	Content  string `json:"content,omitempty"`
	IsTyping bool   `json:"isTyping,omitempty"`
	Status   string `json:"status,omitempty"`
}
