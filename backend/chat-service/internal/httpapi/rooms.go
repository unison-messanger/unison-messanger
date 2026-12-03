package httpapi

import (
	"net/http"

	"github.com/crucified999/chat-service/internal/auth"
	"github.com/crucified999/chat-service/internal/chat"
	"github.com/crucified999/chat-service/internal/models"
	"github.com/unison-messanger/unison-messanger/backend/common-go/httpx"
)

func (a *API) getRoom(w http.ResponseWriter, r *http.Request) {
	room, err := a.service.GetRoom(r.Context(), auth.UserID(r.Context()), r.PathValue("roomID"))
	a.writeRoom(w, room, err)
}

func (a *API) setRoomSettings(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Seconds *int `json:"message_ttl_seconds"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	if input.Seconds == nil {
		a.writeServiceError(w, chat.ErrInvalidInput)
		return
	}
	room, err := a.service.SetMessageTTL(r.Context(), auth.UserID(r.Context()), r.PathValue("roomID"), *input.Seconds)
	a.writeRoom(w, room, err)
}

func (a *API) setRoomMember(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Role string `json:"role"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	room, err := a.service.SetMemberRole(r.Context(), auth.UserID(r.Context()), r.PathValue("roomID"), r.PathValue("userID"), input.Role)
	a.writeRoom(w, room, err)
}

func (a *API) removeRoomMember(w http.ResponseWriter, r *http.Request) {
	room, err := a.service.RemoveMember(r.Context(), auth.UserID(r.Context()), r.PathValue("roomID"), r.PathValue("userID"))
	a.writeRoom(w, room, err)
}

func (a *API) writeRoom(w http.ResponseWriter, room models.Room, err error) {
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, room)
}

func (a *API) getRoomEncryptionKeys(w http.ResponseWriter, r *http.Request) {
	directory, err := a.service.GetRoomEncryptionKeys(r.Context(), auth.UserID(r.Context()), r.PathValue("roomID"))
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, directory)
}

func (a *API) registerEncryptionKey(w http.ResponseWriter, r *http.Request) {
	var input struct {
		PublicKey string `json:"public_key"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	if err := a.service.RegisterEncryptionKey(r.Context(), auth.UserID(r.Context()), r.PathValue("keyID"), input.PublicKey); err != nil {
		a.writeServiceError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) listOwnEncryptionKeys(w http.ResponseWriter, r *http.Request) {
	keys, err := a.service.ListOwnEncryptionKeys(r.Context(), auth.UserID(r.Context()))
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string][]models.EncryptionKey{"keys": keys})
}

func (a *API) revokeEncryptionKey(w http.ResponseWriter, r *http.Request) {
	if err := a.service.RevokeEncryptionKey(r.Context(), auth.UserID(r.Context()), r.PathValue("keyID")); err != nil {
		a.writeServiceError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) editMessage(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Content          string  `json:"content"`
		EncryptedContent *string `json:"encrypted_content"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	message, err := a.service.EditMessage(r.Context(), auth.UserID(r.Context()), r.PathValue("roomID"), r.PathValue("messageID"), input.Content, input.EncryptedContent)
	if err != nil {
		a.writeServiceError(w, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, message)
}
