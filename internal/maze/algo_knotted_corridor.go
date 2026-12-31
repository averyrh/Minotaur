package maze

import (
	"fmt"
	"math/rand/v2"
	"sort"
)

// KnottedCorridorGenerator embeds mathematically verified 3D lattice knots
// (Trefoil 3₁) and links (Hopf Link, 4D cross-hyperplane temporal link) as
// unobstructed closed loops inside a 3D or 4D lattice, then carves a spanning
// forest through the complement connected by exact single-bridge edges.
type KnottedCorridorGenerator struct{}

// Info returns educational metadata for the Knotted Corridor & Link generator.
func (KnottedCorridorGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "knotted_corridor",
		Name:            "Knotted Corridor & Link",
		Category:        "Topology & Geometry",
		Summary:         "Embeds verified Trefoil knots (3₁) and Hopf links inside a 3D/4D labyrinth with an exact-rank complement maze.",
		HowItWorks:      "First carves a mathematically verified simple closed lattice curve (a C₃-symmetric Trefoil knot 3₁, a two-component Hopf link with |Lk|=1, or a 4D temporal link threading through time) under a random cube symmetry. Next, runs randomized DFS strictly inside the complement V \\ K to build spanning trees. Finally, Union-Find joins every component with exactly one bridge so no shortcuts destroy the knot/link topology.",
		BiasAndTexture:  "Features unmistakable non-planar knotted highways and interlocked ring loops surrounded by dense dead-end complement corridors. The cycle rank equals the exact number of embedded loops (OpenEdges = N − 1 + numLoops).",
		TimeComplexity:  "O(N α(N))",
		SpaceComplexity: "O(N)",
		MinDimension:    3,
		Imperfect:       true,
	}
}

// Generate is unused on 2D square grids because Knotted Corridor requires at least 3 dimensions.
func (KnottedCorridorGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	return nil, nil, nil, nil
}

// buildC3Trefoil constructs a C₃-symmetric closed lattice curve in ℤ³.
// Each of the 3 sectors walks +x by a, +y by b, -z by c, -x by d,
// followed by cyclic coordinate permutations (x,y,z) -> (y,z,x) -> (z,x,y).
// Verified parameters (all satisfying a - d + b == c):
//   - (3, 1, 2, 2): 24 cells, box 4×4×4, 9 Fox 3-colorings (true Trefoil 3₁)
//   - (4, 1, 2, 3): 30 cells, box 5×5×5, 3 alternating crossings & 9 Fox 3-colorings
//   - (4, 1, 3, 2): 30 cells, box 5×5×5, 3 alternating crossings & 9 Fox 3-colorings
func buildC3Trefoil(a, b, c, d int) [][3]int {
	sectorLen := a + b + c + d
	sec0 := make([][3]int, 0, sectorLen)
	x, y, z := 0, a-d, c
	push := func() {
		sec0 = append(sec0, [3]int{x, y, z})
	}
	for i := 0; i < a; i++ {
		push()
		x++
	}
	for i := 0; i < b; i++ {
		push()
		y++
	}
	for i := 0; i < c; i++ {
		push()
		z--
	}
	for i := 0; i < d; i++ {
		push()
		x--
	}

	out := make([][3]int, 0, sectorLen*3)
	out = append(out, sec0...)
	for _, p := range sec0 {
		out = append(out, [3]int{p[1], p[2], p[0]})
	}
	for _, p := range sec0 {
		out = append(out, [3]int{p[2], p[0], p[1]})
	}
	return out
}

// buildHopfLink returns two vertex-disjoint simple closed lattice curves in a
// 3×3×4 bounding box whose Gauss linking number satisfies |Lk(A, B)| = 1.
func buildHopfLink() (loopA, loopB [][3]int) {
	loopA = [][3]int{
		{0, 1, 0}, {1, 1, 0}, {2, 1, 0}, {2, 1, 1},
		{2, 1, 2}, {1, 1, 2}, {0, 1, 2}, {0, 1, 1},
	}
	loopB = [][3]int{
		{1, 1, 1}, {1, 2, 1}, {1, 2, 2}, {1, 2, 3},
		{1, 1, 3}, {1, 0, 3}, {1, 0, 2}, {1, 0, 1},
	}
	return loopA, loopB
}

