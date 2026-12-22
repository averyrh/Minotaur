package maze

// DisjointSet (Union-Find) tracks a partition of elements {0, ..., n-1} into
// non-overlapping connected components (trees).
//
// Both classic optimizations are implemented:
//   - Path compression in Find: flattens visited nodes directly toward the root.
//   - Union by rank in Union: attaches the shorter tree under the taller root.
//
// Together, m operations over n elements run in O(m · α(n)) amortized time,
// where α is the inverse Ackermann function (α(n) ≤ 4 for any practical grid size).
//
// Used by Randomized Kruskal's and Eller's algorithms to guarantee that carving
// a passage never connects two cells that are already reachable (preventing cycles).
type DisjointSet struct {
	parent []int
	rank   []int
}

// NewDisjointSet creates a structure with n singleton sets {0}, {1}, ..., {n-1}.
func NewDisjointSet(n int) *DisjointSet {
	parent := make([]int, n)
	rank := make([]int, n)
	for i := range parent {
		parent[i] = i
	}
	return &DisjointSet{
		parent: parent,
		rank:   rank,
	}
}

// Find returns the canonical root representative of x's set while compressing
// the path along the way so future lookups are nearly constant time.
func (ds *DisjointSet) Find(x int) int {
	if ds.parent[x] != x {
		ds.parent[x] = ds.Find(ds.parent[x])
	}
	return ds.parent[x]
}

// Connected reports whether x and y currently belong to the same set.
func (ds *DisjointSet) Connected(x, y int) bool {
	return ds.Find(x) == ds.Find(y)
}

// Union merges the sets containing x and y.
// It returns true if the two sets were previously distinct (a real merge occurred),
// or false if x and y were already connected.
func (ds *DisjointSet) Union(x, y int) bool {
	rootX := ds.Find(x)
	rootY := ds.Find(y)
	if rootX == rootY {
		return false
	}

	// Attach the lower-rank tree beneath the higher-rank root to keep height logarithmic.
	switch {
	case ds.rank[rootX] < ds.rank[rootY]:
		ds.parent[rootX] = rootY
	case ds.rank[rootX] > ds.rank[rootY]:
		ds.parent[rootY] = rootX
	default:
		ds.parent[rootY] = rootX
		ds.rank[rootX]++
	}
	return true
}
