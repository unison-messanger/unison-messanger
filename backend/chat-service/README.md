# Chat service

REST + WebSocket chat service. PostgreSQL stores rooms, membership and
plaintext messages. Redis Pub/Sub fans out events between replicas.

The public API origin is `http://localhost:8000`, shared with auth/users/layout
through the [Nginx reverse proxy](../README.md). Chat listens on
`127.0.0.1:8080` by default. Nginx forwards `/v1/*` and `/ws` directly to chat.
Set `PUBLIC_BASE_URL` to the public API origin so attachment links use the proxy.

## Run

1. Create database `unison_messanger_chats`.
2. Copy `.env.example` to `.env` and set `JWT_SECRET` to the same value as
   auth-service.
3. Run `go run ./cmd/server`.
4. From the repository root, run `yarn --cwd backend start:proxy` if the proxy
   is not already running. `yarn --cwd backend start` starts both chat and proxy.

Migrations run under a PostgreSQL advisory lock.

## Room API

Every `/v1/*` request requires `Authorization: Bearer <access-token>`.

- `POST /v1/rooms`, `GET /v1/rooms`
- `GET /v1/rooms/{id}/messages?limit=50&cursor=...`
- `POST /v1/rooms/{id}/messages`
- `POST /v1/rooms/{id}/read`

Send a plaintext message:

```json
{
  "client_id": "0190f5e5-transaction-id",
  "content": "hello",
  "kind": "text"
}
```

`client_id` is idempotent per room and sender. History uses keyset pagination.

## WebSocket and scaling

Connect with `new WebSocket(url, ["bearer", accessToken])`. Replicas remain
stateless, use shared PostgreSQL/Redis, and drop slow clients with bounded
queues.

### Presence

Online/offline is tracked in Redis per WebSocket session. A user is online while
at least one session exists. Events go only to users who share a room.

After `ready`, the connecting client receives `presence.snapshot` with contact
statuses (`user_id`, `online`, optional `last_seen`). Contacts receive
`presence.updated` when someone becomes online or offline (`last_seen` is set
on offline).
