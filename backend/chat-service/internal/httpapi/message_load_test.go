//go:build loadtest

package httpapi_test

import (
	"bytes"
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/crucified999/chat-service/internal/auth"
	"github.com/crucified999/chat-service/internal/chat"
	"github.com/crucified999/chat-service/internal/httpapi"
	"github.com/crucified999/chat-service/internal/migrations"
	"github.com/crucified999/chat-service/internal/models"
	"github.com/crucified999/chat-service/internal/pkg/database"
	"github.com/crucified999/chat-service/internal/presence"
	"github.com/crucified999/chat-service/internal/repository"
	"github.com/crucified999/chat-service/internal/wsserver"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/jackc/pgx/v5/pgxpool"
	goredis "github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/common-go/redis"
)

const (
	warmupPerPair = 10
	batchSize     = 5000
	fixedPerPair  = 500
	repetitions   = 3
)

// Start an isolated cluster. Never read a project DSN or expose PostgreSQL over TCP.
func loadDatabase(t *testing.T) *database.Database {
	t.Helper()
	// Keep the socket path below the macOS Unix socket length limit.
	dir, err := os.MkdirTemp("/tmp", "stream-load-")
	if err != nil {
		t.Fatal(err)
	}
	running := false
	t.Cleanup(func() {
		if running {
			if out, err := exec.Command("pg_ctl", "-D", dir, "-m", "fast", "-w", "stop").CombinedOutput(); err != nil {
				t.Errorf("stop PostgreSQL in %s: %v: %s", dir, err, out)
				return
			}
		}
		if err := os.RemoveAll(dir); err != nil {
			t.Error(err)
		}
	})
	init := exec.Command("initdb", "-D", dir, "-U", "stream_load", "-A", "trust", "-E", "UTF8", "--locale=C")
	if out, err := init.CombinedOutput(); err != nil {
		t.Fatalf("initdb: %v: %s", err, out)
	}
	start := exec.Command("pg_ctl", "-D", dir, "-o", "-h '' -k "+dir+" -p 5432", "-l", dir+"/pg.log", "-w", "start")
	if out, err := start.CombinedOutput(); err != nil {
		log, _ := os.ReadFile(dir + "/pg.log")
		t.Fatalf("pg_ctl: %v: %s %s", err, out, log)
	}
	running = true
	pool, err := pgxpool.New(t.Context(), "host="+dir+" port=5432 user=stream_load dbname=postgres sslmode=disable pool_max_conns=40 pool_min_conns=4")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := migrations.Run(t.Context(), pool); err != nil {
		t.Fatal(err)
	}
	return &database.Database{Pool: pool}
}

func TestMessageLoad(t *testing.T) {
	runMessageLoad(t, func(n int) int {
		if batchSize%n != 0 {
			t.Fatalf("batch size %d must be divisible by %d", batchSize, n)
		}
		return batchSize / n
	})
}

func TestMessageLoadFixedHistory(t *testing.T) {
	runMessageLoad(t, func(int) int { return fixedPerPair })
}

