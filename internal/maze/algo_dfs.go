package maze

import (
	"fmt"
	"math/rand/v2"
)

// DFSGenerator implements the Recursive Backtracker (Randomized Depth-First Search).
//
// # Intuition
//
// Imagine exploring a dark cavern with a piece of chalk and a ball of string.
// At every step you pick a random unexplored room next door, knock down the
// wall between you, and walk forward. When you reach a dead end with no
// unexplored neighbors, you follow your string backward until you find a room
// that still has an unexplored neighbor.
//
// # Step-by-Step Mechanics
//
//  1. Pick a random starting cell, mark it visited, and push it onto an explicit stack.
//  2. While the stack is non-empty, inspect the top cell (current).
//  3. Gather all unvisited cardinal neighbors of current.
//  4. If at least one exists: pick one uniformly at random, carve the wall to it,
//     mark it visited, and push it onto the stack.
//  5. Otherwise: pop current from the stack (backtracking) and mark it finalized.
//
// We use an explicit slice as a stack rather than Go recursion so arbitrarily
// large grids can never overflow the call stack.
//
// # Complexity
//
//   - Time:  O(W × H) — every cell is pushed and popped exactly once.
//   - Space: O(W × H) — visited slice plus worst-case stack depth of W × H.
//
// # Visual Texture & Bias
//
// Produces long, winding "river" corridors with relatively few dead ends and
// high difficulty when navigating without a map.
type DFSGenerator struct{}

// Info returns educational metadata for the Recursive Backtracker algorithm.
func (DFSGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "dfs",
		Name:            "Recursive Backtracker (DFS)",
		Category:        "Graph Traversal",
		Summary:         "Carves deep winding passages using a stack and backtracks when trapped.",
		HowItWorks:      "Starts at a random cell, repeatedly moves to a random unvisited neighbor while pushing cells onto an explicit stack. When no unvisited neighbors remain, it pops backward until a cell with an unvisited neighbor is found.",
		BiasAndTexture:  "Creates long, sinuous corridors with a high river factor and relatively few dead ends.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs Randomized DFS on a closed grid and returns its full step trace.
func (DFSGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height * 2)

	visited := make([]bool, width*height)
	stack := make([]Coord, 0, width*height)

	// Start from a uniformly random cell.
	start := Coord{X: rng.IntN(width), Y: rng.IntN(height)}
	visited[grid.Index(start)] = true
	stack = append(stack, start)

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Start DFS at (%d, %d) and push onto stack.", start.X, start.Y),
		Active:  Ptr(start),
		Marks:   []CellMark{Mark(start, StateVisited)},
	})

	var nbrBuf [4]NeighborEdge
	unvisited := make([]NeighborEdge, 0, 4)
	for len(stack) > 0 {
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
		stack = stack[:len(stack)-1]
		var active *Coord
		msg := fmt.Sprintf("Backtrack from (%d, %d); stack is now empty.", cur.X, cur.Y)
		if len(stack) > 0 {
			top := stack[len(stack)-1]
			active = Ptr(top)
			msg = fmt.Sprintf("Backtrack from (%d, %d) to (%d, %d) (stack depth %d).", cur.X, cur.Y, top.X, top.Y, len(stack))
		}
		rec.Record(Step{
			Kind:    StepBacktrack,
			Message: msg,
			Active:  active,
			Marks:   []CellMark{Mark(cur, StateFinalized)},
		})
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "DFS complete: all cells visited and every branch finalized.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
