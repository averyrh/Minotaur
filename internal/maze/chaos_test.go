package maze

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestChaosLayoutsAndZoneInvariants(t *testing.T) {
	cases := []struct {
		name   string
		layout string
		w, h   int
		zones  int
		seed   uint64
	}{
		{"voronoi_auto_default", ChaosLayoutVoronoi, 21, 15, 0, 1001},
		{"voronoi_small_5x5", ChaosLayoutVoronoi, 5, 5, 4, 1002},
		{"voronoi_many_zones", ChaosLayoutVoronoi, 25, 19, 10, 1003},
		{"patchwork_auto_default", ChaosLayoutPatchwork, 21, 15, 0, 2001},
		{"patchwork_small_5x5", ChaosLayoutPatchwork, 5, 5, 4, 2002},
		{"patchwork_many_zones", ChaosLayoutPatchwork, 27, 21, 12, 2003},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			opts := &GenerateOptions{
				Chaos: &ChaosOptions{
					Layout: tc.layout,
					Zones:  tc.zones,
				},
			}
			res, err := GenerateWithOptions(TopologySquare, "chaos", tc.w, tc.h, tc.seed, opts)
			if err != nil {
				t.Fatalf("GenerateWithOptions failed: %v", err)
			}
			if res.ChaosLayout != tc.layout {
				t.Fatalf("expected ChaosLayout=%q, got %q", tc.layout, res.ChaosLayout)
			}
			assertSquarePerfectAndZones(t, res)

			// Determinism check with explicit Chaos options.
			res2, err := GenerateWithOptions(TopologySquare, "chaos", tc.w, tc.h, tc.seed, opts)
			if err != nil {
				t.Fatalf("second GenerateWithOptions failed: %v", err)
			}
			if !bytes.Equal(res.FinalWalls, res2.FinalWalls) {
				t.Fatalf("FinalWalls not deterministic for %s", tc.name)
			}
			s1, _ := json.Marshal(res.Steps)
			s2, _ := json.Marshal(res2.Steps)
			if !bytes.Equal(s1, s2) {
				t.Fatalf("Steps not deterministic for %s", tc.name)
			}
			z1, _ := json.Marshal(res.Zones)
			z2, _ := json.Marshal(res2.Zones)
			if !bytes.Equal(z1, z2) {
				t.Fatalf("Zones not deterministic for %s", tc.name)
			}
		})
	}
}

func TestChaosEverySquareSubAlgorithmIndividually(t *testing.T) {
	// Test all 10 graph algorithms in Voronoi layout.
	for i, algo := range chaosGraphAlgos {
		t.Run("voronoi/"+algo, func(t *testing.T) {
			opts := &GenerateOptions{
				Chaos: &ChaosOptions{
					Layout:     ChaosLayoutVoronoi,
					Zones:      4,
					Algorithms: []string{algo},
				},
			}
			res, err := GenerateWithOptions(TopologySquare, "chaos", 15, 11, uint64(3000+i), opts)
			if err != nil {
				t.Fatalf("voronoi/%s failed: %v", algo, err)
			}
			assertSquarePerfectAndZones(t, res)
			for _, z := range res.Zones {
				if z.AlgorithmID != algo {
					t.Fatalf("expected zone algorithm %q, got %q", algo, z.AlgorithmID)
				}
			}
		})
	}

	// Test all 15 perfect algorithms in Rectangular Patchwork layout.
	allRect := append(append([]string{}, chaosGraphAlgos...), chaosRectAlgos...)
	for i, algo := range allRect {
		t.Run("patchwork/"+algo, func(t *testing.T) {
			opts := &GenerateOptions{
				Chaos: &ChaosOptions{
					Layout:     ChaosLayoutPatchwork,
					Zones:      5,
					Algorithms: []string{algo},
				},
			}
			res, err := GenerateWithOptions(TopologySquare, "chaos", 17, 13, uint64(4000+i), opts)
			if err != nil {
				t.Fatalf("patchwork/%s failed: %v", algo, err)
			}
			assertSquarePerfectAndZones(t, res)
			for _, z := range res.Zones {
				if z.AlgorithmID != algo {
					t.Fatalf("expected zone algorithm %q, got %q", algo, z.AlgorithmID)
				}
			}
		})
	}
}

