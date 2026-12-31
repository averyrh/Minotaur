// Code vendored from Personal Code Library (pcl).
// Entry: ds/disjointset@1.0.0 (010a04b6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

// Package disjointset provides a Disjoint-Set (Union-Find) data structure over
// integer elements 0..n-1 with iterative path compression, union by size,
// component count tracking, and explicit bounds error handling.
//
// Using both iterative path compression and union by size, a sequence of m
// operations over n elements runs in O(m * alpha(n)) amortized time without
// risking stack overflow on deep chains.
package disjointset
