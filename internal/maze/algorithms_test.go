package maze

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestAllAlgorithmsPerfectMazeInvariants(t *testing.T) {
	algos := ListAlgorithms()
	if len(algos) != 24 {
		t.Fatalf("expected 24 registered algorithms, got %d", len(algos))
	}

	squareTopo, ok := GetTopology(TopologySquare)
	if !ok {
		t.Fatal("missing square topology")
	}

	sizes := []struct {
		w, h int
	}{
		{5, 5},
		{15, 10},
		{10, 15},
		{21, 15},
	}

	const seed uint64 = 424242

	for _, algo := range algos {
		if !algo.SupportsTopology(squareTopo) {
			t.Run(algo.ID, func(t *testing.T) {
				if _, err := Generate(algo.ID, 5, 5, seed); err == nil {
					t.Fatalf("expected error for non-square algorithm %s on square grid", algo.ID)
				}
			})
			continue
		}
		for _, sz := range sizes {
			name := algo.ID
			t.Run(name, func(t *testing.T) {
				res, err := Generate(algo.ID, sz.w, sz.h, seed)
				if err != nil {
					t.Fatalf("Generate(%s, %dx%d) failed: %v", algo.ID, sz.w, sz.h, err)
				}

				g, err := GridFromWalls(res.Width, res.Height, res.FinalWalls)
				if err != nil {
					t.Fatalf("GridFromWalls failed: %v", err)
				}

				// 1. Outer perimeter must remain sealed.
				assertOuterBordersClosed(t, g)

				// 2. Internal walls must be symmetric.
				assertSymmetricWalls(t, g)

				// 3. Passage count check (perfect spanning tree unless imperfect or weave).
				wantPassages := sz.w*sz.h - 1
				if algo.Imperfect {
					if got := g.PassageCount(); got < wantPassages {
						t.Fatalf("%s (%dx%d): imperfect maze has too few passages: %d < %d", algo.ID, sz.w, sz.h, got, wantPassages)
					}
				} else if algo.Weave {
					if len(res.FinalWeave) != sz.w*sz.h {
						t.Fatalf("%s (%dx%d): missing FinalWeave data", algo.ID, sz.w, sz.h)
					}
					replayedWeave, err := ReplayWeave(res)
					if err != nil {
						t.Fatalf("ReplayWeave failed: %v", err)
					}
					if !bytes.Equal(replayedWeave, res.FinalWeave) {
						t.Fatalf("%s (%dx%d): ReplayWeave mismatch", algo.ID, sz.w, sz.h)
					}
				} else {
					if got := g.PassageCount(); got != wantPassages {
						t.Fatalf("%s (%dx%d): expected %d passages, got %d", algo.ID, sz.w, sz.h, wantPassages, got)
					}
				}

				// Backbite must always be a pure unicursal Hamiltonian path (2 dead ends).
				if algo.ID == "backbite" && res.DeadEnds != 2 {
					t.Fatalf("backbite (%dx%d): expected exactly 2 dead ends, got %d", sz.w, sz.h, res.DeadEnds)
				}

				// 4. Full connectivity from (0, 0).
				var dists []int
				if algo.Weave {
					dists, _, _ = ComputeWeaveDistances(g, res.FinalWeave, Coord{X: 0, Y: 0})
				} else {
					dists, _, _ = ComputeDistances(g, Coord{X: 0, Y: 0})
				}
				for i, d := range dists {
					if algo.Weave && res.FinalWeave[i] != WeaveNone {
						continue // Bridge cells are traversed straight-through, never stopped on.
					}
					if d < 0 {
						t.Fatalf("%s (%dx%d): cell %v is unreachable", algo.ID, sz.w, sz.h, g.CoordAt(i))
					}
				}

				// 5. Trace replay fidelity: applying Steps to InitialWalls matches FinalWalls bit-for-bit.
				replayed, err := ReplayWalls(res)
				if err != nil {
					t.Fatalf("%s (%dx%d): ReplayWalls error: %v", algo.ID, sz.w, sz.h, err)
				}
				if !bytes.Equal(replayed, res.FinalWalls) {
					t.Fatalf("%s (%dx%d): replayed walls do not match FinalWalls", algo.ID, sz.w, sz.h)
				}

				// 6. Determinism: same seed produces identical FinalWalls and Steps.
				res2, err := Generate(algo.ID, sz.w, sz.h, seed)
				if err != nil {
					t.Fatalf("second Generate failed: %v", err)
				}
				if !bytes.Equal(res.FinalWalls, res2.FinalWalls) {
					t.Fatalf("%s (%dx%d): FinalWalls not deterministic for seed %d", algo.ID, sz.w, sz.h, seed)
				}
				s1, _ := json.Marshal(res.Steps)
				s2, _ := json.Marshal(res2.Steps)
				if !bytes.Equal(s1, s2) {
					t.Fatalf("%s (%dx%d): Steps not deterministic for seed %d", algo.ID, sz.w, sz.h, seed)
				}
			})
		}
	}
}

