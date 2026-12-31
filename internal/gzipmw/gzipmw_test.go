// Code vendored from Personal Code Library (pcl).
// Entry: httpx/gzipmw@1.0.0 (c79b8b4f)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package gzipmw

import (
	"bytes"
	"compress/gzip"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func readGzip(t *testing.T, r io.Reader) string {
	t.Helper()
	gr, err := gzip.NewReader(r)
	if err != nil {
		t.Fatalf("gzip.NewReader: %v", err)
	}
	defer gr.Close()
	data, err := io.ReadAll(gr)
	if err != nil {
		t.Fatalf("ReadAll gzip: %v", err)
	}
	return string(data)
}

func TestAcceptsGzip(t *testing.T) {
	cases := []struct {
		header string
		want   bool
	}{
		{"", false},
		{"   ", false},
		{"deflate, br", false},
		{"gzip", true},
		{"GZIP", true},
		{"deflate, gzip, br", true},
		{"gzip;q=1.0", true},
		{"gzip; q=0.5", true},
		{"gzip;q=0", false},
		{"gzip;q=0.000", false},
		{"*", true},
		{"*;q=0.8", true},
		{"*;q=0", false},
		{"*, gzip;q=0", false},
		{"gzip;q=0, *", false},
		{"*;q=0, gzip;q=0.5", true},
		{"gzip;q=invalid", false},
		{"gzip;q=1.5", false},
		{"gzip;q=-0.1", false},
		{"gzip;q=NaN", false},
		{"gzip;foo=bar;q=0.7", true},
		{", , gzip;q=0.2, ,", true},
		{"br;q=1, *;q=0.1", true},
		{"gzip;level=5", true},
	}

	for _, tc := range cases {
		if got := AcceptsGzip(tc.header); got != tc.want {
			t.Errorf("AcceptsGzip(%q) = %v, want %v", tc.header, got, tc.want)
		}
	}
}

func TestDefaultShouldCompress(t *testing.T) {
	cases := []struct {
		method string
		target string
		want   bool
	}{
		{http.MethodGet, "/", true},
		{http.MethodGet, "/index.html", true},
		{http.MethodGet, "/page.htm", true},
		{http.MethodGet, "/app.js", true},
		{http.MethodGet, "/mod.mjs", true},
		{http.MethodGet, "/style.css", true},
		{http.MethodGet, "/icon.svg", true},
		{http.MethodGet, "/data.json", true},
		{http.MethodGet, "/notes.txt", true},
		{http.MethodGet, "/feed.xml", true},
		{http.MethodGet, "/api/status", true},
		{http.MethodPost, "/api/items", true},
		{http.MethodGet, "/image.png", false},
		{http.MethodGet, "/archive.zip", false},
		{http.MethodGet, "/font.woff2", false},
		{http.MethodHead, "/index.html", false},
		{http.MethodHead, "/api/status", false},
	}

	for _, tc := range cases {
		req := httptest.NewRequest(tc.method, tc.target, nil)
		if got := DefaultShouldCompress(req); got != tc.want {
			t.Errorf("DefaultShouldCompress(%s %s) = %v, want %v", tc.method, tc.target, got, tc.want)
		}
	}

	if DefaultShouldCompress(nil) {
		t.Error("DefaultShouldCompress(nil) = true, want false")
	}
	if DefaultShouldCompress(&http.Request{Method: http.MethodGet}) {
		t.Error("DefaultShouldCompress(nil URL) = true, want false")
	}
}

func TestNewValidation(t *testing.T) {
	okHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {})

	if _, err := New(nil, Options{}); !errors.Is(err, ErrNilHandler) {
		t.Fatalf("New(nil) err = %v, want %v", err, ErrNilHandler)
	}
	if Middleware(nil) != nil {
		t.Fatal("Middleware(nil) != nil")
	}

	for _, bad := range []int{gzip.HuffmanOnly - 1, -100, gzip.BestCompression + 1, 99} {
		if _, err := New(okHandler, Options{Level: bad}); !errors.Is(err, ErrInvalidLevel) {
			t.Errorf("New(level=%d) err = %v, want %v", bad, err, ErrInvalidLevel)
		}
	}

	for _, good := range []int{0, gzip.HuffmanOnly, gzip.DefaultCompression, gzip.BestSpeed, 5, gzip.BestCompression} {
		if _, err := New(okHandler, Options{Level: good}); err != nil {
			t.Errorf("New(level=%d) unexpected err: %v", good, err)
		}
	}
}

