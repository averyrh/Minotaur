// Package desktop hosts the Minotaur web application inside a standalone
// native desktop window (Microsoft Edge WebView2 on Windows, with automatic
// Edge/Chrome app-mode fallback) using only the Go standard library.
package desktop

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"time"
)

const (
	defaultTitle         = "Minotaur — Maze Generation Showcase"
	defaultWidth         = 1440
	defaultHeight        = 920
	defaultMinWidth      = 880
	defaultMinHeight     = 580
	defaultPreferredAddr = "127.0.0.1:48273"
	appDirName           = "Minotaur"
)

// Options configures the desktop host window and embedded loopback server.
type Options struct {
	Title         string
	Width         int
	Height        int
	MinWidth      int
	MinHeight     int
	PreferredAddr string
	DataDir       string
	Debug         bool
	ForceAppMode  bool
	SmokeTest     bool
	SmokeLogPath  string
	Handler       http.Handler
}

func (o *Options) applyDefaults() error {
	if o.Handler == nil {
		return errors.New("desktop: Handler is required")
	}
	if o.Title == "" {
		o.Title = defaultTitle
	}
	if o.Width <= 0 {
		o.Width = defaultWidth
	}
	if o.Height <= 0 {
		o.Height = defaultHeight
	}
	if o.MinWidth <= 0 {
		o.MinWidth = defaultMinWidth
	}
	if o.MinHeight <= 0 {
		o.MinHeight = defaultMinHeight
	}
	if o.PreferredAddr == "" {
		o.PreferredAddr = defaultPreferredAddr
	}
	if o.SmokeTest {
		o.PreferredAddr = "127.0.0.1:0"
		if o.DataDir == "" {
			dir, err := os.MkdirTemp("", "minotaur-smoke-*")
			if err != nil {
				return fmt.Errorf("desktop: create temp data dir: %w", err)
			}
			o.DataDir = dir
		}
	} else if o.DataDir == "" {
		dir, err := defaultDataDir()
		if err != nil {
			return err
		}
		o.DataDir = dir
	}
	return nil
}

func defaultDataDir() (string, error) {
	if runtime.GOOS == "windows" {
		if local := os.Getenv("LOCALAPPDATA"); local != "" {
			return filepath.Join(local, appDirName), nil
		}
	}
	cfg, err := os.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("desktop: resolve user data directory: %w", err)
	}
	return filepath.Join(cfg, appDirName), nil
}

func startServer(preferredAddr string, handler http.Handler) (*http.Server, string, error) {
	if handler == nil {
		return nil, "", errors.New("desktop: HTTP handler is required")
	}

	var ln net.Listener
	var err error
	if preferredAddr != "" {
		ln, err = net.Listen("tcp", preferredAddr)
	}
	if ln == nil {
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			return nil, "", fmt.Errorf("desktop: listen loopback: %w", err)
		}
	}

	srv := &http.Server{
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		_ = srv.Serve(ln)
	}()

	return srv, "http://" + ln.Addr().String(), nil
}

func shutdownServer(srv *http.Server) {
	if srv == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}

type desktopLogger struct {
	mu   sync.Mutex
	file *os.File
}

func newDesktopLogger(path string) *desktopLogger {
	if path == "" {
		return &desktopLogger{}
	}
	_ = os.MkdirAll(filepath.Dir(path), 0o755)
	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return &desktopLogger{}
	}
	return &desktopLogger{file: f}
}

func (l *desktopLogger) Printf(format string, args ...any) {
	if l == nil || l.file == nil {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	ts := time.Now().Format(time.RFC3339Nano)
	line := fmt.Sprintf("%s %s\n", ts, fmt.Sprintf(format, args...))
	_, _ = l.file.WriteString(line)
	_ = l.file.Sync()
}

func (l *desktopLogger) Close() {
	if l == nil || l.file == nil {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	_ = l.file.Close()
	l.file = nil
}
