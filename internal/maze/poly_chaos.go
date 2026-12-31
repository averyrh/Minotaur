package maze

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"

	"minotaur/internal/noisefx"
)

func partitionPolyVoronoi(g *PolyGraph, targetZones int, rng *rand.Rand) ([]int, []int) {
	n := len(g.Cells)
	owner := make([]int, n)
	for i := range owner {
		owner[i] = -1
	}

	// Pick well-spaced seed cells via jittered farthest-point sampling on cell centroids.
	seeds := make([]int, 0, targetZones)
	seeds = append(seeds, rng.IntN(n))

	for len(seeds) < targetZones {
		bestScore := -1.0
		bestCell := 0
		for cid, cell := range g.Cells {
			minDistSq := math.Inf(1)
			for _, sid := range seeds {
				sc := g.Cells[sid].Center
				dx := cell.Center.X - sc.X
				dy := cell.Center.Y - sc.Y
				d2 := dx*dx + dy*dy
				if g.Is3D || g.Is4D {
					dz := g.CenterZ[cid] - g.CenterZ[sid]
					d2 += dz * dz
				}
				if g.Is4D {
					dt := g.CenterT[cid] - g.CenterT[sid]
					d2 += dt * dt
				}
				if d2 < minDistSq {
					minDistSq = d2
				}
			}
			if minDistSq == 0 {
				continue
			}
			score := minDistSq * (0.72 + 0.56*rng.Float64())
			if score > bestScore {
				bestScore = score
				bestCell = cid
			}
		}
		seeds = append(seeds, bestCell)
	}

	sort.Slice(seeds, func(i, j int) bool {
		ci := g.Cells[seeds[i]].Center
		cj := g.Cells[seeds[j]].Center
		if math.Abs(ci.Y-cj.Y) > 1e-4 {
			return ci.Y < cj.Y
		}
		if math.Abs(ci.X-cj.X) > 1e-4 {
			return ci.X < cj.X
		}
		return seeds[i] < seeds[j]
	})

	frontiers := make([][]int, len(seeds))
	zoneSizes := make([]int, len(seeds))
	claimed := 0

	for z, sid := range seeds {
		owner[sid] = z
		zoneSizes[z] = 1
		claimed++
		for _, a := range g.Adj[sid] {
			if owner[a.Neighbor] == -1 {
				frontiers[z] = append(frontiers[z], a.Neighbor)
			}
		}
	}

	activeZones := make([]int, 0, len(seeds))
	for claimed < n {
		activeZones = activeZones[:0]
		for z := range frontiers {
			if len(frontiers[z]) > 0 {
				activeZones = append(activeZones, z)
			}
		}
		if len(activeZones) == 0 {
			break
		}

		z := activeZones[rng.IntN(len(activeZones))]
		if len(activeZones) > 1 {
			alt := activeZones[rng.IntN(len(activeZones))]
			if zoneSizes[alt] < zoneSizes[z] {
				z = alt
			}
		}

		f := frontiers[z]
		var pick int
		if rng.IntN(100) < 65 {
			window := max(1, len(f)/3)
			pick = rng.IntN(window)
		} else {
			pick = rng.IntN(len(f))
		}
		cid := f[pick]
		f[pick] = f[len(f)-1]
		frontiers[z] = f[:len(f)-1]

		if owner[cid] != -1 {
			continue
		}
		owner[cid] = z
		zoneSizes[z]++
		claimed++

		for _, a := range g.Adj[cid] {
			if owner[a.Neighbor] == -1 {
				frontiers[z] = append(frontiers[z], a.Neighbor)
			}
		}
	}

	return owner, seeds
}

func buildPolyZoneAdjacency(g *PolyGraph, owner []int, numZones int) [][]int {
	seen := make([]map[int]bool, numZones)
	for i := range seen {
		seen[i] = make(map[int]bool)
	}
	for _, e := range g.Edges {
		if e.B == -1 {
			continue
		}
		oa, ob := owner[e.A], owner[e.B]
		if oa != ob {
			seen[oa][ob] = true
			seen[ob][oa] = true
		}
	}

	adj := make([][]int, numZones)
	for z := 0; z < numZones; z++ {
		nbs := make([]int, 0, len(seen[z]))
		for nb := range seen[z] {
			nbs = append(nbs, nb)
		}
		sort.Ints(nbs)
		adj[z] = nbs
	}
	return adj
}

