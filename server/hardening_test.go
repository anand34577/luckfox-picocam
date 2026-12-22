package main

import (
	"bytes"
	"errors"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// A browser on any site can open a socket to this server, so the live feed must only go to a page
// served from the same address. Clients that are not browsers send no Origin and still get in.
func TestLiveSocketOrigin(t *testing.T) {
	req := func(origin string) *http.Request {
		r := httptest.NewRequest("GET", "http://cams.test:8090/api/v1/ws", nil)
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		return r
	}
	cases := []struct {
		origin, cors string
		want         bool
	}{
		{"", "", true},                                 // camera, curl: no Origin to judge
		{"http://cams.test:8090", "", true},            // the dashboard, served from here
		{"https://cams.test:8090", "", true},           // same host, https page
		{"http://cam.test", "", false},                 // same name, other port
		{"http://evil.test", "", false},                // any other site
		{"null", "", false},                            // a sandboxed iframe
		{"http://evil.test", "http://evil.test", true}, // -cors-origin names it explicitly
		{"http://evil.test", "*", true},                // -cors-origin '*' already opens the API to any site
	}
	for _, c := range cases {
		if got := originAllowed(req(c.origin), c.cors); got != c.want {
			t.Errorf("Origin %q with -cors-origin %q: got %v, want %v", c.origin, c.cors, got, c.want)
		}
	}

	// And through the real route: another site is refused before the upgrade.
	h := newTestApp(t, "")
	rr := call(h, "GET", "/api/v1/ws", "", "Connection", "Upgrade", "Upgrade", "websocket",
		"Sec-WebSocket-Version", "13", "Sec-WebSocket-Key", "dGhlIHNhbXBsZSBub25jZQ==", "Origin", "http://evil.test")
	if rr.Code != http.StatusForbidden {
		t.Fatalf("a foreign origin was not refused: got %d (%s)", rr.Code, rr.Body.String())
	}
}

// The endpoint needs no credentials, so a single request may not grow without a limit.
func TestEventUploadSizeCap(t *testing.T) {
	a, h := newTestAppFull(t, "")

	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	mw.WriteField("meta", `{"type":"vehicle","device_id":"cam1","track_id":1,"ts_ms":1750000000000}`)
	frame, err := mw.CreateFormFile("frame", "frame.jpg")
	if err != nil {
		t.Fatal(err)
	}
	frame.Write(make([]byte, 17<<20)) // over the 16 MB the endpoint accepts
	mw.Close()

	req := httptest.NewRequest("POST", "/api/v1/events", &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	rr := httptest.NewRecorder()
	h.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Fatalf("17 MB upload: got %d, want 400", rr.Code)
	}
	if images, _ := filepath.Glob(filepath.Join(a.dataDir, "images", "*", "*.jpg")); len(images) != 0 {
		t.Fatalf("a refused upload still wrote %v", images)
	}
	if _, err := os.Stat(filepath.Join(a.dataDir, "images")); err != nil {
		t.Fatal(err)
	}
}

// A webhook URL carries the channel's token, and this line goes into a log people paste into issues.
func TestWebhookFailureKeepsTheTokenOutOfTheLog(t *testing.T) {
	wrapped := &url.Error{Op: "POST", URL: "https://hooks.example/services/T00/secret-token", Err: errors.New("timeout")}
	if got := failure(0, wrapped, ""); strings.Contains(got, "hooks.example") || strings.Contains(got, "secret-token") {
		t.Fatalf("a delivery error still names the target: %s", got)
	}
	plain := errors.New("write https://hooks.example/services/T00/secret-token: broken pipe")
	if got := failure(0, plain, "secret-token"); strings.Contains(got, "secret-token") {
		t.Fatalf("the channel secret was not masked: %s", got)
	}
	if got := failure(503, nil, ""); got != "HTTP 503" {
		t.Fatalf("status-only failure: got %q", got)
	}
}
