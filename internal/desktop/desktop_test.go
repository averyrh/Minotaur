package desktop

import (
	"net"
	"net/http"
	"path/filepath"
	"testing"
)

func TestDefaultDataDir(t *testing.T) {
	dir, err := defaultDataDir()
	if err != nil {
		t.Fatalf("defaultDataDir: %v", err)
	}
	if filepath.Base(dir) != appDirName {
		t.Errorf("expected base dir %q, got %q (%s)", appDirName, filepath.Base(dir), dir)
	}
}

func TestOptionsApplyDefaults(t *testing.T) {
	var empty Options
	if err := empty.applyDefaults(); err == nil {
		t.Fatalf("expected error for nil Handler")
	}
	opts := Options{Handler: http.NotFoundHandler()}
	if err := opts.applyDefaults(); err != nil {
		t.Fatalf("applyDefaults: %v", err)
	}
	if opts.Title != defaultTitle || opts.Width != defaultWidth || opts.Height != defaultHeight {
		t.Fatalf("unexpected defaults: %+v", opts)
	}
	if opts.MinWidth != defaultMinWidth || opts.MinHeight != defaultMinHeight || opts.PreferredAddr != defaultPreferredAddr {
		t.Fatalf("unexpected size/addr defaults: %+v", opts)
	}
}

func TestStartServerAndFallbackPort(t *testing.T) {
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/ping" {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("pong"))
			return
		}
		w.WriteHeader(http.StatusNotFound)
	})

	// Occupy a random loopback port first to test fallback behavior.
	busy, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("net.Listen busy: %v", err)
	}
	defer busy.Close()

	srv, err := startServer(busy.Addr().String(), handler)
	if err != nil {
		t.Fatalf("startServer fallback: %v", err)
	}
	defer shutdownServer(srv)

	if srv.URL() == "http://"+busy.Addr().String() {
		t.Fatalf("expected fallback to a different ephemeral port, got %s", srv.URL())
	}

	resp, err := http.Get(srv.URL() + "/api/ping")
	if err != nil {
		t.Fatalf("GET %s/api/ping: %v", srv.URL(), err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", resp.StatusCode)
	}
}
