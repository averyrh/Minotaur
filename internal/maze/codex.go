package maze

// CodexEntry documents the history, mathematical intuition, visual texture, and
// verbatim core Go implementation of one registered maze generation algorithm.
type CodexEntry struct {
	ID                  string   `json:"id"`
	Name                string   `json:"name"`
	Category            string   `json:"category"`
	PersonalityTag      string   `json:"personalityTag"`
	RecommendedTopology string   `json:"recommendedTopology"`
	Discoverer          string   `json:"discoverer"`
	YearOrEra           string   `json:"yearOrEra"`
	OriginStory         string   `json:"originStory"`
	HowItWorks          string   `json:"howItWorks"`
	BiasAndTexture      string   `json:"biasAndTexture"`
	TimeComplexity      string   `json:"timeComplexity"`
	SpaceComplexity     string   `json:"spaceComplexity"`
	Properties          []string `json:"properties"`
	CodeFile            string   `json:"codeFile"`
	CodeSymbol          string   `json:"codeSymbol"`
	CodeExplanation     string   `json:"codeExplanation"`
	CodeSnippet         string   `json:"codeSnippet"`
}

// codexByID stores authoritative Codex records keyed by AlgorithmInfo.ID.
var codexByID = map[string]CodexEntry{
	"dfs": {
		ID:                  "dfs",
		Name:                "Recursive Backtracker (DFS)",
		Category:            "Graph Traversal",
		PersonalityTag:      "Long Corridors",
		RecommendedTopology: TopologySquare,
		Discoverer:          "Charles Pierre Trémaux (classical DFS); popularized for mazes by Jamis Buck & Walter Pullen",
		YearOrEra:           "19th century (graph traversal); 1990s–2010s (maze era)",
		OriginStory:         "Depth-first search was formulated as a way to escape mazes using chalk marks (Trémaux's algorithm). Inverted into a generator, it simulates a tireless cavern explorer unspooling string as deep as possible before retreating only when trapped.",
		HowItWorks:          "Starts at a random cell, pushes it onto an explicit stack, and repeatedly carves into a random unvisited neighbor. When no unvisited neighbors remain, it pops backward until it finds a cell with an unvisited neighbor.",
		BiasAndTexture:      "Carves long, winding river corridors with low branching and relatively few dead ends—dramatic to walk in first person and easy to recognize at a glance.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Spanning Tree", "High River Factor", "Low Dead Ends", "Explicit Stack", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_dfs.go",
		CodeSymbol:          "DFSGenerator.Generate",
		CodeExplanation:     "Uses an explicit slice stack instead of recursion to avoid stack overflows on large grids. Each loop peeks the top cell, carves to a random unvisited neighbor if available, or pops and finalizes the cell on backtrack.",
		CodeSnippet: `	for len(stack) > 0 {
		cur := stack[len(stack)-1]
		unvisited = unvisited[:0]

		nNbr := grid.NeighborsInto(cur, &nbrBuf)
		for i := 0; i < nNbr; i++ {
			edge := nbrBuf[i]
			if !visited[grid.Index(edge.Coord)] {
				unvisited = append(unvisited, edge)
			}
		}

		if len(unvisited) > 0 {
			// Choose a random unvisited neighbor, carve the wall, and advance.
			chosen := unvisited[rng.IntN(len(unvisited))]
			next, _ := grid.Carve(cur, chosen.Dir)
			visited[grid.Index(next)] = true
			stack = append(stack, next)

			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Carve %s from (%d, %d) to (%d, %d) (stack depth %d).", chosen.Dir, cur.X, cur.Y, next.X, next.Y, len(stack)),
				Active:  Ptr(next),
				WallOp:  CarveOp(cur, next, chosen.Dir),
				Marks:   []CellMark{Mark(next, StateVisited)},
			})
			continue
		}

		// No unvisited neighbors left: pop and finalize this dead-end / exhausted cell.
		stack = stack[:len(stack)-1]`,
	},
	"kruskal": {
		ID:                  "kruskal",
		Name:                "Randomized Kruskal's",
		Category:            "Minimum Spanning Tree",
		PersonalityTag:      "Even Mosaic",
		RecommendedTopology: TopologyHex,
		Discoverer:          "Joseph Kruskal",
		YearOrEra:           "1956",
		OriginStory:         "Introduced in a classic 1956 paper on the shortest spanning subtree of a graph, Kruskal's algorithm became a cornerstone of procedural generation once paired with Tarjan's Union-Find structure. Shuffling all walls replaces edge weights with uniform randomness.",
		HowItWorks:          "Collects every internal wall edge (East and South per cell), shuffles them with Fisher-Yates, and tests each pair with a Disjoint Set. Whenever two cells live in different sets, it carves the wall and merges their sets.",
		BiasAndTexture:      "Completely unbiased spatially—tiny disconnected clusters sprout everywhere at once and snap together into balanced branching corridors with many short dead ends.",
		TimeComplexity:      "O(W · H · α(W · H))",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Spanning Tree", "Union-Find", "Global Growth", "Many Dead Ends", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_kruskal.go",
		CodeSymbol:          "KruskalGenerator.Generate",
		CodeExplanation:     "After shuffling all unique internal walls, Kruskal iterates through them once and uses Union-Find to skip any wall that would form a cycle, stopping immediately after carving W*H - 1 passages.",
		CodeSnippet: `	// Fisher-Yates shuffle gives every wall ordering equal probability.
	rng.Shuffle(len(edges), func(i, j int) {
		edges[i], edges[j] = edges[j], edges[i]
	})

	ds := NewDisjointSet(width * height)
	targetPassages := width*height - 1
	carved := 0

	for _, e := range edges {
		if ds.Union(grid.Index(e.a), grid.Index(e.b)) {
			grid.Carve(e.a, e.dir)
			carved++

			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Merge sets across (%d, %d) —%s→ (%d, %d) (%d/%d passages).", e.a.X, e.a.Y, e.dir, e.b.X, e.b.Y, carved, targetPassages),
				Active:  Ptr(e.b),
				WallOp:  CarveOp(e.a, e.b, e.dir),
				Marks: []CellMark{
					Mark(e.a, StateVisited),
					Mark(e.b, StateVisited),
				},
			})

			// Once W*H - 1 merges occur, all cells belong to a single spanning tree.
			if carved == targetPassages {
				break
			}
		}
	}`,
	},
	"prim": {
		ID:                  "prim",
		Name:                "Randomized Prim's",
		Category:            "Minimum Spanning Tree",
		PersonalityTag:      "Bushy Radial",
		RecommendedTopology: TopologyPolar,
		Discoverer:          "Vojtěch Jarník (1930); Robert C. Prim (1957)",
		YearOrEra:           "1930 / 1957",
		OriginStory:         "Originally discovered by Czech mathematician Vojtěch Jarník and independently rediscovered by Robert Prim, the algorithm was designed for laying minimum-cost telephone cables. Its randomized cell-frontier form grows outward like frost spreading across glass.",
		HowItWorks:          "Seeds one random cell and adds its neighbors to a frontier list. Each step swap-removes a random frontier cell, links it to a random already-visited neighbor, and enqueues its unvisited neighbors.",
		BiasAndTexture:      "Radiates outward from the seed with short, bushy branches and a high density of dead ends—visually striking on concentric polar rings and honeycomb grids.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Spanning Tree", "Frontier Expansion", "High Dead Ends", "Radial Feel", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_prim.go",
		CodeSymbol:          "PrimGenerator.Generate",
		CodeExplanation:     "Uses O(1) swap-remove on the frontier slice to draw a random boundary cell, connects it to any random already-visited neighbor, and expands the frontier outward.",
		CodeSnippet: `	for len(frontier) > 0 {
		// Swap-remove picks and deletes a random frontier cell in O(1) time.
		pick := rng.IntN(len(frontier))
		cur := frontier[pick]
		last := len(frontier) - 1
		frontier[pick] = frontier[last]
		frontier = frontier[:last]

		curIdx := grid.Index(cur)
		inFrontier[curIdx] = false
		visited[curIdx] = true

		// Gather already-visited neighbors to connect cur back into the tree.
		visitedNeighbors = visitedNeighbors[:0]
		for _, edge := range grid.Neighbors(cur) {
			if visited[grid.Index(edge.Coord)] {
				visitedNeighbors = append(visitedNeighbors, edge)
			}
		}

		chosen := visitedNeighbors[rng.IntN(len(visitedNeighbors))]
		grid.Carve(cur, chosen.Dir)

		marks := append([]CellMark{Mark(cur, StateVisited)}, addFrontier(cur)...)
		rec.Record(Step{
			Kind:    StepCarve,
			Message: fmt.Sprintf("Connect frontier cell (%d, %d) %s to (%d, %d) (frontier: %d).", cur.X, cur.Y, chosen.Dir, chosen.Coord.X, chosen.Coord.Y, len(frontier)),
			Active:  Ptr(cur),
			WallOp:  CarveOp(cur, chosen.Coord, chosen.Dir),
			Marks:   marks,
		})
	}`,
	},
	"wilson": {
		ID:                  "wilson",
		Name:                "Wilson's (Loop-Erased Walk)",
		Category:            "Uniform Spanning Tree",
		PersonalityTag:      "Pure Unbiased",
		RecommendedTopology: TopologySquare,
		Discoverer:          "David Bruce Wilson",
		YearOrEra:           "1996",
		OriginStory:         "Published in David Wilson's landmark 1996 STOC paper, loop-erased random walks solved a decades-old problem in combinatorics: how to sample a uniformly random spanning tree far faster than Aldous-Broder on most graphs. Every single valid maze occurs with identical probability.",
		HowItWorks:          "Marks one seed cell as the tree, then launches random walks from unvisited cells. Whenever a walk intersects itself, the loop is erased immediately; once it hits the tree, the surviving loop-free path is carved in.",
		BiasAndTexture:      "Mathematically zero bias—the gold standard balance between winding passages, branches, and dead ends.",
		TimeComplexity:      "O(Expected Hitting Time)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Uniform Spanning Tree", "Zero Bias", "Loop-Erased Walk", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_wilson.go",
		CodeSymbol:          "WilsonGenerator.Generate",
		CodeExplanation:     "Checks self-intersections in O(1) using the flat walkIndex array. When next is already on the current walk, every cell strictly after its prior index is truncated and marked unvisited.",
		CodeSnippet: `			// Case 2: Self-intersection! Erase everything strictly after idx.
			if idx := walkIndex[nextIdx]; idx != -1 {
				erased := make([]Coord, len(walkPath)-(idx+1))
				copy(erased, walkPath[idx+1:])
				marks := make([]CellMark, len(erased))
				for i, c := range erased {
					walkIndex[grid.Index(c)] = -1
					marks[i] = Mark(c, StateUnvisited)
				}
				walkPath = walkPath[:idx+1]

				rec.Record(Step{
					Kind:      StepEraseLoop,
					Message:   fmt.Sprintf("Loop detected at (%d, %d)! Erased %d cells from walk.", next.X, next.Y, len(erased)),
					Active:    Ptr(next),
					Marks:     marks,
					Highlight: erased,
				})
				continue
			}

			// Case 3: Extend the walk into a fresh unvisited cell.
			walkIndex[nextIdx] = len(walkPath)
			walkPath = append(walkPath, next)`,
	},
	"aldous_broder": {
		ID:                  "aldous_broder",
		Name:                "Aldous-Broder",
		Category:            "Uniform Spanning Tree",
		PersonalityTag:      "Drunkard's Walk",
		RecommendedTopology: TopologyTriangle,
		Discoverer:          "David Aldous & Andrei Broder (independently)",
		YearOrEra:           "1989 / 1990",
		OriginStory:         "Discovered independently by probabilist David Aldous and computer scientist Andrei Broder, this deceptively tiny Markov-chain proof shows that simply wandering blindly and recording each cell's first-entry edge produces an exact Uniform Spanning Tree.",
		HowItWorks:          "Wanders to a uniformly random neighbor at every step. If the neighbor is unvisited, it carves the wall and marks it visited; otherwise it keeps wandering until every cell has been seen.",
		BiasAndTexture:      "Zero directional or structural bias—identical distribution to Wilson's, achieved with the simplest imaginable rule at the cost of a long random tail.",
		TimeComplexity:      "O(Cover Time)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Uniform Spanning Tree", "Zero Bias", "Random Walk", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_aldous_broder.go",
		CodeSymbol:          "AldousBroderGenerator.Generate",
		CodeExplanation:     "Executes the authentic unbiased walk to completion, always recording every carving step while coalescing pure non-carving moves once the trace grows past 6,000 frames.",
		CodeSnippet: `	for remaining > 0 {
		nNbr := grid.NeighborsInto(cur, &nbrBuf)
		chosen := nbrBuf[rng.IntN(nNbr)]
		next := chosen.Coord
		walkMoves++

		nextIdx := grid.Index(next)
		if !visited[nextIdx] {
			// Entering a brand-new cell: always carve and always record this step.
			grid.Carve(cur, chosen.Dir)
			visited[nextIdx] = true
			remaining--

			msg := fmt.Sprintf("Discovered (%d, %d) via %s — carved! (%d unvisited, walk step %d).", next.X, next.Y, chosen.Dir, remaining, walkMoves)
			if skippedSinceLastFrame > 0 {
				msg = fmt.Sprintf("After %d wandering steps, discovered (%d, %d) via %s (%d unvisited).", skippedSinceLastFrame, next.X, next.Y, chosen.Dir, remaining)
				skippedSinceLastFrame = 0
			}

			rec.Record(Step{
				Kind:    StepCarve,
				Message: msg,
				Active:  Ptr(next),
				WallOp:  CarveOp(cur, next, chosen.Dir),
				Marks:   []CellMark{Mark(next, StateVisited)},
			})
		} else {`,
	},
	"hunt_and_kill": {
		ID:                  "hunt_and_kill",
		Name:                "Hunt-and-Kill",
		Category:            "Graph Traversal",
		PersonalityTag:      "Prowling Sweep",
		RecommendedTopology: TopologyPentagon,
		Discoverer:          "Folklore maze generation literature (popularized by Walter Pullen)",
		YearOrEra:           "1990s",
		OriginStory:         "Born as a memory-lean alternative to Recursive Backtracker on early microcomputers, Hunt-and-Kill drops the DFS stack altogether. Whenever a walk hits a dead end, it simply sweeps across the grid from top to bottom looking for a fresh foothold.",
		HowItWorks:          "Alternates between a random walk carving unvisited neighbors (Kill phase) and a row-major scan from (0, 0) for the first unvisited cell bordering a visited cell (Hunt phase).",
		BiasAndTexture:      "Long, winding corridors rivaling DFS, with a subtle top-to-bottom regularity introduced by the repeating row-major Hunt scan.",
		TimeComplexity:      "O((W · H)²)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Spanning Tree", "Stackless", "Long Corridors", "Two-Phase", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_hunt_and_kill.go",
		CodeSymbol:          "HuntAndKillGenerator.Generate",
		CodeExplanation:     "When the Kill phase runs out of unvisited neighbors, the Hunt phase scans row by row until it finds an unvisited cell touching the carved tree, links it, and resumes walking.",
		CodeSnippet: `		// === Hunt phase: scan row-major for the first unvisited cell touching the maze ===
		found := false
		for y := 0; y < height && !found; y++ {
			rowCells := make([]Coord, 0, width)
			for x := 0; x < width; x++ {
				rowCells = append(rowCells, Coord{X: x, Y: y})
			}

			for x := 0; x < width; x++ {
				candidate := Coord{X: x, Y: y}
				if visited[grid.Index(candidate)] {
					continue
				}
				visitedAdj = visitedAdj[:0]
				for _, edge := range grid.Neighbors(candidate) {
					if visited[grid.Index(edge.Coord)] {
						visitedAdj = append(visitedAdj, edge)
					}
				}
				if len(visitedAdj) > 0 {
					// Record the hunt highlight on the matching row and carve into the tree.
					rec.Record(Step{
						Kind:      StepHunt,
						Message:   fmt.Sprintf("Hunt phase found (%d, %d) on row %d bordering the maze.", candidate.X, candidate.Y, y),
						Active:    Ptr(candidate),
						Highlight: rowCells,
						Marks:     []CellMark{Mark(candidate, StateHunt)},
					})`,
	},
	"recursive_division": {
		ID:                  "recursive_division",
		Name:                "Recursive Division",
		Category:            "Wall Adder (Fractal)",
		PersonalityTag:      "Open Rooms",
		RecommendedTopology: TopologySquare,
		Discoverer:          "Classical fractal partitioning; popularized by Walter Pullen & Jamis Buck",
		YearOrEra:           "1990s",
		OriginStory:         "Recursive Division flips the usual carving metaphor upside down. Rather than tunneling through solid stone, it behaves like an architect erecting straight partitions inside a vast hall—leaving one doorway in every wall so every room stays reachable.",
		HowItWorks:          "Starts with an open chamber and recursively splits it horizontally or vertically (favoring the longer axis), adding a full wall minus one random bridge doorway until every chamber is 1 cell thin.",
		BiasAndTexture:      "Unmistakable architectural feel with long straight walls, rectangular chambers, and dramatic single-doorway bottlenecks.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(log(W + H))",
		Properties:          []string{"Perfect", "Wall Adder", "Fractal", "Starts Open", "Grid Only"},
		CodeFile:            "internal/maze/algo_recursive_div.go",
		CodeSymbol:          "RecursiveDivisionGenerator.Generate",
		CodeExplanation:     "Chooses a split axis biased toward keeping sub-chambers square, builds a horizontal wall with one skipped doorway cell, and recurses on the top and bottom halves.",
		CodeSnippet: `		if horizontal {
			// Place a horizontal wall between row wy and row wy+1.
			wy := y0 + rng.IntN(h-1)
			doorX := x0 + rng.IntN(w)

			chamber := make([]Coord, 0, w)
			for x := x0; x <= x1; x++ {
				chamber = append(chamber, Coord{X: x, Y: wy})
			}
			rec.Record(Step{
				Kind:      StepDivide,
				Message:   fmt.Sprintf("Divide [%d..%d]×[%d..%d] horizontally below row %d, doorway at x=%d.", x0, x1, y0, y1, wy, doorX),
				Highlight: chamber,
				Active:    Ptr(Coord{X: doorX, Y: wy}),
			})

			for x := x0; x <= x1; x++ {
				if x == doorX {
					continue
				}
				a := Coord{X: x, Y: wy}
				b, ok := grid.AddWall(a, South)
				if ok {
					rec.Record(Step{
						Kind:    StepAddWall,
						Message: fmt.Sprintf("Build wall south of (%d, %d) leaving doorway at (%d, %d).", a.X, a.Y, doorX, wy),
						Active:  Ptr(a),
						WallOp:  AddWallOp(a, b, South),
					})
				}
			}`,
	},
	"eller": {
		ID:                  "eller",
		Name:                "Eller's Algorithm",
		Category:            "Row-by-Row Streaming",
		PersonalityTag:      "Infinite Stream",
		RecommendedTopology: TopologySquare,
		Discoverer:          "Marlin Eller",
		YearOrEra:           "1982",
		OriginStory:         "Created by Marlin Eller in 1982 to generate huge mazes on memory-starved hardware, Eller's algorithm is a streaming marvel: it can emit an infinitely tall perfect maze while holding only a single row of set IDs in RAM.",
		HowItWorks:          "Assigns set IDs to the active row, randomly merges adjacent distinct sets eastward (always merging on the final row), then carves at least one South passage per set to carry memberships into the next row.",
		BiasAndTexture:      "Balanced corridors with light horizontal banding and remarkably low memory overhead—just O(W) auxiliary space.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(W)",
		Properties:          []string{"Perfect", "Streaming", "O(W) Memory", "Row-by-Row", "Grid Only"},
		CodeFile:            "internal/maze/algo_eller.go",
		CodeSymbol:          "EllerGenerator.Generate",
		CodeExplanation:     "Merges adjacent cells from different sets in the active row, forcing every remaining distinct set to merge once the scan reaches the final row.",
		CodeSnippet: `		// Step 2: Randomly merge adjacent cells of different sets (always merge on last row).
		for x := 0; x < width-1; x++ {
			if rowSets[x] == rowSets[x+1] {
				continue // Already connected in this row; carving would create a loop.
			}
			shouldMerge := isLastRow || rng.IntN(2) == 0
			if shouldMerge {
				a := Coord{X: x, Y: y}
				b, _ := grid.Carve(a, East)
				mergeSets(rowSets[x], rowSets[x+1])

				msg := fmt.Sprintf("Row %d: merge sets across (%d, %d) —east→ (%d, %d).", y, a.X, a.Y, b.X, b.Y)
				if isLastRow {
					msg = fmt.Sprintf("Final row %d: mandatorily merge distinct sets (%d, %d) —east→ (%d, %d).", y, a.X, a.Y, b.X, b.Y)
				}
				rec.Record(Step{
					Kind:    StepCarve,
					Message: msg,
					Active:  Ptr(b),
					WallOp:  CarveOp(a, b, East),
					Marks:   []CellMark{Mark(a, StateVisited), Mark(b, StateVisited)},
				})
			}
		}`,
	},
	"growing_tree": {
		ID:                  "growing_tree",
		Name:                "Growing Tree (50/50 Hybrid)",
		Category:            "Hybrid Configurable",
		PersonalityTag:      "Hybrid Pulse",
		RecommendedTopology: TopologyHex3D,
		Discoverer:          "Jamis Buck",
		YearOrEra:           "2010",
		OriginStory:         "Formulated by Jamis Buck as a unifying framework, Growing Tree reveals that Recursive Backtracker and Randomized Prim's are opposite ends of a single dial. Flipping a coin between newest-cell and random-cell selection blends both personalities seamlessly.",
		HowItWorks:          "Maintains an active list of cells. Each iteration picks the newest cell (50%, DFS-like) or a random active cell (50%, Prim-like), carves into an unvisited neighbor if available, or removes and finalizes the cell.",
		BiasAndTexture:      "Energetic mix of dramatic DFS-like runs interrupted by dense Prim-like branching pockets—especially rich in 3D hexagonal prisms.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Spanning Tree", "Hybrid", "Tunable Policy", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_growing_tree.go",
		CodeSymbol:          "GrowingTreeGenerator.Generate",
		CodeExplanation:     "A single coin flip selects either the tail of the active slice (exact DFS behavior) or a random index (exact Prim behavior), demonstrating how one parameter spans both algorithm families.",
		CodeSnippet: `		// 100% newest == DFS; 100% random == Prim's; 50/50 blends both behaviors.
		var idx int
		strategy := "newest (DFS)"
		if rng.IntN(2) == 0 {
			idx = len(active) - 1
		} else {
			idx = rng.IntN(len(active))
			strategy = "random (Prim)"
		}

		cur := active[idx]
		unvisited = unvisited[:0]
		for _, edge := range grid.Neighbors(cur) {
			if !visited[grid.Index(edge.Coord)] {
				unvisited = append(unvisited, edge)
			}
		}

		if len(unvisited) > 0 {
			chosen := unvisited[rng.IntN(len(unvisited))]
			next, _ := grid.Carve(cur, chosen.Dir)
			visited[grid.Index(next)] = true
			active = append(active, next)`,
	},
	"sidewinder": {
		ID:                  "sidewinder",
		Name:                "Sidewinder",
		Category:            "Row-by-Row Biased",
		PersonalityTag:      "Shelf Runs",
		RecommendedTopology: TopologySquare,
		Discoverer:          "Jamis Buck & maze-generation folklore",
		YearOrEra:           "2010s",
		OriginStory:         "Designed as a gentle step up from Binary Tree, Sidewinder keeps the row-by-row simplicity and O(W) memory while breaking up the worst diagonal artifacts by choosing any random cell in each horizontal run to punch upward.",
		HowItWorks:          "Sweeps left to right collecting horizontal runs. On the top row it always carves East; on lower rows each cell flips a coin to either extend East or close the run by carving North from a random member.",
		BiasAndTexture:      "The top row is always one unbroken horizontal corridor, while lower rows show breezy horizontal shelves stitched northward.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(W)",
		Properties:          []string{"Perfect", "Directional Bias", "O(W) Memory", "Row-by-Row", "Grid Only"},
		CodeFile:            "internal/maze/algo_sidewinder.go",
		CodeSymbol:          "SidewinderGenerator.Generate",
		CodeExplanation:     "Closes out the accumulated horizontal run at the eastern edge or on a fair coin flip, carving North from a uniformly chosen cell inside the run.",
		CodeSnippet: `			// Close the run if we're at the eastern edge, or (when allowed to go North)
			// a random coin flip decides to finish this horizontal segment.
			shouldCloseOut := atEasternBoundary || (!atNorthernBoundary && rng.IntN(2) == 0)

			if shouldCloseOut {
				if !atNorthernBoundary {
					// Choose one random cell in the accumulated run to carve North.
					member := run[rng.IntN(len(run))]
					north, _ := grid.Carve(member, North)

					marks := make([]CellMark, len(run))
					for i, c := range run {
						marks[i] = Mark(c, StateVisited)
					}
					rec.Record(Step{
						Kind:    StepCarve,
						Message: fmt.Sprintf("Close run of %d cell(s) on row %d: carve north from (%d, %d) to (%d, %d).", len(run), y, member.X, member.Y, north.X, north.Y),
						Active:  Ptr(member),
						WallOp:  CarveOp(member, north, North),
						Marks:   marks,
					})
				} else {`,
	},
	"binary_tree": {
		ID:                  "binary_tree",
		Name:                "Binary Tree (NW Bias)",
		Category:            "Baseline Biased",
		PersonalityTag:      "Diagonal Grain",
		RecommendedTopology: TopologySquare,
		Discoverer:          "Classical CS folklore",
		YearOrEra:           "1970s–1980s",
		OriginStory:         "The minimal atom of maze generation: flip a single coin per cell with zero auxiliary memory. Because every cell except (0, 0) chooses one parent either North or West, the result is trivially guaranteed to be a rooted spanning tree.",
		HowItWorks:          "Visits every cell once in row-major order and flips a coin to carve either North or West whenever in bounds (forced West along row 0, forced North along column 0).",
		BiasAndTexture:      "Extreme diagonal bias: both the top row and left column are always unbroken straight corridors converging toward (0, 0).",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(1)",
		Properties:          []string{"Perfect", "O(1) Space", "Extreme Bias", "Baseline", "Grid Only"},
		CodeFile:            "internal/maze/algo_binary_tree.go",
		CodeSymbol:          "BinaryTreeGenerator.Generate",
		CodeExplanation:     "Iterates directly over grid coordinates with no visited array, stack, or set tracker—picking uniformly from the available North/West neighbors.",
		CodeSnippet: `			cur := Coord{X: x, Y: y}
			choices = choices[:0]
			if y > 0 {
				choices = append(choices, North)
			}
			if x > 0 {
				choices = append(choices, West)
			}

			if len(choices) == 0 {
				rec.Record(Step{
					Kind:    StepVisit,
					Message: "Origin cell (0, 0) has no North or West neighbor — acts as tree root.",
					Active:  Ptr(cur),
					Marks:   []CellMark{Mark(cur, StateVisited)},
				})
				continue
			}

			dir := choices[rng.IntN(len(choices))]
			next, _ := grid.Carve(cur, dir)`,
	},
	"origin_shift": {
		ID:                  "origin_shift",
		Name:                "Origin Shift (Markov Chain)",
		Category:            "Markov Chain Rewiring",
		PersonalityTag:      "Live Morph",
		RecommendedTopology: TopologyCube3D,
		Discoverer:          "CaptainLuma",
		YearOrEra:           "2024",
		OriginStory:         "Popularized in 2024 by YouTube creator CaptainLuma, Origin Shift turns maze generation into a living Markov chain. Because the grid starts as a valid directed spanning tree and every step preserves acyclicity, every single frame is already a complete solvable maze.",
		HowItWorks:          "Starts with all cells pointing toward a single origin root at the bottom-right. Each shift points the origin at a random neighbor (carving that wall) and deletes the neighbor's old outgoing edge (closing that wall).",
		BiasAndTexture:      "Fluid, well-mixed perfect mazes after sufficient shifts—uniquely hypnotic to watch corridors dissolve and rewire in real time.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Markov Chain", "Every Frame Valid", "Rewiring", "Starts Open", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_origin_shift.go",
		CodeSymbol:          "OriginShiftGenerator.Generate",
		CodeExplanation:     "Closes the chosen neighbor's previous outgoing edge before carving origin -> next, safely preserving connectivity when the neighbor already pointed back at origin.",
		CodeSnippet: `		var ops []WallOp
		// Close next's previous outgoing edge FIRST, then carve origin -> next.
		// (Doing it in this order keeps the shared edge open when next already
		// pointed directly back at origin.)
		oldDir := parentDir[nextIdx]
		if oldDir != 0 {
			oldParent, ok := grid.Neighbor(next, oldDir)
			if ok && oldParent != origin && !grid.HasWall(next, oldDir) {
				grid.AddWall(next, oldDir)
				ops = append(ops, *AddWallOp(next, oldParent, oldDir))
			}
			parentDir[nextIdx] = 0
		}
		if grid.HasWall(origin, chosen.Dir) {
			grid.Carve(origin, chosen.Dir)
			ops = append(ops, *CarveOp(origin, next, chosen.Dir))
		}
		parentDir[oldOriginIdx] = chosen.Dir

		origin = next`,
	},
	"noise_mst": {
		ID:                  "noise_mst",
		Name:                "Noise-Weighted MST (Terrain)",
		Category:            "Weighted Spanning Tree",
		PersonalityTag:      "River Valleys",
		RecommendedTopology: TopologyHex,
		Discoverer:          "Ken Perlin (gradient noise, 1983) + Joseph Kruskal (MST, 1956)",
		YearOrEra:           "1983 / 1956",
		OriginStory:         "Combining Ken Perlin's gradient noise fields with Kruskal's Minimum Spanning Tree transforms a flat grid into a topographic landscape. Corridors naturally flood the low valleys first and bridge across mountain ridges last.",
		HowItWorks:          "Samples a 2-octave fractal Brownian motion noise field at every internal wall midpoint, sorts walls by ascending elevation, and merges components using Union-Find.",
		BiasAndTexture:      "Flowing river-like clusters and sweeping contour bends that pop dramatically under the Distance Heatmap overlay.",
		TimeComplexity:      "O(W · H log(W · H))",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Weighted MST", "Gradient Noise", "Organic Clusters", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_noise_mst.go",
		CodeSymbol:          "NoiseMSTGenerator.Generate",
		CodeExplanation:     "Evaluates 2-octave fBM elevation at each wall's midpoint with a tiny tie-breaking jitter, then sorts edges ascending so Kruskal's MST carves valleys before ridges.",
		CodeSnippet: `	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			c := Coord{X: x, Y: y}
			if x+1 < width {
				mx := float64(x) + 0.5
				my := float64(y)
				w := noisefx.FBM2D(mx*freq, my*freq, 2, noiseSeed) + 0.04*rng.Float64()
				edges = append(edges, weightedEdge{a: c, b: Coord{X: x + 1, Y: y}, dir: East, weight: w})
			}
			if y+1 < height {
				mx := float64(x)
				my := float64(y) + 0.5
				w := noisefx.FBM2D(mx*freq, my*freq, 2, noiseSeed) + 0.04*rng.Float64()
				edges = append(edges, weightedEdge{a: c, b: Coord{X: x, Y: y + 1}, dir: South, weight: w})
			}
		}
	}

	sort.Slice(edges, func(i, j int) bool {
		return edges[i].weight < edges[j].weight
	})`,
	},
	"voronoi_crystal": {
		ID:                  "voronoi_crystal",
		Name:                "Voronoi Crystal Growth",
		Category:            "Regional Growth",
		PersonalityTag:      "Crystal Districts",
		RecommendedTopology: TopologyHex,
		Discoverer:          "Georgy Voronoy (tessellations, 1908); MInotaur regional adaptation",
		YearOrEra:           "1908 (geometry); modern (maze variant)",
		OriginStory:         "Inspired by mineral crystals competing for space inside a petri dish, this two-phase generator grows K separate spanning trees concurrently until they collide, then punches minimal doorways between districts.",
		HowItWorks:          "Plants K random seed nuclei and expands all territories simultaneously via randomized frontier carving. Phase 2 shuffles inter-territory border walls and carves exactly K-1 Kruskal bridges.",
		BiasAndTexture:      "Forms unmistakable regional districts separated by single-door chokepoints—ideal for tactical exploration and enemy encounters.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Spanning Tree", "Multi-Seed", "Chokepoints", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_voronoi_crystal.go",
		CodeSymbol:          "VoronoiCrystalGenerator.Generate",
		CodeExplanation:     "Expands all K seed crystals concurrently by swap-removing from a shared frontier slice, carving only when a frontier edge reaches an unclaimed cell.",
		CodeSnippet: `	// Phase 1: expand all K territories concurrently.
	for len(frontier) > 0 {
		pick := rng.IntN(len(frontier))
		fe := frontier[pick]
		last := len(frontier) - 1
		frontier[pick] = frontier[last]
		frontier = frontier[:last]

		toIdx := grid.Index(fe.to)
		if owner[toIdx] != -1 {
			continue
		}
		owner[toIdx] = fe.seed
		grid.Carve(fe.from, fe.dir)

		st := StateVisited
		if fe.seed%2 == 1 {
			st = StateActiveSet
		}
		rec.Record(Step{
			Kind:    StepCarve,
			Message: fmt.Sprintf("Grow crystal #%d into (%d, %d) from (%d, %d).", fe.seed+1, fe.to.X, fe.to.Y, fe.from.X, fe.from.Y),
			Active:  Ptr(fe.to),
			WallOp:  CarveOp(fe.from, fe.to, fe.dir),
			Marks:   []CellMark{Mark(fe.to, st)},
		})`,
	},
	"houston": {
		ID:                  "houston",
		Name:                "Houston's (AB → Wilson Hybrid)",
		Category:            "Uniform Spanning Tree",
		PersonalityTag:      "Dual Phase",
		RecommendedTopology: TopologySquare,
		Discoverer:          "Robin Houston",
		YearOrEra:           "2010s",
		OriginStory:         "Conceived by mathematician Robin Houston, this hybrid fuses the best halves of the two famous Uniform Spanning Tree generators: Aldous-Broder sprints through an empty grid, then hands the baton to Wilson's before the slow coupon-collector tail hits.",
		HowItWorks:          "Runs Aldous-Broder until 33% of cells are visited, emits a phase-switch marker, then switches to Wilson's loop-erased random walks to complete the remaining two-thirds cleanly.",
		BiasAndTexture:      "Cleanly balanced, nearly uniform spanning tree with a dramatic mid-run transition visible during step playback.",
		TimeComplexity:      "O(W · H) typical",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Nearly Uniform", "Phase Switch", "Hybrid UST", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_houston.go",
		CodeSymbol:          "HoustonGenerator.Generate",
		CodeExplanation:     "Runs the authentic Aldous-Broder random walk only until visitedCount reaches total/3, then logs the phase-switch event before handing off to Wilson's loop-erased walks.",
		CodeSnippet: `	for visitedCount < threshold {
		nNbr := grid.NeighborsInto(cur, &nbrBuf)
		chosen := nbrBuf[rng.IntN(nNbr)]
		next := chosen.Coord
		nextIdx := grid.Index(next)
		if !visited[nextIdx] {
			grid.Carve(cur, chosen.Dir)
			visited[nextIdx] = true
			visitedCount++
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("AB phase: discovered (%d, %d) via %s (%d/%d).", next.X, next.Y, chosen.Dir, visitedCount, threshold),
				Active:  Ptr(next),
				WallOp:  CarveOp(cur, next, chosen.Dir),
				Marks:   []CellMark{Mark(next, StateVisited)},
			})
		}
		cur = next
	}

	rec.Record(Step{
		Kind:    StepHunt,
		Message: fmt.Sprintf("Phase switch at %d/%d cells! Starting Phase 2: Wilson's loop-erased walks.", visitedCount, total),
		Active:  Ptr(cur),
	})`,
	},
	"backbite": {
		ID:                  "backbite",
		Name:                "Backbite (Unicursal Path)",
		Category:            "Hamiltonian Markov Chain",
		PersonalityTag:      "One Snake",
		RecommendedTopology: TopologySquare,
		Discoverer:          "Richard Oberhauser & Jon Machta (backbite MCMC for Hamiltonian paths)",
		YearOrEra:           "1990s–2010s",
		OriginStory:         "Adapted from statistical physics models of polymer chains on lattices, Backbite transforms a simple lawnmower zig-zag into a twisted Hamiltonian path that visits every cell in the maze exactly once without a single branch.",
		HowItWorks:          "Starts from a boustrophedon zig-zag path. Each move optionally flips head/tail, links the tail to a non-adjacent neighbor (forming one cycle), snips the neighbor's old path edge, and reverses the tail suffix.",
		BiasAndTexture:      "True 100% unicursal labyrinth with zero branches and exactly 2 dead ends—every cell sits along one continuous serpentine corridor.",
		TimeComplexity:      "O(iterations · N)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Unicursal", "Hamiltonian Path", "Exactly 2 Dead Ends", "Markov Chain", "Grid Only"},
		CodeFile:            "internal/maze/algo_backbite.go",
		CodeSymbol:          "BackbiteGenerator.Generate",
		CodeExplanation:     "Connects the current tail to a non-adjacent neighbor, immediately snips the edge that closes the temporary cycle, and reverses the suffix slice to preserve a valid Hamiltonian path.",
		CodeSnippet: `		chosen := candBuf[rng.IntN(nCand)]
		k := posIdx[grid.Index(chosen.Coord)]

		// Backbite: carve tail <-> chosen, snip path[k] <-> path[k+1], reverse suffix.
		a := path[k]
		b := path[k+1]
		snipDir := dirBetween(a, b)

		grid.Carve(tail, chosen.Dir)
		grid.AddWall(a, snipDir)
		reverseRange(k+1, n-1)

		rec.Record(Step{
			Kind:    StepCarve,
			Message: fmt.Sprintf("Backbite %d/%d: connect (%d, %d) → (%d, %d), snip (%d, %d)–(%d, %d).", step, iterations, tail.X, tail.Y, chosen.Coord.X, chosen.Coord.Y, a.X, a.Y, b.X, b.Y),
			Active:  Ptr(path[n-1]),
			WallOps: []WallOp{
				*CarveOp(tail, chosen.Coord, chosen.Dir),
				*AddWallOp(a, b, snipDir),
			},
		})`,
	},
	"wfc": {
		ID:                  "wfc",
		Name:                "Wave Function Collapse (WFC)",
		Category:            "Constraint Propagation",
		PersonalityTag:      "Socket Mosaic",
		RecommendedTopology: TopologySquare,
		Discoverer:          "Maxim Gumin (2016), inspired by Paul Merrell's Model Synthesis (2007)",
		YearOrEra:           "2016",
		OriginStory:         "Released as an open-source image synthesis tool by Maxim Gumin in 2016, Wave Function Collapse swept procedural game development. Modeling each cell's 4-bit passage mask as a quantum superposition yields sleek architectural avenues and braids.",
		HowItWorks:          "Places every cell in a superposition of valid 4-bit passage masks (favoring straights and elbows). Repeatedly collapses the lowest-entropy cell, propagates socket constraints via AC-3, and stitches any isolated islands with Kruskal's.",
		BiasAndTexture:      "Imperfect braided maze with sleek architectural corridors, crisp elbows, and multiple alternate loops.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Imperfect", "Braided Loops", "Entropy Collapse", "AC-3 Propagation", "Grid Only"},
		CodeFile:            "internal/maze/algo_wfc.go",
		CodeSymbol:          "WFCGenerator.Generate",
		CodeExplanation:     "Computes the minimum-entropy uncollapsed cell using hardware popcount (bits.OnesCount16) over its remaining 15-state bitmask domain, collecting ties for uniform random choice.",
		CodeSnippet: `		// Pick uncollapsed cell with minimum entropy (fewest remaining tile masks).
		bestEntropy := 100
		ties = ties[:0]
		for i := 0; i < n; i++ {
			if collapsed[i] {
				continue
			}
			ent := bits.OnesCount16(domain[i])
			if ent == 0 {
				ent = 1
			}
			if ent < bestEntropy {
				bestEntropy = ent
				ties = ties[:0]
				ties = append(ties, i)
			} else if ent == bestEntropy {
				ties = append(ties, i)
			}
		}

		idx := ties[rng.IntN(len(ties))]
		c := grid.CoordAt(idx)`,
	},
	"cellular_automata": {
		ID:                  "cellular_automata",
		Name:                "Cellular Automata (Mazectric)",
		Category:            "Emergent Braided",
		PersonalityTag:      "Brain Coral",
		RecommendedTopology: TopologySquare,
		Discoverer:          "John Horton Conway (Life-like rules, 1970); Mazectric B3/S1234 community",
		YearOrEra:           "1970 / 1990s",
		OriginStory:         "Born from the universe of Life-like cellular automata, the Mazectric rule (B3/S1234) famously crystallizes random noise into winding, coral-like labyrinth stripes with zero central planner.",
		HowItWorks:          "Seeds a ~45% random soup in the central region and evolves 10 generations of B3/S1234 (birth on 3 neighbors, survive on 1–4). Adjacent alive cells open into corridors, and Kruskal's stitches any disconnected pockets.",
		BiasAndTexture:      "Imperfect braided maze full of organic brain-coral stripes, open chambers, and looping detours.",
		TimeComplexity:      "O(gen · W · H)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Imperfect", "Emergent", "Braided Loops", "Life-Like B3/S1234", "Grid Only"},
		CodeFile:            "internal/maze/algo_cellular.go",
		CodeSymbol:          "CellularAutomataGenerator.Generate",
		CodeExplanation:     "Counts living Moore neighbors for every cell across 10 generations and applies the exact Mazectric birth/survival rule (B3/S1234) before syncing wall openings.",
		CodeSnippet: `	for gen := 1; gen <= generations; gen++ {
		for y := 0; y < height; y++ {
			for x := 0; x < width; x++ {
				count := 0
				for dy := -1; dy <= 1; dy++ {
					for dx := -1; dx <= 1; dx++ {
						if dx == 0 && dy == 0 {
							continue
						}
						nx, ny := x+dx, y+dy
						if nx >= 0 && nx < width && ny >= 0 && ny < height && alive[ny*width+nx] {
							count++
						}
					}
				}
				idx := y*width + x
				if alive[idx] {
					nextAlive[idx] = count >= 1 && count <= 4
				} else {
					nextAlive[idx] = count == 3
				}
			}
		}
		copy(alive, nextAlive)`,
	},
	"weave": {
		ID:                  "weave",
		Name:                "Weave Maze (2.5D Bridges)",
		Category:            "Non-Planar Over/Under",
		PersonalityTag:      "Over/Under",
		RecommendedTopology: TopologySquare,
		Discoverer:          "Walter Pullen & Jamis Buck (weave mazes)",
		YearOrEra:           "1990s–2010s",
		OriginStory:         "Weave mazes shatter the flatness of 2D paper labyrinths by allowing passages to dive underneath perpendicular corridors, turning a planar grid into a knotted 2.5D tapestry of overpasses and underpasses.",
		HowItWorks:          "Runs Recursive Backtracker (DFS) while scanning ahead for straight perpendicular passages. When one blocks the path to an unvisited cell beyond, it carves straight underneath and records a weave bridge.",
		BiasAndTexture:      "Long winding DFS corridors threaded with dramatic over/under bridges that challenge spatial intuition.",
		TimeComplexity:      "O(W · H)",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Non-Planar", "2.5D Bridges", "Spanning Tree", "Weave Layer", "Grid Only"},
		CodeFile:            "internal/maze/algo_weave.go",
		CodeSymbol:          "WeaveGenerator.GenerateWeave",
		CodeExplanation:     "Strongly favors tunneling (75% chance when a valid straight perpendicular corridor sits ahead) by carving two aligned walls and stamping WeaveOverNS or WeaveOverEW on the middle cell.",
		CodeSnippet: `		// Strongly prefer tunneling when a valid bridge exists so weave intersections shine.
		if len(bridges) > 0 && (len(normal) == 0 || rng.IntN(4) < 3) {
			bc := bridges[rng.IntN(len(bridges))]
			grid.Carve(cur, bc.dir)
			grid.Carve(bc.mid, bc.dir)
			weave[grid.Index(bc.mid)] = bc.mode
			visited[grid.Index(bc.dest)] = true
			stack = append(stack, bc.dest)
			bridgesBuilt++

			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Tunnel %s under (%d, %d) to (%d, %d) (bridge #%d).", bc.dir, bc.mid.X, bc.mid.Y, bc.dest.X, bc.dest.Y, bridgesBuilt),
				Active:  Ptr(bc.dest),
				WallOps: []WallOp{
					*CarveOp(cur, bc.mid, bc.dir),
					*CarveOp(bc.mid, bc.dest, bc.dir),
				},
				WeaveOp: &WeaveOp{X: bc.mid.X, Y: bc.mid.Y, Mode: bc.mode},
				Marks:   []CellMark{Mark(bc.dest, StateVisited)},
			})
			continue
		}`,
	},
	"chaos": {
		ID:                  "chaos",
		Name:                "Chaos (Multi-Algorithm)",
		Category:            "Multi-Algorithm Collage",
		PersonalityTag:      "Wild Collage",
		RecommendedTopology: TopologySquare,
		Discoverer:          "MInotaur original multi-algorithm synthesis",
		YearOrEra:           "2025–2026",
		OriginStory:         "Instead of forcing one visual voice onto an entire labyrinth, Chaos treats the maze as a patchwork map where competing algorithms rule neighboring territories—joined cleanly into a single spanning tree.",
		HowItWorks:          "Partitions the space into Organic Voronoi territories or Rectangular BSP chambers, colors the zone adjacency graph so touching zones use contrasting algorithms, carves each region independently, and connects them with K-1 Kruskal bridges.",
		BiasAndTexture:      "Unpredictable collision of textures—winding DFS corridors slamming into straight Recursive Division rooms, diagonal Binary Tree grain, and organic terrain contours.",
		TimeComplexity:      "O(W · H log(W · H))",
		SpaceComplexity:     "O(W · H)",
		Properties:          []string{"Perfect", "Multi-Algorithm", "Graph Coloring", "Zone Overlay", "Multi-Topology"},
		CodeFile:            "internal/maze/algo_chaos.go",
		CodeSymbol:          "assignZoneAlgorithms",
		CodeExplanation:     "Uses greedy degree-ordered graph coloring over the zone adjacency graph so neighboring territories receive distinct algorithms whenever the pool allows.",
		CodeSnippet: `	for _, z := range order {
		neighborUsed := make(map[string]bool, len(adj[z]))
		for _, nb := range adj[z] {
			if assigned[nb] != "" {
				neighborUsed[assigned[nb]] = true
			}
		}

		chosen := ""
		// Priority 1: brand-new algorithm not yet used anywhere and not bordering z.
		for _, algo := range pool {
			if usage[algo] == 0 && !neighborUsed[algo] {
				chosen = algo
				break
			}
		}
		// Priority 2: least-used algorithm not bordering z.
		if chosen == "" {
			bestUse := math.MaxInt
			for _, algo := range pool {
				if !neighborUsed[algo] && usage[algo] < bestUse {
					bestUse = usage[algo]
					chosen = algo
				}
			}
		}`,
	},
	"knotted_corridor": {
		ID:                  "knotted_corridor",
		Name:                "Knotted Corridor & Link",
		Category:            "Topology & Geometry",
		PersonalityTag:      "3D Trefoil",
		RecommendedTopology: TopologyCube3D,
		Discoverer:          "Low-dimensional knot theory (Trefoil 3₁ & Hopf link); MInotaur spatial generator",
		YearOrEra:           "19th century (knot theory); 2026 (maze embedding)",
		OriginStory:         "Because knots cannot exist without self-intersection in 2D, this generator unlocks true 3D and 4D topology—embedding a mathematically verified C₃-symmetric Trefoil knot (3₁) or Hopf link directly inside the labyrinth.",
		HowItWorks:          "Carves a verified simple closed lattice curve (Trefoil knot, Hopf link with |Lk|=1, or 4D temporal link) under a random cube symmetry, runs DFS strictly inside the complement V \\ K, and joins components with exactly one bridge each.",
		BiasAndTexture:      "Unmistakable knotted highways and interlocked rings surrounded by dense dead-end complement corridors, with cycle rank exactly equal to the number of embedded loops.",
		TimeComplexity:      "O(N α(N))",
		SpaceComplexity:     "O(N)",
		Properties:          []string{"Imperfect", "Exact Cycle Rank", "Trefoil 3₁", "Hopf Link", "3D & 4D Only"},
		CodeFile:            "internal/maze/algo_knotted_corridor.go",
		CodeSymbol:          "buildC3Trefoil",
		CodeExplanation:     "Constructs one sector of a C₃-symmetric lattice knot by walking (+x, +y, -z, -x) and cyclically permuting coordinates (x,y,z) -> (y,z,x) -> (z,x,y) to close the Trefoil.",
		CodeSnippet: `func buildC3Trefoil(a, b, c, d int) [][3]int {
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
}`,
	},
	"honeycomb_24cell": {
		ID:                  "honeycomb_24cell",
		Name:                "24-Cell Honeycomb (D₄)",
		Category:            "Topology & Geometry",
		PersonalityTag:      "D₄ Triality",
		RecommendedTopology: TopologyHyper4D,
		Discoverer:          "Ludwig Schläfli (24-cell {3,4,3}, 1852) & D₄ root lattice theory",
		YearOrEra:           "1852 (geometry); 2026 (4D maze generator)",
		OriginStory:         "The regular 24-cell has no 3D analogue—it is the unique self-dual regular polychoron in four dimensions. Its centers tile ℝ⁴ as the checkerboard D₄ root lattice, giving this 4D maze a symmetry impossible in lower dimensions.",
		HowItWorks:          "Treats even-parity hypercube cells (x+y+z+t mod 2 == 0) as 24-cell centers and runs DFS along the 24 D₄ root vectors ±eᵢ±eⱼ, carving 2-step bridges through intermediate odd-parity octahedral facet cells. Remaining odd cells attach as vertex alcoves.",
		BiasAndTexture:      "Distinctly diagonal 4D connectivity where every jump between centers traverses an octahedral facet, colored by the three D₄ triality plane-pairs (XY/ZT, XZ/YT, XT/YZ).",
		TimeComplexity:      "O(N α(N))",
		SpaceComplexity:     "O(N)",
		Properties:          []string{"Perfect", "4D Only", "D₄ Root Lattice", "Triality Zones", "Octahedral Bridges"},
		CodeFile:            "internal/maze/algo_24cell_honeycomb.go",
		CodeSymbol:          "enumerateD4Roots",
		CodeExplanation:     "Generates all 24 D₄ root vectors ±eᵢ±eⱼ across the 6 coordinate planes and groups opposite plane-pairs into the three symmetric triality classes.",
		CodeSnippet: `func enumerateD4Roots() []d4Root {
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
}`,
	},
	"hopf_fibration": {
		ID:                  "hopf_fibration",
		Name:                "Hopf Fibration (S³ → S²)",
		Category:            "Topological Fiber",
		PersonalityTag:      "4D Linked Rings",
		RecommendedTopology: TopologyHyper4D,
		Discoverer:          "Heinz Hopf",
		YearOrEra:           "1931",
		OriginStory:         "Heinz Hopf's 1931 discovery revealed that the 3-sphere S³ decomposes into a seamless bundle of circles where every single circle links every other circle exactly once. Projected into 3D or evaluated natively in 4D, these fibers nest inside concentric Clifford tori.",
		HowItWorks:          "Maps each 4D cell onto unit S³ (or 3D cell via inverse stereographic projection), computes its exact Hopf base point π(q) ∈ S² and fiber tangent vector V(q), and runs a weighted Kruskal MST favoring aligned fiber steps inside the same Clifford torus shell.",
		BiasAndTexture:      "Swirling, mutually linked Villarceau-like corridor arcs arranged across four concentric Clifford torus shells connected by sparse inter-shell bridges.",
		TimeComplexity:      "O(E log E)",
		SpaceComplexity:     "O(N + E)",
		Properties:          []string{"Perfect", "3D & 4D Only", "Hopf Fiber Field", "Clifford Tori", "Weighted MST"},
		CodeFile:            "internal/maze/algo_hopf_fibration.go",
		CodeSymbol:          "hopfTangentAt",
		CodeExplanation:     "Computes the exact unit Hopf fiber tangent directly on S³ in 4D via (-qy, qx, -qt, qz), or its stereographic pushforward vector field W in 3D.",
		CodeSnippet: `func hopfTangentAt(dim int, nx, ny, nz, nt float64) [4]float64 {
	if dim == 4 {
		qx, qy, qz, qt := normalize4(nx, ny, nz, nt)
		vx, vy, vz, vt := normalize4(-qy, qx, -qt, qz)
		return [4]float64{vx, vy, vz, vt}
	}

	x := nx * 1.25
	y := ny * 1.25
	z := nz * 1.25
	wx := 2.0 * (x*z - y)
	wy := 2.0 * (y*z + x)
	wz := 1.0 - x*x - y*y + z*z
	n := math.Sqrt(wx*wx + wy*wy + wz*wz)
	if n < 1e-12 {
		return [4]float64{0, 0, 1, 0}
	}
	inv := 1.0 / n
	return [4]float64{wx * inv, wy * inv, wz * inv, 0}
}`,
	},
	"klein_bottle": {
		ID:                  "klein_bottle",
		Name:                "Non-Intersecting Klein Bottle",
		Category:            "Topological Manifold",
		PersonalityTag:      "4D Twist Shell",
		RecommendedTopology: TopologyHyper4D,
		Discoverer:          "Felix Klein",
		YearOrEra:           "1882",
		OriginStory:         "Described by Felix Klein in 1882, the Klein bottle is a closed non-orientable surface with no inside or outside. Any 3D glass model must pass through itself—only in ℝ⁴ does the extra T axis lift the neck cleanly past the body.",
		HowItWorks:          "Computes each 4D cell's unsigned distance dK and orthonormal tangent basis (e_u, e_v) to the smooth ℝ⁴ Klein bottle embedding. Thresholds the closest 55% of cells into a 3-phase manifold shell and runs 3-tier Kruskal MST: surface first, 4D bulk second, portals last.",
		BiasAndTexture:      "A continuous twist-seamless manifold shell floating inside 4D space—corridors glide tangentially across the body, lift through the T-neck, and flip orientation across the Möbius seam.",
		TimeComplexity:      "O(E log E)",
		SpaceComplexity:     "O(N + E)",
		Properties:          []string{"Perfect", "4D Only", "Non-Orientable", "Manifold Shell", "3-Tier MST"},
		CodeFile:            "internal/maze/algo_klein_bottle.go",
		CodeSymbol:          "kleinBottleEmbed4D",
		CodeExplanation:     "Implements the classic smooth figure-free embedding of the Klein bottle in ℝ⁴ using half-angle rotation (cos(u/2), sin(u/2)) in the (Z, T) plane to avoid self-intersection.",
		CodeSnippet: `// kleinBottleEmbed4D returns the classic smooth non-self-intersecting Klein
// bottle embedding in ℝ⁴ for parameters (u, v) and radii R > r > 0.
func kleinBottleEmbed4D(u, v, R, r float64) [4]float64 {
	return [4]float64{
		(R + r*math.Cos(v)) * math.Cos(u),
		(R + r*math.Cos(v)) * math.Sin(u),
		r * math.Sin(v) * math.Cos(u/2.0),
		r * math.Sin(v) * math.Sin(u/2.0),
	}
}`,
	},
}

// ListCodex returns Codex entries for all registered algorithms in DefaultRegistry order.
func ListCodex() []CodexEntry {
	algos := DefaultRegistry.List()
	out := make([]CodexEntry, 0, len(algos))
	for _, info := range algos {
		if entry, ok := codexByID[info.ID]; ok {
			cp := entry
			if len(entry.Properties) > 0 {
				cp.Properties = make([]string, len(entry.Properties))
				copy(cp.Properties, entry.Properties)
			}
			out = append(out, cp)
		}
	}
	return out
}