func generatePolyChaos(topology string, g *PolyGraph, rng *rand.Rand, opts *ChaosOptions) (
	initialOpen []bool,
	initialStates []CellState,
	steps []Step,
	zones []ZoneInfo,
	cellZones []int,
	layout string,
	err error,
) {
	n := len(g.Cells)
	cfg, err := resolveChaosConfig(topology, n, opts, rng)
	if err != nil {
		return nil, nil, nil, nil, nil, "", err
	}

	initialOpen = g.SnapshotOpen()
	rec := NewStepRecorder(n * 3)

	owner, seeds := partitionPolyVoronoi(g, cfg.numZones, rng)
	numZones := len(seeds)

	zoneCells := make([][]int, numZones)
	for cid := 0; cid < n; cid++ {
		z := owner[cid]
		zoneCells[z] = append(zoneCells[z], cid)
	}

	zoneAdj := buildPolyZoneAdjacency(g, owner, numZones)
	zoneAlgos := assignZoneAlgorithms(numZones, zoneAdj, cfg.algoPool)

	zones = make([]ZoneInfo, numZones)
	for z := 0; z < numZones; z++ {
		zones[z] = ZoneInfo{
			ID:            z,
			AlgorithmID:   zoneAlgos[z],
			AlgorithmName: chaosAlgoDisplayName(zoneAlgos[z]),
			CellCount:     len(zoneCells[z]),
		}
	}

	rec.Record(Step{
		Kind:           StepDivide,
		Message:        fmt.Sprintf("Chaos (Organic Voronoi): partitioned %d polygonal cells into %d zones.", n, numZones),
		HighlightCells: seeds,
	})

	for z := 0; z < numZones; z++ {
		algoID := zoneAlgos[z]
		tag := fmt.Sprintf("[Zone %d/%d • %s]", z+1, numZones, chaosAlgoDisplayName(algoID))
		cells := zoneCells[z]

		if len(cells) <= 1 {
			if len(cells) == 1 {
				rec.Record(Step{
					Kind:       StepVisit,
					Message:    fmt.Sprintf("%s single-cell zone #%d.", tag, cells[0]),
					ActiveCell: IntPtr(cells[0]),
					CellMarks:  []PolyCellMark{{Cell: cells[0], State: StateVisited}},
				})
			}
			continue
		}

		switch algoID {
		case "dfs":
			chaosPolyDFS(g, owner, z, cells, tag, rec, rng)
		case "kruskal":
			chaosPolyKruskal(g, owner, z, cells, tag, rec, rng)
		case "prim":
			chaosPolyPrim(g, owner, z, cells, tag, rec, rng)
		case "wilson":
			chaosPolyWilson(g, owner, z, cells, tag, rec, rng)
		case "aldous_broder":
			chaosPolyAldousBroder(g, owner, z, cells, tag, rec, rng)
		case "hunt_and_kill":
			chaosPolyHuntAndKill(g, owner, z, cells, tag, rec, rng)
		case "growing_tree":
			chaosPolyGrowingTree(g, owner, z, cells, tag, rec, rng)
		case "origin_shift":
			chaosPolyOriginShift(g, owner, z, cells, tag, rec, rng)
		case "noise_mst":
			chaosPolyNoiseMST(g, owner, z, cells, tag, rec, rng)
		case "houston":
			chaosPolyHouston(g, owner, z, cells, tag, rec, rng)
		default:
			chaosPolyDFS(g, owner, z, cells, tag, rec, rng)
		}

		settle := make([]PolyCellMark, len(cells))
		for i, cid := range cells {
			settle[i] = PolyCellMark{Cell: cid, State: StateVisited}
		}
		rec.Record(Step{
			Kind:      StepVisit,
			Message:   fmt.Sprintf("%s finished (%d cells carved).", tag, len(cells)),
			CellMarks: settle,
		})
	}

	// Phase 3: Stitch all K polygonal zones with K - 1 Kruskal bridges.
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

	ds := NewDisjointSet(numZones)
	bridges := 0
	for _, eid := range borders {
		e := g.Edges[eid]
		oa, ob := owner[e.A], owner[e.B]
		if ds.Union(oa, ob) {
			g.CarveEdge(eid)
			bridges++
			rec.Record(Step{
				Kind:       StepHunt,
				Message:    fmt.Sprintf("Bridge %d/%d: connect Zone %d (%s) & Zone %d (%s).", bridges, numZones-1, oa+1, zones[oa].AlgorithmName, ob+1, zones[ob].AlgorithmName),
				ActiveCell: IntPtr(e.A),
				EdgeOp:     &EdgeOp{EdgeID: eid, Open: true},
				CellMarks:  []PolyCellMark{{Cell: e.A, State: StateFrontier}, {Cell: e.B, State: StateFrontier}},
			})
			if bridges == numZones-1 {
				break
			}
		}
	}

	finalMarks := make([]PolyCellMark, n)
	for cid := 0; cid < n; cid++ {
		finalMarks[cid] = PolyCellMark{Cell: cid, State: StateVisited}
	}
	distinctAlgos := make(map[string]bool, numZones)
	for _, z := range zones {
		distinctAlgos[z.AlgorithmID] = true
	}
	rec.Record(Step{
		Kind:      StepComplete,
		Message:   fmt.Sprintf("Chaos complete (Organic Voronoi): %d zones across %d algorithms joined by %d bridges.", numZones, len(distinctAlgos), bridges),
		CellMarks: finalMarks,
	})

	return initialOpen, nil, rec.Steps(), zones, owner, cfg.layout, nil
}

