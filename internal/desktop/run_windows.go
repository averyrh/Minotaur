//go:build windows

package desktop

import (
	"fmt"
	"os"
	"syscall"
)

// Run starts the Minotaur desktop application: enforces single-instance,
// starts the embedded loopback HTTP server, and hosts the SPA inside a native
// WebView2 window (falling back to Edge/Chrome --app= mode if unavailable).
func Run(opts Options) error {
	if err := opts.applyDefaults(); err != nil {
		return err
	}
	if opts.SmokeTest && opts.DataDir != "" {
		defer os.RemoveAll(opts.DataDir)
	}

	logf := newDesktopLogger(opts.SmokeLogPath)
	defer logf.Close()

	if !opts.SmokeTest {
		mutexHandle, alreadyRunning, err := acquireSingleInstance()
		if err != nil {
			logf.Printf("warning: single-instance mutex failed: %v", err)
		} else if alreadyRunning {
			focusExistingWindow()
			return nil
		} else {
			defer syscall.CloseHandle(mutexHandle)
		}
	}

	srv, url, err := startServer(opts.PreferredAddr, opts.Handler)
	if err != nil {
		if !opts.SmokeTest {
			showErrorDialog("Minotaur", fmt.Sprintf("Failed to start local server:\n\n%v", err))
		}
		return err
	}
	defer shutdownServer(srv)
	logf.Printf("server started url=%s", url)

	if !opts.ForceAppMode {
		err := runWebView2(opts, url, logf.Printf)
		if err == nil {
			logf.Printf("shutdown clean")
			return nil
		}
		logf.Printf("webview2 error: %v", err)
		if opts.SmokeTest {
			return err
		}
	}

	if err := runAppModeFallback(opts, url, logf.Printf); err != nil {
		logf.Printf("fallback error: %v", err)
		if !opts.SmokeTest {
			showErrorDialog("Minotaur", fmt.Sprintf("Failed to open Minotaur desktop window:\n\n%v", err))
		}
		return err
	}
	logf.Printf("shutdown clean (fallback)")
	return nil
}