func TestMiddlewareCompressesAndSetsHeaders(t *testing.T) {
	payload := strings.Repeat("hello gzip middleware ", 50)
	mw := Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Content-Length", fmt.Sprintf("%d", len(payload)))
		_, _ = io.WriteString(w, payload)
	}))

	req := httptest.NewRequest(http.MethodGet, "/api/data", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	rec := httptest.NewRecorder()
	mw.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if got := rec.Header().Get("Content-Encoding"); got != "gzip" {
		t.Fatalf("Content-Encoding = %q, want gzip", got)
	}
	if got := rec.Header().Get("Content-Length"); got != "" {
		t.Fatalf("Content-Length = %q, want empty", got)
	}
	if got := rec.Header().Get("Vary"); got != "Accept-Encoding" {
		t.Fatalf("Vary = %q, want Accept-Encoding", got)
	}
	if got := readGzip(t, rec.Body); got != payload {
		t.Fatalf("decompressed body mismatch: got len %d, want %d", len(got), len(payload))
	}
}

func TestVaryNotDuplicated(t *testing.T) {
	mw := Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, "ok")
	}))

	req := httptest.NewRequest(http.MethodGet, "/index.html", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	rec := httptest.NewRecorder()
	rec.Header().Set("Vary", "Origin, accept-encoding")
	mw.ServeHTTP(rec, req)

	if got := rec.Header().Values("Vary"); len(got) != 1 {
		t.Fatalf("Vary values = %v, want single header without duplicate", got)
	}
}

func TestSkipHeadNoContentNotModifiedAndPreEncoded(t *testing.T) {
	cases := []struct {
		name     string
		method   string
		status   int
		encoding string
		body     string
		wantEnc  string
		wantBody string
	}{
		{"head", http.MethodHead, http.StatusOK, "", "", "", ""},
		{"204", http.MethodGet, http.StatusNoContent, "", "", "", ""},
		{"304", http.MethodGet, http.StatusNotModified, "", "", "", ""},
		{"pre-encoded-br", http.MethodGet, http.StatusOK, "br", "already-compressed", "br", "already-compressed"},
		{"pre-encoded-gzip", http.MethodGet, http.StatusOK, "gzip", "raw-gzip-bytes", "gzip", "raw-gzip-bytes"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			mw := Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if tc.encoding != "" {
					w.Header().Set("Content-Encoding", tc.encoding)
				}
				w.WriteHeader(tc.status)
				if tc.body != "" {
					_, _ = io.WriteString(w, tc.body)
				}
			}))

			req := httptest.NewRequest(tc.method, "/api/item", nil)
			req.Header.Set("Accept-Encoding", "gzip")
			rec := httptest.NewRecorder()
			mw.ServeHTTP(rec, req)

			if rec.Code != tc.status {
				t.Fatalf("status = %d, want %d", rec.Code, tc.status)
			}
			if got := rec.Header().Get("Content-Encoding"); got != tc.wantEnc {
				t.Fatalf("Content-Encoding = %q, want %q", got, tc.wantEnc)
			}
			if got := rec.Body.String(); got != tc.wantBody {
				t.Fatalf("body = %q, want %q", got, tc.wantBody)
			}
		})
	}
}