// --- Polygonal Zone-Restricted Sub-Algorithms ---

// polyZoneNeighborsInto writes same-zone neighbors of cid into buf when capacity allows.
// Max degree across all 2D/3D/4D topologies is 10 (Hex4D), so a [12]PolyAdj stack
// buffer is always allocation-free.
func polyZoneNeighborsInto(g *PolyGraph, owner []int, zoneID int, cid int, buf *[12]PolyAdj) []PolyAdj {
	n := 0
	adj := g.Adj[cid]
	if len(adj) <= len(buf) {
		for _, a := range adj {
			if owner[a.Neighbor] == zoneID {
				buf[n] = a
				n++
			}
		}
		return buf[:n]
	}
	out := make([]PolyAdj, 0, len(adj))
	for _, a := range adj {
		if owner[a.Neighbor] == zoneID {
			out = append(out, a)
		}
	}
	return out
}

func chaosPolyDFS(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, len(g.Cells))
	start := cells[rng.IntN(len(cells))]
	visited[start] = true
	stack := make([]int, 0, len(cells))
	stack = append(stack, start)

	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("%s start at cell #%d.", tag, start),
		ActiveCell: IntPtr(start),
		CellMarks:  []PolyCellMark{{Cell: start, State: StateVisited}},
	})

	var nbrBuf [12]PolyAdj
	unvisited := make([]PolyAdj, 0, 12)
	for len(stack) > 0 {
		cur := stack[len(stack)-1]
		unvisited = unvisited[:0]
		for _, a := range polyZoneNeighborsInto(g, owner, zoneID, cur, &nbrBuf) {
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
				Message:    fmt.Sprintf("%s carve #%d → #%d.", tag, cur, chosen.Neighbor),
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
			Message:    fmt.Sprintf("%s backtrack from #%d.", tag, cur),
			ActiveCell: active,
			CellMarks:  []PolyCellMark{{Cell: cur, State: StateFinalized}},
		})
	}
}

