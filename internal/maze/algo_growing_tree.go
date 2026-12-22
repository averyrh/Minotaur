package maze

import (
	"fmt"
	"math/rand/v2"
)

// GrowingTreeGenerator implements the versatile Growing Tree algorithm configured
// with a 50/50 hybrid selection strategy (newest cell vs. random active cell).
//
// # Intuition
//
// Growing Tree is the grand unifying generalization of DFS and Prim's!
// Both algorithms maintain a list of "active" cells and repeatedly pick one to
// try carving into an unvisited neighbor. The ONLY difference is *how* you pick
// the next active cell:
//   - Always pick the NEWEST cell (last in slice)  → exact Recursive Backtracker (DFS)
//   - Always pick a RANDOM active cell              → exact Randomized Prim's
//   - Pick 50% newest / 50% random (used here)      → compelling hybrid texture!
//
// # Step-by-Step Mechanics
//
//  1. Add a random starting cell to the active list and mark it visited.
//  2. While the active list is non-empty:
//     - With 50% probability select index = len(active)-1 (newest / DFS-like).
//     - With 50% probability select a uniformly random index (Prim-like).
//     - Inspect all unvisited neighbors of active[index].
//     - If at least one exists: pick one at random, carve the wall, mark it
//     visited, and append it to the active list.
//     - Otherwise: remove active[index] (mark finalized).
//
// # Complexity
//
//   - Time:  O(W × H)
//   - Space: O(W × H)
//
// # Visual Texture & Bias
//
// Blends the dramatic winding runs of DFS with the bushy branching pockets of
// Prim's, producing lively mazes with varied corridor lengths.
type GrowingTreeGenerator struct{}

// Info returns educational metadata for the Growing Tree (50/50 Hybrid) algorithm.
func (GrowingTreeGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "growing_tree",
		Name:            "Growing Tree (50/50 Hybrid)",
		Category:        "Hybrid Configurable",
		Summary:         "Mixes 50% newest-cell (DFS) and 50% random-cell (Prim's) selection.",
		HowItWorks:      "Maintains an active list of cells. Each step picks either the newest cell (50%, acting like DFS) or a random active cell (50%, acting like Prim's). Carves to an unvisited neighbor if one exists; otherwise removes and finalizes the cell.",
		BiasAndTexture:  "Balances long sinuous DFS corridors with dense Prim-like branching pockets.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs the 50/50 hybrid Growing Tree algorithm on a closed grid.
func (GrowingTreeGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height * 2)

	visited := make([]bool, width*height)
	active := make([]Coord, 0, width*height)

	start := Coord{X: rng.IntN(width), Y: rng.IntN(height)}
	visited[grid.Index(start)] = true
	active = append(active, start)

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Start Growing Tree (50/50) at (%d, %d).", start.X, start.Y),
		Active:  Ptr(start),
		Marks:   []CellMark{Mark(start, StateFrontier)},
	})

	unvisited := make([]NeighborEdge, 0, 4)
	for len(active) > 0 {
		// 100% newest == DFS; 100% random == Prim's; 50/50 blends both behaviors.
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
			active = append(active, next)

			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Pick %s (%d, %d), carve %s to (%d, %d) (active: %d).", strategy, cur.X, cur.Y, chosen.Dir, next.X, next.Y, len(active)),
				Active:  Ptr(next),
				WallOp:  CarveOp(cur, next, chosen.Dir),
				Marks:   []CellMark{Mark(next, StateFrontier)},
			})
			continue
		}

		// Remove exhausted cell in O(1) by swapping with the tail.
		last := len(active) - 1
		active[idx] = active[last]
		active = active[:last]

		var nextActive *Coord
		if len(active) > 0 {
			nextActive = Ptr(active[len(active)-1])
		}
		rec.Record(Step{
			Kind:    StepBacktrack,
			Message: fmt.Sprintf("Finalize exhausted cell (%d, %d) (active: %d).", cur.X, cur.Y, len(active)),
			Active:  nextActive,
			Marks:   []CellMark{Mark(cur, StateVisited)},
		})
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Growing Tree complete: all active cells finalized.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
