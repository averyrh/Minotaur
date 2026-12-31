package maze

import (
	"container/heap"
	"testing"
)

// dijkstraWeaveDistances computes exact shortest distances on a weave maze with
// edge weights 1 (normal) and 2 (straight-through bridge crossing).
func dijkstraWeaveDistances(g *Grid, weave []uint8, start Coord) []int {
	total := g.Width * g.Height
	dist := make([]int, total)
	for i := range dist {
		dist[i] = -1
	}
	startIdx := g.Index(start)
	dist[startIdx] = 0
	pq := &intDistHeap{{idx: startIdx, d: 0}}
	heap.Init(pq)
	for pq.Len() > 0 {
		item := heap.Pop(pq).(intDist)
		if item.d > dist[item.idx] {
			continue
		}
		cur := g.CoordAt(item.idx)
		for _, d := range AllDirections {
			if !g.CanMove(cur, d) {
				continue
			}
			n1, _ := g.Neighbor(cur, d)
			n1Idx := g.Index(n1)
			if weave[n1Idx] != WeaveNone {
				if !g.CanMove(n1, d) {
					continue
				}
				n2, _ := g.Neighbor(n1, d)
				n2Idx := g.Index(n2)
				nd := item.d + 2
				if dist[n2Idx] == -1 || nd < dist[n2Idx] {
					dist[n2Idx] = nd
					heap.Push(pq, intDist{idx: n2Idx, d: nd})
				}
				continue
			}
			nd := item.d + 1
			if dist[n1Idx] == -1 || nd < dist[n1Idx] {
				dist[n1Idx] = nd
				heap.Push(pq, intDist{idx: n1Idx, d: nd})
			}
		}
	}
	return dist
}

type intDist struct {
	idx int
	d   int
}
type intDistHeap []intDist

func (h intDistHeap) Len() int           { return len(h) }
func (h intDistHeap) Less(i, j int) bool { return h[i].d < h[j].d }
func (h intDistHeap) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }
func (h *intDistHeap) Push(x any)        { *h = append(*h, x.(intDist)) }
func (h *intDistHeap) Pop() any {
	old := *h
	n := len(old)
	x := old[n-1]
	*h = old[:n-1]
	return x
}

func TestAuditWeaveShortestDistancesAndStartBridge(t *testing.T) {
	reg := NewRegistry()
	bridgeAtStartCount := 0
	distMismatchCount := 0
	pathCostMismatchCount := 0
	unreachableCount := 0

	for seed := uint64(1); seed <= 200; seed++ {
		res, err := reg.GenerateWithTopology(TopologySquare, "weave", 21, 15, seed)
		if err != nil {
			t.Fatalf("seed %d: %v", seed, err)
		}
		g, err := GridFromWalls(res.Width, res.Height, res.FinalWalls)
		if err != nil {
			t.Fatalf("seed %d: %v", seed, err)
		}
		startIdx := g.Index(res.Start)
		if res.FinalWeave[startIdx] != WeaveNone {
			bridgeAtStartCount++
		}
		goalIdx := g.Index(res.Goal)
		if res.FinalWeave[goalIdx] != WeaveNone {
			t.Errorf("seed %d: goal %v is a bridge cell", seed, res.Goal)
		}
		// Check every bridge cell has all 4 walls open (straight-through NS & EW).
		for i, mode := range res.FinalWeave {
			if mode == WeaveNone {
				continue
			}
			c := g.CoordAt(i)
			for _, d := range AllDirections {
				if !g.CanMove(c, d) {
					t.Errorf("seed %d: bridge cell %v (mode %d) missing open dir %s", seed, c, mode, d)
				}
			}
		}
		exact := dijkstraWeaveDistances(g, res.FinalWeave, res.Start)
		for i := range exact {
			if exact[i] == -1 && res.FinalWeave[i] == WeaveNone {
				unreachableCount++
				break
			}
			if res.FinalWeave[i] == WeaveNone && exact[i] != res.Distances[i] {
				distMismatchCount++
				if distMismatchCount <= 3 {
					t.Logf("seed %d: cell %v BFS dist=%d exact Dijkstra dist=%d (start bridge=%v)",
						seed, g.CoordAt(i), res.Distances[i], exact[i], res.FinalWeave[startIdx] != WeaveNone)
				}
				break
			}
		}
		if len(res.OptimalPath) == 0 {
			t.Errorf("seed %d: empty optimal path", seed)
		} else if len(res.OptimalPath)-1 != exact[goalIdx] {
			pathCostMismatchCount++
			if pathCostMismatchCount <= 3 {
				t.Logf("seed %d: optimal path len-1=%d exact dist=%d", seed, len(res.OptimalPath)-1, exact[goalIdx])
			}
		}
	}

	if bridgeAtStartCount > 0 {
		t.Logf("AUDIT FINDING: weave placed a bridge at Start (0,0) in %d/200 seeds", bridgeAtStartCount)
	}
	if distMismatchCount > 0 {
		t.Errorf("AUDIT BUG: ComputeWeaveDistances diverged from exact Dijkstra in %d/200 seeds", distMismatchCount)
	}
	if pathCostMismatchCount > 0 {
		t.Errorf("AUDIT BUG: SolveWeaveBFS path cost diverged from exact Dijkstra in %d/200 seeds", pathCostMismatchCount)
	}
	if unreachableCount > 0 {
		t.Errorf("AUDIT BUG: weave maze had unreachable non-bridge cells in %d/200 seeds", unreachableCount)
	}
}

