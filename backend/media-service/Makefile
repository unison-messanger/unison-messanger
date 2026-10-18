.PHONY: build
build:
	go build -v -o bin/server ./cmd/server

.PHONY: start
start:
	go run ./cmd/server

.PHONY: test
test:
	go test -v -race -timeout 30s ./...

.DEFAULT_GOAL := build
