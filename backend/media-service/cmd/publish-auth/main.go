package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/joho/godotenv"
)

const (
	releaseRoot = "bdui/microfrontends/auth/releases/"
	latestKey   = "bdui/microfrontends/auth/latest.json"
)

var (
	releaseNamePattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`)
	hashedNamePattern  = regexp.MustCompile(`(?i)\.[a-f0-9]{8,}\.`)
)

type publisherConfig struct {
	endpoint      string
	region        string
	bucket        string
	accessKey     string
	secretKey     string
	publicBaseURL string
}

type plannedFile struct {
	File         string `json:"file"`
	Key          string `json:"key"`
	Size         int64  `json:"size"`
	MIME         string `json:"mime"`
	CacheControl string `json:"cacheControl"`
	digest       string
	localPath    string
}

type releasePlan struct {
	Files      []plannedFile
	Prefix     string
	Release    string
	TotalBytes int64
}

type latestManifest struct {
	Version     int    `json:"version"`
	Release     string `json:"release"`
	Prefix      string `json:"prefix"`
	Files       int    `json:"files"`
	TotalBytes  int64  `json:"totalBytes"`
	PublishedAt string `json:"publishedAt"`
}

type publishSummary struct {
	Bucket            string          `json:"bucket"`
	Prefix            string          `json:"prefix"`
	Files             int             `json:"files"`
	TotalBytes        int64           `json:"totalBytes"`
	RemoteURL         string          `json:"remoteUrl"`
	LatestKey         string          `json:"latestKey"`
	LatestManifestURL string          `json:"latestManifestUrl"`
	DryRun            bool            `json:"dryRun,omitempty"`
	PromoteExisting   bool            `json:"promoteExisting,omitempty"`
	Plan              []plannedFile   `json:"plan,omitempty"`
	LatestManifest    *latestManifest `json:"latestManifest,omitempty"`
}

type s3Publisher interface {
	ListObjectsV2(context.Context, *s3.ListObjectsV2Input, ...func(*s3.Options)) (*s3.ListObjectsV2Output, error)
	PutObject(context.Context, *s3.PutObjectInput, ...func(*s3.Options)) (*s3.PutObjectOutput, error)
	HeadObject(context.Context, *s3.HeadObjectInput, ...func(*s3.Options)) (*s3.HeadObjectOutput, error)
}

func main() {
	if err := run(os.Args[1:], os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "publish-auth:", err)
		os.Exit(1)
	}
}

func run(args []string, output io.Writer) error {
	flags := flag.NewFlagSet("publish-auth", flag.ContinueOnError)
	dist := flags.String("dist", "", "absolute path to the built auth dist directory")
	release := flags.String("release", "", "new release name (default: UTC timestamp and content hash)")
	dryRun := flags.Bool("dry-run", false, "print the upload plan without contacting S3")
	promoteExisting := flags.Bool("promote-existing", false, "verify an existing --release against local dist and update latest without uploading assets")
	includeSourceMaps := flags.Bool("include-source-maps", false, "publish developer source maps (excluded by default)")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if flags.NArg() != 0 {
		return errors.New("unexpected positional arguments")
	}
	if *promoteExisting && *release == "" {
		return errors.New("--promote-existing requires an explicit --release matching the local dist")
	}
	now := time.Now().UTC()
	plan, err := planRelease(*dist, *release, *includeSourceMaps, now)
	if err != nil {
		return err
	}
	cfg, err := loadPublisherConfig(!*dryRun)
	if err != nil {
		return err
	}
	summary := publishSummary{
		Bucket: cfg.bucket, Prefix: plan.Prefix, Files: len(plan.Files),
		TotalBytes: plan.TotalBytes,
		RemoteURL:  cfg.publicBaseURL + "/files/" + plan.Prefix + "remoteEntry.js",
		LatestKey:  latestKey, LatestManifestURL: cfg.publicBaseURL + "/files/" + latestKey,
		PromoteExisting: *promoteExisting,
	}
	if *dryRun {
		summary.DryRun = true
		summary.Plan = plan.Files
		manifest := manifestForRelease(plan, now)
		summary.LatestManifest = &manifest
	} else {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
		defer cancel()
		if err := publish(ctx, newS3Client(cfg), cfg.bucket, plan, *promoteExisting, now); err != nil {
			return err
		}
	}
	encoder := json.NewEncoder(output)
	encoder.SetIndent("", "  ")
	return encoder.Encode(summary)
}

func planRelease(dist, release string, includeSourceMaps bool, now time.Time) (releasePlan, error) {
	if !filepath.IsAbs(dist) {
		return releasePlan{}, errors.New("--dist must be an absolute directory path")
	}
	root, err := os.Lstat(dist)
	if err != nil || !root.IsDir() {
		return releasePlan{}, errors.New("--dist must name an existing directory without a symlink")
	}
	if release != "" && (!releaseNamePattern.MatchString(release) || strings.Contains(release, "..")) {
		return releasePlan{}, errors.New("--release must be 1-128 letters, digits, dots, underscores or hyphens, beginning with a letter or digit, without consecutive dots")
	}
	var plan releasePlan
	err = filepath.WalkDir(dist, func(localPath string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() {
			return nil
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		if !info.Mode().IsRegular() {
			return fmt.Errorf("dist contains a non-regular file: %s", entry.Name())
		}
		relative, err := filepath.Rel(dist, localPath)
		if err != nil {
			return err
		}
		relative = filepath.ToSlash(relative)
		if !includeSourceMaps && strings.HasSuffix(strings.ToLower(relative), ".map") {
			return nil
		}
		file, err := os.Open(localPath)
		if err != nil {
			return err
		}
		hash := sha256.New()
		size, copyErr := io.Copy(hash, file)
		closeErr := file.Close()
		if copyErr != nil {
			return copyErr
		}
		if closeErr != nil {
			return closeErr
		}
		plan.Files = append(plan.Files, plannedFile{
			File: relative, Size: size, MIME: contentType(relative),
			CacheControl: cacheControl(relative),
			digest:       hex.EncodeToString(hash.Sum(nil)), localPath: localPath,
		})
		plan.TotalBytes += size
		return nil
	})
	if err != nil {
		return releasePlan{}, fmt.Errorf("plan auth assets: %w", err)
	}
	sort.Slice(plan.Files, func(i, j int) bool { return plan.Files[i].File < plan.Files[j].File })
	entryIndex := -1
	releaseHash := sha256.New()
	for index, file := range plan.Files {
		fmt.Fprintf(releaseHash, "%s\x00%s\x00", file.File, file.digest)
		if file.File == "remoteEntry.js" && file.Size > 0 {
			entryIndex = index
		}
	}
	if entryIndex == -1 {
		return releasePlan{}, errors.New("dist must contain a nonempty remoteEntry.js")
	}
	if release == "" {
		release = now.UTC().Format("20060102T150405Z") + "-" + hex.EncodeToString(releaseHash.Sum(nil))[:12]
	}
	plan.Release = release
	plan.Prefix = releaseRoot + release + "/"
	for index := range plan.Files {
		plan.Files[index].Key = plan.Prefix + plan.Files[index].File
	}
	// Publish the only discoverable entry after every chunk and stylesheet is ready.
	entry := plan.Files[entryIndex]
	plan.Files = append(append(plan.Files[:entryIndex], plan.Files[entryIndex+1:]...), entry)
	return plan, nil
}

func contentType(name string) string {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".js", ".mjs", ".cjs":
		return "text/javascript; charset=utf-8"
	case ".css":
		return "text/css; charset=utf-8"
	case ".json", ".map":
		return "application/json; charset=utf-8"
	case ".txt":
		return "text/plain; charset=utf-8"
	case ".html":
		return "text/html; charset=utf-8"
	case ".svg":
		return "image/svg+xml"
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".gif":
		return "image/gif"
	case ".webp":
		return "image/webp"
	case ".avif":
		return "image/avif"
	case ".ico":
		return "image/x-icon"
	case ".woff":
		return "font/woff"
	case ".woff2":
		return "font/woff2"
	case ".ttf":
		return "font/ttf"
	case ".otf":
		return "font/otf"
	case ".eot":
		return "application/vnd.ms-fontobject"
	case ".wasm":
		return "application/wasm"
	default:
		return "application/octet-stream"
	}
}

func cacheControl(name string) string {
	if name != "remoteEntry.js" && hashedNamePattern.MatchString(filepath.Base(name)) {
		return "public, max-age=31536000, immutable"
	}
	return "no-store"
}

func loadPublisherConfig(requireCredentials bool) (publisherConfig, error) {
	values, err := godotenv.Read(".env")
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return publisherConfig{}, errors.New("could not read media-service .env")
	}
	read := func(name string) string {
		if value, exists := os.LookupEnv(name); exists {
			return strings.TrimSpace(value)
		}
		return strings.TrimSpace(values[name])
	}
	cfg := publisherConfig{
		endpoint: read("S3_ENDPOINT"), region: read("S3_REGION"), bucket: read("S3_BUCKET_NAME"),
		accessKey: read("S3_ACCESS_KEY_ID"), secretKey: read("S3_SECRET_ACCESS_KEY"),
		publicBaseURL: strings.TrimRight(read("PUBLIC_BASE_URL"), "/"),
	}
	if cfg.publicBaseURL == "" {
		port := read("HTTP_PORT")
		if port == "" {
			port = "8081"
		}
		cfg.publicBaseURL = "http://localhost:" + port
	}
	if cfg.endpoint != "" && !strings.Contains(cfg.endpoint, "://") {
		cfg.endpoint = "https://" + cfg.endpoint
	}
	required := []struct{ name, value string }{{"S3_BUCKET_NAME", cfg.bucket}}
	if requireCredentials {
		required = append(required,
			struct{ name, value string }{"S3_ENDPOINT", cfg.endpoint},
			struct{ name, value string }{"S3_REGION", cfg.region},
			struct{ name, value string }{"S3_ACCESS_KEY_ID", cfg.accessKey},
			struct{ name, value string }{"S3_SECRET_ACCESS_KEY", cfg.secretKey},
		)
	}
	for _, value := range required {
		if value.value == "" {
			return publisherConfig{}, fmt.Errorf("missing required media-service setting: %s", value.name)
		}
	}
	for _, address := range []struct{ name, value string }{
		{"PUBLIC_BASE_URL", cfg.publicBaseURL}, {"S3_ENDPOINT", cfg.endpoint},
	} {
		if address.value == "" && !requireCredentials {
			continue
		}
		parsed, err := url.Parse(address.value)
		if err != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") || parsed.Host == "" ||
			parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" {
			return publisherConfig{}, fmt.Errorf("invalid media-service URL setting: %s", address.name)
		}
	}
	return cfg, nil
}

func newS3Client(cfg publisherConfig) *s3.Client {
	return s3.NewFromConfig(aws.Config{
		Region:                     cfg.region,
		Credentials:                credentials.NewStaticCredentialsProvider(cfg.accessKey, cfg.secretKey, ""),
		RequestChecksumCalculation: aws.RequestChecksumCalculationWhenRequired,
		ResponseChecksumValidation: aws.ResponseChecksumValidationWhenRequired,
	}, func(options *s3.Options) {
		options.BaseEndpoint = aws.String(cfg.endpoint)
		options.UsePathStyle = true
	})
}

func publish(ctx context.Context, client s3Publisher, bucket string, plan releasePlan, promoteExisting bool, now time.Time) error {
	if !promoteExisting {
		existing, err := client.ListObjectsV2(ctx, &s3.ListObjectsV2Input{
			Bucket: aws.String(bucket), Prefix: aws.String(plan.Prefix), MaxKeys: aws.Int32(1),
		})
		if err != nil {
			return fmt.Errorf("check release prefix: %w", err)
		}
		if len(existing.Contents) != 0 {
			return fmt.Errorf("release prefix already exists; select a new --release: %s", plan.Prefix)
		}
	}
	for _, file := range plan.Files {
		if !promoteExisting {
			data, err := os.ReadFile(file.localPath)
			if err != nil {
				return fmt.Errorf("read asset %s: %w", file.File, err)
			}
			digest := sha256.Sum256(data)
			if int64(len(data)) != file.Size || hex.EncodeToString(digest[:]) != file.digest {
				return fmt.Errorf("asset changed after planning: %s", file.File)
			}
			if err := putObject(ctx, client, bucket, file, data, true); err != nil {
				return fmt.Errorf("upload asset %s (latest remains unchanged): %w", file.File, err)
			}
		}
		if err := verifyObject(ctx, client, bucket, file); err != nil {
			return fmt.Errorf("verify asset %s (latest remains unchanged): %w", file.File, err)
		}
	}
	data, err := json.Marshal(manifestForRelease(plan, now))
	if err != nil {
		return fmt.Errorf("encode latest manifest: %w", err)
	}
	data = append(data, '\n')
	digest := sha256.Sum256(data)
	latest := plannedFile{
		File: "latest.json", Key: latestKey, Size: int64(len(data)),
		MIME: contentType(latestKey), CacheControl: "no-store", digest: hex.EncodeToString(digest[:]),
	}
	// S3 replaces this small object atomically only after the complete release has
	// passed verification. Immutable release keys are never overwritten.
	if err := putObject(ctx, client, bucket, latest, data, false); err != nil {
		return fmt.Errorf("publish latest manifest: %w", err)
	}
	if err := verifyObject(ctx, client, bucket, latest); err != nil {
		return fmt.Errorf("latest manifest PUT completed, but verification failed; the release may already be active: %w", err)
	}
	return nil
}

func manifestForRelease(plan releasePlan, now time.Time) latestManifest {
	return latestManifest{
		Version: 1, Release: plan.Release, Prefix: plan.Prefix, Files: len(plan.Files),
		TotalBytes: plan.TotalBytes, PublishedAt: now.UTC().Format(time.RFC3339),
	}
}

func putObject(ctx context.Context, client s3Publisher, bucket string, file plannedFile, data []byte, onlyCreate bool) error {
	input := &s3.PutObjectInput{
		Bucket: aws.String(bucket), Key: aws.String(file.Key), Body: bytes.NewReader(data),
		ContentLength: aws.Int64(file.Size), ContentType: aws.String(file.MIME),
		CacheControl: aws.String(file.CacheControl), ContentDisposition: aws.String("inline"),
		Metadata: map[string]string{"sha256": file.digest},
	}
	if onlyCreate {
		input.IfNoneMatch = aws.String("*")
	}
	_, err := client.PutObject(ctx, input)
	return err
}

func verifyObject(ctx context.Context, client s3Publisher, bucket string, file plannedFile) error {
	head, err := client.HeadObject(ctx, &s3.HeadObjectInput{Bucket: aws.String(bucket), Key: aws.String(file.Key)})
	if err != nil {
		return err
	}
	if aws.ToInt64(head.ContentLength) != file.Size || aws.ToString(head.ContentType) != file.MIME ||
		aws.ToString(head.CacheControl) != file.CacheControl || aws.ToString(head.ContentDisposition) != "inline" ||
		head.Metadata["sha256"] != file.digest {
		return errors.New("object metadata did not match local release plan")
	}
	return nil
}
