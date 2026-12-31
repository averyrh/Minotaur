// Code vendored from Personal Code Library (pcl).
// Entry: windows/chromiumapp@1.0.0 (36720e4f)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package chromiumapp

import (
	"errors"
	"fmt"
	"strings"
)

const (
	// DefaultWidth is the default window width used when LaunchOptions.Width is zero.
	DefaultWidth = 1280
	// DefaultHeight is the default window height used when LaunchOptions.Height is zero.
	DefaultHeight = 800
)

var (
	// ErrWebView2NotFound indicates that EmbeddedBrowserWebView.dll could not be located.
	ErrWebView2NotFound = errors.New("chromiumapp: WebView2 runtime DLL not found")
	// ErrBrowserNotFound indicates that neither Microsoft Edge nor Google Chrome could be located.
	ErrBrowserNotFound = errors.New("chromiumapp: neither Microsoft Edge nor Google Chrome was found")
	// ErrInvalidOptions indicates that the provided LaunchOptions are invalid.
	ErrInvalidOptions = errors.New("chromiumapp: invalid launch options")
	// ErrUnsupported indicates that the operation is not supported on the current operating system.
	ErrUnsupported = errors.New("chromiumapp: unsupported platform")
)

// LaunchOptions configures launching a URL in Chromium --app= mode.
type LaunchOptions struct {
	// URL is the target address passed to --app=. It must be non-empty.
	URL string
	// ProfileDir is an optional user data directory passed via --user-data-dir=.
	ProfileDir string
	// BrowserPath optionally overrides automatic discovery of msedge.exe or chrome.exe.
	BrowserPath string
	// Width is the initial window width in pixels. Zero selects DefaultWidth.
	Width int
	// Height is the initial window height in pixels. Zero selects DefaultHeight.
	Height int
	// ExtraArgs are additional command-line arguments appended after the standard flags.
	ExtraArgs []string
	// Logf optionally receives diagnostic log messages during launch.
	Logf func(string, ...any)
}

// WebView2ArchSubdir maps a Go architecture name to the WebView2 runtime
// architecture subdirectory name ("arm64", "x86", or "x64").
func WebView2ArchSubdir(goarch string) string {
	switch goarch {
	case "arm64":
		return "arm64"
	case "386":
		return "x86"
	default:
		return "x64"
	}
}

// BuildAppArgs validates opts and returns the Chromium command-line arguments
// required to launch opts.URL in standalone --app= mode.
func BuildAppArgs(opts LaunchOptions) ([]string, error) {
	if strings.TrimSpace(opts.URL) == "" {
		return nil, fmt.Errorf("%w: URL must not be empty", ErrInvalidOptions)
	}
	if opts.Width < 0 || opts.Height < 0 {
		return nil, fmt.Errorf("%w: window dimensions must not be negative", ErrInvalidOptions)
	}
	width := opts.Width
	if width == 0 {
		width = DefaultWidth
	}
	height := opts.Height
	if height == 0 {
		height = DefaultHeight
	}

	args := make([]string, 0, 7+len(opts.ExtraArgs))
	args = append(args, "--app="+opts.URL)
	if opts.ProfileDir != "" {
		args = append(args, "--user-data-dir="+opts.ProfileDir)
	}
	args = append(args,
		fmt.Sprintf("--window-size=%d,%d", width, height),
		"--no-first-run",
		"--no-default-browser-check",
		"--disable-background-mode",
		"--disable-extensions",
	)
	args = append(args, opts.ExtraArgs...)
	return args, nil
}
