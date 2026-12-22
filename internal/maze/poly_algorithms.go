package maze

import (
	"fmt"
	"math/rand/v2"
)

// runPolyAlgorithm dispatches one of the 11 topology-agnostic maze algorithms
// directly over an arbitrary planar PolyGraph (Hex, Cairo Pentagon, Triangle, Polar).
func runPolyAlgorithm(algoID string, g *PolyGraph, rng *rand.Rand) (initialOpen []bool, initialStates []CellState, steps []Step, err error) {
	if algoID == "origin_shift" {
		initialOpen, initialStates, steps = generatePolyOriginShift(g, rng)
		return initialOpen, initialStates, steps, nil
	}

	initialOpen = g.SnapshotOpen()
	switch algoID {
	case "dfs":
		return initialOpen, nil, generatePolyDFS(g, rng), nil
	case "kruskal":
		return initialOpen, nil, generatePolyKruskal(g, rng), nil
	case "prim":
		return initialOpen, nil, generatePolyPrim(g, rng), nil
	case "wilson":
		return initialOpen, nil, generatePolyWilson(g, rng), nil
	case "aldous_broder":
		return initialOpen, nil, generatePolyAldousBroder(g, rng), nil
	case "hunt_and_kill":
		return initialOpen, nil, generatePolyHuntAndKill(g, rng), nil
	case "growing_tree":
		return initialOpen, nil, generatePolyGrowingTree(g, rng), nil
	case "noise_mst":
		return initialOpen, nil, generatePolyNoiseMST(g, rng), nil
	case "voronoi_crystal":
		return initialOpen, nil, generatePolyVoronoiCrystal(g, rng), nil
	case "houston":
		return initialOpen, nil, generatePolyHouston(g, rng), nil
	default:
		return nil, nil, nil, fmt.Errorf("algorithm %q only supports the square grid topology", algoID)
	}
}

func generatePolyDFS(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n * 2)
	visited := make([]bool, n)
	stack := make([]int, 0, n)

	start := rng.IntN(n)
	visited[start] = true
	stack = append(stack, start)
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("Start DFS at cell #%d (stack depth 1).", start),
		ActiveCell: IntPtr(start),
		CellMarks:  []PolyCellMark{{Cell: start, State: StateVisited}},
	})

	unvisited := make([]PolyAdj, 0, 8)
	for len(stack) > 0 {
		cur := stack[len(stack)-1]
		unvisited = unvisited[:0]
		for _, a := range g.Adj[cur] {
			if !visited[a.Neighbor] {
				unvisited = append(unvisited, a)
			}
		}
		if len(unvisited) > 0 {
			chosen := unvisited[rng.IntN(len(unvisited))]
			g.CarveEdge(chosen.EdgeID)
			visited[chosen.Neighbor] = true
			stack = append(stack, chosen.Neighbor)
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("Carve cell #%d → #%d (stack depth %d).", cur, chosen.Neighbor, len(stack)),
				ActiveCell: IntPtr(chosen.Neighbor),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: chosen.Neighbor, State: StateVisited}},
			})
			continue
		}
		stack = stack[:len(stack)-1]
		var active *int
		if len(stack) > 0 {
			active = IntPtr(stack[len(stack)-1])
		}
		rec.Record(Step{
			Kind:       StepBacktrack,
			Message:    fmt.Sprintf("Backtrack from cell #%d (stack depth %d).", cur, len(stack)),
			ActiveCell: active,
			CellMarks:  []PolyCellMark{{Cell: cur, State: StateFinalized}},
		})
	}

	rec.Record(Step{Kind: StepComplete, Message: fmt.Sprintf("DFS complete across all %d polygonal cells.", n)})
	return rec.Steps()
}

