package maze

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func TestHexTopology(t *testing.T) {
	g := NewHexGraph(6, 5)
	if len(g.Cells) != 30 {
		t.Fatalf("expected 30 hex cells, got %d", len(g.Cells))
	}
	maxDeg := 0
	for _, c := range g.Cells {
		if len(c.Vertices) != 6 {
			t.Fatalf("hex cell %d has %d vertices", c.ID, len(c.Vertices))
		}
		if deg := len(g.Adj[c.ID]); deg > maxDeg {
			maxDeg = deg
		}
	}
	if maxDeg != 6 {
		t.Fatalf("expected interior hex degree 6, got max degree %d", maxDeg)
	}
}

func TestCairoPentagonTopology(t *testing.T) {
	g := NewCairoPentagonGraph(5, 4)
	if len(g.Cells) == 0 {
		t.Fatal("expected non-empty Cairo pentagon graph")
	}

	maxDeg := 0
	for _, c := range g.Cells {
		if len(c.Vertices) != 5 {
			t.Fatalf("pentagon cell %d has %d vertices", c.ID, len(c.Vertices))
		}
		// All 5 sides of each equilateral Cairo pentagon must be equal within 1e-5.
		firstLen := segmentLen(c.Vertices[0], c.Vertices[1])
		for i := 1; i < 5; i++ {
			l := segmentLen(c.Vertices[i], c.Vertices[(i+1)%5])
			if math.Abs(l-firstLen) > 1e-5 {
				t.Fatalf("pentagon cell %d edge %d length %.6f != %.6f", c.ID, i, l, firstLen)
			}
		}
		if deg := len(g.Adj[c.ID]); deg > maxDeg {
			maxDeg = deg
		}
	}
	if maxDeg != 5 {
		t.Fatalf("expected interior Cairo pentagon degree 5, got max degree %d", maxDeg)
	}

	// Open all internal edges and confirm full connectivity.
	for i := range g.Edges {
		if g.Edges[i].B != -1 {
			g.Edges[i].Open = true
		}
	}
	dists, _, _ := ComputePolyDistances(g, 0)
	for i, d := range dists {
		if d < 0 {
			t.Fatalf("pentagon cell %d disconnected in full graph", i)
		}
	}
}

func TestTriangleTopology(t *testing.T) {
	g := NewTriangleGraph(8, 5)
	if len(g.Cells) != 40 {
		t.Fatalf("expected 40 triangle cells, got %d", len(g.Cells))
	}
	maxDeg := 0
	for _, c := range g.Cells {
		if len(c.Vertices) != 3 {
			t.Fatalf("triangle cell %d has %d vertices", c.ID, len(c.Vertices))
		}
		if deg := len(g.Adj[c.ID]); deg > maxDeg {
			maxDeg = deg
		}
	}
	if maxDeg != 3 {
		t.Fatalf("expected interior triangle degree 3, got max degree %d", maxDeg)
	}
}

func TestPolarTopology(t *testing.T) {
	g := NewPolarGraph(6)
	if len(g.Cells) < 20 {
		t.Fatalf("expected at least 20 polar cells, got %d", len(g.Cells))
	}
	for i := range g.Edges {
		if g.Edges[i].B != -1 {
			g.Edges[i].Open = true
		}
	}
	dists, _, _ := ComputePolyDistances(g, 0)
	for i, d := range dists {
		if d < 0 {
			t.Fatalf("polar cell %d disconnected from hub", i)
		}
	}
}

func TestAllPolyTopologiesAndAlgorithms(t *testing.T) {
	topologies := []struct {
		id   string
		w, h int
	}{
		{TopologyHex, 7, 5},
		{TopologyPentagon, 4, 4},
		{TopologyTriangle, 8, 5},
		{TopologyPolar, 5, 5},
	}

	algos := []string{
		"dfs",
		"kruskal",
		"prim",
		"wilson",
		"aldous_broder",
		"hunt_and_kill",
		"growing_tree",
		"origin_shift",
		"noise_mst",
		"voronoi_crystal",
		"houston",
		"chaos",
	}

	const seed uint64 = 314159

	for _, topo := range topologies {
		for _, algo := range algos {
			t.Run(topo.id+"/"+algo, func(t *testing.T) {
				res, err := GenerateWithTopology(topo.id, algo, topo.w, topo.h, seed)
				if err != nil {
					t.Fatalf("GenerateWithTopology(%s, %s) failed: %v", topo.id, algo, err)
				}
				if res.Poly == nil {
					t.Fatalf("expected PolyMazeData for topology %s", topo.id)
				}

				g := PolyGraphFromData(res.Poly)
				wantOpen := len(g.Cells) - 1
				if got := g.OpenEdgeCount(); got != wantOpen {
					t.Fatalf("expected %d open edges (spanning tree), got %d", wantOpen, got)
				}

				// Outer boundary edges must remain sealed.
				for _, e := range g.Edges {
					if e.B == -1 && e.Open {
						t.Fatalf("outer boundary edge %d was opened", e.ID)
					}
				}

				// Full connectivity from cell 0.
				dists, _, _ := ComputePolyDistances(g, 0)
				for i, d := range dists {
					if d < 0 {
						t.Fatalf("cell %d unreachable", i)
					}
				}

				// Trace replay fidelity.
				replayed, err := ReplayPolyEdges(res)
				if err != nil {
					t.Fatalf("ReplayPolyEdges error: %v", err)
				}
				finalOpen := g.SnapshotOpen()
				if len(replayed) != len(finalOpen) {
					t.Fatalf("replayed length %d != final length %d", len(replayed), len(finalOpen))
				}
				for i := range finalOpen {
					if replayed[i] != finalOpen[i] {
						t.Fatalf("edge %d replay mismatch: got %v want %v", i, replayed[i], finalOpen[i])
					}
				}

				// Determinism check.
				res2, err := GenerateWithTopology(topo.id, algo, topo.w, topo.h, seed)
				if err != nil {
					t.Fatal(err)
				}
				s1, _ := json.Marshal(res.Steps)
				s2, _ := json.Marshal(res2.Steps)
				if !bytes.Equal(s1, s2) {
					t.Fatalf("steps not deterministic for %s/%s seed %d", topo.id, algo, seed)
				}
			})
		}
	}
}

func TestGridOnlyAlgorithmsRejectedOnPoly(t *testing.T) {
	gridOnly := []string{
		"recursive_division",
		"eller",
		"sidewinder",
		"binary_tree",
		"backbite",
		"wfc",
		"cellular_automata",
		"weave",
	}
	for _, algo := range gridOnly {
		if _, err := GenerateWithTopology(TopologyHex, algo, 6, 5, 1); err == nil {
			t.Fatalf("expected error for grid-only algorithm %q on hex topology", algo)
		}
	}
}

func segmentLen(a, b Point) float64 {
	return math.Hypot(b.X-a.X, b.Y-a.Y)
}
