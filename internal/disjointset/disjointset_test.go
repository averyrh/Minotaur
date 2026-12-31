// Code vendored from Personal Code Library (pcl).
// Entry: ds/disjointset@1.0.0 (010a04b6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package disjointset

import (
	"errors"
	"fmt"
	"testing"
)

func TestNew(t *testing.T) {
	if _, err := New(-1); !errors.Is(err, ErrInvalidSize) {
		t.Fatalf("New(-1) error = %v, want ErrInvalidSize", err)
	}

	empty, err := New(0)
	if err != nil {
		t.Fatalf("New(0) unexpected error: %v", err)
	}
	if empty.Len() != 0 || empty.Components() != 0 {
		t.Fatalf("New(0) Len=%d Components=%d, want 0, 0", empty.Len(), empty.Components())
	}

	ds, err := New(5)
	if err != nil {
		t.Fatalf("New(5) unexpected error: %v", err)
	}
	if ds.Len() != 5 || ds.Components() != 5 {
		t.Fatalf("New(5) Len=%d Components=%d, want 5, 5", ds.Len(), ds.Components())
	}
	for i := 0; i < 5; i++ {
		root, err := ds.Find(i)
		if err != nil || root != i {
			t.Fatalf("Find(%d) = (%d, %v), want (%d, nil)", i, root, err, i)
		}
		sz, err := ds.ComponentSize(i)
		if err != nil || sz != 1 {
			t.Fatalf("ComponentSize(%d) = (%d, %v), want (1, nil)", i, sz, err)
		}
	}
}

func TestOutOfRange(t *testing.T) {
	empty, _ := New(0)
	if _, err := empty.Find(0); !errors.Is(err, ErrOutOfRange) {
		t.Fatalf("empty Find(0) error = %v, want ErrOutOfRange", err)
	}

	ds, _ := New(3)
	cases := []struct {
		name string
		fn   func() error
	}{
		{"Find(-1)", func() error { _, err := ds.Find(-1); return err }},
		{"Find(3)", func() error { _, err := ds.Find(3); return err }},
		{"Union(-1,0)", func() error { _, err := ds.Union(-1, 0); return err }},
		{"Union(0,3)", func() error { _, err := ds.Union(0, 3); return err }},
		{"Connected(-1,0)", func() error { _, err := ds.Connected(-1, 0); return err }},
		{"Connected(0,3)", func() error { _, err := ds.Connected(0, 3); return err }},
		{"ComponentSize(-1)", func() error { _, err := ds.ComponentSize(-1); return err }},
		{"ComponentSize(3)", func() error { _, err := ds.ComponentSize(3); return err }},
	}

	for _, tc := range cases {
		if err := tc.fn(); !errors.Is(err, ErrOutOfRange) {
			t.Errorf("%s error = %v, want ErrOutOfRange", tc.name, err)
		}
	}
}

func TestUnionAndConnected(t *testing.T) {
	ds, _ := New(6)

	merged, err := ds.Union(0, 1)
	if err != nil || !merged {
		t.Fatalf("Union(0, 1) = (%v, %v), want (true, nil)", merged, err)
	}
	// Union is idempotent for already-connected elements.
	merged, err = ds.Union(0, 1)
	if err != nil || merged {
		t.Fatalf("repeat Union(0, 1) = (%v, %v), want (false, nil)", merged, err)
	}
	// Self-union is also a no-op.
	merged, err = ds.Union(2, 2)
	if err != nil || merged {
		t.Fatalf("Union(2, 2) = (%v, %v), want (false, nil)", merged, err)
	}

	// Merge smaller component (size 1) with larger (size 2).
	if _, err := ds.Union(2, 0); err != nil {
		t.Fatalf("Union(2, 0) unexpected error: %v", err)
	}
	if _, err := ds.Union(3, 4); err != nil {
		t.Fatalf("Union(3, 4) unexpected error: %v", err)
	}
	if ds.Components() != 3 {
		t.Fatalf("Components() = %d, want 3", ds.Components())
	}

	ok, err := ds.Connected(1, 2)
	if err != nil || !ok {
		t.Fatalf("Connected(1, 2) = (%v, %v), want (true, nil)", ok, err)
	}
	ok, err = ds.Connected(1, 3)
	if err != nil || ok {
		t.Fatalf("Connected(1, 3) = (%v, %v), want (false, nil)", ok, err)
	}

	sz, err := ds.ComponentSize(2)
	if err != nil || sz != 3 {
		t.Fatalf("ComponentSize(2) = (%d, %v), want (3, nil)", sz, err)
	}
}

func TestDeepChainCompression(t *testing.T) {
	const n = 50000
	ds, err := New(n)
	if err != nil {
		t.Fatalf("New(%d) unexpected error: %v", n, err)
	}
	// Build an explicit worst-case linear chain: 0 -> 1 -> 2 -> ... -> n-1.
	for i := 0; i < n-1; i++ {
		ds.parent[i] = i + 1
	}
	ds.size[n-1] = n
	ds.components = 1

	root, err := ds.Find(0)
	if err != nil {
		t.Fatalf("Find(0) unexpected error: %v", err)
	}
	if root != n-1 {
		t.Fatalf("Find(0) = %d, want %d", root, n-1)
	}
	for i := 0; i < n; i++ {
		if ds.parent[i] != n-1 {
			t.Fatalf("parent[%d] = %d after compression, want %d", i, ds.parent[i], n-1)
		}
	}
}

func TestReset(t *testing.T) {
	ds, _ := New(4)
	if _, err := ds.Union(0, 1); err != nil {
		t.Fatalf("Union(0, 1) unexpected error: %v", err)
	}
	if _, err := ds.Union(2, 3); err != nil {
		t.Fatalf("Union(2, 3) unexpected error: %v", err)
	}
	if ds.Components() != 2 {
		t.Fatalf("Components() = %d, want 2", ds.Components())
	}

	ds.Reset()
	if ds.Components() != 4 {
		t.Fatalf("after Reset Components() = %d, want 4", ds.Components())
	}
	ok, err := ds.Connected(0, 1)
	if err != nil || ok {
		t.Fatalf("after Reset Connected(0, 1) = (%v, %v), want (false, nil)", ok, err)
	}
	for i := 0; i < 4; i++ {
		sz, err := ds.ComponentSize(i)
		if err != nil || sz != 1 {
			t.Fatalf("after Reset ComponentSize(%d) = (%d, %v), want (1, nil)", i, sz, err)
		}
	}
}

func ExampleDisjointSet() {
	ds, _ := New(5)
	_, _ = ds.Union(0, 1)
	_, _ = ds.Union(1, 2)
	connected, _ := ds.Connected(0, 2)
	size, _ := ds.ComponentSize(0)
	fmt.Println(connected, size, ds.Components())
	// Output:
	// true 3 3
}
