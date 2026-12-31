// Code vendored from Personal Code Library (pcl).
// Entry: httpx/loopback@1.0.0 (65c7723b)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package loopback

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"testing"
	"time"
)

func ExampleStart() {
	mux := http.NewServeMux()
	mux.HandleFunc("/ping", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("pong"))
	})

	srv, err := Start(mux, Options{})
	if err != nil {
		fmt.Println("error:", err)
		return
	}
	defer srv.Shutdown(context.Background())

	resp, err := http.Get(srv.URL() + "/ping")
	if err != nil {
		fmt.Println("error:", err)
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	fmt.Println(resp.StatusCode, string(body))
	// Output: 200 pong
}

func TestStartNilHandler(t *testing.T) {
	srv, err := Start(nil, Options{})
	if !errors.Is(err, ErrNilHandler) {
		t.Fatalf("expected ErrNilHandler, got %v", err)
	}
	if srv != nil {
		t.Fatalf("expected nil server, got %v", srv)
	}
}

func TestStartPreferredAddrAndServing(t *testing.T) {
	probe, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen probe: %v", err)
	}
	addr := probe.Addr().String()
	_ = probe.Close()

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/ping" {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("pong"))
			return
		}
		w.WriteHeader(http.StatusNotFound)
	})

	srv, err := Start(handler, Options{PreferredAddr: addr})
	if err != nil {
		t.Fatalf("Start preferred: %v", err)
	}
	defer srv.Shutdown(context.Background())

	if srv.Addr() != addr {
		t.Fatalf("expected addr %q, got %q", addr, srv.Addr())
	}
	if srv.URL() != "http://"+addr {
		t.Fatalf("expected URL %q, got %q", "http://"+addr, srv.URL())
	}

	resp, err := http.Get(srv.URL() + "/api/ping")
	if err != nil {
		t.Fatalf("GET ping: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", resp.StatusCode)
	}
}

func TestStartBusyPortFallback(t *testing.T) {
	busy, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen busy: %v", err)
	}
	defer busy.Close()

	srv, err := Start(http.NewServeMux(), Options{PreferredAddr: busy.Addr().String()})
	if err != nil {
		t.Fatalf("Start fallback: %v", err)
	}
	defer srv.Shutdown(context.Background())

	if srv.Addr() == busy.Addr().String() {
		t.Fatalf("expected fallback to a different port, got %s", srv.Addr())
	}
	if !strings.HasPrefix(srv.URL(), "http://127.0.0.1:") {
		t.Fatalf("expected loopback URL, got %s", srv.URL())
	}
}

func TestStartIPv6Loopback(t *testing.T) {
	probe, err := net.Listen("tcp6", "[::1]:0")
	if err != nil {
		t.Skipf("IPv6 loopback unavailable: %v", err)
	}
	_ = probe.Close()

	srv, err := Start(http.NewServeMux(), Options{PreferredAddr: "[::1]:0"})
	if err != nil {
		t.Fatalf("Start ipv6: %v", err)
	}
	defer srv.Shutdown(context.Background())

	if !strings.HasPrefix(srv.URL(), "http://[::1]:") {
		t.Fatalf("expected bracketed IPv6 URL, got %s", srv.URL())
	}
}

func TestStartLocalhostAllowed(t *testing.T) {
	if err := validateLoopbackAddr("localhost:0"); err != nil {
		t.Fatalf("expected localhost:0 to be valid, got %v", err)
	}
}

func TestStartRejectsNonLoopbackAndInvalidAddr(t *testing.T) {
	tests := []struct {
		name    string
		addr    string
		wantErr error
	}{
		{name: "wildcard IPv4", addr: "0.0.0.0:8080", wantErr: ErrNonLoopbackAddr},
		{name: "external domain", addr: "example.com:80", wantErr: ErrNonLoopbackAddr},
		{name: "missing port", addr: "127.0.0.1"},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			srv, err := Start(http.NewServeMux(), Options{PreferredAddr: tc.addr})
			if err == nil {
				_ = srv.Close()
				t.Fatalf("expected error for %q, got nil", tc.addr)
			}
			if tc.wantErr != nil && !errors.Is(err, tc.wantErr) {
				t.Fatalf("expected %v for %q, got %v", tc.wantErr, tc.addr, err)
			}
		})
	}
}

func TestStartCustomTimeouts(t *testing.T) {
	opts := Options{
		ReadHeaderTimeout: 2 * time.Second,
		ReadTimeout:       3 * time.Second,
		WriteTimeout:      4 * time.Second,
		IdleTimeout:       5 * time.Second,
	}

	srv, err := Start(http.NewServeMux(), opts)
	if err != nil {
		t.Fatalf("Start custom timeouts: %v", err)
	}
	defer srv.Close()

	if srv.srv.ReadHeaderTimeout != 2*time.Second ||
		srv.srv.ReadTimeout != 3*time.Second ||
		srv.srv.WriteTimeout != 4*time.Second ||
		srv.srv.IdleTimeout != 5*time.Second {
		t.Fatalf("custom timeouts not applied: %+v", srv.srv)
	}
}

func TestStartShutdownAndClose(t *testing.T) {
	srv, err := Start(http.NewServeMux(), Options{})
	if err != nil {
		t.Fatalf("Start: %v", err)
	}
	if err := srv.Shutdown(context.Background()); err != nil {
		t.Fatalf("Shutdown: %v", err)
	}

	srv2, err := Start(http.NewServeMux(), Options{})
	if err != nil {
		t.Fatalf("Start second: %v", err)
	}
	if err := srv2.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
}

func TestNilReceiverSafety(t *testing.T) {
	var srv *Server
	if got := srv.URL(); got != "" {
		t.Fatalf("expected empty URL, got %q", got)
	}
	if got := srv.Addr(); got != "" {
		t.Fatalf("expected empty Addr, got %q", got)
	}
	if err := srv.Shutdown(context.Background()); err != nil {
		t.Fatalf("expected nil Shutdown error, got %v", err)
	}
	if err := srv.Close(); err != nil {
		t.Fatalf("expected nil Close error, got %v", err)
	}
}

func TestFormatTCPAddrEdgeCases(t *testing.T) {
	if got := formatTCPAddr(nil); got != "" {
		t.Fatalf("expected empty string for nil addr, got %q", got)
	}
	if got := formatTCPAddr(stubAddr("unparsable")); got != "unparsable" {
		t.Fatalf("expected raw string fallback, got %q", got)
	}
}

type stubAddr string

func (a stubAddr) Network() string { return "tcp" }
func (a stubAddr) String() string  { return string(a) }