func TestBinaryTreeStructuralBias(t *testing.T) {
	res, err := Generate("binary_tree", 12, 9, 99)
	if err != nil {
		t.Fatal(err)
	}
	g, _ := GridFromWalls(res.Width, res.Height, res.FinalWalls)

	// Top row must be one unbroken corridor.
	for x := 0; x < g.Width-1; x++ {
		if !g.CanMove(Coord{X: x, Y: 0}, East) {
			t.Fatalf("binary_tree top row blocked between x=%d and x=%d", x, x+1)
		}
	}
	// Left column must be one unbroken corridor.
	for y := 0; y < g.Height-1; y++ {
		if !g.CanMove(Coord{X: 0, Y: y}, South) {
			t.Fatalf("binary_tree left column blocked between y=%d and y=%d", y, y+1)
		}
	}
}

func TestSidewinderTopRowCorridor(t *testing.T) {
	res, err := Generate("sidewinder", 14, 10, 777)
	if err != nil {
		t.Fatal(err)
	}
	g, _ := GridFromWalls(res.Width, res.Height, res.FinalWalls)
	for x := 0; x < g.Width-1; x++ {
		if !g.CanMove(Coord{X: x, Y: 0}, East) {
			t.Fatalf("sidewinder top row blocked between x=%d and x=%d", x, x+1)
		}
	}
}

func TestRecursiveDivisionStartsOpen(t *testing.T) {
	res, err := Generate("recursive_division", 12, 8, 31415)
	if err != nil {
		t.Fatal(err)
	}
	if !res.Algorithm.StartsOpen {
		t.Fatal("expected recursive_division AlgorithmInfo.StartsOpen to be true")
	}
	initGrid, _ := GridFromWalls(res.Width, res.Height, res.InitialWalls)
	wantOpen := (res.Width-1)*res.Height + res.Width*(res.Height-1)
	if got := initGrid.PassageCount(); got != wantOpen {
		t.Fatalf("expected initial open grid with %d passages, got %d", wantOpen, got)
	}
}

func TestGenerateValidationErrors(t *testing.T) {
	if _, err := Generate("nope", 10, 10, 1); err == nil {
		t.Fatal("expected error for unknown algorithm")
	}
	if _, err := Generate("dfs", 2, 10, 1); err == nil {
		t.Fatal("expected error for too-small width")
	}
	if _, err := Generate("dfs", 10, 100, 1); err == nil {
		t.Fatal("expected error for too-large height")
	}
}

func assertOuterBordersClosed(t *testing.T, g *Grid) {
	t.Helper()
	for x := 0; x < g.Width; x++ {
		if !g.HasWall(Coord{X: x, Y: 0}, North) {
			t.Fatalf("open north outer border at x=%d", x)
		}
		if !g.HasWall(Coord{X: x, Y: g.Height - 1}, South) {
			t.Fatalf("open south outer border at x=%d", x)
		}
	}
	for y := 0; y < g.Height; y++ {
		if !g.HasWall(Coord{X: 0, Y: y}, West) {
			t.Fatalf("open west outer border at y=%d", y)
		}
		if !g.HasWall(Coord{X: g.Width - 1, Y: y}, East) {
			t.Fatalf("open east outer border at y=%d", y)
		}
	}
}

func assertSymmetricWalls(t *testing.T, g *Grid) {
	t.Helper()
	for y := 0; y < g.Height; y++ {
		for x := 0; x < g.Width; x++ {
			c := Coord{X: x, Y: y}
			for _, edge := range g.Neighbors(c) {
				if g.HasWall(c, edge.Dir) != g.HasWall(edge.Coord, edge.Dir.Opposite()) {
					t.Fatalf("asymmetric wall between %v (%s) and %v", c, edge.Dir, edge.Coord)
				}
			}
		}
	}
}