func chaosPolyKruskal(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	localIdx := make(map[int]int, len(cells))
	for i, cid := range cells {
		localIdx[cid] = i
	}

	edges := make([]int, 0, len(cells)*3)
	for _, cid := range cells {
		for _, a := range g.Adj[cid] {
			if a.Neighbor > cid && owner[a.Neighbor] == zoneID {
				edges = append(edges, a.EdgeID)
			}
		}
	}
	rng.Shuffle(len(edges), func(i, j int) {
		edges[i], edges[j] = edges[j], edges[i]
	})

	ds := NewDisjointSet(len(cells))
	target := len(cells) - 1
	carved := 0
	for _, eid := range edges {
		e := g.Edges[eid]
		if ds.Union(localIdx[e.A], localIdx[e.B]) {
			g.CarveEdge(eid)
			carved++
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("%s merge #%d — #%d (%d/%d).", tag, e.A, e.B, carved, target),
				ActiveCell: IntPtr(e.B),
				EdgeOp:     &EdgeOp{EdgeID: eid, Open: true},
				CellMarks:  []PolyCellMark{{Cell: e.A, State: StateVisited}, {Cell: e.B, State: StateVisited}},
			})
			if carved == target {
				break
			}
		}
	}
}

func chaosPolyPrim(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	n := len(g.Cells)
	visited := make([]bool, n)
	inFrontier := make([]bool, n)
	frontier := make([]int, 0, len(cells))

	var nbrBuf [12]PolyAdj
	addFrontier := func(cid int) []PolyCellMark {
		var marks []PolyCellMark
		for _, a := range polyZoneNeighborsInto(g, owner, zoneID, cid, &nbrBuf) {
			if !visited[a.Neighbor] && !inFrontier[a.Neighbor] {
				inFrontier[a.Neighbor] = true
				frontier = append(frontier, a.Neighbor)
				marks = append(marks, PolyCellMark{Cell: a.Neighbor, State: StateFrontier})
			}
		}
		return marks
	}

	seed := cells[rng.IntN(len(cells))]
	visited[seed] = true
	marks := append([]PolyCellMark{{Cell: seed, State: StateVisited}}, addFrontier(seed)...)
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("%s seed at cell #%d.", tag, seed),
		ActiveCell: IntPtr(seed),
		CellMarks:  marks,
	})

	adjVisited := make([]PolyAdj, 0, 12)
	for len(frontier) > 0 {
		pick := rng.IntN(len(frontier))
		cur := frontier[pick]
		frontier[pick] = frontier[len(frontier)-1]
		frontier = frontier[:len(frontier)-1]
		inFrontier[cur] = false
		visited[cur] = true

		adjVisited = adjVisited[:0]
		for _, a := range polyZoneNeighborsInto(g, owner, zoneID, cur, &nbrBuf) {
			if visited[a.Neighbor] {
				adjVisited = append(adjVisited, a)
			}
		}
		chosen := adjVisited[rng.IntN(len(adjVisited))]
		g.CarveEdge(chosen.EdgeID)

		stepMarks := append([]PolyCellMark{{Cell: cur, State: StateVisited}}, addFrontier(cur)...)
		rec.Record(Step{
			Kind:       StepCarve,
			Message:    fmt.Sprintf("%s connect #%d → #%d.", tag, cur, chosen.Neighbor),
			ActiveCell: IntPtr(cur),
			EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
			CellMarks:  stepMarks,
		})
	}
}