func runMessageLoad(t *testing.T, messagesPerPair func(int) int) {
	db := loadDatabase(t)
	log := logger.New()
	cache, err := redis.New(t.Context(), &goredis.Options{Addr: miniredis.RunT(t).Addr(), PoolSize: 20}, log)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = cache.Close() })
	hub := wsserver.NewHub(cache, "load-test", log)
	if err := hub.Start(t.Context()); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = hub.Close() })

	secret := uuid.NewString()
	verifier := auth.New(secret, cache.Client)
	service := chat.NewService(repository.NewRoomRepository(db, nil), repository.NewMessageRepository(db),
		presence.NewStore(cache.Client), hub, nil, "")
	ws := wsserver.NewWsServer(hub, verifier, service, nil, log)
	api := httpapi.New(service, db, cache, nil, log)
	server := httptest.NewServer(api.Routes(verifier, http.HandlerFunc(ws.ServeWs)))
	t.Cleanup(server.Close)
	client := &http.Client{Timeout: 10 * time.Second, Transport: &http.Transport{MaxIdleConnsPerHost: 50}}
	t.Cleanup(client.CloseIdleConnections)

	var expected int
	for _, n := range []int{1, 10, 50} {
		count := messagesPerPair(n)
		t.Run(fmt.Sprintf("%d_pairs", n), func(t *testing.T) {
			pairs := make([]loadPair, n)
			for i := range pairs {
				pairs[i] = newLoadPair(t, service, server.URL, secret)
			}
			runBatch(t, client, pairs, warmupPerPair)
			expected += n * warmupPerPair
			var total time.Duration
			var samples []time.Duration
			for range repetitions {
				times, elapsed := runBatch(t, client, pairs, count)
				total += elapsed
				samples = append(samples, times...)
				expected += count * n
				t.Logf("batch: %d messages / %.4f s", len(times), elapsed.Seconds())
			}
			var rows, ids int
			err := db.Pool.QueryRow(t.Context(), "SELECT count(*), count(DISTINCT client_id) FROM chat_messages").Scan(&rows, &ids)
			if err != nil || rows != expected || ids != expected {
				t.Fatalf("database: rows=%d distinct IDs=%d want=%d err=%v", rows, ids, expected, err)
			}
			slices.Sort(samples)
			ms := func(p int) float64 { return float64(samples[(len(samples)*p+99)/100-1]) / float64(time.Millisecond) }
			t.Logf("pairs=%d messages=%d elapsed=%.4f s rate=%.2f msg/s p50=%.3f ms p95=%.3f ms p99=%.3f ms",
				n, len(samples), total.Seconds(), float64(len(samples))/total.Seconds(), ms(50), ms(95), ms(99))
		})
	}
}

type loadPair struct {
	endpoint, token, roomID, senderID, envelope string
	recipient                                   *websocket.Conn
}

func loadDevice(t *testing.T, service *chat.Service) models.EncryptionKey {
	key, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	spki, err := x509.MarshalPKIXPublicKey(key.PublicKey())
	if err != nil {
		t.Fatal(err)
	}
	hash := sha256.Sum256(spki)
	encode := base64.RawURLEncoding.EncodeToString
	device := models.EncryptionKey{UserID: uuid.NewString(), KeyID: encode(hash[:]), PublicKey: encode(spki)}
	if err := service.RegisterEncryptionKey(t.Context(), device.UserID, device.KeyID, device.PublicKey); err != nil {
		t.Fatal(err)
	}
	return device
}

// Opaque fixture with the shape and lengths of a v1 envelope. No browser crypto is timed.
func loadEnvelope(t *testing.T, sender, recipient models.EncryptionKey) string {
	encode := base64.RawURLEncoding.EncodeToString
	random := func(n int) string {
		b := make([]byte, n)
		rand.Read(b)
		return encode(b)
	}
	raw, err := json.Marshal(map[string]any{
		"v": 1, "senderKeyId": sender.KeyID, "senderPublicKey": sender.PublicKey,
		"recipients": []map[string]string{
			{"keyId": sender.KeyID, "iv": random(12), "key": random(48)},
			{"keyId": recipient.KeyID, "iv": random(12), "key": random(48)},
		},
		"iv": random(12), "data": random(159 + 16),
	})
	if err != nil {
		t.Fatal(err)
	}
	return encode(raw)
}

