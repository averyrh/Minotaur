package maze

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestHyper4DDirectionsAndIndexing(t *testing.T) {
	cases := []struct {
		alias string
		want  Direction4D
	}{
		{"north", Dir4North},
		{"N", Dir4North},
		{"east", Dir4East},
		{"e", Dir4East},
		{"south", Dir4South},
		{"s", Dir4South},
		{"west", Dir4West},
		{"w", Dir4West},
		{"up", Dir4Up},
		{"u", Dir4Up},
		{"ascend", Dir4Up},
		{"z+", Dir4Up},
		{"down", Dir4Down},
		{"d", Dir4Down},
		{"descend", Dir4Down},
		{"z-", Dir4Down},
		{"future", Dir4Future},
		{"f", Dir4Future},
		{"t+", Dir4Future},
		{"ana", Dir4Future},
		{"w+", Dir4Future},
		{"past", Dir4Past},
		{"p", Dir4Past},
		{"t-", Dir4Past},
		{"kata", Dir4Past},
		{"w-", Dir4Past},
	}
	for _, tc := range cases {
		got, ok := ParseDirection4D(tc.alias)
		if !ok || got != tc.want {
			t.Fatalf("ParseDirection4D(%q) = (%v, %v), want (%v, true)", tc.alias, got, ok, tc.want)
		}
	}
	if _, ok := ParseDirection4D("diagonal"); ok {
		t.Fatal("expected ParseDirection4D to reject invalid direction")
	}

	for _, d := range AllDirections4D {
		opp := d.Opposite()
		if opp.Opposite() != d {
			t.Fatalf("%s opposite round-trip failed: got %s", d, opp.Opposite())
		}
		dx1, dy1, dz1, dt1 := d.Delta()
		dx2, dy2, dz2, dt2 := opp.Delta()
		if dx1+dx2 != 0 || dy1+dy2 != 0 || dz1+dz2 != 0 || dt1+dt2 != 0 {
			t.Fatalf("%s and opposite %s deltas do not cancel", d, opp)
		}
	}

	const w, h, d, sizeT = 5, 4, 3, 2
	for tm := 0; tm < sizeT; tm++ {
		for z := 0; z < d; z++ {
			for y := 0; y < h; y++ {
				for x := 0; x < w; x++ {
					id := CellIndex4D(x, y, z, tm, w, h, d)
					c := CoordFromCell4D(id, w, h, d)
					if c.X != x || c.Y != y || c.Z != z || c.T != tm {
						t.Fatalf("round-trip failed for (%d,%d,%d,%d): id=%d got %+v", x, y, z, tm, id, c)
					}
				}
			}
		}
	}
}

func TestHyper4DLatticeDegrees(t *testing.T) {
	const w, h, d, sizeT = 3, 3, 3, 3
	g, edges := NewHypercube4DGraph(w, h, d, sizeT)
	if len(g.Cells) != w*h*d*sizeT {
		t.Fatalf("expected %d cells, got %d", w*h*d*sizeT, len(g.Cells))
	}
	wantEdges := (w-1)*h*d*sizeT + w*(h-1)*d*sizeT + w*h*(d-1)*sizeT + w*h*d*(sizeT-1)
	if len(edges) != wantEdges || len(g.Edges) != wantEdges {
		t.Fatalf("expected %d internal edges, got hyperEdges=%d polyEdges=%d", wantEdges, len(edges), len(g.Edges))
	}

	var corners, edgeCells, faces, cubeCells, interior int
	for tm := 0; tm < sizeT; tm++ {
		for z := 0; z < d; z++ {
			for y := 0; y < h; y++ {
				for x := 0; x < w; x++ {
					id := CellIndex4D(x, y, z, tm, w, h, d)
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
					if tm == 0 || tm == sizeT-1 {
						boundaryCount++
					}
					wantDeg := 8 - boundaryCount
					if deg != wantDeg {
						t.Fatalf("cell (%d,%d,%d,%d) degree = %d, want %d", x, y, z, tm, deg, wantDeg)
					}
					switch deg {
					case 4:
						corners++
					case 5:
						edgeCells++
					case 6:
						faces++
					case 7:
						cubeCells++
					case 8:
						interior++
					}
				}
			}
		}
	}
	if corners != 16 || edgeCells != 32 || faces != 24 || cubeCells != 8 || interior != 1 {
		t.Fatalf("unexpected 3x3x3x3 degree counts: corners=%d edges=%d faces=%d cells=%d interior=%d",
			corners, edgeCells, faces, cubeCells, interior)
	}
}