func TestChaosEveryPolySubAlgorithmAcrossTopologies(t *testing.T) {
	topologies := []struct {
		id   string
		w, h int
	}{
		{TopologyHex, 7, 5},
		{TopologyPentagon, 4, 4},
		{TopologyTriangle, 8, 5},
		{TopologyPolar, 5, 5},
	}

	for ti, topo := range topologies {
		for ai, algo := range chaosGraphAlgos {
			t.Run(topo.id+"/"+algo, func(t *testing.T) {
				opts := &GenerateOptions{
					Chaos: &ChaosOptions{
						Layout:     ChaosLayoutVoronoi,
						Zones:      4,
						Algorithms: []string{algo},
					},
				}
				res, err := GenerateWithOptions(topo.id, "chaos", topo.w, topo.h, uint64(5000+ti*100+ai), opts)
				if err != nil {
					t.Fatalf("%s/%s failed: %v", topo.id, algo, err)
				}
				assertPolyPerfectAndZones(t, res)
				for _, z := range res.Zones {
					if z.AlgorithmID != algo {
						t.Fatalf("expected zone algorithm %q, got %q", algo, z.AlgorithmID)
					}
				}
			})
		}
	}
}

func TestChaosZoneAlgorithmDiversity(t *testing.T) {
	// With 6 zones and 15 available algorithms in Patchwork, every zone must get a unique algorithm.
	opts := &GenerateOptions{
		Chaos: &ChaosOptions{
			Layout: ChaosLayoutPatchwork,
			Zones:  6,
		},
	}
	res, err := GenerateWithOptions(TopologySquare, "chaos", 21, 15, 7777, opts)
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Zones) != 6 {
		t.Fatalf("expected 6 zones, got %d", len(res.Zones))
	}
	seen := make(map[string]bool)
	for _, z := range res.Zones {
		if seen[z.AlgorithmID] {
			t.Fatalf("expected all 6 zones to have distinct algorithms, got duplicate %q", z.AlgorithmID)
		}
		seen[z.AlgorithmID] = true
	}

	// Verify AlgorithmInfo ChaosScope metadata is populated on Registry.List().
	var allCount, patchworkCount int
	for _, info := range ListAlgorithms() {
		switch info.ChaosScope {
		case "all":
			allCount++
		case "patchwork":
			patchworkCount++
		}
	}
	if allCount != len(chaosGraphAlgos) || patchworkCount != len(chaosRectAlgos) {
		t.Fatalf("unexpected ChaosScope counts: all=%d (want %d), patchwork=%d (want %d)", allCount, len(chaosGraphAlgos), patchworkCount, len(chaosRectAlgos))
	}
}

func TestChaosValidationErrors(t *testing.T) {
	invalid := []struct {
		name string
		topo string
		opts *ChaosOptions
	}{
		{"unknown_layout", TopologySquare, &ChaosOptions{Layout: "spiral"}},
		{"patchwork_on_hex", TopologyHex, &ChaosOptions{Layout: ChaosLayoutPatchwork}},
		{"zones_too_small", TopologySquare, &ChaosOptions{Zones: 1}},
		{"zones_too_large", TopologySquare, &ChaosOptions{Zones: 20}},
		{"zones_negative", TopologySquare, &ChaosOptions{Zones: -2}},
		{"imperfect_algo", TopologySquare, &ChaosOptions{Layout: ChaosLayoutPatchwork, Algorithms: []string{"wfc"}}},
		{"weave_algo", TopologySquare, &ChaosOptions{Layout: ChaosLayoutPatchwork, Algorithms: []string{"weave"}}},
		{"chaos_nested", TopologySquare, &ChaosOptions{Layout: ChaosLayoutVoronoi, Algorithms: []string{"chaos"}}},
		{"rect_algo_in_voronoi", TopologySquare, &ChaosOptions{Layout: ChaosLayoutVoronoi, Algorithms: []string{"binary_tree"}}},
		{"rect_algo_on_poly", TopologyHex, &ChaosOptions{Layout: ChaosLayoutVoronoi, Algorithms: []string{"recursive_division"}}},
		{"unknown_sub_algo", TopologySquare, &ChaosOptions{Layout: ChaosLayoutVoronoi, Algorithms: []string{"nonexistent"}}},
	}

	for _, tc := range invalid {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := GenerateWithOptions(tc.topo, "chaos", 10, 10, 42, &GenerateOptions{Chaos: tc.opts}); err == nil {
				t.Fatalf("expected error for invalid chaos config %s", tc.name)
			}
		})
	}
}

