// Code vendored from Personal Code Library (pcl).
// Entry: httpx/loopback@1.0.0 (65c7723b)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

// Package loopback starts and manages an HTTP server bound exclusively to a
// loopback network interface.
//
// It supports requesting a preferred loopback address so embedded web
// applications and desktop shells can retain a stable origin (for localStorage,
// IndexedDB, and cookies) across restarts, while automatically falling back to
// an ephemeral loopback port when the preferred port is already in use.
package loopback
