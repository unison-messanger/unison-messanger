package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
)

func writeTestAsset(t *testing.T, directory, name, content string) {
	t.Helper()
	filename := filepath.Join(directory, filepath.FromSlash(name))
	if err := os.MkdirAll(filepath.Dir(filename), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filename, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestPlanReleaseIsVersionedCompleteAndEntryLast(t *testing.T) {
	directory := t.TempDir()
	writeTestAsset(t, directory, "remoteEntry.js", "var unison_auth = {};")
	writeTestAsset(t, directory, "assets/login.123456ab.js", "export {};")
	writeTestAsset(t, directory, "assets/login.123456ab.css", ".auth {}")
	writeTestAsset(t, directory, "assets/login.123456ab.js.LICENSE.txt", "license")
	writeTestAsset(t, directory, "assets/login.123456ab.js.map", "private source paths")
	plan, err := planRelease(directory, "v1.2-rc_1", false, time.Time{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Prefix != releaseRoot+"v1.2-rc_1/" || len(plan.Files) != 4 {
		t.Fatalf("unexpected release plan: %#v", plan)
	}
	if plan.Files[len(plan.Files)-1].File != "remoteEntry.js" {
		t.Fatal("entry must be published last")
	}
	var total int64
	for _, file := range plan.Files {
		if file.Key != plan.Prefix+file.File || strings.HasSuffix(file.File, ".map") {
			t.Fatalf("unexpected published key: %s", file.Key)
		}
		total += file.Size
	}
	if total != plan.TotalBytes {
		t.Fatalf("total size %d != %d", total, plan.TotalBytes)
	}
	withMaps, err := planRelease(directory, "with-maps", true, time.Time{})
	if err != nil || len(withMaps.Files) != 5 {
		t.Fatalf("explicit source-map publication failed: files=%d err=%v", len(withMaps.Files), err)
	}
}

func TestPlanReleaseRejectsUnsafeNamesAndArtifacts(t *testing.T) {
	directory := t.TempDir()
	writeTestAsset(t, directory, "remoteEntry.js", "entry")
	for _, release := range []string{"../escape", ".", "..", "a..b", "/root", "release/path", " space", "a?b", strings.Repeat("a", 129)} {
		if _, err := planRelease(directory, release, false, time.Time{}); err == nil {
			t.Errorf("accepted unsafe release %q", release)
		}
	}
	if _, err := planRelease("relative/dist", "v1", false, time.Time{}); err == nil {
		t.Error("accepted relative dist path")
	}
	if _, err := planRelease(t.TempDir(), "v1", false, time.Time{}); err == nil {
		t.Error("accepted missing remote entry")
	}
	if err := os.Symlink(filepath.Join(directory, "remoteEntry.js"), filepath.Join(directory, "linked.js")); err != nil {
		t.Fatal(err)
	}
	if _, err := planRelease(directory, "v1", false, time.Time{}); err == nil {
		t.Error("accepted a symlink in dist")
	}
}

func TestRunIncludesReferencedSourceMapsByDefault(t *testing.T) {
	directory := t.TempDir()
	for name, content := range map[string]string{
		"remoteEntry.js":                "var auth = {};\n//# sourceMappingURL=remoteEntry.js.map",
		"remoteEntry.js.map":            `{"version":3,"sources":[],"names":[],"mappings":""}`,
		"assets/login.123456ab.js":      "export {};\n//# sourceMappingURL=login.123456ab.js.map",
		"assets/login.123456ab.js.map":  `{"version":3,"sources":[],"names":[],"mappings":""}`,
		"assets/login.123456ab.css":     ".auth {}\n/*# sourceMappingURL=login.123456ab.css.map */",
		"assets/login.123456ab.css.map": `{"version":3,"sources":[],"names":[],"mappings":""}`,
	} {
		writeTestAsset(t, directory, name, content)
	}
	t.Setenv("S3_BUCKET_NAME", "test-bucket")
	t.Setenv("S3_ENDPOINT", "")
	t.Setenv("PUBLIC_BASE_URL", "http://localhost:8081")
	for _, test := range []struct {
		name        string
		args        []string
		includeMaps bool
		files       int
	}{
		{name: "default", includeMaps: true, files: 6},
		{name: "explicit opt-out", args: []string{"--include-source-maps=false"}, files: 3},
	} {
		t.Run(test.name, func(t *testing.T) {
			args := append([]string{"--dist", directory, "--release", "source-map-test", "--dry-run"}, test.args...)
			var output bytes.Buffer
			if err := run(args, &output); err != nil {
				t.Fatal(err)
			}
			var summary publishSummary
			if err := json.Unmarshal(output.Bytes(), &summary); err != nil {
				t.Fatal(err)
			}
			if summary.Files != test.files || len(summary.Plan) != test.files {
				t.Fatalf("got %d published files and %d planned files, want %d", summary.Files, len(summary.Plan), test.files)
			}
			files := make(map[string]bool)
			for _, file := range summary.Plan {
				files[file.File] = true
			}
			for _, name := range []string{"remoteEntry.js.map", "assets/login.123456ab.js.map", "assets/login.123456ab.css.map"} {
				if files[name] != test.includeMaps {
					t.Errorf("source map %s included = %v, want %v", name, files[name], test.includeMaps)
				}
			}
		})
	}
}

type storedTestObject struct {
	data  []byte
	head  s3.HeadObjectOutput
	input s3.PutObjectInput
}

type fakeS3 struct {
	objects  map[string]storedTestObject
	calls    []string
	failPut  string
	failHead string
}

func newFakeS3() *fakeS3 {
	return &fakeS3{objects: make(map[string]storedTestObject)}
}

func (client *fakeS3) ListObjectsV2(_ context.Context, input *s3.ListObjectsV2Input, _ ...func(*s3.Options)) (*s3.ListObjectsV2Output, error) {
	client.calls = append(client.calls, "list:"+aws.ToString(input.Prefix))
	output := &s3.ListObjectsV2Output{}
	for key := range client.objects {
		if strings.HasPrefix(key, aws.ToString(input.Prefix)) {
			output.Contents = append(output.Contents, types.Object{Key: aws.String(key)})
			break
		}
	}
	return output, nil
}

func (client *fakeS3) PutObject(_ context.Context, input *s3.PutObjectInput, _ ...func(*s3.Options)) (*s3.PutObjectOutput, error) {
	key := aws.ToString(input.Key)
	client.calls = append(client.calls, "put:"+key)
	if key == client.failPut {
		return nil, errors.New("upload failed")
	}
	if _, exists := client.objects[key]; exists && aws.ToString(input.IfNoneMatch) == "*" {
		return nil, errors.New("conditional write would overwrite an existing object")
	}
	data, err := io.ReadAll(input.Body)
	if err != nil {
		return nil, err
	}
	client.objects[key] = storedTestObject{
		data: data, input: *input,
		head: s3.HeadObjectOutput{
			ContentLength: aws.Int64(int64(len(data))), ContentType: input.ContentType,
			CacheControl: input.CacheControl, ContentDisposition: input.ContentDisposition, Metadata: input.Metadata,
		},
	}
	return &s3.PutObjectOutput{}, nil
}

func (client *fakeS3) HeadObject(_ context.Context, input *s3.HeadObjectInput, _ ...func(*s3.Options)) (*s3.HeadObjectOutput, error) {
	key := aws.ToString(input.Key)
	client.calls = append(client.calls, "head:"+key)
	if key == client.failHead {
		return nil, errors.New("verification failed")
	}
	object, exists := client.objects[key]
	if !exists {
		return nil, errors.New("object is missing")
	}
	return &object.head, nil
}

func testPublishPlan(t *testing.T) releasePlan {
	t.Helper()
	directory := t.TempDir()
	writeTestAsset(t, directory, "remoteEntry.js", "var unison_auth = {};")
	writeTestAsset(t, directory, "assets/login.123456ab.js", "export {};")
	writeTestAsset(t, directory, "assets/login.123456ab.css", ".auth {}")
	plan, err := planRelease(directory, "test-release", false, time.Time{})
	if err != nil {
		t.Fatal(err)
	}
	return plan
}

func TestPublishVerifiesCompleteReleaseBeforeAtomicallyPromotingLatest(t *testing.T) {
	plan := testPublishPlan(t)
	client := newFakeS3()
	now := time.Date(2026, 10, 31, 17, 0, 0, 0, time.UTC)
	if err := publish(context.Background(), client, "test-bucket", plan, false, now); err != nil {
		t.Fatal(err)
	}
	wantCalls := []string{"list:" + plan.Prefix}
	for _, file := range plan.Files {
		wantCalls = append(wantCalls, "put:"+file.Key, "head:"+file.Key)
		if aws.ToString(client.objects[file.Key].input.IfNoneMatch) != "*" {
			t.Errorf("release object %s permits overwriting", file.Key)
		}
	}
	wantCalls = append(wantCalls, "put:"+latestKey, "head:"+latestKey)
	if !reflect.DeepEqual(client.calls, wantCalls) {
		t.Fatalf("publication order:\n got %#v\nwant %#v", client.calls, wantCalls)
	}
	latest := client.objects[latestKey]
	var manifest latestManifest
	if err := json.Unmarshal(latest.data, &manifest); err != nil {
		t.Fatal(err)
	}
	if manifest != manifestForRelease(plan, now) || bytes.Contains(latest.data, []byte("remoteUrl")) {
		t.Fatalf("unexpected pointer schema: %s", latest.data)
	}
	if aws.ToString(latest.input.ContentType) != "application/json; charset=utf-8" ||
		aws.ToString(latest.input.CacheControl) != "no-store" ||
		aws.ToString(latest.input.ContentDisposition) != "inline" || latest.input.IfNoneMatch != nil {
		t.Fatalf("unexpected latest object metadata: %#v", latest.input)
	}
}

func TestFailedAssetUploadOrVerificationLeavesLatestUntouched(t *testing.T) {
	for _, operation := range []string{"upload", "verify"} {
		t.Run(operation, func(t *testing.T) {
			plan := testPublishPlan(t)
			client := newFakeS3()
			client.objects[latestKey] = storedTestObject{data: []byte("previous release")}
			if operation == "upload" {
				client.failPut = plan.Files[0].Key
			} else {
				client.failHead = plan.Files[len(plan.Files)-1].Key
			}
			if err := publish(context.Background(), client, "test-bucket", plan, false, time.Now()); err == nil {
				t.Fatal("publication unexpectedly succeeded")
			}
			if string(client.objects[latestKey].data) != "previous release" ||
				strings.Contains(strings.Join(client.calls, "\n"), "put:"+latestKey) {
				t.Fatal("failed release changed latest")
			}
		})
	}
}

func TestExistingReleaseCannotBeOverwritten(t *testing.T) {
	plan := testPublishPlan(t)
	client := newFakeS3()
	client.objects[plan.Files[0].Key] = storedTestObject{data: []byte("existing asset")}
	if err := publish(context.Background(), client, "test-bucket", plan, false, time.Now()); err == nil {
		t.Fatal("publisher accepted an existing release")
	}
	if len(client.calls) != 1 || client.calls[0] != "list:"+plan.Prefix {
		t.Fatalf("existing release caused writes: %#v", client.calls)
	}
}

func TestPromoteExistingOnlyVerifiesAssetsAndReplacesLatest(t *testing.T) {
	plan := testPublishPlan(t)
	client := newFakeS3()
	if err := publish(context.Background(), client, "test-bucket", plan, false, time.Now()); err != nil {
		t.Fatal(err)
	}
	client.calls = nil
	now := time.Date(2026, 11, 1, 1, 0, 0, 0, time.UTC)
	if err := publish(context.Background(), client, "test-bucket", plan, true, now); err != nil {
		t.Fatal(err)
	}
	wantCalls := make([]string, 0, len(plan.Files)+2)
	for _, file := range plan.Files {
		wantCalls = append(wantCalls, "head:"+file.Key)
	}
	wantCalls = append(wantCalls, "put:"+latestKey, "head:"+latestKey)
	if !reflect.DeepEqual(client.calls, wantCalls) {
		t.Fatalf("promotion changed release objects: %#v", client.calls)
	}
}

func TestPromoteExistingMissingOrMismatchedAssetDoesNotSwitchLatest(t *testing.T) {
	for _, problem := range []string{"missing", "mismatched"} {
		t.Run(problem, func(t *testing.T) {
			plan := testPublishPlan(t)
			client := newFakeS3()
			if err := publish(context.Background(), client, "test-bucket", plan, false, time.Now()); err != nil {
				t.Fatal(err)
			}
			original := append([]byte(nil), client.objects[latestKey].data...)
			if problem == "missing" {
				delete(client.objects, plan.Files[0].Key)
			} else {
				object := client.objects[plan.Files[0].Key]
				object.head.Metadata = map[string]string{"sha256": "different local build"}
				client.objects[plan.Files[0].Key] = object
			}
			client.calls = nil
			if err := publish(context.Background(), client, "test-bucket", plan, true, time.Now()); err == nil {
				t.Fatal("promotion unexpectedly succeeded")
			}
			if !bytes.Equal(client.objects[latestKey].data, original) ||
				strings.Contains(strings.Join(client.calls, "\n"), "put:"+latestKey) {
				t.Fatal("invalid existing release switched latest")
			}
		})
	}
}

func TestPromoteExistingRequiresExplicitReleaseBeforeAnyIO(t *testing.T) {
	var output bytes.Buffer
	if err := run([]string{"--promote-existing", "--dry-run"}, &output); err == nil ||
		!strings.Contains(err.Error(), "requires an explicit --release") {
		t.Fatalf("unexpected promotion validation error: %v", err)
	}
}

func TestAutoReleaseIncludesUTCAndContentIdentity(t *testing.T) {
	directory := t.TempDir()
	writeTestAsset(t, directory, "remoteEntry.js", "first entry")
	now := time.Date(2026, 10, 31, 12, 30, 0, 0, time.FixedZone("MSK", 3*60*60))
	first, err := planRelease(directory, "", false, now)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(first.Release, "20261031T093000Z-") || !releaseNamePattern.MatchString(first.Release) {
		t.Fatalf("unexpected generated release: %s", first.Release)
	}
	writeTestAsset(t, directory, "remoteEntry.js.map", "excluded source")
	withMap, err := planRelease(directory, "", false, now)
	if err != nil || withMap.Release != first.Release {
		t.Fatal("excluded source maps must not change release identity")
	}
	writeTestAsset(t, directory, "remoteEntry.js", "second entry")
	changed, err := planRelease(directory, "", false, now)
	if err != nil || changed.Release == first.Release {
		t.Fatal("changed artifacts must change release identity")
	}
}

func TestAssetMIMEAndCacheMetadata(t *testing.T) {
	for name, want := range map[string]string{
		"remoteEntry.js": "text/javascript; charset=utf-8", "auth.css": "text/css; charset=utf-8",
		"font.woff2": "font/woff2", "flag.svg": "image/svg+xml", "photo.png": "image/png",
		"bundle.js.LICENSE.txt": "text/plain; charset=utf-8", "chunk.js.map": "application/json; charset=utf-8",
		"unknown.bin": "application/octet-stream",
	} {
		if got := contentType(name); got != want {
			t.Errorf("contentType(%q) = %q, want %q", name, got, want)
		}
	}
	for _, name := range []string{"assets/login.123456ab.js", "assets/login.123456ab.css", "assets/login.123456ab.js.LICENSE.txt"} {
		if got := cacheControl(name); got != "public, max-age=31536000, immutable" {
			t.Errorf("hashed asset %s has cache policy %s", name, got)
		}
	}
	for _, name := range []string{"remoteEntry.js", "unhashed.js"} {
		if got := cacheControl(name); got != "no-store" {
			t.Errorf("entry/unhashed asset %s has cache policy %s", name, got)
		}
	}
}
