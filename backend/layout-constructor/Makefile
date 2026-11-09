.DEFAULT_GOAL := build
.PHONY: build start migrate seed import test vet

build:
	go build -v -o bin/server ./cmd/server

start:
	go run ./cmd/server

migrate:
	go run ./cmd/migrate

seed:
	go run ./cmd/seed

import:
	@test -n "$(FILE)" || (echo 'Usage: make import FILE=/path/to/layout.json' >&2; exit 1)
	go run ./cmd/import -file "$(FILE)"

test:
	go test -race ./...

vet:
	go vet ./...