func chaosPolyWilson(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, len(g.Cells))
	remaining := len(cells)

	seed := cells[rng.IntN(len(cells))]
	visited[seed] = true
	remaining--
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("%s seed spanning tree at #%d.", tag, seed),
		ActiveCell: IntPtr(seed),
		CellMarks:  []PolyCellMark{{Cell: seed, State: StateVisited}},
	})

	order := make([]int, len(cells))
	copy(order, cells)
	rng.Shuffle(len(order), func(i, j int) {
		order[i], order[j] = order[j], order[i]
	})

	walkBudget := max(80, len(cells)*3)
	walkLogged := 0
	walkIdx := make([]int, len(g.Cells))
	for i := range walkIdx {
		walkIdx[i] = -1
	}
	walkPath := make([]int, 0, 32)
	walkEdges := make([]int, 0, 32)
	var nbrBuf [12]PolyAdj

	for _, start := range order {
		if remaining == 0 {
			break
		}
		if visited[start] {
			continue
		}

		walkPath = walkPath[:0]
		walkPath = append(walkPath, start)
		walkEdges = walkEdges[:0]
		walkIdx[start] = 0
		if walkLogged < walkBudget {
			walkLogged++
			rec.Record(Step{
				Kind:       StepWalk,
				Message:    fmt.Sprintf("%s walk from #%d.", tag, start),
				ActiveCell: IntPtr(start),
				CellMarks:  []PolyCellMark{{Cell: start, State: StateWalk}},
			})
		}

		for {
			cur := walkPath[len(walkPath)-1]
			adj := polyZoneNeighborsInto(g, owner, zoneID, cur, &nbrBuf)
			chosen := adj[rng.IntN(len(adj))]
			next := chosen.Neighbor

			if visited[next] {
				for _, cid := range walkPath {
					walkIdx[cid] = -1
				}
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
						Message:    fmt.Sprintf("%s commit #%d (%d left).", tag, cid, remaining),
						ActiveCell: IntPtr(cid),
						EdgeOp:     &EdgeOp{EdgeID: eid, Open: true},
						CellMarks:  []PolyCellMark{{Cell: cid, State: StateVisited}},
					})
				}
				break
			}

			if idx := walkIdx[next]; idx != -1 {
				erased := make([]int, len(walkPath)-(idx+1))
				copy(erased, walkPath[idx+1:])
				marks := make([]PolyCellMark, len(erased))
				for i, cid := range erased {
					walkIdx[cid] = -1
					marks[i] = PolyCellMark{Cell: cid, State: StateUnvisited}
				}
				walkPath = walkPath[:idx+1]
				walkEdges = walkEdges[:idx]
				if walkLogged < walkBudget {
					walkLogged++
					rec.Record(Step{
						Kind:           StepEraseLoop,
						Message:        fmt.Sprintf("%s loop erased at #%d (%d cells).", tag, next, len(erased)),
						ActiveCell:     IntPtr(next),
						CellMarks:      marks,
						HighlightCells: erased,
					})
				}
				continue
			}

			walkIdx[next] = len(walkPath)
			walkPath = append(walkPath, next)
			walkEdges = append(walkEdges, chosen.EdgeID)
			if walkLogged < walkBudget {
				walkLogged++
				rec.Record(Step{
					Kind:       StepWalk,
					Message:    fmt.Sprintf("%s walk to #%d.", tag, next),
					ActiveCell: IntPtr(next),
					CellMarks:  []PolyCellMark{{Cell: next, State: StateWalk}},
				})
			}
		}
	}
}

func chaosPolyAldousBroder(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, len(g.Cells))
	remaining := len(cells)

	cur := cells[rng.IntN(len(cells))]
	visited[cur] = true
	remaining--
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("%s start walk at #%d.", tag, cur),
		ActiveCell: IntPtr(cur),
		CellMarks:  []PolyCellMark{{Cell: cur, State: StateVisited}},
	})

	walkBudget := max(60, len(cells)*2)
	walkLogged := 0
	var nbrBuf [12]PolyAdj
	for remaining > 0 {
		adj := polyZoneNeighborsInto(g, owner, zoneID, cur, &nbrBuf)
		chosen := adj[rng.IntN(len(adj))]
		if !visited[chosen.Neighbor] {
			g.CarveEdge(chosen.EdgeID)
			visited[chosen.Neighbor] = true
			remaining--
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("%s discovered #%d (%d left).", tag, chosen.Neighbor, remaining),
				ActiveCell: IntPtr(chosen.Neighbor),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: chosen.Neighbor, State: StateVisited}},
			})
		} else if walkLogged < walkBudget {
			walkLogged++
			rec.Record(Step{
				Kind:       StepWalk,
				Message:    fmt.Sprintf("%s wander to #%d.", tag, chosen.Neighbor),
				ActiveCell: IntPtr(chosen.Neighbor),
			})
		}
		cur = chosen.Neighbor
	}
}

