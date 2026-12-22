# Chat service

REST + WebSocket chat service. PostgreSQL stores rooms, membership, device
public keys and encrypted message envelopes. Redis Pub/Sub fans out events
between replicas.

Chat serves `/v1/*` and `/ws` directly at `http://localhost:8080` by default
and listens on `127.0.0.1:8080`. Set `PUBLIC_BASE_URL` to the browser-facing chat
origin used in attachment links.

## Run

1. Create database `unison_messanger_chats`.
2. Copy `.env.example` to `.env` and set `JWT_SECRET` to the same value as
   auth-service.
3. Run `go run ./cmd/server`.

From the repository root, `yarn --cwd backend start` starts chat with the other services.

Migrations run under a PostgreSQL advisory lock.

Group creation verifies every invited user against the creator's saved contacts
through users-service gRPC (`USERS_GRPC_URL`, default `127.0.0.1:50052`).
The full paginated contact list is checked. An unknown contact returns HTTP 400
`group_members_must_be_contacts`; a directory outage prevents creation.
A group needs a title and between 1 and 255 other members.

## Room API

Every `/v1/*` request requires `Authorization: Bearer <access-token>`.

- `POST /v1/rooms`, `GET /v1/rooms?limit=50&cursor=...`, `GET /v1/rooms/{id}`
- `PUT /v1/rooms/{id}/members/{userID}` with `{"role":"member"}` or `{"role":"admin"}`
- `DELETE /v1/rooms/{id}/members/{userID}`
- `PATCH /v1/rooms/{id}/settings` with `{"message_ttl_seconds":3600}`
- `GET /v1/rooms/{id}/messages?limit=50&cursor=...`
- `GET /v1/rooms/{id}/messages/stats` returns the visible message count and date bounds.
- `GET /v1/rooms/{id}/messages/context?message_id=<uuid>` returns at most 100 messages around a visible message.
- `GET /v1/rooms/{id}/messages/context?at=<RFC3339 timestamp>` finds the first visible message at/after the timestamp, falling back to the latest earlier message.
- `POST /v1/rooms/{id}/messages`
- `PATCH /v1/rooms/{id}/messages/{messageID}` edits the sender's text
- `DELETE /v1/rooms/{id}/messages/{messageID}` with a `self` or `everyone` scope
- `POST /v1/rooms/{id}/read`

Send `{"scope":"self"}` to hide a message only for the current member.
With `{"scope":"everyone"}`, either member of a direct chat may delete
either person's messages. In groups, only the original group creator
(`created_by`) may delete other people's messages. All other members,
including group administrators, may delete only their own messages for
everyone. Only the original sender may edit a text message in any room.

Deletion uses HTTP. After a successful deletion the server publishes
`message.deleted` with `room_id` and `message_id` over WebSocket to the
affected user for `self`, or to every current room member for `everyone`.
Deleting for everyone also removes attachment links and reactions in the
same transaction. Unreferenced media objects are deleted asynchronously.

Room and message lists return `next_cursor` while more results are available.
Pass it as `cursor` on the next request. Rooms are sorted by the latest
visible message time or the room creation time when there are no visible messages.

Search statistics use a transactionally maintained room counter, initialized once
by migration 15. They do not recount the room's complete history on each request.
Indexed corrections exclude unprocessed expirations and the requesting member's
hidden messages. Both search endpoints check current membership in direct and
group rooms. Date/message jumps use indexed anchors and a bounded context window,
without offsets or transferring the full conversation. The date timestamp comes
from the client's local midnight, preserving timezone boundaries.

Text search stays on the client for encrypted messages. The mobile UI scans
history in cancellable, bounded pages and marks its match count as partial until
the scan finishes. A whitespace query uses the server total without scanning the
entire conversation. Result lists render a bounded batch and load more on demand.

Group owners manage administrator roles. Owners and administrators manage
ordinary members and the TTL. Either member of a direct room can set the TTL.
It applies when new messages are saved. A value of zero disables the timer.
Expired messages and their attachments become unavailable, and a worker
redacts stored content and removes the associated media objects.

### Encrypted messages and attachments

Register a browser device using `PUT /v1/encryption/keys/{keyID}` with
`{"public_key":"<base64url P-256 SPKI>"}`. The key ID is the base64url
SHA-256 digest of that public key. Accounts can register up to four active devices.
The browser stores the non-exportable private key in IndexedDB and pins the
published fingerprints on first contact. On later contact the client asks the
user to verify new device fingerprints. First-contact authenticity depends on
comparing fingerprints through a separate trusted channel. A browser that has
lost its local private key needs a new device registration for future messages. List active devices with
`GET /v1/encryption/keys` and permanently revoke a device with
`DELETE /v1/encryption/keys/{keyID}`. Revocation excludes the device from
future messages. Its public key remains available to verify retained messages.

`GET /v1/rooms/{id}/encryption-keys` returns active member IDs and device
public keys. Historical sender keys are returned separately for verifying
retained messages from former members. For new messages, the envelope must
carry a wrapped message key for every active device and each member must
have a device. A change to the key directory can make a send return HTTP 409.

Send the version 1 base64url envelope in `encrypted_content`. For files, first
upload ciphertext to `POST /v1/rooms/{id}/media` as `encrypted.bin` with
`kind=file` and `encrypted=true`. Include the opaque media key with the message
and keep the original file metadata inside the encrypted envelope. Existing
plaintext messages can still be read. History uses keyset pagination and
`client_id` is idempotent per room and sender.

## WebSocket and scaling

Connect with `new WebSocket(url, ["bearer", accessToken])`. Replicas remain
stateless, use shared PostgreSQL/Redis, and drop slow clients with bounded
queues. Room edits are announced with `room.updated` or `room.removed`. Message
changes use `message.created`, `message.updated` and `message.deleted`.

### Presence

Online/offline is tracked in Redis per WebSocket session. A user is online while
at least one session exists. Events go only to users who share a room.

After `ready`, the connecting client receives `presence.snapshot` with contact
statuses (`user_id`, `online`, optional `last_seen`). Contacts receive
`presence.updated` when someone becomes online or offline (`last_seen` is set
on offline).
