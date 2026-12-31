//go:build !windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/webview2@1.0.0 (869db3f6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package webview2

// Run returns ErrUnsupported on non-Windows platforms.
func Run(_ Options) error {
	return ErrUnsupported
}

// ShowErrorDialog is a no-op on non-Windows platforms.
func ShowErrorDialog(_, _ string) {}