func generatePolyKruskal(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n)
	internal := make([]int, 0, len(g.Edges))
	for i := range g.Edges {
		if g.Edges[i].B != -1 {
			internal = append(internal, i)
		}
	}
	rng.Shuffle(len(internal), func(i, j int) {
		internal[i], internal[j] = internal[j], internal[i]
	})

	ds := NewDisjointSet(n)
	target := n - 1
	carved := 0
	for _, eid := range internal {
		e := g.Edges[eid]
		if ds.Union(e.A, e.B) {
			g.CarveEdge(eid)
			carved++
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("Merge sets across cell #%d — #%d (%d/%d passages).", e.A, e.B, carved, target),
				ActiveCell: IntPtr(e.B),
				EdgeOp:     &EdgeOp{EdgeID: eid, Open: true},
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

	rec.Record(Step{Kind: StepComplete, Message: fmt.Sprintf("Kruskal's complete: %d polygonal cells merged into one tree.", n)})
	return rec.Steps()
}

func generatePolyPrim(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n * 2)
	visited := make([]bool, n)
	inFrontier := make([]bool, n)
	frontier := make([]int, 0, n)

	addFrontier := func(cid int) []PolyCellMark {
		var marks []PolyCellMark
		for _, a := range g.Adj[cid] {
			if !visited[a.Neighbor] && !inFrontier[a.Neighbor] {
				inFrontier[a.Neighbor] = true
				frontier = append(frontier, a.Neighbor)
				marks = append(marks, PolyCellMark{Cell: a.Neighbor, State: StateFrontier})
			}
		}
		return marks
	}

	seed := rng.IntN(n)
	visited[seed] = true
	marks := append([]PolyCellMark{{Cell: seed, State: StateVisited}}, addFrontier(seed)...)
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("Seed Prim's at cell #%d (%d frontier cells).", seed, len(frontier)),
		ActiveCell: IntPtr(seed),
		CellMarks:  marks,
	})

	adjVisited := make([]PolyAdj, 0, 8)
	for len(frontier) > 0 {
		pick := rng.IntN(len(frontier))
		cur := frontier[pick]
		last := len(frontier) - 1
		frontier[pick] = frontier[last]
		frontier = frontier[:last]
		inFrontier[cur] = false
		visited[cur] = true

		adjVisited = adjVisited[:0]
		for _, a := range g.Adj[cur] {
			if visited[a.Neighbor] {
				adjVisited = append(adjVisited, a)
			}
		}
		chosen := adjVisited[rng.IntN(len(adjVisited))]
		g.CarveEdge(chosen.EdgeID)

		stepMarks := append([]PolyCellMark{{Cell: cur, State: StateVisited}}, addFrontier(cur)...)
		rec.Record(Step{
			Kind:       StepCarve,
			Message:    fmt.Sprintf("Connect frontier cell #%d to #%d (frontier: %d).", cur, chosen.Neighbor, len(frontier)),
			ActiveCell: IntPtr(cur),
			EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
			CellMarks:  stepMarks,
		})
	}

	rec.Record(Step{Kind: StepComplete, Message: "Prim's complete: all polygonal cells connected."})
	return rec.Steps()
}

func generatePolyWilson(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n * 4)
	visited := make([]bool, n)
	remaining := n

	seed := rng.IntN(n)
	visited[seed] = true
	remaining--
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("Seed Wilson's spanning tree at cell #%d.", seed),
		ActiveCell: IntPtr(seed),
		CellMarks:  []PolyCellMark{{Cell: seed, State: StateVisited}},
	})

	order := make([]int, 0, n)
	for i := 0; i < n; i++ {
		if i != seed {
			order = append(order, i)
		}
	}
	rng.Shuffle(len(order), func(i, j int) {
		order[i], order[j] = order[j], order[i]
	})

	const maxWalkTraceSteps = 5000
	for _, start := range order {
		if remaining == 0 {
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
			Message:    fmt.Sprintf("Begin loop-erased walk at cell #%d (%d remaining).", start, remaining),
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
					remaining--
					kind := StepCarve
					if i == 0 {
						kind = StepCommitWalk
					}
					rec.Record(Step{
						Kind:       kind,
						Message:    fmt.Sprintf("Commit walk edge from cell #%d (%d remaining).", cid, remaining),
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
					Message:        fmt.Sprintf("Loop detected at cell #%d! Erased %d cells.", next, len(erased)),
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
					Message:    fmt.Sprintf("Walk to cell #%d (walk length %d).", next, len(walkPath)),
					ActiveCell: IntPtr(next),
					CellMarks:  []PolyCellMark{{Cell: next, State: StateWalk}},
				})
			} else {
				rec.Record(Step{
					Kind:      StepWalk,
					Message:   fmt.Sprintf("Walk to cell #%d (walk length %d).", next, len(walkPath)),
					CellMarks: []PolyCellMark{{Cell: next, State: StateWalk}},
				})
			}
		}
	}

	rec.Record(Step{Kind: StepComplete, Message: "Wilson's complete: uniform spanning tree on polygonal graph."})
	return rec.Steps()
}

func generatePolyAldousBroder(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n * 4)
	visited := make([]bool, n)
	remaining := n

	cur := rng.IntN(n)
	visited[cur] = true
	remaining--
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("Start Aldous-Broder at cell #%d (%d unvisited).", cur, remaining),
		ActiveCell: IntPtr(cur),
		CellMarks:  []PolyCellMark{{Cell: cur, State: StateVisited}},
	})

	const maxUncompressedSteps = 6000
	walkMoves := 0
	skipped := 0
	for remaining > 0 {
		adj := g.Adj[cur]
		chosen := adj[rng.IntN(len(adj))]
		next := chosen.Neighbor
		walkMoves++

		if !visited[next] {
			g.CarveEdge(chosen.EdgeID)
			visited[next] = true
			remaining--
			msg := fmt.Sprintf("Discovered cell #%d — carved! (%d unvisited).", next, remaining)
			if skipped > 0 {
				msg = fmt.Sprintf("After %d wandering steps, discovered cell #%d (%d unvisited).", skipped, next, remaining)
				skipped = 0
			}
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    msg,
				ActiveCell: IntPtr(next),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: next, State: StateVisited}},
			})
		} else if rec.Len() < maxUncompressedSteps {
			rec.Record(Step{
				Kind:       StepWalk,
				Message:    fmt.Sprintf("Walk to visited cell #%d (%d unvisited).", next, remaining),
				ActiveCell: IntPtr(next),
			})
		} else {
			skipped++
		}
		cur = next
	}

	rec.Record(Step{Kind: StepComplete, Message: fmt.Sprintf("Aldous-Broder complete in %d random walk steps.", walkMoves)})
	return rec.Steps()
}

