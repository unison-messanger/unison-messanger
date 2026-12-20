FROM golang:1.25-bookworm AS go-build
WORKDIR /src/backend
COPY backend/common-go common-go
COPY backend/contracts contracts
COPY backend/auth-service-golang auth-service-golang
COPY backend/chat-service chat-service
COPY backend/layout-constructor layout-constructor
COPY backend/media-service media-service
COPY backend/tanker-service tanker-service
ENV CGO_ENABLED=0
RUN set -eux; \
    mkdir /out; \
    cd /src/backend/auth-service-golang; \
    go build -trimpath -o /out/auth ./cmd/server; \
    go build -trimpath -o /out/auth-migrate ./cmd/migrate; \
    cd /src/backend/chat-service; \
    go build -trimpath -o /out/chat ./cmd/server; \
    cd /src/backend/layout-constructor; \
    go build -trimpath -o /out/layout ./cmd/server; \
    go build -trimpath -o /out/layout-migrate ./cmd/migrate; \
    go build -trimpath -o /out/layout-seed ./cmd/seed; \
    cd /src/backend/media-service; \
    go build -trimpath -o /out/media ./cmd/server; \
    cd /src/backend/tanker-service; \
    go build -trimpath -o /out/tanker ./cmd/server; \
    go build -trimpath -o /out/tanker-database ./cmd/database

FROM debian:bookworm-slim AS go-runtime
COPY --from=go-build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=go-build /out/ /usr/local/bin/
COPY backend/tanker-service/catalogs /srv/tanker/catalogs
WORKDIR /srv/tanker
USER 65532:65532

FROM node:24-bookworm-slim AS node-base
WORKDIR /srv

FROM node-base AS backend-build
# Prisma requires the OpenSSL runtime in this image.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/backend
COPY backend/contracts contracts
WORKDIR /srv/backend/contracts
RUN yarn install --frozen-lockfile --non-interactive && yarn build

COPY backend/gateway-service /srv/backend/gateway-service
WORKDIR /srv/backend/gateway-service
RUN yarn install --frozen-lockfile --non-interactive && yarn build \
    && test -f dist/main.js

COPY backend/users-service /srv/backend/users-service
WORKDIR /srv/backend/users-service
RUN yarn install --frozen-lockfile --non-interactive \
    && DATABASE_URL=postgresql://localhost/build yarn prisma:generate \
    && yarn build && test -f dist/src/main.js

COPY backend/notification-service /srv/backend/notification-service
WORKDIR /srv/backend/notification-service
RUN yarn install --frozen-lockfile --non-interactive && yarn build \
    && test -f dist/src/main.js

FROM node-base AS backend-runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=backend-build /srv/backend/ /srv/backend/
ENV NODE_ENV=production
USER node

FROM node-base AS web-build
WORKDIR /srv/frontend
COPY frontend/package.json frontend/package-lock.json ./
COPY frontend/core core
COPY frontend/contracts contracts
COPY frontend/eslint-rules eslint-rules
COPY frontend/ui-kit ui-kit
COPY frontend/microfonts microfonts
ARG STREAM_DOMAIN
ENV PUBLIC_API_URL=https://${STREAM_DOMAIN} \
    PUBLIC_CHAT_API_URL=https://${STREAM_DOMAIN} \
    PUBLIC_MEDIA_URL=https://${STREAM_DOMAIN}
RUN test -n "$STREAM_DOMAIN" && npm ci \
    && npm run build \
    && npm run build:auth \
    && npm run build:settings \
    && test -f core/dist/desktop/index.html \
    && test -f core/dist/mobile/index.html \
    && test -f microfonts/auth/dist/remoteEntry.js \
    && test -f microfonts/settings/dist/remoteEntry.js

COPY backend/docker/production/build-icons.cjs /tmp/build-icons.cjs
RUN node /tmp/build-icons.cjs ui-kit/src/common/RemoteIcon/src/iconPaths.json /srv/files/bdui/icons

FROM node-base AS web-runtime
WORKDIR /srv/frontend/core
COPY --from=web-build /srv/frontend/core/dist dist
COPY --from=web-build /srv/frontend/core/server server
COPY --from=web-build /srv/frontend/core/config config
COPY --from=web-build /srv/frontend/node_modules/dotenv /srv/frontend/node_modules/dotenv
ENV NODE_ENV=production
USER node
CMD ["node", "server/index.cjs"]

FROM node-base AS admin-build
WORKDIR /srv/admin
COPY frontend/admin/ .
ARG STREAM_DOMAIN
ENV VITE_GATEWAY_URL=https://${STREAM_DOMAIN}
RUN test -n "$STREAM_DOMAIN" && npm ci && npm run build && npm prune --omit=dev

FROM node-base AS admin-runtime
WORKDIR /srv/admin
COPY --from=admin-build /srv/admin/package.json package.json
COPY --from=admin-build /srv/admin/node_modules node_modules
COPY --from=admin-build /srv/admin/build build
ENV NODE_ENV=production PORT=3011 HOST=0.0.0.0
USER node
CMD ["npm", "run", "start"]

FROM nginx:1.28-alpine AS edge
COPY backend/docker/production/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=web-build /srv/frontend/microfonts/auth/dist/ /srv/microfrontends/auth/
COPY --from=web-build /srv/frontend/microfonts/settings/dist/ /srv/microfrontends/settings/
COPY --from=web-build /srv/files/bdui/icons/ /srv/files/bdui/icons/
COPY frontend/ui-kit/src/common/assets/logo/ /srv/files/bdui/logo/
COPY frontend/core/public/favicon-*.svg /srv/files/bdui/favicon/
COPY frontend/core/public/wallpapers/ /srv/files/bdui/wallpapers/
COPY frontend/ui-kit/src/common/assets/icons/ /tmp/stream-icons/
RUN set -eu; \
    mkdir -p /srv/files/bdui/bottom-sheet; \
    for item in contacts calls chats settings; do \
        icon="$item"; [ "$item" != contacts ] || icon=accounts; \
        sed 's/currentColor/#222222/g' "/tmp/stream-icons/$icon.svg" > "/srv/files/bdui/bottom-sheet/$item-light.svg"; \
        sed 's/currentColor/#ededed/g' "/tmp/stream-icons/$icon.svg" > "/srv/files/bdui/bottom-sheet/$item-dark.svg"; \
    done; \
    rm -r /tmp/stream-icons
