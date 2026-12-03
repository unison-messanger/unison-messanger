package media

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"path"
	"strings"
	"time"
)

type Client struct {
	baseURL    string
	jwtSecret  []byte
	httpClient *http.Client
}

type UploadResult struct {
	Key         string `json:"key"`
	URL         string `json:"url"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
}

type Object struct {
	Body        io.ReadCloser
	ContentType string
	Size        int64
}

func NewClient(baseURL, jwtSecret string) *Client {
	return &Client{
		baseURL:   strings.TrimRight(strings.TrimSpace(baseURL), "/"),
		jwtSecret: []byte(jwtSecret),
		httpClient: &http.Client{
			Timeout: 2 * time.Minute,
		},
	}
}

func (c *Client) Enabled() bool {
	return c != nil && c.baseURL != "" && len(c.jwtSecret) > 0
}

func (c *Client) Upload(
	ctx context.Context,
	userID, key, filename, contentType string,
	body io.Reader,
) (UploadResult, error) {
	if !c.Enabled() {
		return UploadResult{}, fmt.Errorf("media client is not configured")
	}
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	filename = path.Base(strings.ReplaceAll(filename, "\\", "/"))
	if filename == "" || filename == "." || filename == ".." {
		filename = "file"
	}

	var buffer bytes.Buffer
	writer := multipart.NewWriter(&buffer)
	header := make(textproto.MIMEHeader)
	header.Set(
		"Content-Disposition",
		fmt.Sprintf(`form-data; name="file"; filename="%s"`, escapeQuotes(filename)),
	)
	header.Set("Content-Type", contentType)
	part, err := writer.CreatePart(header)
	if err != nil {
		return UploadResult{}, fmt.Errorf("create form file: %w", err)
	}
	if _, err := io.Copy(part, body); err != nil {
		return UploadResult{}, fmt.Errorf("copy upload body: %w", err)
	}
	if err := writer.WriteField("key", key); err != nil {
		return UploadResult{}, fmt.Errorf("write key field: %w", err)
	}
	if err := writer.Close(); err != nil {
		return UploadResult{}, fmt.Errorf("close multipart writer: %w", err)
	}

	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		c.baseURL+"/files",
		&buffer,
	)
	if err != nil {
		return UploadResult{}, err
	}
	request.Header.Set("Authorization", "Bearer "+c.issueServiceTicket(userID))
	request.Header.Set("Content-Type", writer.FormDataContentType())
	request.ContentLength = int64(buffer.Len())

	response, err := c.httpClient.Do(request)
	if err != nil {
		return UploadResult{}, fmt.Errorf("upload to media-service: %w", err)
	}
	defer response.Body.Close()

	responseBody, _ := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return UploadResult{}, fmt.Errorf(
			"media-service upload failed: %s: %s",
			response.Status,
			strings.TrimSpace(string(responseBody)),
		)
	}

	var result UploadResult
	if err := json.Unmarshal(responseBody, &result); err != nil {
		return UploadResult{}, fmt.Errorf("decode media upload response: %w", err)
	}
	return result, nil
}

func (c *Client) Download(ctx context.Context, userID, key string) (Object, error) {
	if !c.Enabled() {
		return Object{}, fmt.Errorf("media client is not configured")
	}
	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodGet,
		c.baseURL+"/files/"+strings.TrimLeft(key, "/"),
		nil,
	)
	if err != nil {
		return Object{}, err
	}
	request.Header.Set("Authorization", "Bearer "+c.issueServiceTicket(userID))

	response, err := c.httpClient.Do(request)
	if err != nil {
		return Object{}, fmt.Errorf("download from media-service: %w", err)
	}
	if response.StatusCode == http.StatusNotFound {
		response.Body.Close()
		return Object{}, fmt.Errorf("not found")
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(response.Body, 1<<16))
		response.Body.Close()
		return Object{}, fmt.Errorf(
			"media-service download failed: %s: %s",
			response.Status,
			strings.TrimSpace(string(body)),
		)
	}

	return Object{
		Body:        response.Body,
		ContentType: response.Header.Get("Content-Type"),
		Size:        response.ContentLength,
	}, nil
}

func (c *Client) issueServiceTicket(userID string) string {
	now := time.Now().Unix()
	header := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"HS256","typ":"JWT"}`))
	jti := randomHex(16)
	payload := base64.RawURLEncoding.EncodeToString([]byte(fmt.Sprintf(
		`{"userId":%q,"scope":"media:service","iat":%d,"exp":%d,"jti":%q}`,
		userID, now, now+120, jti,
	)))
	unsigned := header + "." + payload
	mac := hmac.New(sha256.New, c.jwtSecret)
	_, _ = mac.Write([]byte(unsigned))
	signature := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return unsigned + "." + signature
}

func randomHex(n int) string {
	buf := make([]byte, n)
	if _, err := rand.Read(buf); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(buf)
}

func escapeQuotes(value string) string {
	return strings.ReplaceAll(value, `"`, `\"`)
}

func (c *Client) Delete(ctx context.Context, userID, key string) error {
	if !c.Enabled() {
		return fmt.Errorf("media client is not configured")
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodDelete, c.baseURL+"/files/"+strings.TrimLeft(key, "/"), nil)
	if err != nil {
		return err
	}
	request.Header.Set("Authorization", "Bearer "+c.issueServiceTicket(userID))
	response, err := c.httpClient.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusNotFound && (response.StatusCode < 200 || response.StatusCode >= 300) {
		return fmt.Errorf("media-service delete failed: %s", response.Status)
	}
	return nil
}
