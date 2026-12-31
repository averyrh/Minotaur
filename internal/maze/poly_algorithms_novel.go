package maze

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"

	"minotaur/internal/noisefx"
)

func generatePolyOriginShift(g *PolyGraph, rng *rand.Rand) (initialOpen []bool, initialStates []CellState, steps []Step) {
	n := len(g.Cells)
	// Build an initial BFS spanning tree rooted at cell 0, recording each cell's
	// outgoing parent edge toward the origin root.
	parentCell := make([]int, n)
	parentEdge := make([]int, n)
	visited := make([]bool, n)
	for i := range parentCell {
		parentCell[i] = -1
		parentEdge[i] = -1
	}

	queue := []int{0}
	visited[0] = true
	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		for _, a := range g.Adj[cur] {
			if visited[a.Neighbor] {
				continue
			}
			visited[a.Neighbor] = true
			parentCell[a.Neighbor] = cur
			parentEdge[a.Neighbor] = a.EdgeID
			g.CarveEdge(a.EdgeID)
			queue = append(queue, a.Neighbor)
		}
	}

	initialOpen = g.SnapshotOpen()
	initialStates = make([]CellState, n)
	for i := range initialStates {
		initialStates[i] = StateVisited
	}

	origin := 0
	iterations := n * 5
	if iterations < 250 {
		iterations = 250
	}
	if iterations > 1800 {
		iterations = 1800
	}

	rec := NewStepRecorder(iterations + 2)
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("Origin Shift starts with a live BFS spanning tree rooted at cell #%d.", origin),
		ActiveCell: IntPtr(origin),
	})

	for i := 1; i <= iterations; i++ {
		adj := g.Adj[origin]
		if len(adj) == 0 {
			break
		}
		chosen := adj[rng.IntN(len(adj))]
		next := chosen.Neighbor
		var ops []EdgeOp
		// Close next's previous outgoing edge only if it isn't the shared edge
		// back to origin; then ensure origin -> next is open.
		if oldEid := parentEdge[next]; oldEid != -1 {
			if oldEid != chosen.EdgeID && g.Edges[oldEid].Open {
				g.CloseEdge(oldEid)
				ops = append(ops, EdgeOp{EdgeID: oldEid, Open: false})
			}
			parentCell[next] = -1
			parentEdge[next] = -1
		}
		if !g.Edges[chosen.EdgeID].Open {
			g.CarveEdge(chosen.EdgeID)
			ops = append(ops, EdgeOp{EdgeID: chosen.EdgeID, Open: true})
		}
		parentCell[origin] = next
		parentEdge[origin] = chosen.EdgeID

		origin = next
		if len(ops) > 0 {
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("Shift %d/%d: origin moved to cell #%d (%d edge ops).", i, iterations, origin, len(ops)),
				ActiveCell: IntPtr(origin),
				EdgeOps:    ops,
			})
		} else {
			rec.Record(Step{
				Kind:       StepWalk,
				Message:    fmt.Sprintf("Shift %d/%d: origin moved to cell #%d.", i, iterations, origin),
				ActiveCell: IntPtr(origin),
			})
		}
	}

	rec.Record(Step{Kind: StepComplete, Message: fmt.Sprintf("Origin Shift complete after %d live rewiring steps.", iterations)})
	return initialOpen, initialStates, rec.Steps()
}

func generatePolyNoiseMST(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n)
	noiseSeed := rng.Uint64()
	scaleZ := 1.0
	scaleT := 1.0
	if g.Is4D {
		scaleZ = 4.5 / math.Max(1, g.BoundsDepth)
		scaleT = 4.5 / math.Max(1, g.BoundsT)
	} else if g.Is3D {
		scaleZ = 4.5 / math.Max(1, g.BoundsDepth)
	}

	scaleX := 4.5 / math.Max(1, g.BoundsWidth)
	scaleY := 4.5 / math.Max(1, g.BoundsHeight)

	type weightedEdge struct {
		eid    int
		weight float64
	}
	internal := make([]weightedEdge, 0, len(g.Edges))
	for i := range g.Edges {
		e := g.Edges[i]
		if e.B == -1 {
			continue
		}
		mx := (e.P1.X + e.P2.X) * 0.5 * scaleX
		my := (e.P1.Y + e.P2.Y) * 0.5 * scaleY
		var elev float64
		if g.Is4D {
			mz := (g.CenterZ[e.A] + g.CenterZ[e.B]) * 0.5 * scaleZ
			mt := (g.CenterT[e.A] + g.CenterT[e.B]) * 0.5 * scaleT
			elev = noisefx.FBM4D(noisefx.Point4D{X: mx, Y: my, Z: mz, T: mt}, 2, noiseSeed)
		} else if g.Is3D {
			mz := (g.CenterZ[e.A] + g.CenterZ[e.B]) * 0.5 * scaleZ
			elev = noisefx.FBM3D(mx, my, mz, 2, noiseSeed)
		} else {
			elev = noisefx.FBM2D(mx, my, 2, noiseSeed)
		}
		internal = append(internal, weightedEdge{eid: i, weight: elev + 0.04*rng.Float64()})
	}
	sort.Slice(internal, func(i, j int) bool {
		return internal[i].weight < internal[j].weight
	})

	ds := NewDisjointSet(n)
	target := n - 1
	carved := 0
	for _, we := range internal {
		e := g.Edges[we.eid]
		if ds.Union(e.A, e.B) {
			g.CarveEdge(we.eid)
			carved++
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("Carve valley edge #%d — #%d (elev %.2f, %d/%d).", e.A, e.B, we.weight, carved, target),
				ActiveCell: IntPtr(e.B),
				EdgeOp:     &EdgeOp{EdgeID: we.eid, Open: true},
				CellMarks: []PolyCellMark{
					{Cell: e.A, State: StateVisited},
					{Cell: e.B, State: StateVisited},
				},
			})
			if carved == target {
				break
			}
		}
	}

	rec.Record(Step{Kind: StepComplete, Message: "Noise-Weighted MST complete across polygonal terrain."})
	return rec.Steps()
}