func TestSkipWhenClientDisallowsGzipOrNonCompressiblePath(t *testing.T) {
	mw := Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, "plain")
	}))

	for _, tc := range []struct {
		target string
		accept string
	}{
		{"/api/data", "gzip;q=0"},
		{"/api/data", ""},
		{"/image.png", "gzip"},
	} {
		req := httptest.NewRequest(http.MethodGet, tc.target, nil)
		if tc.accept != "" {
			req.Header.Set("Accept-Encoding", tc.accept)
		}
		rec := httptest.NewRecorder()
		mw.ServeHTTP(rec, req)

		if got := rec.Header().Get("Content-Encoding"); got != "" {
			t.Errorf("%s (Accept-Encoding: %q): Content-Encoding = %q, want empty", tc.target, tc.accept, got)
		}
		if got := rec.Body.String(); got != "plain" {
			t.Errorf("%s (Accept-Encoding: %q): body = %q, want plain", tc.target, tc.accept, got)
		}
	}
}

func TestCustomShouldCompressAndLevels(t *testing.T) {
	base := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, strings.Repeat("compressible ", 30))
	})
	mw, err := New(base, Options{
		Level: gzip.BestCompression,
		ShouldCompress: func(r *http.Request) bool {
			return strings.HasPrefix(r.URL.Path, "/custom/")
		},
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}

	req1 := httptest.NewRequest(http.MethodGet, "/custom/hello.bin", nil)
	req1.Header.Set("Accept-Encoding", "gzip")
	rec1 := httptest.NewRecorder()
	mw.ServeHTTP(rec1, req1)
	if rec1.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("expected gzip for /custom/hello.bin")
	}
	if !strings.HasPrefix(readGzip(t, rec1.Body), "compressible ") {
		t.Fatal("unexpected decompressed content")
	}

	req2 := httptest.NewRequest(http.MethodGet, "/api/skip", nil)
	req2.Header.Set("Accept-Encoding", "gzip")
	rec2 := httptest.NewRecorder()
	mw.ServeHTTP(rec2, req2)
	if rec2.Header().Get("Content-Encoding") != "" {
		t.Fatalf("expected no gzip for /api/skip with custom ShouldCompress")
	}
}

func TestFlusherAndResponseControllerUnwrap(t *testing.T) {
	mw := Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rc := http.NewResponseController(w)
		if err := rc.Flush(); err != nil {
			t.Errorf("ResponseController.Flush before write: %v", err)
		}
		_, _ = io.WriteString(w, "chunk1-")
		if fl, ok := w.(http.Flusher); !ok {
			t.Error("ResponseWriter does not implement http.Flusher")
		} else {
			fl.Flush()
		}
		if err := rc.Flush(); err != nil {
			t.Errorf("ResponseController.Flush after write: %v", err)
		}
		_, _ = io.WriteString(w, "chunk2")
	}))

	req := httptest.NewRequest(http.MethodGet, "/api/stream", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	rec := httptest.NewRecorder()
	mw.ServeHTTP(rec, req)

	if !rec.Flushed {
		t.Fatal("expected underlying ResponseRecorder.Flushed to be true")
	}
	if got := readGzip(t, bytes.NewReader(rec.Body.Bytes())); got != "chunk1-chunk2" {
		t.Fatalf("body = %q, want chunk1-chunk2", got)
	}
}

func TestEmptyBodyWriteHeaderOnly(t *testing.T) {
	mw := Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Intentionally write nothing and do not call WriteHeader.
	}))

	req := httptest.NewRequest(http.MethodGet, "/api/empty", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	rec := httptest.NewRecorder()
	mw.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if rec.Body.Len() != 0 {
		t.Fatalf("body len = %d, want 0", rec.Body.Len())
	}
	if rec.Header().Get("Content-Encoding") != "" {
		t.Fatalf("Content-Encoding = %q, want empty", rec.Header().Get("Content-Encoding"))
	}
}

func ExampleMiddleware() {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, "pong")
	})

	handler := Middleware(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/ping", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	gr, _ := gzip.NewReader(rec.Body)
	defer gr.Close()
	body, _ := io.ReadAll(gr)

	fmt.Println(rec.Header().Get("Content-Encoding"), string(body))
	// Output:
	// gzip pong
}