func TestHyper4DAllAlgorithms(t *testing.T) {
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

	shapes := []struct {
		name           string
		w, h, d, sizeT int
		seed           uint64
	}{
		{"3x3x3x3", 3, 3, 3, 3, 202612},
		{"4x3x3x2", 4, 3, 3, 2, 424242},
	}

	for _, sh := range shapes {
		opts := &GenerateOptions{Depth: sh.d, SizeT: sh.sizeT}
		for _, algo := range algos {
			t.Run(sh.name+"/"+algo, func(t *testing.T) {
				res, err := GenerateWithOptions(TopologyHyper4D, algo, sh.w, sh.h, sh.seed, opts)
				if err != nil {
					t.Fatalf("GenerateWithOptions(hyper4d, %s) failed: %v", algo, err)
				}
				if res.Poly != nil {
					t.Fatal("expected res.Poly == nil for hyper4d")
				}
				if res.Cube3D != nil {
					t.Fatal("expected res.Cube3D == nil for hyper4d")
				}
				if res.Hyper4D == nil {
					t.Fatal("expected res.Hyper4D != nil for hyper4d")
				}
				if res.Depth != sh.d || res.Hyper4D.Depth != sh.d {
					t.Fatalf("depth mismatch: res.Depth=%d hyper4d.Depth=%d want %d", res.Depth, res.Hyper4D.Depth, sh.d)
				}
				if res.SizeT != sh.sizeT || res.Hyper4D.SizeT != sh.sizeT {
					t.Fatalf("sizeT mismatch: res.SizeT=%d hyper4d.SizeT=%d want %d", res.SizeT, res.Hyper4D.SizeT, sh.sizeT)
				}

				h4 := res.Hyper4D
				n := sh.w * sh.h * sh.d * sh.sizeT
				if len(h4.InitialWalls) != n || len(h4.FinalWalls) != n {
					t.Fatalf("expected %d wall bytes, got initial=%d final=%d", n, len(h4.InitialWalls), len(h4.FinalWalls))
				}

				g := PolyGraphFromHyper4D(h4)
				wantOpen := n - 1
				if got := g.OpenEdgeCount(); got != wantOpen {
					t.Fatalf("expected %d open edges (spanning tree), got %d", wantOpen, got)
				}

				// Verify outer 4D hypercube shell walls are all closed and internal hyperfaces are symmetric.
				for tm := 0; tm < sh.sizeT; tm++ {
					for z := 0; z < sh.d; z++ {
						for y := 0; y < sh.h; y++ {
							for x := 0; x < sh.w; x++ {
								id := CellIndex4D(x, y, z, tm, sh.w, sh.h, sh.d)
								wm := h4.FinalWalls[id]
								for _, dir := range AllDirections4D {
									dx, dy, dz, dt := dir.Delta()
									nx, ny, nz, nt := x+dx, y+dy, z+dz, tm+dt
									if nx < 0 || nx >= sh.w || ny < 0 || ny >= sh.h || nz < 0 || nz >= sh.d || nt < 0 || nt >= sh.sizeT {
										if wm&uint8(dir) == 0 {
											t.Fatalf("outer shell wall open at (%d,%d,%d,%d) dir %s", x, y, z, tm, dir)
										}
										continue
									}
									nid := CellIndex4D(nx, ny, nz, nt, sh.w, sh.h, sh.d)
									aClosed := (wm & uint8(dir)) != 0
									bClosed := (h4.FinalWalls[nid] & uint8(dir.Opposite())) != 0
									if aClosed != bClosed {
										t.Fatalf("asymmetric hyperface between (%d,%d,%d,%d) %s and (%d,%d,%d,%d)", x, y, z, tm, dir, nx, ny, nz, nt)
									}
								}
							}
						}
					}
				}

				// Verify full connectivity from start cell.
				dists, _, _ := ComputePolyDistances(g, h4.StartCell)
				for i, dist := range dists {
					if dist < 0 {
						t.Fatalf("cell %d unreachable from startCell %d", i, h4.StartCell)
					}
				}

				// Verify OptimalCells is a valid open BFS path from StartCell to GoalCell.
				if len(h4.OptimalCells) == 0 || h4.OptimalCells[0] != h4.StartCell || h4.OptimalCells[len(h4.OptimalCells)-1] != h4.GoalCell {
					t.Fatalf("invalid OptimalCells endpoints: %v (start=%d goal=%d)", h4.OptimalCells, h4.StartCell, h4.GoalCell)
				}
				for i := 0; i+1 < len(h4.OptimalCells); i++ {
					a := h4.OptimalCells[i]
					b := h4.OptimalCells[i+1]
					ca := CoordFromCell4D(a, sh.w, sh.h, sh.d)
					cb := CoordFromCell4D(b, sh.w, sh.h, sh.d)
					dx, dy, dz, dt := cb.X-ca.X, cb.Y-ca.Y, cb.Z-ca.Z, cb.T-ca.T
					var stepDir Direction4D
					switch {
					case dx == 1 && dy == 0 && dz == 0 && dt == 0:
						stepDir = Dir4East
					case dx == -1 && dy == 0 && dz == 0 && dt == 0:
						stepDir = Dir4West
					case dx == 0 && dy == 1 && dz == 0 && dt == 0:
						stepDir = Dir4South
					case dx == 0 && dy == -1 && dz == 0 && dt == 0:
						stepDir = Dir4North
					case dx == 0 && dy == 0 && dz == 1 && dt == 0:
						stepDir = Dir4Up
					case dx == 0 && dy == 0 && dz == -1 && dt == 0:
						stepDir = Dir4Down
					case dx == 0 && dy == 0 && dz == 0 && dt == 1:
						stepDir = Dir4Future
					case dx == 0 && dy == 0 && dz == 0 && dt == -1:
						stepDir = Dir4Past
					default:
						t.Fatalf("non-adjacent OptimalCells step %d (%+v) -> %d (%+v)", a, ca, b, cb)
					}
					if h4.FinalWalls[a]&uint8(stepDir) != 0 {
						t.Fatalf("OptimalCells crosses closed wall from %d to %d dir %s", a, b, stepDir)
					}
				}

				// Verify bit-for-bit replay fidelity.
				replayed, err := ReplayHyper4DWalls(res)
				if err != nil {
					t.Fatalf("ReplayHyper4DWalls failed: %v", err)
				}
				if !bytes.Equal(replayed, h4.FinalWalls) {
					t.Fatal("ReplayHyper4DWalls does not match FinalWalls bit-for-bit")
				}

				// Verify seed determinism.
				res2, err := GenerateWithOptions(TopologyHyper4D, algo, sh.w, sh.h, sh.seed, opts)
				if err != nil {
					t.Fatal(err)
				}
				s1, _ := json.Marshal(res.Steps)
				s2, _ := json.Marshal(res2.Steps)
				if !bytes.Equal(s1, s2) {
					t.Fatalf("steps not deterministic for hyper4d/%s seed %d", algo, sh.seed)
				}
			})
		}
	}
}