func generatePolyVoronoiCrystal(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n * 2)

	numSeeds := int(math.Round(math.Sqrt(float64(n)) / 2.2))
	if numSeeds < 4 {
		numSeeds = 4
	}
	if numSeeds > 12 {
		numSeeds = 12
	}
	if numSeeds > n/2 {
		numSeeds = max(2, n/2)
	}

	order := make([]int, n)
	for i := range order {
		order[i] = i
	}
	rng.Shuffle(len(order), func(i, j int) {
		order[i], order[j] = order[j], order[i]
	})

	owner := make([]int, n)
	for i := range owner {
		owner[i] = -1
	}

	type fEdge struct {
		from, to, eid, seed int
	}
	frontier := make([]fEdge, 0, n*3)
	seedMarks := make([]PolyCellMark, numSeeds)
	for k := 0; k < numSeeds; k++ {
		s := order[k]
		owner[s] = k
		st := StateVisited
		if k%2 == 1 {
			st = StateActiveSet
		}
		seedMarks[k] = PolyCellMark{Cell: s, State: st}
		for _, a := range g.Adj[s] {
			frontier = append(frontier, fEdge{from: s, to: a.Neighbor, eid: a.EdgeID, seed: k})
		}
	}
	rec.Record(Step{
		Kind:      StepVisit,
		Message:   fmt.Sprintf("Phase 1: planted %d crystal seeds on polygonal tiling.", numSeeds),
		CellMarks: seedMarks,
	})

	for len(frontier) > 0 {
		pick := rng.IntN(len(frontier))
		fe := frontier[pick]
		last := len(frontier) - 1
		frontier[pick] = frontier[last]
		frontier = frontier[:last]

		if owner[fe.to] != -1 {
			continue
		}
		owner[fe.to] = fe.seed
		g.CarveEdge(fe.eid)

		st := StateVisited
		if fe.seed%2 == 1 {
			st = StateActiveSet
		}
		rec.Record(Step{
			Kind:       StepCarve,
			Message:    fmt.Sprintf("Grow crystal #%d into cell #%d.", fe.seed+1, fe.to),
			ActiveCell: IntPtr(fe.to),
			EdgeOp:     &EdgeOp{EdgeID: fe.eid, Open: true},
			CellMarks:  []PolyCellMark{{Cell: fe.to, State: st}},
		})

		for _, a := range g.Adj[fe.to] {
			if owner[a.Neighbor] == -1 {
				frontier = append(frontier, fEdge{from: fe.to, to: a.Neighbor, eid: a.EdgeID, seed: fe.seed})
			}
		}
	}

	borders := make([]int, 0, len(g.Edges))
	for i := range g.Edges {
		e := g.Edges[i]
		if e.B != -1 && owner[e.A] != owner[e.B] {
			borders = append(borders, i)
		}
	}
	rng.Shuffle(len(borders), func(i, j int) {
		borders[i], borders[j] = borders[j], borders[i]
	})

	ds := NewDisjointSet(numSeeds)
	bridges := 0
	for _, eid := range borders {
		e := g.Edges[eid]
		if ds.Union(owner[e.A], owner[e.B]) {
			g.CarveEdge(eid)
			bridges++
			rec.Record(Step{
				Kind:       StepHunt,
				Message:    fmt.Sprintf("Phase 2 bridge %d/%d: link crystal #%d & #%d.", bridges, numSeeds-1, owner[e.A]+1, owner[e.B]+1),
				ActiveCell: IntPtr(e.A),
				EdgeOp:     &EdgeOp{EdgeID: eid, Open: true},
				CellMarks:  []PolyCellMark{{Cell: e.A, State: StateFrontier}, {Cell: e.B, State: StateFrontier}},
			})
			if bridges == numSeeds-1 {
				break
			}
		}
	}

	rec.Record(Step{Kind: StepComplete, Message: fmt.Sprintf("Voronoi Crystal complete: %d districts linked by %d bridges.", numSeeds, bridges)})
	return rec.Steps()
}

