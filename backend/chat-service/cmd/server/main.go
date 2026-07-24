package main

import (
	"net/http"

	"github.com/crucified999/chat-service/internal/container"
	"github.com/crucified999/chat-service/internal/pkg/config"
	"github.com/crucified999/chat-service/internal/pkg/logger"
	"github.com/crucified999/chat-service/internal/wsserver"
)

func main() {
	appLogger := logger.NewLogger()

	cfg, err := config.Load()

	if err != nil {
		panic(err)
	}

	app, err := container.NewContainer(cfg)

	if err != nil {
		appLogger.Error("[MAIN] Failed to start app", "err", err)
	}

	defer app.DB.Close()
	defer app.Redis.Close()

	hub := wsserver.NewHub(app.Redis, appLogger)
	wsServer := wsserver.NewWsServer(hub)

	go hub.Run()

	http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		wsServer.ServeWs(w, r)
	})

	if err := http.ListenAndServe(":8080", nil); err != nil {
		app.Logger.Error("[MAIN] Server has failed to start", "err", err)
	}
}