func assertSquarePerfectAndZones(t *testing.T, res *GenerationResult) {
	t.Helper()
	g, err := GridFromWalls(res.Width, res.Height, res.FinalWalls)
	if err != nil {
		t.Fatalf("GridFromWalls failed: %v", err)
	}
	assertOuterBordersClosed(t, g)
	assertSymmetricWalls(t, g)

	n := res.Width * res.Height
	if got := g.PassageCount(); got != n-1 {
		t.Fatalf("expected %d passages (perfect spanning tree), got %d", n-1, got)
	}

	dists, _, _ := ComputeDistances(g, Coord{X: 0, Y: 0})
	for i, d := range dists {
		if d < 0 {
			t.Fatalf("cell %v is unreachable", g.CoordAt(i))
		}
	}

	replayed, err := ReplayWalls(res)
	if err != nil {
		t.Fatalf("ReplayWalls error: %v", err)
	}
	if !bytes.Equal(replayed, res.FinalWalls) {
		t.Fatal("ReplayWalls does not match FinalWalls")
	}

	if len(res.Zones) < 2 {
		t.Fatalf("expected at least 2 zones, got %d", len(res.Zones))
	}
	if len(res.CellZones) != n {
		t.Fatalf("expected %d CellZones, got %d", n, len(res.CellZones))
	}

	counts := make([]int, len(res.Zones))
	for i, z := range res.CellZones {
		if z < 0 || z >= len(res.Zones) {
			t.Fatalf("cell %d has out-of-range zone %d", i, z)
		}
		counts[z]++
	}
	for z, info := range res.Zones {
		if info.CellCount != counts[z] || info.CellCount == 0 {
			t.Fatalf("zone %d cell count mismatch: info=%d actual=%d", z, info.CellCount, counts[z])
		}
		// Verify each zone is internally a single connected component via open passages.
		assertSquareZoneConnected(t, g, res.CellZones, z, counts[z])
	}
}

func assertSquareZoneConnected(t *testing.T, g *Grid, cellZones []int, zoneID int, expected int) {
	t.Helper()
	start := -1
	for i, z := range cellZones {
		if z == zoneID {
			start = i
			break
		}
	}
	if start == -1 {
		t.Fatalf("zone %d has no cells", zoneID)
	}
	visited := make([]bool, len(cellZones))
	queue := []int{start}
	visited[start] = true
	for head := 0; head < len(queue); head++ {
		cur := g.CoordAt(queue[head])
		for _, ne := range g.Neighbors(cur) {
			ni := g.Index(ne.Coord)
			if cellZones[ni] == zoneID && !visited[ni] && g.CanMove(cur, ne.Dir) {
				visited[ni] = true
				queue = append(queue, ni)
			}
		}
	}
	if len(queue) != expected {
		t.Fatalf("zone %d is not internally connected via open passages: reached %d/%d cells", zoneID, len(queue), expected)
	}
}

func assertPolyPerfectAndZones(t *testing.T, res *GenerationResult) {
	t.Helper()
	if res.Poly == nil {
		t.Fatal("expected PolyMazeData")
	}
	g := PolyGraphFromData(res.Poly)
	n := len(g.Cells)
	if got := g.OpenEdgeCount(); got != n-1 {
		t.Fatalf("expected %d open edges, got %d", n-1, got)
	}
	for _, e := range g.Edges {
		if e.B == -1 && e.Open {
			t.Fatalf("outer boundary edge %d was opened", e.ID)
		}
	}
	dists, _, _ := ComputePolyDistances(g, 0)
	for i, d := range dists {
		if d < 0 {
			t.Fatalf("poly cell %d unreachable", i)
		}
	}
	replayed, err := ReplayPolyEdges(res)
	if err != nil {
		t.Fatalf("ReplayPolyEdges error: %v", err)
	}
	finalOpen := g.SnapshotOpen()
	for i := range finalOpen {
		if replayed[i] != finalOpen[i] {
			t.Fatalf("edge %d replay mismatch: got %v want %v", i, replayed[i], finalOpen[i])
		}
	}
	if len(res.Zones) < 2 || len(res.CellZones) != n {
		t.Fatalf("unexpected poly zone metadata: zones=%d cellZones=%d cells=%d", len(res.Zones), len(res.CellZones), n)
	}
	counts := make([]int, len(res.Zones))
	for cid, z := range res.CellZones {
		if z < 0 || z >= len(res.Zones) {
			t.Fatalf("poly cell %d out-of-range zone %d", cid, z)
		}
		counts[z]++
	}
	for z, info := range res.Zones {
		if info.CellCount != counts[z] || info.CellCount == 0 {
			t.Fatalf("poly zone %d cell count mismatch: info=%d actual=%d", z, info.CellCount, counts[z])
		}
	}
}