// scaleLoop3D uniformly scales a 1-step lattice cycle by factor, subdividing
// every edge so the resulting curve remains a 1-step simple closed lattice loop
// in the exact same ambient isotopy class.
func scaleLoop3D(loop [][3]int, factor int) [][3]int {
	if factor <= 1 || len(loop) == 0 {
		return loop
	}
	out := make([][3]int, 0, len(loop)*factor)
	for i := range loop {
		a := loop[i]
		b := loop[(i+1)%len(loop)]
		dx := b[0] - a[0]
		dy := b[1] - a[1]
		dz := b[2] - a[2]
		for s := 0; s < factor; s++ {
			out = append(out, [3]int{
				a[0]*factor + dx*s,
				a[1]*factor + dy*s,
				a[2]*factor + dz*s,
			})
		}
	}
	return out
}

// applyCubeSymmetryAndOffset applies a random signed axis permutation (from O_h)
// that fits within (w, h, d) and shifts the loops by a random valid offset.
func applyCubeSymmetryAndOffset(loops [][][3]int, w, h, d int, rng *rand.Rand) [][][3]int {
	perms := [6][3]int{
		{0, 1, 2}, {0, 2, 1}, {1, 0, 2},
		{1, 2, 0}, {2, 0, 1}, {2, 1, 0},
	}
	type candidate struct {
		loops      [][][3]int
		bx, by, bz int
	}
	var cands []candidate
	for _, perm := range perms {
		for mask := 0; mask < 8; mask++ {
			minX, minY, minZ := 1<<30, 1<<30, 1<<30
			maxX, maxY, maxZ := -(1 << 30), -(1 << 30), -(1 << 30)
			transformed := make([][][3]int, len(loops))
			for li, lp := range loops {
				tl := make([][3]int, len(lp))
				for pi, p := range lp {
					var q [3]int
					for ax := 0; ax < 3; ax++ {
						v := p[perm[ax]]
						if (mask & (1 << ax)) != 0 {
							v = -v
						}
						q[ax] = v
					}
					if q[0] < minX {
						minX = q[0]
					}
					if q[1] < minY {
						minY = q[1]
					}
					if q[2] < minZ {
						minZ = q[2]
					}
					if q[0] > maxX {
						maxX = q[0]
					}
					if q[1] > maxY {
						maxY = q[1]
					}
					if q[2] > maxZ {
						maxZ = q[2]
					}
					tl[pi] = q
				}
				transformed[li] = tl
			}
			bx := maxX - minX + 1
			by := maxY - minY + 1
			bz := maxZ - minZ + 1
			if bx <= w && by <= h && bz <= d {
				for li := range transformed {
					for pi := range transformed[li] {
						transformed[li][pi][0] -= minX
						transformed[li][pi][1] -= minY
						transformed[li][pi][2] -= minZ
					}
				}
				cands = append(cands, candidate{
					loops: transformed,
					bx:    bx,
					by:    by,
					bz:    bz,
				})
			}
		}
	}
	if len(cands) == 0 {
		return loops
	}
	chosen := cands[rng.IntN(len(cands))]
	ox, oy, oz := 0, 0, 0
	if w > chosen.bx {
		ox = rng.IntN(w - chosen.bx + 1)
	}
	if h > chosen.by {
		oy = rng.IntN(h - chosen.by + 1)
	}
	if d > chosen.bz {
		oz = rng.IntN(d - chosen.bz + 1)
	}
	for li := range chosen.loops {
		for pi := range chosen.loops[li] {
			chosen.loops[li][pi][0] += ox
			chosen.loops[li][pi][1] += oy
			chosen.loops[li][pi][2] += oz
		}
	}
	return chosen.loops
}

type knotLoop struct {
	cells []int
	zone  int
	label string
}

