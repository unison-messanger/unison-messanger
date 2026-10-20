.PHONY: build start migrate test vet

build:
	go build -v -o bin/server ./cmd/server

start: build
	./bin/server

migrate:
	go run ./cmd/migrate

test:
	go test -v -race -timeout 30s ./...

vet:
	go vet ./...

.DEFAULT_GOAL := build
