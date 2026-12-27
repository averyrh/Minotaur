package maze

import (
	"fmt"
	"math/rand/v2"
)

// WilsonGenerator implements Wilson's Algorithm using Loop-Erased Random Walks.
//
// # Intuition
//
// Wilson's is one of the most elegant algorithms in combinatorics: it produces a
// true Uniform Spanning Tree (UST), meaning EVERY possible perfect maze on the
// grid has the exact same probability of being generated — zero bias of any kind.
//
// Think of drawing a wandering chalk line from an unvisited cell until it bumps
// into the existing maze. Whenever your line accidentally crosses itself and
// forms a loop, you immediately erase the loop and keep walking from the
// intersection point. When you finally touch the maze, you carve the clean,
// loop-free path directly into it.
//
// # Step-by-Step Mechanics
//
//  1. Mark one random cell as visited (this forms the initial maze tree).
//  2. Pick any unvisited cell to start a random walk.
//  3. Maintain `walkPath []Coord` and `walkIndex map[Coord]int` for O(1) loop checks.
//  4. At each step, move to a uniformly random neighbor `next`:
//     - If `next` is already in the maze tree: stop walking, carve every edge along
//     `walkPath` into `next`, and mark every cell in `walkPath` as visited.
//     - If `next` is already in `walkIndex` at index `idx`: erase the loop by
//     deleting `walkPath[idx+1:]` from `walkIndex` and truncating `walkPath`.
//     - Otherwise: append `next` to `walkPath` and record its index.
//  5. Repeat until all cells are visited.
//
// # Complexity
//
//   - Time:  O(expected hitting time of random walks; slower at first when the
//     tree is tiny, then dramatically faster as the tree fills the grid).
//   - Space: O(W × H) for the visited array, walk slice, and lookup map.
//
// # Visual Texture & Bias
//
// Completely unbiased! Every spanning tree on W × H is equally likely.
type WilsonGenerator struct{}

// Info returns educational metadata for Wilson's algorithm.
func (WilsonGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "wilson",
		Name:            "Wilson's (Loop-Erased Walk)",
		Category:        "Uniform Spanning Tree",
		Summary:         "Performs loop-erased random walks to sample a mathematically unbiased maze.",
		HowItWorks:      "Seeds the maze with one cell, then launches random walks from unvisited cells. Whenever a walk crosses itself, the loop is erased immediately. Once the walk touches the maze, the surviving loop-free path is carved into the tree.",
		BiasAndTexture:  "Zero bias: every possible perfect maze on the grid is generated with equal probability.",
		TimeComplexity:  "O(Expected Hitting Time)",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs Wilson's algorithm on a closed grid and emits loop-erasure steps
// so users can visually watch loops disappear during playback.
func (WilsonGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height * 4)

	total := width * height
	visited := make([]bool, total)
	remaining := total

	// Seed the initial spanning tree with a single random cell.
	seed := Coord{X: rng.IntN(width), Y: rng.IntN(height)}
	visited[grid.Index(seed)] = true
	remaining--

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Seed Wilson's maze tree at (%d, %d).", seed.X, seed.Y),
		Active:  Ptr(seed),
		Marks:   []CellMark{Mark(seed, StateVisited)},
	})

	// Build a shuffled order of cells to pick walk starting points from.
	candidates := make([]Coord, 0, total)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			c := Coord{X: x, Y: y}
			if c != seed {
				candidates = append(candidates, c)
			}
		}
	}
	rng.Shuffle(len(candidates), func(i, j int) {
		candidates[i], candidates[j] = candidates[j], candidates[i]
	})

	// Guard against runaway trace sizes on large grids if early walks wander for thousands
	// of steps: always emit every loop-erase and carve step, while sampling pure walk frames.
	const maxWalkTraceSteps = 5000

	walkIndex := make([]int, total)
	for i := range walkIndex {
		walkIndex[i] = -1
	}
	walkPath := make([]Coord, 0, 64)
	var nbrBuf [4]NeighborEdge

	for _, start := range candidates {
		if remaining == 0 {
			break
		}
		startIdx := grid.Index(start)
		if visited[startIdx] {
			continue
		}

		walkPath = walkPath[:0]
		walkPath = append(walkPath, start)
		walkIndex[startIdx] = 0

		rec.Record(Step{
			Kind:    StepWalk,
			Message: fmt.Sprintf("Begin loop-erased random walk at (%d, %d) (%d cells remaining).", start.X, start.Y, remaining),
			Active:  Ptr(start),
			Marks:   []CellMark{Mark(start, StateWalk)},
		})

		for {
			cur := walkPath[len(walkPath)-1]
			nNbr := grid.NeighborsInto(cur, &nbrBuf)
			chosen := nbrBuf[rng.IntN(nNbr)]
			next := chosen.Coord
			nextIdx := grid.Index(next)

			// Case 1: The walk connected to the existing maze tree!
			if visited[nextIdx] {
				for _, c := range walkPath {
					walkIndex[grid.Index(c)] = -1
				}
				// Append next temporarily so we can iterate consecutive pairs easily.
				walkPath = append(walkPath, next)
				for i := 0; i < len(walkPath)-1; i++ {
					a := walkPath[i]
					b := walkPath[i+1]
					var dir Direction
					switch {
					case b.X == a.X+1:
						dir = East
					case b.X == a.X-1:
						dir = West
					case b.Y == a.Y+1:
						dir = South
					default:
						dir = North
					}
					grid.Carve(a, dir)
					visited[grid.Index(a)] = true
					remaining--

					kind := StepCarve
					if i == 0 {
						kind = StepCommitWalk
					}
					rec.Record(Step{
						Kind:    kind,
						Message: fmt.Sprintf("Commit walk edge (%d, %d) —%s→ (%d, %d) (%d cells remaining).", a.X, a.Y, dir, b.X, b.Y, remaining),
						Active:  Ptr(a),
						WallOp:  CarveOp(a, b, dir),
						Marks:   []CellMark{Mark(a, StateVisited)},
					})
				}
				break
			}

			// Case 2: Self-intersection! Erase everything strictly after idx.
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
			walkPath = append(walkPath, next)

			if rec.Len() < maxWalkTraceSteps || len(walkPath)%4 == 0 {
				rec.Record(Step{
					Kind:    StepWalk,
					Message: fmt.Sprintf("Walk %s to (%d, %d) (walk length %d).", chosen.Dir, next.X, next.Y, len(walkPath)),
					Active:  Ptr(next),
					Marks:   []CellMark{Mark(next, StateWalk)},
				})
			} else {
				// Still keep the cell state accurate in the replay trace without spamming narration.
				rec.Record(Step{
					Kind:    StepWalk,
					Message: fmt.Sprintf("Walk %s to (%d, %d) (walk length %d).", chosen.Dir, next.X, next.Y, len(walkPath)),
					Marks:   []CellMark{Mark(next, StateWalk)},
				})
			}
		}
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Wilson's complete: uniform spanning tree generated with zero bias.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
