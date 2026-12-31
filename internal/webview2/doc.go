// Code vendored from Personal Code Library (pcl).
// Entry: windows/webview2@1.0.0 (869db3f6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

// Package webview2 hosts a web application inside a frameless native desktop
// window backed by Microsoft Edge WebView2 on Windows using only the Go
// standard library and CGO_ENABLED=0.
//
// On non-Windows platforms, the package compiles cleanly with pure
// cross-platform helper functions and Run returning ErrUnsupported.
package webview2