func generateSpatialKnottedCorridor(g *PolyGraph, ctx SpatialContext, rng *rand.Rand) (SpatialAlgorithmResult, error) {
	n := len(g.Cells)
	rec := NewStepRecorder(n + 64)
	initialOpen := g.SnapshotOpen()
	initialStates := make([]CellState, n)

	specs := []spatialZoneSpec{
		{ID: "trefoil_knot", Name: "Trefoil Knot (3₁)"},
		{ID: "link_ring_a", Name: "Link Ring A"},
		{ID: "link_ring_b", Name: "Link Ring B"},
		{ID: "temporal_ring", Name: "4D Temporal Ring"},
		{ID: "complement", Name: "Complement Maze"},
	}
	const (
		zoneTrefoil  = 0
		zoneRingA    = 1
		zoneRingB    = 2
		zoneTemporal = 3
		zoneComp     = 4
	)
	rawOwner := make([]int, n)
	for i := range rawOwner {
		rawOwner[i] = zoneComp
	}

	var loops []knotLoop
	var spinePath []int // optional non-cyclic threading spine (e.g., 3×3×3)

	w, h, d, sizeT := ctx.Width, ctx.Height, ctx.Depth, ctx.SizeT
	if sizeT < 1 {
		sizeT = 1
	}

	if ctx.IsPrism {
		loops = buildPrismKnotLoops(g, ctx, rng, zoneRingA, zoneRingB)
	} else if ctx.Topology == TopologyHyper4D {
		loops = buildHyper4DKnotLoops(w, h, d, sizeT, rng, zoneTrefoil, zoneRingA, zoneTemporal)
	} else {
		// TopologyCube3D
		minDim := w
		if h < minDim {
			minDim = h
		}
		if d < minDim {
			minDim = d
		}
		sortedDims := []int{w, h, d}
		sort.Ints(sortedDims)

		switch {
		case minDim >= 5:
			if rng.IntN(100) < 60 {
				var base [][3]int
				if rng.IntN(2) == 0 {
					base = buildC3Trefoil(4, 1, 2, 3)
				} else {
					base = buildC3Trefoil(4, 1, 3, 2)
				}
				if minDim >= 9 {
					base = scaleLoop3D(base, 2)
				}
				placed := applyCubeSymmetryAndOffset([][][3]int{base}, w, h, d, rng)
				loops = append(loops, knotLoop{
					cells: coords3DToCells(placed[0], w, h),
					zone:  zoneTrefoil,
					label: "Trefoil Knot (3₁)",
				})
			} else {
				la, lb := buildHopfLink()
				if minDim >= 7 {
					la = scaleLoop3D(la, 2)
					lb = scaleLoop3D(lb, 2)
				}
				placed := applyCubeSymmetryAndOffset([][][3]int{la, lb}, w, h, d, rng)
				loops = append(loops,
					knotLoop{cells: coords3DToCells(placed[0], w, h), zone: zoneRingA, label: "Hopf Link Ring A"},
					knotLoop{cells: coords3DToCells(placed[1], w, h), zone: zoneRingB, label: "Hopf Link Ring B"},
				)
			}

		case minDim >= 4:
			if rng.IntN(2) == 0 {
				base := buildC3Trefoil(3, 1, 2, 2)
				placed := applyCubeSymmetryAndOffset([][][3]int{base}, w, h, d, rng)
				loops = append(loops, knotLoop{
					cells: coords3DToCells(placed[0], w, h),
					zone:  zoneTrefoil,
					label: "Trefoil Knot (3₁)",
				})
			} else {
				la, lb := buildHopfLink()
				placed := applyCubeSymmetryAndOffset([][][3]int{la, lb}, w, h, d, rng)
				loops = append(loops,
					knotLoop{cells: coords3DToCells(placed[0], w, h), zone: zoneRingA, label: "Hopf Link Ring A"},
					knotLoop{cells: coords3DToCells(placed[1], w, h), zone: zoneRingB, label: "Hopf Link Ring B"},
				)
			}

		case sortedDims[0] >= 3 && sortedDims[1] >= 3 && sortedDims[2] >= 4:
			la, lb := buildHopfLink()
			placed := applyCubeSymmetryAndOffset([][][3]int{la, lb}, w, h, d, rng)
			loops = append(loops,
				knotLoop{cells: coords3DToCells(placed[0], w, h), zone: zoneRingA, label: "Hopf Link Ring A"},
				knotLoop{cells: coords3DToCells(placed[1], w, h), zone: zoneRingB, label: "Hopf Link Ring B"},
			)

		default:
			// 3×3×3: 12-cell non-planar skew Petrie loop around the cube perimeter
			// plus a disjoint central threading spine.
			petrie := [][3]int{
				{0, 0, 0}, {1, 0, 0}, {2, 0, 0}, {2, 1, 0},
				{2, 2, 0}, {2, 2, 1}, {2, 2, 2}, {1, 2, 2},
				{0, 2, 2}, {0, 1, 2}, {0, 0, 2}, {0, 0, 1},
			}
			spine := [][3]int{
				{1, 1, 0}, {1, 1, 1}, {1, 1, 2},
			}
			placed := applyCubeSymmetryAndOffset([][][3]int{petrie, spine}, w, h, d, rng)
			loops = append(loops, knotLoop{
				cells: coords3DToCells(placed[0], w, h),
				zone:  zoneRingA,
				label: "Petrie Skew Loop",
			})
			spinePath = coords3DToCells(placed[1], w, h)
		}
	}

	inKnot := make([]bool, n)
	ds := NewDisjointSet(n)

	// Phase 1: Carve all embedded knot/link loops cleanly (StateActiveSet).
	for _, lp := range loops {
		if len(lp.cells) < 3 {
			continue
		}
		var ops []EdgeOp
		var marks []PolyCellMark
		for _, c := range lp.cells {
			if !inKnot[c] {
				inKnot[c] = true
				rawOwner[c] = lp.zone
				marks = append(marks, PolyCellMark{Cell: c, State: StateActiveSet})
			}
		}
		for i := 0; i < len(lp.cells); i++ {
			a := lp.cells[i]
			b := lp.cells[(i+1)%len(lp.cells)]
			eid := spatialEdgeBetween(g, a, b)
			if eid == -1 {
				continue
			}
			if !g.Edges[eid].Open {
				g.CarveEdge(eid)
				ds.Union(a, b)
				ops = append(ops, EdgeOp{EdgeID: eid, Open: true})
			}
		}
		if len(ops) > 0 {
			rec.Record(Step{
				Kind:           StepCarve,
				Message:        fmt.Sprintf("Embedded %s (%d cells, closed cycle).", lp.label, len(lp.cells)),
				ActiveCell:     IntPtr(lp.cells[0]),
				EdgeOps:        ops,
				CellMarks:      marks,
				HighlightCells: lp.cells,
			})
		}
	}

	// Carve optional disjoint threading spine (acyclic path, does not add cycles).
	if len(spinePath) >= 2 {
		var ops []EdgeOp
		var marks []PolyCellMark
		for _, c := range spinePath {
			if !inKnot[c] {
				inKnot[c] = true
				rawOwner[c] = zoneRingB
				marks = append(marks, PolyCellMark{Cell: c, State: StateActiveSet})
			}
		}
		for i := 0; i+1 < len(spinePath); i++ {
			a, b := spinePath[i], spinePath[i+1]
			eid := spatialEdgeBetween(g, a, b)
			if eid == -1 || g.Edges[eid].Open {
				continue
			}
			g.CarveEdge(eid)
			ds.Union(a, b)
			ops = append(ops, EdgeOp{EdgeID: eid, Open: true})
		}
		if len(ops) > 0 {
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("Embedded central threading spine (%d cells).", len(spinePath)),
				ActiveCell: IntPtr(spinePath[0]),
				EdgeOps:    ops,
				CellMarks:  marks,
			})
		}
	}

	// Phase 2: Randomized DFS strictly inside the complement V \ K.
	visitedComp := make([]bool, n)
	compOrder := rng.Perm(n)
	for _, start := range compOrder {
		if inKnot[start] || visitedComp[start] {
			continue
		}
		visitedComp[start] = true
		stack := []int{start}
		rec.Record(Step{
			Kind:       StepVisit,
			Message:    fmt.Sprintf("Complement DFS entering region at cell #%d.", start),
			ActiveCell: IntPtr(start),
			CellMarks:  []PolyCellMark{{Cell: start, State: StateVisited}},
		})
		for len(stack) > 0 {
			cur := stack[len(stack)-1]
			var cands []PolyAdj
			for _, a := range g.Adj[cur] {
				if !inKnot[a.Neighbor] && !visitedComp[a.Neighbor] {
					cands = append(cands, a)
				}
			}
			if len(cands) == 0 {
				stack = stack[:len(stack)-1]
				rec.Record(Step{
					Kind:       StepBacktrack,
					Message:    fmt.Sprintf("Complement DFS backtrack at cell #%d.", cur),
					ActiveCell: IntPtr(cur),
					CellMarks:  []PolyCellMark{{Cell: cur, State: StateFinalized}},
				})
				continue
			}
			chosen := cands[rng.IntN(len(cands))]
			visitedComp[chosen.Neighbor] = true
			g.CarveEdge(chosen.EdgeID)
			ds.Union(cur, chosen.Neighbor)
			stack = append(stack, chosen.Neighbor)
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("Carved complement passage #%d -> #%d.", cur, chosen.Neighbor),
				ActiveCell: IntPtr(chosen.Neighbor),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: chosen.Neighbor, State: StateVisited}},
			})
		}
	}

	// Phase 3: Connect every disconnected knot/link/complement component with
	// EXACTLY ONE bridge edge each so OpenEdgeCount == N - 1 + numLoops.
	edgeOrder := rng.Perm(len(g.Edges))
	bridges := 0
	for _, eid := range edgeOrder {
		e := g.Edges[eid]
		if e.B < 0 || e.Open {
			continue
		}
		if ds.Union(e.A, e.B) {
			g.CarveEdge(eid)
			bridges++
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("Single topology-preserving bridge #%d -> #%d.", e.A, e.B),
				ActiveCell: IntPtr(e.B),
				EdgeOp:     &EdgeOp{EdgeID: eid, Open: true},
			})
		}
	}

	// Safety net in case any isolated vertex remained (no-op when bridges succeeded).
	ensureSpatialConnectivity(g, rec, rng, "Knotted Corridor")

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Knotted Corridor complete: %d loop(s), %d single-edge bridges, %d open edges.", len(loops), bridges, g.OpenEdgeCount()),
	})

	zones, cellZones := buildSpatialZones(rawOwner, specs)
	return SpatialAlgorithmResult{
		InitialOpen:   initialOpen,
		InitialStates: initialStates,
		Steps:         rec.Steps(),
		Zones:         zones,
		CellZones:     cellZones,
		ZoneLabel:     "Knot & Link",
	}, nil
}

