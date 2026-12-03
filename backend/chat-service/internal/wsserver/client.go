package wsserver

import (
	"context"
	"encoding/json"
	"errors"
	"sync"
	"time"

	"github.com/crucified999/chat-service/internal/chat"
	"github.com/crucified999/chat-service/internal/models"
	"github.com/gorilla/websocket"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

const (
	writeWait      = 10 * time.Second
	pongWait       = 60 * time.Second
	pingPeriod     = (pongWait * 9) / 10
	maxMessageSize = 512 * 1024
	commandTimeout = 10 * time.Second
)

type Client struct {
	Hub          *Hub
	UserID       string
	SessionID    string
	Conn         *websocket.Conn
	Service      *chat.Service
	Send         chan []byte
	Done         chan struct{}
	Log          logger.Logger
	VerifyAccess func(context.Context) error
	once         sync.Once
	leaveOnce    sync.Once
}

type clientCommand struct {
	Type             string                   `json:"type"`
	RequestID        string                   `json:"request_id,omitempty"`
	RoomID           string                   `json:"room_id"`
	ClientID         *string                  `json:"client_id,omitempty"`
	Content          string                   `json:"content,omitempty"`
	EncryptedContent *string                  `json:"encrypted_content,omitempty"`
	Kind             string                   `json:"kind,omitempty"`
	Attachments      []models.AttachmentInput `json:"attachments,omitempty"`
	MessageID        string                   `json:"message_id,omitempty"`
	IsTyping         *bool                    `json:"is_typing,omitempty"`
}

func (c *Client) ReadPump() {
	defer func() {
		c.Hub.Unregister(c)
	}()

	c.Conn.SetReadLimit(maxMessageSize)
	_ = c.Conn.SetReadDeadline(time.Now().Add(pongWait))
	c.Conn.SetPongHandler(func(string) error {
		return c.Conn.SetReadDeadline(time.Now().Add(pongWait))
	})

	for {
		_, message, err := c.Conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				c.Log.Warn("WebSocket read failed", "err", err)
			}
			return
		}
		if !c.accessAllowed() {
			return
		}
		c.handleCommand(message)
	}
}

func (c *Client) WritePump() {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		c.Hub.Unregister(c)
	}()

	for {
		select {
		case message := <-c.Send:
			if !c.accessAllowed() {
				return
			}
			_ = c.Conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.Conn.WriteMessage(websocket.TextMessage, message); err != nil {
				return
			}
		case <-ticker.C:
			if !c.accessAllowed() {
				return
			}
			_ = c.Conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.Conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		case <-c.Done:
			_ = c.Conn.SetWriteDeadline(time.Now().Add(writeWait))
			_ = c.Conn.WriteMessage(websocket.CloseMessage, []byte{})
			return
		}
	}
}

func (c *Client) accessAllowed() bool {
	if c.VerifyAccess == nil {
		return true
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	return c.VerifyAccess(ctx) == nil
}

func (c *Client) handleCommand(raw []byte) {
	var command clientCommand
	if err := json.Unmarshal(raw, &command); err != nil {
		c.sendError(command.RequestID, "invalid_json", "invalid JSON command")
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), commandTimeout)
	defer cancel()

	var err error
	switch command.Type {
	case "message.send":
		_, err = c.Service.SendMessage(ctx, c.UserID, command.RoomID, models.SendMessageInput{
			ClientID:         command.ClientID,
			Content:          command.Content,
			EncryptedContent: command.EncryptedContent,
			Kind:             command.Kind,
			Attachments:      command.Attachments,
		})
	case "typing.set":
		if command.IsTyping == nil {
			err = chat.ErrInvalidInput
		} else {
			err = c.Service.SetTyping(ctx, c.UserID, command.RoomID, *command.IsTyping)
		}
	case "message.read":
		err = c.Service.MarkRead(ctx, c.UserID, command.RoomID, command.MessageID)
	default:
		c.sendError(command.RequestID, "unsupported_command", "unsupported command type")
		return
	}
	if err != nil {
		code, message := publicError(err)
		c.sendError(command.RequestID, code, message)
	}
}

func (c *Client) sendError(requestID, code, message string) {
	payload, _ := json.Marshal(map[string]any{
		"type": "error",
		"data": map[string]string{
			"request_id": requestID,
			"code":       code,
			"message":    message,
		},
	})
	_ = c.Enqueue(payload)
}

func (c *Client) Enqueue(message []byte) bool {
	select {
	case <-c.Done:
		return false
	default:
	}
	select {
	case c.Send <- message:
		return true
	default:
		return false
	}
}

func (c *Client) Close() {
	c.once.Do(func() {
		close(c.Done)
		_ = c.Conn.Close()
	})
}

func (c *Client) leavePresence() {
	c.leaveOnce.Do(func() {
		if c.Service == nil || c.SessionID == "" {
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), commandTimeout)
		defer cancel()
		if err := c.Service.HandleDisconnect(ctx, c.UserID, c.SessionID); err != nil {
			c.Log.Warn("failed to update presence on disconnect", "err", err)
		}
	})
}

func publicError(err error) (string, string) {
	switch {
	case errors.Is(err, chat.ErrInvalidInput):
		return "invalid_input", err.Error()
	case errors.Is(err, chat.ErrForbidden):
		return "forbidden", "room access denied"
	case errors.Is(err, chat.ErrConflict):
		return "conflict", err.Error()
	case errors.Is(err, chat.ErrNotFound):
		return "not_found", "resource not found"
	case errors.Is(err, context.DeadlineExceeded):
		return "timeout", "operation timed out"
	default:
		return "internal_error", "internal server error"
	}
}