func chaosPolyHuntAndKill(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, len(g.Cells))
	cur := cells[rng.IntN(len(cells))]
	visited[cur] = true
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("%s start kill walk at #%d.", tag, cur),
		ActiveCell: IntPtr(cur),
		CellMarks:  []PolyCellMark{{Cell: cur, State: StateVisited}},
	})

	var nbrBuf [12]PolyAdj
	unvisited := make([]PolyAdj, 0, 12)
	visitedAdj := make([]PolyAdj, 0, 12)
	for {
		unvisited = unvisited[:0]
		for _, a := range polyZoneNeighborsInto(g, owner, zoneID, cur, &nbrBuf) {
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
				Message:    fmt.Sprintf("%s kill #%d → #%d.", tag, cur, chosen.Neighbor),
				ActiveCell: IntPtr(chosen.Neighbor),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: chosen.Neighbor, State: StateVisited}},
			})
			cur = chosen.Neighbor
			continue
		}

		found := false
		for _, cid := range cells {
			if visited[cid] {
				continue
			}
			visitedAdj = visitedAdj[:0]
			for _, a := range polyZoneNeighborsInto(g, owner, zoneID, cid, &nbrBuf) {
				if visited[a.Neighbor] {
					visitedAdj = append(visitedAdj, a)
				}
			}
			if len(visitedAdj) > 0 {
				chosen := visitedAdj[rng.IntN(len(visitedAdj))]
				g.CarveEdge(chosen.EdgeID)
				visited[cid] = true
				rec.Record(Step{
					Kind:           StepHunt,
					Message:        fmt.Sprintf("%s hunt found #%d → #%d.", tag, cid, chosen.Neighbor),
					ActiveCell:     IntPtr(cid),
					EdgeOp:         &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
					CellMarks:      []PolyCellMark{{Cell: cid, State: StateVisited}},
					HighlightCells: []int{cid, chosen.Neighbor},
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
}

func chaosPolyGrowingTree(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, len(g.Cells))
	active := make([]int, 0, len(cells))

	start := cells[rng.IntN(len(cells))]
	visited[start] = true
	active = append(active, start)
	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("%s start at #%d.", tag, start),
		ActiveCell: IntPtr(start),
		CellMarks:  []PolyCellMark{{Cell: start, State: StateFrontier}},
	})

	var nbrBuf [12]PolyAdj
	unvisited := make([]PolyAdj, 0, 12)
	for len(active) > 0 {
		idx := len(active) - 1
		if rng.IntN(2) == 1 {
			idx = rng.IntN(len(active))
		}
		cur := active[idx]

		unvisited = unvisited[:0]
		for _, a := range polyZoneNeighborsInto(g, owner, zoneID, cur, &nbrBuf) {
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
				Message:    fmt.Sprintf("%s carve #%d → #%d.", tag, cur, chosen.Neighbor),
				ActiveCell: IntPtr(chosen.Neighbor),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: chosen.Neighbor, State: StateFrontier}},
			})
			continue
		}

		active[idx] = active[len(active)-1]
		active = active[:len(active)-1]
		var nextActive *int
		if len(active) > 0 {
			nextActive = IntPtr(active[len(active)-1])
		}
		rec.Record(Step{
			Kind:       StepBacktrack,
			Message:    fmt.Sprintf("%s finalize #%d.", tag, cur),
			ActiveCell: nextActive,
			CellMarks:  []PolyCellMark{{Cell: cur, State: StateVisited}},
		})
	}
}

