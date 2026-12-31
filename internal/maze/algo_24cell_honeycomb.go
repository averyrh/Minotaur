package maze

import (
	"fmt"
	"math/rand/v2"
)

// Honeycomb24CellGenerator builds a perfect 4D spanning tree guided by the
// checkerboard D₄ root lattice of the unique self-dual regular 24-cell honeycomb {3,4,3,3}.
type Honeycomb24CellGenerator struct{}

// Info returns educational metadata for the 24-Cell Honeycomb (D₄) generator.
func (Honeycomb24CellGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:                "honeycomb_24cell",
		Name:              "24-Cell Honeycomb (D₄)",
		Category:          "Topology & Geometry",
		Summary:           "Perfect 4D spanning tree following the 24 root vectors of the self-dual regular 24-cell honeycomb {3,4,3,3}.",
		HowItWorks:        "Partitions the 4D hypercube into a D₄ checkerboard: even-parity cells (x+y+z+t mod 2 == 0) act as 24-cell centers, while odd-parity cells act as octahedral facet bridges and {4,3,3} vertex alcoves. Runs a randomized DFS over the 24 D₄ root vectors ±eᵢ±eⱼ grouped into three triality plane-pairs (XY/ZT, XZ/YT, XT/YZ), carving 2-step bridges u → m → v with Union-Find ensuring zero cycles. Remaining odd cells attach as single-edge 16-cell vertex alcoves.",
		BiasAndTexture:    "Distinctly diagonal 4D connectivity where every step between D₄ centers traverses a paired octahedral facet. Coloring zones by triality plane-pair reveals the symmetric D₄ triality decomposition of 4-space.",
		TimeComplexity:    "O(N α(N))",
		SpaceComplexity:   "O(N)",
		MinDimension:      4,
		AllowedTopologies: []string{TopologyHyper4D},
		Imperfect:         false,
	}
}

// Generate is unused on 2D square grids because the 24-Cell Honeycomb exists only in 4D.
func (Honeycomb24CellGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	return nil, nil, nil, nil
}

type d4Root struct {
	dx, dy, dz, dt int
	ax1, ax2       int
	s1, s2         int
	triality       int // 0: XY/ZT, 1: XZ/YT, 2: XT/YZ
}

func enumerateD4Roots() []d4Root {
	roots := make([]d4Root, 0, 24)
	trialityOf := func(i, j int) int {
		switch {
		case (i == 0 && j == 1) || (i == 2 && j == 3):
			return 0 // XY / ZT
		case (i == 0 && j == 2) || (i == 1 && j == 3):
			return 1 // XZ / YT
		default:
			return 2 // XT / YZ
		}
	}
	for i := 0; i < 4; i++ {
		for j := i + 1; j < 4; j++ {
			tri := trialityOf(i, j)
			for _, s1 := range []int{-1, 1} {
				for _, s2 := range []int{-1, 1} {
					var v [4]int
					v[i] = s1
					v[j] = s2
					roots = append(roots, d4Root{
						dx: v[0], dy: v[1], dz: v[2], dt: v[3],
						ax1: i, ax2: j,
						s1: s1, s2: s2,
						triality: tri,
					})
				}
			}
		}
	}
	return roots
}

