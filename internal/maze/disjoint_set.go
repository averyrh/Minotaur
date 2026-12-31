package maze

import "minotaur/internal/disjointset"

// DisjointSet (Union-Find) tracks a partition of elements {0, ..., n-1} into
// non-overlapping connected components (trees), adapting disjointset.DisjointSet.
//
// Used by Randomized Kruskal's and Eller's algorithms to guarantee that carving
// a passage never connects two cells that are already reachable (preventing cycles).
type DisjointSet struct {
	inner *disjointset.DisjointSet
}

// NewDisjointSet creates a structure with n singleton sets {0}, {1}, ..., {n-1}.
// Negative sizes are clamped to 0.
func NewDisjointSet(n int) *DisjointSet {
	if n < 0 {
		n = 0
	}
	inner, _ := disjointset.New(n)
	return &DisjointSet{inner: inner}
}

// Find returns the canonical root representative of x's set while compressing
// the path along the way so future lookups are nearly constant time.
func (ds *DisjointSet) Find(x int) int {
	root, err := ds.inner.Find(x)
	if err != nil {
		return -1
	}
	return root
}

// Connected reports whether x and y currently belong to the same set.
func (ds *DisjointSet) Connected(x, y int) bool {
	ok, err := ds.inner.Connected(x, y)
	return ok && err == nil
}

// Union merges the sets containing x and y.
// It returns true if the two sets were previously distinct (a real merge occurred),
// or false if x and y were already connected.
func (ds *DisjointSet) Union(x, y int) bool {
	ok, err := ds.inner.Union(x, y)
	return ok && err == nil
}
