package handler

import (
	"net/http"

	"github.com/crucified999/chat-service/internal/wsserver"
)

type WsHandler struct {
	hub *wsserver.Hub
}

type CreateRoomRequest struct {
	Id string `json:"id"`
	Name string `json:"name"`
}

func NewWsHandler(h *wsserver.Hub) *WsHandler {
	return &WsHandler{
		hub: h,
	}
}

func (wh *WsHandler) CreateRoom(w http.ResponseWriter, r *http.Request) {
	
}