func TestAuditAllSquareAlgosMinDefaultMax(t *testing.T) {
	reg := NewRegistry()
	squareTopo, ok := GetTopology(TopologySquare)
	if !ok {
		t.Fatal("missing square topology")
	}
	sizes := []struct{ w, h int }{
		{MinSize, MinSize},
		{21, 15},
		{MaxWidth, MaxHeight},
	}
	for _, info := range reg.List() {
		if !info.SupportsTopology(squareTopo) {
			continue
		}
		for _, sz := range sizes {
			res, err := reg.GenerateWithTopology(TopologySquare, info.ID, sz.w, sz.h, 12345)
			if err != nil {
				t.Errorf("%s %dx%d: generate error: %v", info.ID, sz.w, sz.h, err)
				continue
			}
			if len(res.OptimalPath) == 0 {
				t.Errorf("%s %dx%d: empty OptimalPath", info.ID, sz.w, sz.h)
			}
			if res.MaxDistance < 0 {
				t.Errorf("%s %dx%d: invalid MaxDistance %d", info.ID, sz.w, sz.h, res.MaxDistance)
			}
			if info.ID == "weave" {
				// Weave cells are crossed straight-through; check non-bridge cells are reachable.
				for i, d := range res.Distances {
					if res.FinalWeave[i] == WeaveNone && d < 0 {
						t.Errorf("%s %dx%d: unreachable non-bridge cell %d", info.ID, sz.w, sz.h, i)
						break
					}
				}
			} else {
				for i, d := range res.Distances {
					if d < 0 {
						t.Errorf("%s %dx%d: unreachable cell %d", info.ID, sz.w, sz.h, i)
						break
					}
				}
			}
			// Check dead-end count matches grid.
			g, err := GridFromWalls(res.Width, res.Height, res.FinalWalls)
			if err != nil {
				t.Errorf("%s %dx%d: GridFromWalls: %v", info.ID, sz.w, sz.h, err)
				continue
			}
			if got := g.DeadEndCount(); got != res.DeadEnds {
				t.Errorf("%s %dx%d: DeadEnds=%d != grid.DeadEndCount()=%d", info.ID, sz.w, sz.h, res.DeadEnds, got)
			}
			// Check backbite invariant: exactly 2 dead ends.
			if info.ID == "backbite" && res.DeadEnds != 2 {
				t.Errorf("backbite %dx%d: expected 2 dead ends, got %d", sz.w, sz.h, res.DeadEnds)
			}
			// Verify replay fidelity.
			replayed, err := ReplayWalls(res)
			if err != nil {
				t.Errorf("%s %dx%d: ReplayWalls error: %v", info.ID, sz.w, sz.h, err)
				continue
			}
			for i := range replayed {
				if replayed[i] != res.FinalWalls[i] {
					t.Errorf("%s %dx%d: replay mismatch at cell %d (got %d want %d)", info.ID, sz.w, sz.h, i, replayed[i], res.FinalWalls[i])
					break
				}
			}
		}
	}
}

