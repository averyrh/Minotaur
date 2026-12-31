// Code vendored from Personal Code Library (pcl).
// Entry: cache/fifomap@1.0.0 (6a8417d1)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

// Package fifomap provides a generic, concurrency-safe bounded FIFO map
// backed by a hash map and doubly linked list for O(1) lookup, insertion,
// update-in-place without changing FIFO order, and oldest-entry eviction.
//
// When an eviction callback is configured via Options, it is invoked after
// releasing the internal mutex so callbacks may safely inspect or mutate
// the map without deadlocking.
package fifomap
