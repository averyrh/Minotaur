// Code vendored from Personal Code Library (pcl).
// Entry: httpx/gzipmw@1.0.0 (c79b8b4f)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

// Package gzipmw provides a zero-dependency net/http middleware that compresses
// eligible responses with gzip using a per-middleware sync.Pool of writers.
//
// It implements RFC-aware Accept-Encoding quality-value parsing, skips HEAD
// requests as well as 204, 304, and pre-encoded responses, strips
// Content-Length, sets Vary: Accept-Encoding, forwards http.Flusher, and
// exposes Unwrap for http.ResponseController.
package gzipmw
