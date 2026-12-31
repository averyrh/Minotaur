// Code vendored from Personal Code Library (pcl).
// Entry: cache/fifomap@1.0.0 (6a8417d1)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package fifomap

import (
	"container/list"
	"errors"
	"sync"
)

// ErrInvalidCapacity is returned by New when capacity is not positive.
var ErrInvalidCapacity = errors.New("fifomap: capacity must be positive")

// Options configures optional behavior for a Map.
type Options[K comparable, V any] struct {
	// OnEvict is invoked when the oldest entry is evicted due to capacity.
	// It is called after the map releases its internal mutex, so re-entrant
	// calls into the map will not deadlock.
	OnEvict func(key K, value V)
}

type entry[K comparable, V any] struct {
	key   K
	value V
}

// Map is a concurrency-safe bounded FIFO map with O(1) lookup, deletion,
// and oldest-entry eviction.
type Map[K comparable, V any] struct {
	mu       sync.RWMutex
	capacity int
	onEvict  func(key K, value V)
	order    *list.List
	items    map[K]*list.Element
}

// New creates a bounded Map with the given positive capacity and optional
// configuration. It returns ErrInvalidCapacity if capacity <= 0.
func New[K comparable, V any](capacity int, opts ...Options[K, V]) (*Map[K, V], error) {
	if capacity <= 0 {
		return nil, ErrInvalidCapacity
	}
	var onEvict func(key K, value V)
	if len(opts) > 0 {
		onEvict = opts[0].OnEvict
	}
	return &Map[K, V]{
		capacity: capacity,
		onEvict:  onEvict,
		order:    list.New(),
		items:    make(map[K]*list.Element, capacity),
	}, nil
}

// Set inserts or updates key with value. Updating an existing key replaces its
// value in place without changing its FIFO position. If inserting a new key
// exceeds capacity, the oldest entry is evicted, OnEvict (if configured) is
// invoked after releasing the mutex, and the evicted entry is returned with
// evicted == true.
func (m *Map[K, V]) Set(key K, value V) (evictedKey K, evictedVal V, evicted bool) {
	m.mu.Lock()
	if elem, exists := m.items[key]; exists {
		elem.Value.(*entry[K, V]).value = value
		m.mu.Unlock()
		return evictedKey, evictedVal, false
	}

	var cb func(key K, value V)
	if m.order.Len() >= m.capacity {
		front := m.order.Front()
		old := m.order.Remove(front).(*entry[K, V])
		delete(m.items, old.key)
		evictedKey = old.key
		evictedVal = old.value
		evicted = true
		cb = m.onEvict
	}

	elem := m.order.PushBack(&entry[K, V]{key: key, value: value})
	m.items[key] = elem
	m.mu.Unlock()

	if evicted && cb != nil {
		cb(evictedKey, evictedVal)
	}
	return evictedKey, evictedVal, evicted
}

// Get returns the value associated with key and true if present, or the zero
// value and false otherwise.
func (m *Map[K, V]) Get(key K) (V, bool) {
	m.mu.RLock()
	elem, exists := m.items[key]
	if !exists {
		m.mu.RUnlock()
		var zero V
		return zero, false
	}
	val := elem.Value.(*entry[K, V]).value
	m.mu.RUnlock()
	return val, true
}

// Delete removes key from the map if present and reports whether it was found.
func (m *Map[K, V]) Delete(key K) bool {
	m.mu.Lock()
	elem, exists := m.items[key]
	if !exists {
		m.mu.Unlock()
		return false
	}
	m.order.Remove(elem)
	delete(m.items, key)
	m.mu.Unlock()
	return true
}

// Len returns the current number of entries in the map.
func (m *Map[K, V]) Len() int {
	m.mu.RLock()
	n := len(m.items)
	m.mu.RUnlock()
	return n
}

// Cap returns the maximum number of entries the map can hold.
func (m *Map[K, V]) Cap() int {
	return m.capacity
}

// Keys returns a snapshot of all keys in FIFO order (oldest first).
func (m *Map[K, V]) Keys() []K {
	m.mu.RLock()
	keys := make([]K, 0, m.order.Len())
	for elem := m.order.Front(); elem != nil; elem = elem.Next() {
		keys = append(keys, elem.Value.(*entry[K, V]).key)
	}
	m.mu.RUnlock()
	return keys
}

// Clear removes all entries from the map.
func (m *Map[K, V]) Clear() {
	m.mu.Lock()
	m.order.Init()
	m.items = make(map[K]*list.Element, m.capacity)
	m.mu.Unlock()
}