func generatePolyHuntAndKill(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n * 2)
	visited := make([]bool, n)

	cur := rng.IntN(n)
	visited[cur] = true
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("Start Hunt-and-Kill at cell #%d.", cur),
		ActiveCell: IntPtr(cur),
		CellMarks:  []PolyCellMark{{Cell: cur, State: StateVisited}},
	})

	unvisited := make([]PolyAdj, 0, 8)
	visitedAdj := make([]PolyAdj, 0, 8)
	for {
		unvisited = unvisited[:0]
		for _, a := range g.Adj[cur] {
			if !visited[a.Neighbor] {
				unvisited = append(unvisited, a)
			}
		}
		if len(unvisited) > 0 {
			chosen := unvisited[rng.IntN(len(unvisited))]
			g.CarveEdge(chosen.EdgeID)
			visited[chosen.Neighbor] = true
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("Kill phase: carve cell #%d → #%d.", cur, chosen.Neighbor),
				ActiveCell: IntPtr(chosen.Neighbor),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: chosen.Neighbor, State: StateVisited}},
			})
			cur = chosen.Neighbor
			continue
		}

		// Hunt phase: scan cells in order for the first unvisited cell bordering the tree.
		found := false
		for cid := 0; cid < n; cid++ {
			if visited[cid] {
				continue
			}
			visitedAdj = visitedAdj[:0]
			for _, a := range g.Adj[cid] {
				if visited[a.Neighbor] {
					visitedAdj = append(visitedAdj, a)
				}
			}
			if len(visitedAdj) > 0 {
				chosen := visitedAdj[rng.IntN(len(visitedAdj))]
				rec.Record(Step{
					Kind:           StepHunt,
					Message:        fmt.Sprintf("Hunt phase found cell #%d bordering cell #%d.", cid, chosen.Neighbor),
					ActiveCell:     IntPtr(cid),
					HighlightCells: []int{cid, chosen.Neighbor},
					CellMarks:      []PolyCellMark{{Cell: cid, State: StateHunt}},
				})
				g.CarveEdge(chosen.EdgeID)
				visited[cid] = true
				rec.Record(Step{
					Kind:       StepCarve,
					Message:    fmt.Sprintf("Resume Kill phase: connect cell #%d to #%d.", cid, chosen.Neighbor),
					ActiveCell: IntPtr(cid),
					EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
					CellMarks:  []PolyCellMark{{Cell: cid, State: StateVisited}},
				})
				cur = cid
				found = true
				break
			}
		}
		if !found {
			break
		}
	}

	rec.Record(Step{Kind: StepComplete, Message: "Hunt-and-Kill complete across all polygonal cells."})
	return rec.Steps()
}

func generatePolyGrowingTree(g *PolyGraph, rng *rand.Rand) []Step {
	n := len(g.Cells)
	rec := NewStepRecorder(n * 2)
	visited := make([]bool, n)
	active := make([]int, 0, n)

	start := rng.IntN(n)
	visited[start] = true
	active = append(active, start)
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("Start Growing Tree (50/50) at cell #%d.", start),
		ActiveCell: IntPtr(start),
		CellMarks:  []PolyCellMark{{Cell: start, State: StateFrontier}},
	})

	unvisited := make([]PolyAdj, 0, 8)
	for len(active) > 0 {
		idx := len(active) - 1
		strategy := "newest (DFS)"
		if rng.IntN(2) == 1 {
			idx = rng.IntN(len(active))
			strategy = "random (Prim)"
		}
		cur := active[idx]
		unvisited = unvisited[:0]
		for _, a := range g.Adj[cur] {
			if !visited[a.Neighbor] {
				unvisited = append(unvisited, a)
			}
		}
		if len(unvisited) > 0 {
			chosen := unvisited[rng.IntN(len(unvisited))]
			g.CarveEdge(chosen.EdgeID)
			visited[chosen.Neighbor] = true
			active = append(active, chosen.Neighbor)
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("Pick %s #%d, carve to #%d (active: %d).", strategy, cur, chosen.Neighbor, len(active)),
				ActiveCell: IntPtr(chosen.Neighbor),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: chosen.Neighbor, State: StateFrontier}},
			})
			continue
		}

		last := len(active) - 1
		active[idx] = active[last]
		active = active[:last]
		var nextActive *int
		if len(active) > 0 {
			nextActive = IntPtr(active[len(active)-1])
		}
		rec.Record(Step{
			Kind:       StepBacktrack,
			Message:    fmt.Sprintf("Finalize cell #%d (active: %d).", cur, len(active)),
			ActiveCell: nextActive,
			CellMarks:  []PolyCellMark{{Cell: cur, State: StateVisited}},
		})
	}

	rec.Record(Step{Kind: StepComplete, Message: "Growing Tree complete across all polygonal cells."})
	return rec.Steps()
}
