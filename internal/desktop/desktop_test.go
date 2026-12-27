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

	srv, url, err := startServer(busy.Addr().String(), handler)
	if err != nil {
		t.Fatalf("startServer fallback: %v", err)
	}
	defer shutdownServer(srv)

	if url == "http://"+busy.Addr().String() {
		t.Fatalf("expected fallback to a different ephemeral port, got %s", url)
	}

	resp, err := http.Get(url + "/api/ping")
	if err != nil {
		t.Fatalf("GET %s/api/ping: %v", url, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", resp.StatusCode)
	}
}
