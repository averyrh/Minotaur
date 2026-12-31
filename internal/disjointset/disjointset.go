// Code vendored from Personal Code Library (pcl).
// Entry: ds/disjointset@1.0.0 (010a04b6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package disjointset

import "errors"

var (
	// ErrInvalidSize is returned by New when given a negative element count.
	ErrInvalidSize = errors.New("disjointset: size must be non-negative")

	// ErrOutOfRange is returned when an element index is outside [0, Len()-1].
	ErrOutOfRange = errors.New("disjointset: index out of range")
)

// DisjointSet tracks a partition of elements {0, ..., n-1} into disjoint
// connected components using iterative path compression and union by size.
// It is not safe for concurrent use without external synchronization.
type DisjointSet struct {
	parent     []int
	size       []int
	components int
}

// New creates a DisjointSet containing n singleton components {0}, ..., {n-1}.
// It returns ErrInvalidSize if n is negative.
func New(n int) (*DisjointSet, error) {
	if n < 0 {
		return nil, ErrInvalidSize
	}
	ds := &DisjointSet{
		parent:     make([]int, n),
		size:       make([]int, n),
		components: n,
	}
	ds.Reset()
	return ds, nil
}

// Find returns the canonical root representative of x's component, compressing
// the path along the way iteratively. It returns ErrOutOfRange if x is outside
// [0, Len()-1].
func (ds *DisjointSet) Find(x int) (int, error) {
	if err := ds.checkBounds(x); err != nil {
		return 0, err
	}
	return ds.findUnchecked(x), nil
}

// Union merges the components containing x and y. It returns true if two
// distinct components were merged, or false if x and y were already connected.
// It returns ErrOutOfRange if either index is outside [0, Len()-1].
func (ds *DisjointSet) Union(x, y int) (bool, error) {
	if err := ds.checkBounds(x); err != nil {
		return false, err
	}
	if err := ds.checkBounds(y); err != nil {
		return false, err
	}
	rootX := ds.findUnchecked(x)
	rootY := ds.findUnchecked(y)
	if rootX == rootY {
		return false, nil
	}
	if ds.size[rootX] < ds.size[rootY] {
		rootX, rootY = rootY, rootX
	}
	ds.parent[rootY] = rootX
	ds.size[rootX] += ds.size[rootY]
	ds.components--
	return true, nil
}

// Connected reports whether x and y belong to the same component.
// It returns ErrOutOfRange if either index is outside [0, Len()-1].
func (ds *DisjointSet) Connected(x, y int) (bool, error) {
	if err := ds.checkBounds(x); err != nil {
		return false, err
	}
	if err := ds.checkBounds(y); err != nil {
		return false, err
	}
	return ds.findUnchecked(x) == ds.findUnchecked(y), nil
}

// ComponentSize returns the number of elements in x's component.
// It returns ErrOutOfRange if x is outside [0, Len()-1].
func (ds *DisjointSet) ComponentSize(x int) (int, error) {
	if err := ds.checkBounds(x); err != nil {
		return 0, err
	}
	return ds.size[ds.findUnchecked(x)], nil
}

// Len returns the total number of elements managed by the DisjointSet.
func (ds *DisjointSet) Len() int {
	return len(ds.parent)
}

// Components returns the current number of disjoint components.
func (ds *DisjointSet) Components() int {
	return ds.components
}

// Reset restores every element to its own singleton component of size 1.
func (ds *DisjointSet) Reset() {
	for i := range ds.parent {
		ds.parent[i] = i
		ds.size[i] = 1
	}
	ds.components = len(ds.parent)
}

func (ds *DisjointSet) checkBounds(x int) error {
	if x < 0 || x >= len(ds.parent) {
		return ErrOutOfRange
	}
	return nil
}

func (ds *DisjointSet) findUnchecked(x int) int {
	root := x
	for ds.parent[root] != root {
		root = ds.parent[root]
	}
	for ds.parent[x] != root {
		next := ds.parent[x]
		ds.parent[x] = root
		x = next
	}
	return root
}