func coords3DToCells(pts [][3]int, w, h int) []int {
	out := make([]int, len(pts))
	for i, p := range pts {
		out[i] = CellIndex3D(p[0], p[1], p[2], w, h)
	}
	return out
}

func buildHyper4DKnotLoops(w, h, d, sizeT int, rng *rand.Rand, zoneTrefoil, zoneRingA, zoneTemporal int) []knotLoop {
	var loops []knotLoop

	if w >= 4 && h >= 4 && d >= 4 && sizeT >= 2 {
		var base3D [][3]int
		var baseZone int
		var baseLabel string
		if rng.IntN(2) == 0 {
			base3D = buildC3Trefoil(3, 1, 2, 2)
			baseZone = zoneTrefoil
			baseLabel = "Trefoil Knot (3₁)"
		} else {
			base3D, _ = buildHopfLink()
			baseZone = zoneRingA
			baseLabel = "Hopf Link Ring A"
		}

		occupied := make(map[[3]int]bool, len(base3D))
		loopACells := make([]int, len(base3D))
		for i, p := range base3D {
			occupied[p] = true
			loopACells[i] = CellIndex4D(p[0], p[1], p[2], 0, w, h, d)
		}
		loops = append(loops, knotLoop{
			cells: loopACells,
			zone:  baseZone,
			label: baseLabel,
		})

		// Build a vertex-disjoint 4D Temporal Link Ring starting inside the loop core
		// at (1,1,1,0), routing in t=0 \ loopA to an exterior boundary point, stepping
		// into the future to t=sizeT-1, returning back above (1,1,1,sizeT-1), and closing
		// back through past t layers to (1,1,1,0).
		core := [3]int{1, 1, 1}
		if occupied[core] {
			// Fallback to any free cell near center.
			bestDist := 1 << 30
			for z := 0; z < d; z++ {
				for y := 0; y < h; y++ {
					for x := 0; x < w; x++ {
						p := [3]int{x, y, z}
						if occupied[p] {
							continue
						}
						dist := absInt(x-w/2) + absInt(y-h/2) + absInt(z-d/2)
						if dist < bestDist {
							bestDist = dist
							core = p
						}
					}
				}
			}
		}

		// Pick an exterior target cell on t=0 outside the loopA footprint if possible.
		target := [3]int{1, 1, d - 1}
		if occupied[target] || target == core {
			bestDist := -1
			for z := 0; z < d; z++ {
				for y := 0; y < h; y++ {
					for x := 0; x < w; x++ {
						p := [3]int{x, y, z}
						if occupied[p] || p == core {
							continue
						}
						dist := absInt(x-core[0]) + absInt(y-core[1]) + absInt(z-core[2])
						if dist > bestDist {
							bestDist = dist
							target = p
						}
					}
				}
			}
		}

		path0 := bfs3DAvoiding(core, target, w, h, d, occupied)
		if len(path0) >= 2 {
			ring := make([]int, 0, len(path0)*2+2*(sizeT-1))
			for _, p := range path0 {
				ring = append(ring, CellIndex4D(p[0], p[1], p[2], 0, w, h, d))
			}
			end := path0[len(path0)-1]
			for t := 1; t < sizeT; t++ {
				ring = append(ring, CellIndex4D(end[0], end[1], end[2], t, w, h, d))
			}
			for i := len(path0) - 2; i >= 0; i-- {
				p := path0[i]
				ring = append(ring, CellIndex4D(p[0], p[1], p[2], sizeT-1, w, h, d))
			}
			start := path0[0]
			for t := sizeT - 2; t >= 1; t-- {
				ring = append(ring, CellIndex4D(start[0], start[1], start[2], t, w, h, d))
			}
			loops = append(loops, knotLoop{
				cells: ring,
				zone:  zoneTemporal,
				label: "4D Temporal Link Ring",
			})
		}
		return loops
	}

	// Smaller hyper4d (e.g., 2^4 or 3^4): clean 4D helical closed loop spanning all 4 axes.
	hx := [][4]int{
		{0, 0, 0, 0}, {1, 0, 0, 0}, {1, 1, 0, 0}, {1, 1, 1, 0},
		{1, 1, 1, 1}, {0, 1, 1, 1}, {0, 0, 1, 1}, {0, 0, 0, 1},
	}
	cells := make([]int, len(hx))
	for i, p := range hx {
		cells[i] = CellIndex4D(p[0], p[1], p[2], p[3], w, h, d)
	}
	loops = append(loops, knotLoop{
		cells: cells,
		zone:  zoneTemporal,
		label: "4D Helical Spacetime Loop",
	})
	return loops
}