func chaosPolyOriginShift(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	n := len(g.Cells)
	parentEdge := make([]int, n)
	for i := range parentEdge {
		parentEdge[i] = -1
	}
	visited := make([]bool, n)

	origin := cells[rng.IntN(len(cells))]
	visited[origin] = true
	queue := make([]int, 0, len(cells))
	queue = append(queue, origin)

	initOps := make([]EdgeOp, 0, len(cells)-1)
	initMarks := make([]PolyCellMark, 0, len(cells))
	initMarks = append(initMarks, PolyCellMark{Cell: origin, State: StateVisited})

	var nbrBuf [12]PolyAdj
	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		for _, a := range polyZoneNeighborsInto(g, owner, zoneID, cur, &nbrBuf) {
			if visited[a.Neighbor] {
				continue
			}
			visited[a.Neighbor] = true
			parentEdge[a.Neighbor] = a.EdgeID
			g.CarveEdge(a.EdgeID)
			initOps = append(initOps, EdgeOp{EdgeID: a.EdgeID, Open: true})
			initMarks = append(initMarks, PolyCellMark{Cell: a.Neighbor, State: StateVisited})
			queue = append(queue, a.Neighbor)
		}
	}

	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("%s initialized spanning tree rooted at #%d.", tag, origin),
		ActiveCell: IntPtr(origin),
		EdgeOps:    initOps,
		CellMarks:  initMarks,
	})

	iterations := len(cells) * 3
	if iterations < 30 {
		iterations = 30
	}
	if iterations > 200 {
		iterations = 200
	}

	for step := 1; step <= iterations; step++ {
		adj := polyZoneNeighborsInto(g, owner, zoneID, origin, &nbrBuf)
		if len(adj) == 0 {
			break
		}
		chosen := adj[rng.IntN(len(adj))]
		next := chosen.Neighbor
		var ops []EdgeOp

		if oldEid := parentEdge[next]; oldEid != -1 {
			if oldEid != chosen.EdgeID && g.Edges[oldEid].Open {
				g.CloseEdge(oldEid)
				ops = append(ops, EdgeOp{EdgeID: oldEid, Open: false})
			}
			parentEdge[next] = -1
		}
		if !g.Edges[chosen.EdgeID].Open {
			g.CarveEdge(chosen.EdgeID)
			ops = append(ops, EdgeOp{EdgeID: chosen.EdgeID, Open: true})
		}
		parentEdge[origin] = chosen.EdgeID
		origin = next

		if len(ops) > 0 {
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("%s shift %d/%d → #%d.", tag, step, iterations, origin),
				ActiveCell: IntPtr(origin),
				EdgeOps:    ops,
			})
		}
	}
}

func chaosPolyNoiseMST(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	noiseSeed := rng.Uint64()
	scaleZ := 1.0
	scaleT := 1.0
	if g.Is4D {
		scaleZ = 5.0 / math.Max(1, g.BoundsDepth)
		scaleT = 5.0 / math.Max(1, g.BoundsT)
	} else if g.Is3D {
		scaleZ = 5.0 / math.Max(1, g.BoundsDepth)
	}
	localIdx := make(map[int]int, len(cells))
	for i, cid := range cells {
		localIdx[cid] = i
	}

	scaleX := 5.0 / math.Max(1, g.BoundsWidth)
	scaleY := 5.0 / math.Max(1, g.BoundsHeight)

	type wEdge struct {
		eid    int
		weight float64
	}
	edges := make([]wEdge, 0, len(cells)*3)
	for _, cid := range cells {
		for _, a := range g.Adj[cid] {
			if a.Neighbor <= cid || owner[a.Neighbor] != zoneID {
				continue
			}
			eid := a.EdgeID
			e := g.Edges[eid]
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
			edges = append(edges, wEdge{eid: eid, weight: elev + 0.04*rng.Float64()})
		}
	}
	sort.Slice(edges, func(i, j int) bool {
		return edges[i].weight < edges[j].weight
	})

	ds := NewDisjointSet(len(cells))
	target := len(cells) - 1
	carved := 0
	for _, we := range edges {
		e := g.Edges[we.eid]
		if ds.Union(localIdx[e.A], localIdx[e.B]) {
			g.CarveEdge(we.eid)
			carved++
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("%s carve valley #%d — #%d (elev %.2f).", tag, e.A, e.B, we.weight),
				ActiveCell: IntPtr(e.B),
				EdgeOp:     &EdgeOp{EdgeID: we.eid, Open: true},
				CellMarks:  []PolyCellMark{{Cell: e.A, State: StateVisited}, {Cell: e.B, State: StateVisited}},
			})
			if carved == target {
				break
			}
		}
	}
}

