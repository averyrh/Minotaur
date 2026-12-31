// Code vendored from Personal Code Library (pcl).
// Entry: windows/singleinstance@1.0.0 (ea358355)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

// Package singleinstance provides single-instance process coordination via a
// Win32 named mutex and optional focusing of an existing application window.
//
// On non-Windows platforms, the package compiles cleanly as stubs where
// [Acquire] returns [ErrUnsupported] and [FocusWindow] returns false.
package singleinstance