func bfs3DAvoiding(start, goal [3]int, w, h, d int, blocked map[[3]int]bool) [][3]int {
	if start == goal {
		return [][3]int{start}
	}
	dirs := [6][3]int{{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}}
	parent := map[[3]int][3]int{start: start}
	queue := [][3]int{start}
	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		for _, dv := range dirs {
			nxt := [3]int{cur[0] + dv[0], cur[1] + dv[1], cur[2] + dv[2]}
			if nxt[0] < 0 || nxt[0] >= w || nxt[1] < 0 || nxt[1] >= h || nxt[2] < 0 || nxt[2] >= d {
				continue
			}
			if blocked[nxt] {
				continue
			}
			if _, seen := parent[nxt]; seen {
				continue
			}
			parent[nxt] = cur
			if nxt == goal {
				var rev [][3]int
				for p := goal; p != start; p = parent[p] {
					rev = append(rev, p)
				}
				rev = append(rev, start)
				for i, j := 0, len(rev)-1; i < j; i, j = i+1, j-1 {
					rev[i], rev[j] = rev[j], rev[i]
				}
				return rev
			}
			queue = append(queue, nxt)
		}
	}
	return nil
}

func buildPrismKnotLoops(g *PolyGraph, ctx SpatialContext, rng *rand.Rand, zoneRingA, zoneRingB int) []knotLoop {
	var loops []knotLoop

	layerCells := ctx.LayerCells
	if layerCells <= 0 {
		return loops
	}
	midZ := ctx.Depth / 2
	if midZ >= ctx.Depth {
		midZ = ctx.Depth - 1
	}

	// Build a simple cycle in layer 0 of the base 2D graph.
	baseAdj := make([][]int, layerCells)
	for u := 0; u < layerCells; u++ {
		for _, a := range g.Adj[u] {
			if a.Neighbor < layerCells {
				baseAdj[u] = append(baseAdj[u], a.Neighbor)
			}
		}
	}

	baseCycle := findSimpleBaseCycle(baseAdj, rng)
	if len(baseCycle) < 3 {
		return loops
	}

	strideZ := layerCells
	if ctx.Depth >= 3 {
		// Lift base cycle to midZ.
		loopA := make([]int, len(baseCycle))
		inA := make(map[int]bool, len(baseCycle))
		for i, u := range baseCycle {
			loopA[i] = midZ*strideZ + u
			inA[u] = true
		}
		loops = append(loops, knotLoop{
			cells: loopA,
			zone:  zoneRingA,
			label: "Prism Planar Ring",
		})

		// Try to construct a disjoint vertical loop across Z using two adjacent base cells not in baseCycle.
		var vA, vB = -1, -1
		for u := 0; u < layerCells && vA == -1; u++ {
			if inA[u] {
				continue
			}
			for _, nb := range baseAdj[u] {
				if !inA[nb] {
					vA, vB = u, nb
					break
				}
			}
		}
		if vA != -1 {
			loopB := make([]int, 0, ctx.Depth*2)
			for z := 0; z < ctx.Depth; z++ {
				loopB = append(loopB, z*strideZ+vA)
			}
			for z := ctx.Depth - 1; z >= 0; z-- {
				loopB = append(loopB, z*strideZ+vB)
			}
			loops = append(loops, knotLoop{
				cells: loopB,
				zone:  zoneRingB,
				label: "Prism Vertical Link",
			})
		}
		return loops
	}

	// Shallow prism (Depth == 2): close cleanly via a simple 2-layer loop using a base edge.
	if ctx.Depth >= 2 {
		u0, u1 := baseCycle[0], baseCycle[1]
		helix := []int{
			u0, u1, strideZ + u1, strideZ + u0,
		}
		loops = append(loops, knotLoop{
			cells: helix,
			zone:  zoneRingA,
			label: "Prism Helical Loop",
		})
	}
	return loops
}