func generateSpatial24CellHoneycomb(g *PolyGraph, ctx SpatialContext, rng *rand.Rand) (SpatialAlgorithmResult, error) {
	n := len(g.Cells)
	w, h, d, sizeT := ctx.Width, ctx.Height, ctx.Depth, ctx.SizeT
	rec := NewStepRecorder(n * 2)
	initialOpen := g.SnapshotOpen()
	initialStates := make([]CellState, n)

	specs := []spatialZoneSpec{
		{ID: "triality_xy_zt", Name: "D₄ Triality · XY/ZT"},
		{ID: "triality_xz_yt", Name: "D₄ Triality · XZ/YT"},
		{ID: "triality_xt_yz", Name: "D₄ Triality · XT/YZ"},
		{ID: "octahedral_facets", Name: "Octahedral Facets"},
		{ID: "vertex_alcoves", Name: "Vertex Alcoves"},
	}
	const (
		zoneOctahedral = 3
		zoneAlcove     = 4
	)

	rawOwner := make([]int, n)
	for i := range rawOwner {
		rawOwner[i] = zoneAlcove
	}

	isEven := func(cell int) bool {
		c := CoordFromCell4D(cell, w, h, d)
		return (c.X+c.Y+c.Z+c.T)%2 == 0
	}

	var evenCells []int
	for cell := 0; cell < n; cell++ {
		if isEven(cell) {
			evenCells = append(evenCells, cell)
		}
	}

	visited := make([]bool, n)
	ds := NewDisjointSet(n)
	roots := enumerateD4Roots()

	inBounds := func(x, y, z, t int) bool {
		return x >= 0 && x < w && y >= 0 && y < h && z >= 0 && z < d && t >= 0 && t < sizeT
	}

	// Phase 1: Randomized DFS starting at a random even D₄ center, carving
	// 2-step octahedral bridges u -> m -> v along Φ(D₄) root vectors.
	if len(evenCells) > 0 {
		start := evenCells[rng.IntN(len(evenCells))]
		visited[start] = true
		rawOwner[start] = rng.IntN(3)
		stack := []int{start}

		rec.Record(Step{
			Kind:       StepVisit,
			Message:    fmt.Sprintf("24-Cell Honeycomb D₄ root seeded at even center #%d.", start),
			ActiveCell: IntPtr(start),
			CellMarks:  []PolyCellMark{{Cell: start, State: StateActiveSet}},
		})

		for len(stack) > 0 {
			u := stack[len(stack)-1]
			cu := CoordFromCell4D(u, w, h, d)
			rootPerm := rng.Perm(len(roots))

			carved := false
			for _, ri := range rootPerm {
				r := roots[ri]
				vx, vy, vz, vt := cu.X+r.dx, cu.Y+r.dy, cu.Z+r.dz, cu.T+r.dt
				if !inBounds(vx, vy, vz, vt) {
					continue
				}
				v := CellIndex4D(vx, vy, vz, vt, w, h, d)
				if visited[v] {
					continue
				}

				// Two candidate intermediate odd cells (u + s1*e_i) or (u + s2*e_j).
				mOpts := [2][4]int{
					{cu.X, cu.Y, cu.Z, cu.T},
					{cu.X, cu.Y, cu.Z, cu.T},
				}
				mOpts[0][r.ax1] += r.s1
				mOpts[1][r.ax2] += r.s2
				first := rng.IntN(2)

				for k := 0; k < 2; k++ {
					mc := mOpts[(first+k)%2]
					if !inBounds(mc[0], mc[1], mc[2], mc[3]) {
						continue
					}
					m := CellIndex4D(mc[0], mc[1], mc[2], mc[3], w, h, d)
					if visited[m] {
						continue
					}
					e1 := spatialEdgeBetween(g, u, m)
					e2 := spatialEdgeBetween(g, m, v)
					if e1 == -1 || e2 == -1 {
						continue
					}
					// Union-Find guarantees zero cycles.
					if ds.Connected(u, m) || ds.Connected(m, v) || ds.Connected(u, v) {
						continue
					}
					g.CarveEdge(e1)
					g.CarveEdge(e2)
					ds.Union(u, m)
					ds.Union(m, v)
					visited[m] = true
					visited[v] = true
					rawOwner[m] = zoneOctahedral
					rawOwner[v] = r.triality
					stack = append(stack, v)

					rec.Record(Step{
						Kind:       StepCarve,
						Message:    fmt.Sprintf("D₄ bridge #%d → facet #%d → center #%d (%s).", u, m, v, specs[r.triality].Name),
						ActiveCell: IntPtr(v),
						EdgeOps: []EdgeOp{
							{EdgeID: e1, Open: true},
							{EdgeID: e2, Open: true},
						},
						CellMarks: []PolyCellMark{
							{Cell: m, State: StateVisited},
							{Cell: v, State: StateActiveSet},
						},
					})
					carved = true
					break
				}
				if carved {
					break
				}
			}

			if !carved {
				stack = stack[:len(stack)-1]
				rec.Record(Step{
					Kind:       StepBacktrack,
					Message:    fmt.Sprintf("Backtracked D₄ center #%d.", u),
					ActiveCell: IntPtr(u),
					CellMarks:  []PolyCellMark{{Cell: u, State: StateFinalized}},
				})
			}
		}
	}

	// Phase 1b: Connect any remaining unvisited even D₄ centers via an adjacent visited odd cell.
	for _, v := range evenCells {
		if visited[v] {
			continue
		}
		adj := g.Adj[v]
		perm := rng.Perm(len(adj))
		for _, ai := range perm {
			a := adj[ai]
			m := a.Neighbor
			if !visited[m] || isEven(m) {
				continue
			}
			if ds.Union(m, v) {
				g.CarveEdge(a.EdgeID)
				visited[v] = true
				rawOwner[v] = rng.IntN(3)
				rec.Record(Step{
					Kind:       StepCarve,
					Message:    fmt.Sprintf("Linked residual D₄ center #%d via facet #%d.", v, m),
					ActiveCell: IntPtr(v),
					EdgeOp:     &EdgeOp{EdgeID: a.EdgeID, Open: true},
					CellMarks:  []PolyCellMark{{Cell: v, State: StateActiveSet}},
				})
				break
			}
		}
	}

	// Phase 2: Attach any remaining unvisited odd cells by ONE edge to a random
	// adjacent visited even D₄ center as {4,3,3} vertex-figure alcoves.
	oddPerm := rng.Perm(n)
	for _, m := range oddPerm {
		if visited[m] || isEven(m) {
			continue
		}
		adj := g.Adj[m]
		perm := rng.Perm(len(adj))
		for _, ai := range perm {
			a := adj[ai]
			u := a.Neighbor
			if !visited[u] || !isEven(u) {
				continue
			}
			if ds.Union(m, u) {
				g.CarveEdge(a.EdgeID)
				visited[m] = true
				rawOwner[m] = zoneAlcove
				rec.Record(Step{
					Kind:       StepCarve,
					Message:    fmt.Sprintf("Attached 16-cell vertex alcove #%d to D₄ center #%d.", m, u),
					ActiveCell: IntPtr(m),
					EdgeOp:     &EdgeOp{EdgeID: a.EdgeID, Open: true},
					CellMarks:  []PolyCellMark{{Cell: m, State: StateVisited}},
				})
				break
			}
		}
	}

	// Safety net to ensure full spanning tree connectivity (zero extra cycles).
	ensureSpatialConnectivity(g, rec, rng, "24-Cell Honeycomb")

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("24-Cell Honeycomb (D₄) complete: %d cells, %d open edges (perfect spanning tree).", n, g.OpenEdgeCount()),
	})

	zones, cellZones := buildSpatialZones(rawOwner, specs)
	return SpatialAlgorithmResult{
		InitialOpen:   initialOpen,
		InitialStates: initialStates,
		Steps:         rec.Steps(),
		Zones:         zones,
		CellZones:     cellZones,
		ZoneLabel:     "D₄ 24-Cell",
	}, nil
}