func TestAuditAllTopologiesMinDefaultMax(t *testing.T) {
	reg := NewRegistry()
	for _, ti := range ListTopologies() {
		if ti.ID == TopologySquare {
			continue
		}
		sizes := []struct {
			name    string
			w, h, d int
			t       int
		}{
			{"min", ti.MinWidth, ti.MinHeight, ti.MinDepth, ti.MinSizeT},
			{"default", ti.DefaultWidth, ti.DefaultHeight, ti.DefaultDepth, ti.DefaultSizeT},
			{"max", ti.MaxWidth, ti.MaxHeight, ti.MaxDepth, ti.MaxSizeT},
		}
		for _, sz := range sizes {
			opts := &GenerateOptions{Depth: sz.d, SizeT: sz.t}
			for _, algo := range []string{"dfs", "chaos"} {
				res, err := reg.GenerateWithOptions(ti.ID, algo, sz.w, sz.h, 777, opts)
				if err != nil {
					t.Errorf("%s/%s/%s: %v", ti.ID, sz.name, algo, err)
					continue
				}
				if res.MaxDistance < 0 {
					t.Errorf("%s/%s/%s: invalid MaxDistance %d", ti.ID, sz.name, algo, res.MaxDistance)
				}
				var dists []int
				var optCells []int
				switch {
				case res.Poly != nil:
					dists = res.Poly.CellDistances
					optCells = res.Poly.OptimalCells
				case res.Cube3D != nil:
					dists = res.Cube3D.CellDistances
					optCells = res.Cube3D.OptimalCells
				case res.Hyper4D != nil:
					dists = res.Hyper4D.CellDistances
					optCells = res.Hyper4D.OptimalCells
				}
				if len(optCells) == 0 {
					t.Errorf("%s/%s/%s: empty OptimalCells", ti.ID, sz.name, algo)
				}
				for i, dist := range dists {
					if dist < 0 {
						t.Errorf("%s/%s/%s: unreachable cell %d", ti.ID, sz.name, algo, i)
						break
					}
				}
			}
		}
	}
}

func TestAuditChaosEdgeCases(t *testing.T) {
	reg := NewRegistry()

	// Invalid / self-referential / grid-only pool entries must fail cleanly.
	badPools := [][]string{
		{"chaos"},
		{"weave"},
		{"wfc"},
		{"cellular_automata"},
		{"nonexistent"},
		{"", "   "},
	}
	for _, pool := range badPools {
		_, err := reg.GenerateWithOptions(TopologySquare, "chaos", 11, 11, 1, &GenerateOptions{
			Chaos: &ChaosOptions{Layout: ChaosLayoutVoronoi, Algorithms: pool},
		})
		if err == nil {
			t.Errorf("expected error for invalid chaos pool %v", pool)
		}
	}

	// Patchwork-only algo in Voronoi must fail.
	_, err := reg.GenerateWithOptions(TopologySquare, "chaos", 11, 11, 1, &GenerateOptions{
		Chaos: &ChaosOptions{Layout: ChaosLayoutVoronoi, Algorithms: []string{"binary_tree"}},
	})
	if err == nil {
		t.Errorf("expected error for patchwork-only algo in voronoi layout")
	}

	// Small grid (5x5) with requested Zones: 12 must clamp gracefully and stay connected.
	for _, layout := range []string{ChaosLayoutVoronoi, ChaosLayoutPatchwork} {
		res, err := reg.GenerateWithOptions(TopologySquare, "chaos", MinSize, MinSize, 42, &GenerateOptions{
			Chaos: &ChaosOptions{Layout: layout, Zones: 12},
		})
		if err != nil {
			t.Errorf("small grid chaos %s Zones=12 error: %v", layout, err)
			continue
		}
		totalCells := 0
		for _, z := range res.Zones {
			totalCells += z.CellCount
		}
		if totalCells != MinSize*MinSize {
			t.Errorf("small grid chaos %s: zone cell sum %d != %d", layout, totalCells, MinSize*MinSize)
		}
		for i, d := range res.Distances {
			if d < 0 {
				t.Errorf("small grid chaos %s: unreachable cell %d", layout, i)
				break
			}
		}
	}

	// Patchwork on non-square topology must fail.
	_, err = reg.GenerateWithOptions(TopologyHex, "chaos", 8, 8, 1, &GenerateOptions{
		Chaos: &ChaosOptions{Layout: ChaosLayoutPatchwork},
	})
	if err == nil {
		t.Errorf("expected error for patchwork on hex topology")
	}
}
