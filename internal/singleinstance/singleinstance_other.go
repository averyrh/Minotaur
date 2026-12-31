//go:build !windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/singleinstance@1.0.0 (ea358355)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package singleinstance

import "errors"

// ErrEmptyName is returned by [Acquire] when mutexName is empty.
var ErrEmptyName = errors.New("singleinstance: mutex name must not be empty")

// ErrUnsupported is returned by [Acquire] on non-Windows platforms.
var ErrUnsupported = errors.New("singleinstance: supported only on Windows")

// Guard holds an acquired single-instance mutex handle on Windows.
// On non-Windows platforms it is a no-op stub.
type Guard struct{}

// Close releases the underlying mutex handle. On non-Windows platforms it is a
// no-op and always returns nil.
func (g *Guard) Close() error {
	return nil
}

// Acquire returns (nil, false, [ErrUnsupported]) on non-Windows platforms.
func Acquire(mutexName string) (*Guard, bool, error) {
	return nil, false, ErrUnsupported
}

// FocusWindow returns false on non-Windows platforms.
func FocusWindow(className, windowTitle string) bool {
	return false
}