func newLoadPair(t *testing.T, service *chat.Service, baseURL, secret string) loadPair {
	sender, recipient := loadDevice(t, service), loadDevice(t, service)
	room, err := service.CreateRoom(t.Context(), sender.UserID, models.CreateRoomInput{
		Type: models.RoomTypeDirect, MemberIDs: []string{recipient.UserID},
	})
	if err != nil {
		t.Fatal(err)
	}
	token := func(id string) string {
		signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, auth.Claims{
			UserID: id, RegisteredClaims: jwt.RegisteredClaims{ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour))},
		}).SignedString([]byte(secret))
		if err != nil {
			t.Fatal(err)
		}
		return signed
	}
	dialer := websocket.Dialer{HandshakeTimeout: 5 * time.Second, Subprotocols: []string{"bearer", token(recipient.UserID)}}
	conn, _, err := dialer.DialContext(t.Context(), "ws"+strings.TrimPrefix(baseURL, "http")+"/ws", nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		defer conn.Close()
		// The server removes presence before closing its socket. Wait for EOF
		// so the Redis and PostgreSQL pools stay open until that work is done.
		deadline := time.Now().Add(5 * time.Second)
		_ = conn.SetReadDeadline(deadline)
		closing := websocket.FormatCloseMessage(websocket.CloseGoingAway, "")
		if err := conn.WriteControl(websocket.CloseMessage, closing, deadline); err != nil {
			t.Error(err)
			return
		}
		if _, err := io.Copy(io.Discard, conn.NetConn()); err != nil {
			t.Error(err)
		}
	})
	_ = conn.SetReadDeadline(time.Now().Add(10 * time.Second))
	for _, want := range []string{"ready", "presence.snapshot"} {
		var event struct{ Type string }
		if err := conn.ReadJSON(&event); err != nil || event.Type != want {
			t.Fatalf("initial event=%s want=%s err=%v", event.Type, want, err)
		}
	}
	return loadPair{
		endpoint: baseURL + "/v1/rooms/" + room.ID + "/messages",
		token:    token(sender.UserID), roomID: room.ID, senderID: sender.UserID,
		envelope: loadEnvelope(t, sender, recipient), recipient: conn,
	}
}

func runBatch(t *testing.T, client *http.Client, pairs []loadPair, count int) ([]time.Duration, time.Duration) {
	samples := make([]time.Duration, count*len(pairs))
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i, pair := range pairs {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			for j := range count {
				elapsed, err := pair.send(t.Context(), client)
				if err != nil {
					t.Errorf("pair %d message %d: %v", i, j, err)
					return
				}
				samples[i*count+j] = elapsed
			}
		}()
	}
	began := time.Now()
	close(start)
	wg.Wait()
	elapsed := time.Since(began)
	if t.Failed() {
		t.FailNow()
	}
	return samples, elapsed
}

func (p loadPair) send(ctx context.Context, client *http.Client) (time.Duration, error) {
	id := uuid.NewString()
	body, err := json.Marshal(models.SendMessageInput{ClientID: &id, EncryptedContent: &p.envelope, Kind: models.MessageKindText})
	if err != nil {
		return 0, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.endpoint, bytes.NewReader(body))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", "Bearer "+p.token)
	req.Header.Set("Content-Type", "application/json")
	began := time.Now()
	_ = p.recipient.SetReadDeadline(began.Add(10 * time.Second))
	response, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusCreated {
		detail, _ := io.ReadAll(io.LimitReader(response.Body, 512))
		return 0, fmt.Errorf("HTTP %s: %s", response.Status, detail)
	}
	var saved models.Message
	if err := json.NewDecoder(response.Body).Decode(&saved); err != nil {
		return 0, err
	}
	var event struct {
		Type string
		Data models.Message
	}
	if err := p.recipient.ReadJSON(&event); err != nil {
		return 0, err
	}
	elapsed := time.Since(began)
	if event.Type != "message.created" || saved.ID == "" || saved.ID != event.Data.ID {
		return 0, fmt.Errorf("unexpected event %s or message ID mismatch", event.Type)
	}
	for _, msg := range []models.Message{saved, event.Data} {
		if msg.RoomID != p.roomID || msg.SenderID != p.senderID || msg.ClientID == nil || *msg.ClientID != id ||
			msg.EncryptedContent == nil || *msg.EncryptedContent != p.envelope {
			return 0, fmt.Errorf("message mismatch for client_id=%s", id)
		}
	}
	return elapsed, nil
}
