package maze

import (
	"fmt"
	"math/rand/v2"
)

// PrimGenerator implements the cell-based Randomized Prim's algorithm.
//
// # Intuition
//
// Unlike DFS (which tunnels far away from home), Prim's grows outward like a
// crystal or inkblot from a single seed cell. It tracks a "frontier" of all
// unvisited cells touching the maze, picks one frontier cell at random, and
// stitches it into an adjacent cell that is already inside the maze.
//
// # Step-by-Step Mechanics
//
//  1. Pick a random seed cell and mark it visited.
//  2. Mark all of its unvisited neighbors as frontier cells and add them to a list.
//  3. While the frontier is non-empty:
//     - Remove a uniformly random frontier cell (using O(1) swap-remove).
//     - Find all of its neighbors that are already visited.
//     - Pick one such neighbor at random and carve the wall between them.
//     - Mark the frontier cell visited, then add its unvisited neighbors to the frontier.
//
// # Complexity
//
//   - Time:  O(W × H) — each cell enters and leaves the frontier exactly once.
//   - Space: O(W × H) — visited/inFrontier flags plus frontier slice.
//
// # Visual Texture & Bias
//
// Strongly radiates from the seed cell with short, bushy branches and a very
// high number of dead ends (typically noticeably easier than DFS to visually solve,
// though confusing when walking inside).
type PrimGenerator struct{}

// Info returns educational metadata for Randomized Prim's algorithm.
func (PrimGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "prim",
		Name:            "Randomized Prim's",
		Category:        "Minimum Spanning Tree",
		Summary:         "Expands outward from a seed cell by randomly annexing frontier cells.",
		HowItWorks:      "Maintains a frontier list of unvisited cells adjacent to the maze. Repeatedly pops a random frontier cell, carves a passage to a random already-visited neighbor, and adds the new cell's unvisited neighbors to the frontier.",
		BiasAndTexture:  "Radiates organically from the seed with short, bushy corridors and many dead ends.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs Randomized Prim's algorithm on a closed grid.
func (PrimGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height * 2)

	visited := make([]bool, width*height)
	inFrontier := make([]bool, width*height)
	frontier := make([]Coord, 0, width*height)

	// Helper to enqueue unvisited neighbors of c into the frontier exactly once.
	addFrontier := func(c Coord) []CellMark {
		var marks []CellMark
		for _, edge := range grid.Neighbors(c) {
			idx := grid.Index(edge.Coord)
			if !visited[idx] && !inFrontier[idx] {
				inFrontier[idx] = true
				frontier = append(frontier, edge.Coord)
				marks = append(marks, Mark(edge.Coord, StateFrontier))
			}
		}
		return marks
	}

	seed := Coord{X: rng.IntN(width), Y: rng.IntN(height)}
	visited[grid.Index(seed)] = true
	seedMarks := append([]CellMark{Mark(seed, StateVisited)}, addFrontier(seed)...)

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Seed Prim's maze at (%d, %d) and mark %d frontier cells.", seed.X, seed.Y, len(frontier)),
		Active:  Ptr(seed),
		Marks:   seedMarks,
	})

	visitedNeighbors := make([]NeighborEdge, 0, 4)
	for len(frontier) > 0 {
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
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Prim's complete: frontier is empty and every cell is connected.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
