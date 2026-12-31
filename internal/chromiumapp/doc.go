// Code vendored from Personal Code Library (pcl).
// Entry: windows/chromiumapp@1.0.0 (36720e4f)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

// Package chromiumapp discovers the Microsoft Edge WebView2 Runtime DLL and
// Chromium-based browsers on Windows, and launches web applications in
// Chromium's standalone --app= mode.
//
// On non-Windows platforms, the discovery and launch functions return
// [ErrUnsupported], while option validation, argument construction, and
// architecture mapping remain available for cross-platform callers and tests.
package chromiumapp
