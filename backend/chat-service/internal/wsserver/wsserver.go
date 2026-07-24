package wsserver

import (
	"log"
	"net/http"

	"github.com/gorilla/websocket"
)

type WsServer struct {
	Hub *Hub
}

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

func NewWsServer(h *Hub) *WsServer {
	return &WsServer{
		Hub: h,
	}
}

func (ws *WsServer) ServeWs(w http.ResponseWriter, r *http.Request) {
	userId := r.URL.Query().Get("userId")

	if userId == "" {
		http.Error(w, "User ID required", 400)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)

	if err != nil {
		log.Println(err)
		return
	}

	client := &Client{Hub: ws.Hub, Id: userId, Conn: conn, Send: make(chan []byte, 256)}

	client.Hub.Register <- client

	go client.WritePump()
	go client.ReadPump()
}
