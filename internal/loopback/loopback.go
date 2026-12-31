// Code vendored from Personal Code Library (pcl).
// Entry: httpx/loopback@1.0.0 (65c7723b)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package loopback

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strings"
	"time"
)

const (
	defaultReadHeaderTimeout = 5 * time.Second
	defaultReadTimeout       = 15 * time.Second
	defaultWriteTimeout      = 60 * time.Second
	defaultIdleTimeout       = 60 * time.Second
	ephemeralLoopbackAddr    = "127.0.0.1:0"
)

var (
	// ErrNilHandler is returned by Start when handler is nil.
	ErrNilHandler = errors.New("loopback: handler is required")

	// ErrNonLoopbackAddr is returned by Start when Options.PreferredAddr does
	// not specify a loopback host.
	ErrNonLoopbackAddr = errors.New("loopback: preferred address must use a loopback host")
)

// Options configures a loopback HTTP server started with Start.
type Options struct {
	// PreferredAddr is an optional host:port address to bind first so clients
	// keep a stable origin across restarts. Its host must be a loopback
	// address (127.0.0.1, ::1, or localhost). When empty or already occupied,
	// Start falls back to an ephemeral port on 127.0.0.1.
	PreferredAddr string

	// ReadHeaderTimeout is the amount of time allowed to read request headers.
	// Defaults to 5s when zero.
	ReadHeaderTimeout time.Duration

	// ReadTimeout is the maximum duration for reading the entire request,
	// including the body. Defaults to 15s when zero.
	ReadTimeout time.Duration

	// WriteTimeout is the maximum duration before timing out writes of the
	// response. Defaults to 60s when zero.
	WriteTimeout time.Duration

	// IdleTimeout is the maximum amount of time to wait for the next request
	// when keep-alives are enabled. Defaults to 60s when zero.
	IdleTimeout time.Duration
}

// Server wraps an active HTTP server bound to a loopback interface.
type Server struct {
	srv  *http.Server
	addr string
}

// Start binds a loopback TCP listener, applies default timeouts to opts where
// zero, and begins serving handler in the background.
//
// If handler is nil, Start returns ErrNilHandler. If opts.PreferredAddr is
// non-empty, its host is validated as loopback (returning ErrNonLoopbackAddr
// otherwise) and attempted first; if binding fails because the port is already
// in use, Start falls back to 127.0.0.1:0.
func Start(handler http.Handler, opts Options) (*Server, error) {
	if handler == nil {
		return nil, ErrNilHandler
	}

	ln, err := listenLoopback(opts.PreferredAddr)
	if err != nil {
		return nil, err
	}

	resolved := withDefaults(opts)
	srv := &http.Server{
		Handler:           handler,
		ReadHeaderTimeout: resolved.ReadHeaderTimeout,
		ReadTimeout:       resolved.ReadTimeout,
		WriteTimeout:      resolved.WriteTimeout,
		IdleTimeout:       resolved.IdleTimeout,
	}

	go func() {
		_ = srv.Serve(ln)
	}()

	return &Server{
		srv:  srv,
		addr: formatTCPAddr(ln.Addr()),
	}, nil
}

// URL returns the base HTTP URL for the server, including brackets around IPv6
// hosts. It returns an empty string when s is nil.
func (s *Server) URL() string {
	if s == nil || s.addr == "" {
		return ""
	}
	return "http://" + s.addr
}

// Addr returns the bound host:port address of the server. It returns an empty
// string when s is nil.
func (s *Server) Addr() string {
	if s == nil {
		return ""
	}
	return s.addr
}

// Shutdown gracefully shuts down the server without interrupting active
// connections, honoring ctx. It is safe to call on a nil receiver.
func (s *Server) Shutdown(ctx context.Context) error {
	if s == nil || s.srv == nil {
		return nil
	}
	return s.srv.Shutdown(ctx)
}

// Close immediately closes the server listener and all active connections. It
// is safe to call on a nil receiver.
func (s *Server) Close() error {
	if s == nil || s.srv == nil {
		return nil
	}
	return s.srv.Close()
}

func listenLoopback(preferredAddr string) (net.Listener, error) {
	if preferredAddr != "" {
		if err := validateLoopbackAddr(preferredAddr); err != nil {
			return nil, err
		}
		if ln, err := net.Listen("tcp", preferredAddr); err == nil {
			return ln, nil
		}
	}

	ln, err := net.Listen("tcp", ephemeralLoopbackAddr)
	if err != nil {
		return nil, fmt.Errorf("loopback: listen ephemeral: %w", err)
	}
	return ln, nil
}

func validateLoopbackAddr(addr string) error {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		return fmt.Errorf("loopback: invalid preferred address %q: %w", addr, err)
	}
	if strings.EqualFold(host, "localhost") {
		return nil
	}
	if ip := net.ParseIP(host); ip != nil && ip.IsLoopback() {
		return nil
	}
	return fmt.Errorf("%w: %q", ErrNonLoopbackAddr, addr)
}

func withDefaults(opts Options) Options {
	if opts.ReadHeaderTimeout == 0 {
		opts.ReadHeaderTimeout = defaultReadHeaderTimeout
	}
	if opts.ReadTimeout == 0 {
		opts.ReadTimeout = defaultReadTimeout
	}
	if opts.WriteTimeout == 0 {
		opts.WriteTimeout = defaultWriteTimeout
	}
	if opts.IdleTimeout == 0 {
		opts.IdleTimeout = defaultIdleTimeout
	}
	return opts
}

func formatTCPAddr(addr net.Addr) string {
	if addr == nil {
		return ""
	}
	raw := addr.String()
	host, port, err := net.SplitHostPort(raw)
	if err != nil {
		return raw
	}
	return net.JoinHostPort(host, port)
}