func TestHyper4DValidationAndGridOnlyRejected(t *testing.T) {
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
		if _, err := GenerateWithOptions(TopologyHyper4D, algo, 3, 3, 1, &GenerateOptions{Depth: 3, SizeT: 3}); err == nil {
			t.Fatalf("expected error for grid-only algorithm %q on hyper4d", algo)
		}
	}

	if _, err := GenerateWithOptions(TopologyHyper4D, "dfs", 1, 3, 1, &GenerateOptions{Depth: 3, SizeT: 3}); err == nil {
		t.Fatal("expected error for width < MinWidth")
	}
	if _, err := GenerateWithOptions(TopologyHyper4D, "dfs", 7, 3, 1, &GenerateOptions{Depth: 3, SizeT: 3}); err == nil {
		t.Fatal("expected error for width > MaxWidth")
	}
	if _, err := GenerateWithOptions(TopologyHyper4D, "dfs", 3, 3, 1, &GenerateOptions{Depth: 1, SizeT: 3}); err == nil {
		t.Fatal("expected error for depth < MinDepth")
	}
	if _, err := GenerateWithOptions(TopologyHyper4D, "dfs", 3, 3, 1, &GenerateOptions{Depth: 7, SizeT: 3}); err == nil {
		t.Fatal("expected error for depth > MaxDepth")
	}
	if _, err := GenerateWithOptions(TopologyHyper4D, "dfs", 3, 3, 1, &GenerateOptions{Depth: 3, SizeT: 1}); err == nil {
		t.Fatal("expected error for sizeT < MinSizeT")
	}
	if _, err := GenerateWithOptions(TopologyHyper4D, "dfs", 3, 3, 1, &GenerateOptions{Depth: 3, SizeT: 7}); err == nil {
		t.Fatal("expected error for sizeT > MaxSizeT")
	}
}

func TestHyper4DChaosZones(t *testing.T) {
	const w, h, d, sizeT = 3, 3, 3, 3
	res, err := GenerateWithOptions(TopologyHyper4D, "chaos", w, h, 99, &GenerateOptions{
		Depth: d,
		SizeT: sizeT,
		Chaos: &ChaosOptions{Zones: 4},
	})
	if err != nil {
		t.Fatalf("hyper4d chaos failed: %v", err)
	}
	if len(res.Zones) < 2 {
		t.Fatalf("expected multiple zones, got %d", len(res.Zones))
	}
	n := w * h * d * sizeT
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

	g := PolyGraphFromHyper4D(res.Hyper4D)
	if got := g.OpenEdgeCount(); got != n-1 {
		t.Fatalf("expected spanning tree with %d open edges, got %d", n-1, got)
	}
}
