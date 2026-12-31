//go:build windows

package desktop

import (
	"context"
	"fmt"
	"os"
	"path/filepath"

	"minotaur/internal/chromiumapp"
	"minotaur/internal/singleinstance"
	"minotaur/internal/webview2"
)

const (
	windowClassName = "MinotaurDesktopWindowClass"
	mutexName       = `Local\MinotaurDesktopApp_SingleInstance`

	desktopBootScript = `window.__MINOTAUR_DESKTOP__ = { frameless: true, fullscreen: false, maximized: false };
if (document.documentElement) { document.documentElement.classList.add('is-desktop'); }
else { document.addEventListener('DOMContentLoaded', function(){ document.documentElement.classList.add('is-desktop'); }, { once: true }); }`
)

func buildWebView2Options(opts Options, targetURL, dllPath string, logf func(string, ...any)) webview2.Options {
	return webview2.Options{
		Title:           opts.Title,
		ClassName:       windowClassName,
		URL:             targetURL,
		DLLPath:         dllPath,
		UserDataDir:     filepath.Join(opts.DataDir, "WebView2"),
		Width:           opts.Width,
		Height:          opts.Height,
		MinWidth:        opts.MinWidth,
		MinHeight:       opts.MinHeight,
		BackgroundColor: webview2.Color{R: 0x11, G: 0x11, B: 0x13},
		CaptionColor:    webview2.Color{R: 0x18, G: 0x18, B: 0x1B},
		IconResourceID:  1,
		BootScript:      desktopBootScript,
		Debug:           opts.Debug,
		SmokeTest:       opts.SmokeTest,
		Logf:            logf,
	}
}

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
		guard, alreadyRunning, err := singleinstance.Acquire(mutexName)
		if err != nil {
			logf.Printf("warning: single-instance mutex failed: %v", err)
		} else if alreadyRunning {
			singleinstance.FocusWindow(windowClassName, "")
			return nil
		} else {
			defer guard.Close()
		}
	}

	srv, err := startServer(opts.PreferredAddr, opts.Handler)
	if err != nil {
		if !opts.SmokeTest {
			webview2.ShowErrorDialog("Minotaur", fmt.Sprintf("Failed to start local server:\n\n%v", err))
		}
		return err
	}
	defer shutdownServer(srv)
	logf.Printf("server started url=%s", srv.URL())

	if !opts.ForceAppMode {
		dllPath, err := chromiumapp.FindWebView2DLL()
		if err == nil {
			err = webview2.Run(buildWebView2Options(opts, srv.URL(), dllPath, logf.Printf))
			if err == nil {
				logf.Printf("shutdown clean")
				return nil
			}
		}
		logf.Printf("webview2 error: %v", err)
		if opts.SmokeTest {
			return err
		}
	}

	err = chromiumapp.Launch(context.Background(), chromiumapp.LaunchOptions{
		URL:        srv.URL(),
		ProfileDir: filepath.Join(opts.DataDir, "BrowserProfile"),
		Width:      opts.Width,
		Height:     opts.Height,
		Logf:       logf.Printf,
	})
	if err != nil {
		logf.Printf("fallback error: %v", err)
		if !opts.SmokeTest {
			webview2.ShowErrorDialog("Minotaur", fmt.Sprintf("Failed to open Minotaur desktop window:\n\n%v", err))
		}
		return err
	}
	logf.Printf("shutdown clean (fallback)")
	return nil
}
