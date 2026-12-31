//go:build !windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/chromiumapp@1.0.0 (36720e4f)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package chromiumapp

import "context"

// FindWebView2DLL locates EmbeddedBrowserWebView.dll on Windows.
// On non-Windows platforms it returns ErrUnsupported.
func FindWebView2DLL() (string, error) {
	return "", ErrUnsupported
}

// FindChromiumBrowser locates msedge.exe or chrome.exe on Windows.
// On non-Windows platforms it returns ErrUnsupported.
func FindChromiumBrowser() (string, error) {
	return "", ErrUnsupported
}

// Launch starts a Chromium-based browser in standalone --app= mode on Windows.
// On non-Windows platforms it returns ErrUnsupported.
func Launch(_ context.Context, _ LaunchOptions) error {
	return ErrUnsupported
}
