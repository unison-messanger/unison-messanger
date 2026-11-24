GO_MODULES := common-go chat-service media-service auth-service-golang users-service-golang layout-constructor tanker-service
GO ?= go

.PHONY: test-go vet-go build-go

test-go:
	@set -e; for module in $(GO_MODULES); do (cd $$module && $(GO) test -race ./...); done

vet-go:
	@set -e; for module in $(GO_MODULES); do (cd $$module && $(GO) vet ./...); done

build-go:
	@set -e; for module in $(GO_MODULES); do (cd $$module && $(GO) build ./...); done