func generatePolyHouston(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n * 3)
	visited := make([]bool, n)
	visitedCount := 0

	cur := rng.IntN(n)
	visited[cur] = true
	visitedCount++
	threshold := n / 3
	if threshold < 1 {
		threshold = 1
	}

	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("Phase 1 (Aldous-Broder): start at cell #%d; switch at %d/%d.", cur, threshold, n),
		ActiveCell: IntPtr(cur),
		CellMarks:  []PolyCellMark{{Cell: cur, State: StateVisited}},
	})

	for visitedCount < threshold {
		adj := g.Adj[cur]
		chosen := adj[rng.IntN(len(adj))]
		if !visited[chosen.Neighbor] {
			g.CarveEdge(chosen.EdgeID)
			visited[chosen.Neighbor] = true
			visitedCount++
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("AB phase: discovered cell #%d (%d/%d).", chosen.Neighbor, visitedCount, threshold),
				ActiveCell: IntPtr(chosen.Neighbor),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: chosen.Neighbor, State: StateVisited}},
			})
		}
		cur = chosen.Neighbor
	}

	rec.Record(Step{
		Kind:       StepHunt,
		Message:    fmt.Sprintf("Phase switch at %d/%d! Starting Wilson's loop-erased walks.", visitedCount, n),
		ActiveCell: IntPtr(cur),
	})

	order := make([]int, 0, n)
	for i := 0; i < n; i++ {
		if !visited[i] {
			order = append(order, i)
		}
	}
	rng.Shuffle(len(order), func(i, j int) {
		order[i], order[j] = order[j], order[i]
	})

	const maxWalkTraceSteps = 5000
	for _, start := range order {
		if visitedCount == n {
			break
		}
		if visited[start] {
			continue
		}

		walkPath := []int{start}
		walkEdges := make([]int, 0, 16)
		walkIdx := map[int]int{start: 0}
		rec.Record(Step{
			Kind:       StepWalk,
			Message:    fmt.Sprintf("Wilson phase: walk from cell #%d (%d left).", start, n-visitedCount),
			ActiveCell: IntPtr(start),
			CellMarks:  []PolyCellMark{{Cell: start, State: StateWalk}},
		})

		for {
			cur := walkPath[len(walkPath)-1]
			adj := g.Adj[cur]
			chosen := adj[rng.IntN(len(adj))]
			next := chosen.Neighbor

			if visited[next] {
				walkEdges = append(walkEdges, chosen.EdgeID)
				for i, cid := range walkPath {
					eid := walkEdges[i]
					g.CarveEdge(eid)
					visited[cid] = true
					visitedCount++
					kind := StepCarve
					if i == 0 {
						kind = StepCommitWalk
					}
					rec.Record(Step{
						Kind:       kind,
						Message:    fmt.Sprintf("Wilson commit: cell #%d (%d/%d).", cid, visitedCount, n),
						ActiveCell: IntPtr(cid),
						EdgeOp:     &EdgeOp{EdgeID: eid, Open: true},
						CellMarks:  []PolyCellMark{{Cell: cid, State: StateVisited}},
					})
				}
				break
			}

			if idx, inWalk := walkIdx[next]; inWalk {
				erased := make([]int, len(walkPath)-(idx+1))
				copy(erased, walkPath[idx+1:])
				marks := make([]PolyCellMark, len(erased))
				for i, cid := range erased {
					delete(walkIdx, cid)
					marks[i] = PolyCellMark{Cell: cid, State: StateUnvisited}
				}
				walkPath = walkPath[:idx+1]
				walkEdges = walkEdges[:idx]
				rec.Record(Step{
					Kind:           StepEraseLoop,
					Message:        fmt.Sprintf("Wilson loop erased at cell #%d (%d cells).", next, len(erased)),
					ActiveCell:     IntPtr(next),
					CellMarks:      marks,
					HighlightCells: erased,
				})
				continue
			}

			walkIdx[next] = len(walkPath)
			walkPath = append(walkPath, next)
			walkEdges = append(walkEdges, chosen.EdgeID)
			if rec.Len() < maxWalkTraceSteps || len(walkPath)%4 == 0 {
				rec.Record(Step{
					Kind:       StepWalk,
					Message:    fmt.Sprintf("Wilson walk to cell #%d (len %d).", next, len(walkPath)),
					ActiveCell: IntPtr(next),
					CellMarks:  []PolyCellMark{{Cell: next, State: StateWalk}},
				})
			} else {
				rec.Record(Step{
					Kind:      StepWalk,
					Message:   fmt.Sprintf("Wilson walk to cell #%d (len %d).", next, len(walkPath)),
					CellMarks: []PolyCellMark{{Cell: next, State: StateWalk}},
				})
			}
		}
	}

	rec.Record(Step{Kind: StepComplete, Message: "Houston's complete across polygonal graph."})
	return rec.Steps()
}
