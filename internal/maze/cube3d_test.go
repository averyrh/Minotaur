package maze

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestCube3DDirectionsAndIndexing(t *testing.T) {
	cases := []struct {
		alias string
		want  Direction3D
	}{
		{"north", Dir3North},
		{"N", Dir3North},
		{"east", Dir3East},
		{"e", Dir3East},
		{"south", Dir3South},
		{"s", Dir3South},
		{"west", Dir3West},
		{"w", Dir3West},
		{"up", Dir3Up},
		{"u", Dir3Up},
		{"ascend", Dir3Up},
		{"z+", Dir3Up},
		{"down", Dir3Down},
		{"d", Dir3Down},
		{"descend", Dir3Down},
		{"z-", Dir3Down},
	}
	for _, tc := range cases {
		got, ok := ParseDirection3D(tc.alias)
		if !ok || got != tc.want {
			t.Fatalf("ParseDirection3D(%q) = (%v, %v), want (%v, true)", tc.alias, got, ok, tc.want)
		}
	}
	if _, ok := ParseDirection3D("diagonal"); ok {
		t.Fatal("expected ParseDirection3D to reject invalid direction")
	}

	for _, d := range AllDirections3D {
		opp := d.Opposite()
		if opp.Opposite() != d {
			t.Fatalf("%s opposite round-trip failed: got %s", d, opp.Opposite())
		}
		dx1, dy1, dz1 := d.Delta()
		dx2, dy2, dz2 := opp.Delta()
		if dx1+dx2 != 0 || dy1+dy2 != 0 || dz1+dz2 != 0 {
			t.Fatalf("%s and opposite %s deltas do not cancel", d, opp)
		}
	}

	const w, h, d = 5, 4, 3
	for z := 0; z < d; z++ {
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				id := CellIndex3D(x, y, z, w, h)
				c := CoordFromCell3D(id, w, h)
				if c.X != x || c.Y != y || c.Z != z {
					t.Fatalf("round-trip failed for (%d,%d,%d): id=%d got %+v", x, y, z, id, c)
				}
			}
		}
	}
}

func TestCube3DLatticeDegrees(t *testing.T) {
	const w, h, d = 4, 4, 4
	g, edges := NewCube3DGraph(w, h, d)
	if len(g.Cells) != w*h*d {
		t.Fatalf("expected %d cells, got %d", w*h*d, len(g.Cells))
	}
	wantEdges := (w-1)*h*d + w*(h-1)*d + w*h*(d-1)
	if len(edges) != wantEdges || len(g.Edges) != wantEdges {
		t.Fatalf("expected %d internal edges, got cubeEdges=%d polyEdges=%d", wantEdges, len(edges), len(g.Edges))
	}

	var corners, edgeCells, faces, interior int
	for z := 0; z < d; z++ {
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				id := CellIndex3D(x, y, z, w, h)
				deg := len(g.Adj[id])
				boundaryCount := 0
				if x == 0 || x == w-1 {
					boundaryCount++
				}
				if y == 0 || y == h-1 {
					boundaryCount++
				}
				if z == 0 || z == d-1 {
					boundaryCount++
				}
				wantDeg := 6 - boundaryCount
				if deg != wantDeg {
					t.Fatalf("cell (%d,%d,%d) degree = %d, want %d", x, y, z, deg, wantDeg)
				}
				switch deg {
				case 3:
					corners++
				case 4:
					edgeCells++
				case 5:
					faces++
				case 6:
					interior++
				}
			}
		}
	}
	if corners != 8 || edgeCells != 24 || faces != 24 || interior != 8 {
		t.Fatalf("unexpected 4x4x4 degree counts: corners=%d edges=%d faces=%d interior=%d", corners, edgeCells, faces, interior)
	}
}