func chaosPolyHouston(g *PolyGraph, owner []int, zoneID int, cells []int, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, len(g.Cells))
	total := len(cells)
	visitedCount := 0

	cur := cells[rng.IntN(total)]
	visited[cur] = true
	visitedCount++
	threshold := max(1, total/3)

	rec.Record(Step{
		Kind:       StepVisit,
		Message:    fmt.Sprintf("%s AB phase start at #%d; switch at %d/%d.", tag, cur, threshold, total),
		ActiveCell: IntPtr(cur),
		CellMarks:  []PolyCellMark{{Cell: cur, State: StateVisited}},
	})

	var nbrBuf [12]PolyAdj
	for visitedCount < threshold {
		adj := polyZoneNeighborsInto(g, owner, zoneID, cur, &nbrBuf)
		chosen := adj[rng.IntN(len(adj))]
		if !visited[chosen.Neighbor] {
			g.CarveEdge(chosen.EdgeID)
			visited[chosen.Neighbor] = true
			visitedCount++
			rec.Record(Step{
				Kind:       StepCarve,
				Message:    fmt.Sprintf("%s AB carve → #%d (%d/%d).", tag, chosen.Neighbor, visitedCount, threshold),
				ActiveCell: IntPtr(chosen.Neighbor),
				EdgeOp:     &EdgeOp{EdgeID: chosen.EdgeID, Open: true},
				CellMarks:  []PolyCellMark{{Cell: chosen.Neighbor, State: StateVisited}},
			})
		}
		cur = chosen.Neighbor
	}

	order := make([]int, 0, total-visitedCount)
	for _, cid := range cells {
		if !visited[cid] {
			order = append(order, cid)
		}
	}
	rng.Shuffle(len(order), func(i, j int) {
		order[i], order[j] = order[j], order[i]
	})

	walkBudget := max(60, total*2)
	walkLogged := 0
	walkIdx := make([]int, len(g.Cells))
	for i := range walkIdx {
		walkIdx[i] = -1
	}
	walkPath := make([]int, 0, 32)
	walkEdges := make([]int, 0, 32)

	for _, start := range order {
		if visitedCount == total {
			break
		}
		if visited[start] {
			continue
		}

		walkPath = walkPath[:0]
		walkPath = append(walkPath, start)
		walkEdges = walkEdges[:0]
		walkIdx[start] = 0
		for {
			cur := walkPath[len(walkPath)-1]
			adj := polyZoneNeighborsInto(g, owner, zoneID, cur, &nbrBuf)
			chosen := adj[rng.IntN(len(adj))]
			next := chosen.Neighbor

			if visited[next] {
				for _, cid := range walkPath {
					walkIdx[cid] = -1
				}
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
						Message:    fmt.Sprintf("%s Wilson commit #%d (%d/%d).", tag, cid, visitedCount, total),
						ActiveCell: IntPtr(cid),
						EdgeOp:     &EdgeOp{EdgeID: eid, Open: true},
						CellMarks:  []PolyCellMark{{Cell: cid, State: StateVisited}},
					})
				}
				break
			}

			if idx := walkIdx[next]; idx != -1 {
				erased := make([]int, len(walkPath)-(idx+1))
				copy(erased, walkPath[idx+1:])
				marks := make([]PolyCellMark, len(erased))
				for i, cid := range erased {
					walkIdx[cid] = -1
					marks[i] = PolyCellMark{Cell: cid, State: StateUnvisited}
				}
				walkPath = walkPath[:idx+1]
				walkEdges = walkEdges[:idx]
				if walkLogged < walkBudget {
					walkLogged++
					rec.Record(Step{
						Kind:           StepEraseLoop,
						Message:        fmt.Sprintf("%s Wilson loop erased at #%d.", tag, next),
						ActiveCell:     IntPtr(next),
						CellMarks:      marks,
						HighlightCells: erased,
					})
				}
				continue
			}

			walkIdx[next] = len(walkPath)
			walkPath = append(walkPath, next)
			walkEdges = append(walkEdges, chosen.EdgeID)
			if walkLogged < walkBudget {
				walkLogged++
				rec.Record(Step{
					Kind:       StepWalk,
					Message:    fmt.Sprintf("%s Wilson walk to #%d.", tag, next),
					ActiveCell: IntPtr(next),
					CellMarks:  []PolyCellMark{{Cell: next, State: StateWalk}},
				})
			}
		}
	}
}