func findSimpleBaseCycle(adj [][]int, rng *rand.Rand) []int {
	n := len(adj)
	if n < 3 {
		return nil
	}
	perm := rng.Perm(n)
	for _, start := range perm {
		parent := make([]int, n)
		depth := make([]int, n)
		for i := range parent {
			parent[i] = -1
		}
		parent[start] = start
		queue := []int{start}
		for head := 0; head < len(queue); head++ {
			u := queue[head]
			for _, v := range adj[u] {
				if parent[v] == -1 {
					parent[v] = u
					depth[v] = depth[u] + 1
					queue = append(queue, v)
				} else if v != parent[u] {
					// Reconstruct cycle between u and v through their LCA.
					pathU := []int{u}
					pathV := []int{v}
					au, av := u, v
					for depth[au] > depth[av] {
						au = parent[au]
						pathU = append(pathU, au)
					}
					for depth[av] > depth[au] {
						av = parent[av]
						pathV = append(pathV, av)
					}
					for au != av {
						au = parent[au]
						av = parent[av]
						pathU = append(pathU, au)
						pathV = append(pathV, av)
					}
					cycle := make([]int, 0, len(pathU)+len(pathV)-1)
					cycle = append(cycle, pathU...)
					for i := len(pathV) - 2; i >= 0; i-- {
						cycle = append(cycle, pathV[i])
					}
					if len(cycle) >= 3 {
						return cycle
					}
				}
			}
		}
	}
	return nil
}

func absInt(x int) int {
	if x < 0 {
		return -x
	}
	return x
}
