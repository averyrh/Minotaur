package maze

import (
	"fmt"
	"math/rand/v2"
)

// AldousBroderGenerator implements the Aldous-Broder random walk algorithm.
//
// # Intuition
//
// Perhaps the simplest unbiased maze algorithm imaginable: wander completely at
// random across the grid. Whenever you step into a cell you have NEVER seen
// before, carve down the wall behind you. If you step into a cell you have
// already visited, just keep wandering without carving. Repeat until every cell
// has been visited at least once.
//
// # Step-by-Step Mechanics
//
//  1. Choose a random starting cell, mark it visited, set `remaining = W*H - 1`.
//  2. While `remaining > 0`:
//     - Pick a uniformly random cardinal neighbor `next`.
//     - If `next` is unvisited: carve the wall between `current` and `next`,
//     mark `next` visited, decrement `remaining`.
//     - Move `current = next`.
//
// # Complexity
//
//   - Time:  O(Cover Time of the grid graph) — fast at the start, famously slow
//     near the end when only a handful of unvisited cells remain.
//   - Space: O(W × H) for the visited array.
//
// # Trace Size Optimization
//
// Because the final few cells can require thousands of non-carving random steps,
// this implementation ALWAYS executes the full authentic random walk and ALWAYS
// emits every carving step, while coalescing consecutive pure non-carving walk
// frames once the trace exceeds 6,000 steps. This keeps browser rendering fast
// and JSON payloads compact without ever altering the mathematical distribution.
//
// # Visual Texture & Bias
//
// Zero bias — like Wilson's, it samples a true Uniform Spanning Tree.
type AldousBroderGenerator struct{}

// Info returns educational metadata for the Aldous-Broder algorithm.
func (AldousBroderGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "aldous_broder",
		Name:            "Aldous-Broder",
		Category:        "Uniform Spanning Tree",
		Summary:         "Wanders randomly across the grid, carving only when entering an unvisited cell.",
		HowItWorks:      "Performs a completely unbiased random walk starting from a random cell. If the neighbor is unvisited, it carves the wall and marks it visited; otherwise it simply moves there. Finishes once every cell has been visited.",
		BiasAndTexture:  "Zero bias: mathematically guaranteed to produce a Uniform Spanning Tree, just like Wilson's.",
		TimeComplexity:  "O(Cover Time)",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs the authentic Aldous-Broder random walk on a closed grid.
func (AldousBroderGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height * 4)

	total := width * height
	visited := make([]bool, total)
	remaining := total

	cur := Coord{X: rng.IntN(width), Y: rng.IntN(height)}
	visited[grid.Index(cur)] = true
	remaining--

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Start Aldous-Broder random walk at (%d, %d) (%d unvisited).", cur.X, cur.Y, remaining),
		Active:  Ptr(cur),
		Marks:   []CellMark{Mark(cur, StateVisited)},
	})

	const maxUncompressedSteps = 6000
	walkMoves := 0
	skippedSinceLastFrame := 0
	var nbrBuf [4]NeighborEdge

	for remaining > 0 {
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
		} else {
			// Stepping onto an already-visited cell: record while trace is compact,
			// otherwise coalesce non-carving moves so large grids stay responsive.
			if rec.Len() < maxUncompressedSteps {
				rec.Record(Step{
					Kind:    StepWalk,
					Message: fmt.Sprintf("Walk %s to visited cell (%d, %d) (%d unvisited).", chosen.Dir, next.X, next.Y, remaining),
					Active:  Ptr(next),
				})
			} else {
				skippedSinceLastFrame++
			}
		}

		cur = next
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Aldous-Broder complete in %d total random walk steps (uniform spanning tree).", walkMoves),
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