func TestCube3DAllAlgorithms(t *testing.T) {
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

	const (
		w    = 5
		h    = 4
		d    = 3
		seed = uint64(202612)
	)
	opts := &GenerateOptions{Depth: d}

	for _, algo := range algos {
		t.Run(algo, func(t *testing.T) {
			res, err := GenerateWithOptions(TopologyCube3D, algo, w, h, seed, opts)
			if err != nil {
				t.Fatalf("GenerateWithOptions(cube3d, %s) failed: %v", algo, err)
			}
			if res.Poly != nil {
				t.Fatal("expected res.Poly == nil for cube3d")
			}
			if res.Cube3D == nil {
				t.Fatal("expected res.Cube3D != nil for cube3d")
			}
			if res.Depth != d || res.Cube3D.Depth != d {
				t.Fatalf("depth mismatch: res.Depth=%d cube3d.Depth=%d want %d", res.Depth, res.Cube3D.Depth, d)
			}

			c := res.Cube3D
			n := w * h * d
			if len(c.InitialWalls) != n || len(c.FinalWalls) != n {
				t.Fatalf("expected %d wall bytes, got initial=%d final=%d", n, len(c.InitialWalls), len(c.FinalWalls))
			}

			g := PolyGraphFromCube3D(c)
			wantOpen := n - 1
			if got := g.OpenEdgeCount(); got != wantOpen {
				t.Fatalf("expected %d open edges (spanning tree), got %d", wantOpen, got)
			}

			// Verify outer shell walls are all closed and internal faces are symmetric.
			for z := 0; z < d; z++ {
				for y := 0; y < h; y++ {
					for x := 0; x < w; x++ {
						id := CellIndex3D(x, y, z, w, h)
						wm := c.FinalWalls[id]
						for _, dir := range AllDirections3D {
							dx, dy, dz := dir.Delta()
							nx, ny, nz := x+dx, y+dy, z+dz
							if nx < 0 || nx >= w || ny < 0 || ny >= h || nz < 0 || nz >= d {
								if wm&uint8(dir) == 0 {
									t.Fatalf("outer shell wall open at (%d,%d,%d) dir %s", x, y, z, dir)
								}
								continue
							}
							nid := CellIndex3D(nx, ny, nz, w, h)
							aClosed := (wm & uint8(dir)) != 0
							bClosed := (c.FinalWalls[nid] & uint8(dir.Opposite())) != 0
							if aClosed != bClosed {
								t.Fatalf("asymmetric wall between (%d,%d,%d) %s and (%d,%d,%d)", x, y, z, dir, nx, ny, nz)
							}
						}
					}
				}
			}

			// Verify full connectivity from start cell.
			dists, _, _ := ComputePolyDistances(g, c.StartCell)
			for i, dist := range dists {
				if dist < 0 {
					t.Fatalf("cell %d unreachable from startCell %d", i, c.StartCell)
				}
			}

			// Verify OptimalCells is a valid open BFS path from StartCell to GoalCell.
			if len(c.OptimalCells) == 0 || c.OptimalCells[0] != c.StartCell || c.OptimalCells[len(c.OptimalCells)-1] != c.GoalCell {
				t.Fatalf("invalid OptimalCells endpoints: %v (start=%d goal=%d)", c.OptimalCells, c.StartCell, c.GoalCell)
			}
			for i := 0; i+1 < len(c.OptimalCells); i++ {
				a := c.OptimalCells[i]
				b := c.OptimalCells[i+1]
				ca := CoordFromCell3D(a, w, h)
				cb := CoordFromCell3D(b, w, h)
				dx, dy, dz := cb.X-ca.X, cb.Y-ca.Y, cb.Z-ca.Z
				var stepDir Direction3D
				switch {
				case dx == 1 && dy == 0 && dz == 0:
					stepDir = Dir3East
				case dx == -1 && dy == 0 && dz == 0:
					stepDir = Dir3West
				case dx == 0 && dy == 1 && dz == 0:
					stepDir = Dir3South
				case dx == 0 && dy == -1 && dz == 0:
					stepDir = Dir3North
				case dx == 0 && dy == 0 && dz == 1:
					stepDir = Dir3Up
				case dx == 0 && dy == 0 && dz == -1:
					stepDir = Dir3Down
				default:
					t.Fatalf("non-adjacent OptimalCells step %d (%+v) -> %d (%+v)", a, ca, b, cb)
				}
				if c.FinalWalls[a]&uint8(stepDir) != 0 {
					t.Fatalf("OptimalCells crosses closed wall from %d to %d dir %s", a, b, stepDir)
				}
			}

			// Verify bit-for-bit replay fidelity.
			replayed, err := ReplayCube3DWalls(res)
			if err != nil {
				t.Fatalf("ReplayCube3DWalls failed: %v", err)
			}
			if !bytes.Equal(replayed, c.FinalWalls) {
				t.Fatal("ReplayCube3DWalls does not match FinalWalls bit-for-bit")
			}

			// Verify seed determinism.
			res2, err := GenerateWithOptions(TopologyCube3D, algo, w, h, seed, opts)
			if err != nil {
				t.Fatal(err)
			}
			s1, _ := json.Marshal(res.Steps)
			s2, _ := json.Marshal(res2.Steps)
			if !bytes.Equal(s1, s2) {
				t.Fatalf("steps not deterministic for cube3d/%s seed %d", algo, seed)
			}
		})
	}
}

func TestCube3DValidationAndGridOnlyRejected(t *testing.T) {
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
		if _, err := GenerateWithOptions(TopologyCube3D, algo, 4, 4, 1, &GenerateOptions{Depth: 4}); err == nil {
			t.Fatalf("expected error for grid-only algorithm %q on cube3d", algo)
		}
	}

	if _, err := GenerateWithOptions(TopologyCube3D, "dfs", 4, 4, 1, &GenerateOptions{Depth: 2}); err == nil {
		t.Fatal("expected error for depth < MinDepth")
	}
	if _, err := GenerateWithOptions(TopologyCube3D, "dfs", 4, 4, 1, &GenerateOptions{Depth: 12}); err == nil {
		t.Fatal("expected error for depth > MaxDepth")
	}
}

func TestCube3DChaosZones(t *testing.T) {
	const w, h, d = 5, 5, 5
	res, err := GenerateWithOptions(TopologyCube3D, "chaos", w, h, 99, &GenerateOptions{
		Depth: d,
		Chaos: &ChaosOptions{Zones: 4},
	})
	if err != nil {
		t.Fatalf("cube3d chaos failed: %v", err)
	}
	if len(res.Zones) < 2 {
		t.Fatalf("expected multiple zones, got %d", len(res.Zones))
	}
	n := w * h * d
	if len(res.CellZones) != n {
		t.Fatalf("expected %d cellZones, got %d", n, len(res.CellZones))
	}
	counts := make([]int, len(res.Zones))
	for cid, z := range res.CellZones {
		if z < 0 || z >= len(res.Zones) {
			t.Fatalf("cell %d has invalid zone %d", cid, z)
		}
		counts[z]++
	}
	for i, z := range res.Zones {
		if counts[i] != z.CellCount {
			t.Fatalf("zone %d count mismatch: got %d want %d", i, counts[i], z.CellCount)
		}
	}

	g := PolyGraphFromCube3D(res.Cube3D)
	if got := g.OpenEdgeCount(); got != n-1 {
		t.Fatalf("expected spanning tree with %d open edges, got %d", n-1, got)
	}
}
