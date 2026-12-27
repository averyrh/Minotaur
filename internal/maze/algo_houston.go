package maze

import (
	"fmt"
	"math/rand/v2"
)

// HoustonGenerator implements Houston's Algorithm — a phase-switch hybrid that
// combines the best halves of both classic Uniform Spanning Tree algorithms:
//   - Phase 1 (0% → 33% visited): runs Aldous-Broder, which is blazing fast on
//     an empty grid because nearly every step discovers a brand-new cell.
//   - Phase 2 (33% → 100% visited): switches to Wilson's loop-erased random walks,
//     which become blazing fast once a third of the grid is already connected!
//
// This eliminates Aldous-Broder's infamous slow coupon-collector tail AND
// Wilson's slow initial walks in one clean educational showcase.
type HoustonGenerator struct{}

// Info returns educational metadata for Houston's Algorithm.
func (HoustonGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "houston",
		Name:            "Houston's (AB → Wilson Hybrid)",
		Category:        "Uniform Spanning Tree",
		Summary:         "Runs Aldous-Broder until 33% filled, then switches to Wilson's loop-erased walks.",
		HowItWorks:      "Eliminates the worst-case slowdowns of both UST algorithms by switching mid-run: Aldous-Broder rapidly populates the first third of the maze, then Wilson's loop-erased random walks cleanly fill the remaining two-thirds.",
		BiasAndTexture:  "Cleanly balanced, nearly uniform spanning tree with dramatic visual phase transition at 33%.",
		TimeComplexity:  "O(W · H) typical",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs Houston's phase-switch algorithm on a closed grid.
func (HoustonGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	total := width * height
	rec := NewStepRecorder(total * 3)

	visited := make([]bool, total)
	visitedCount := 0

	// Phase 1: Aldous-Broder until 1/3 of cells are visited.
	cur := Coord{X: rng.IntN(width), Y: rng.IntN(height)}
	visited[grid.Index(cur)] = true
	visitedCount++
	threshold := total / 3
	if threshold < 1 {
		threshold = 1
	}

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Phase 1 (Aldous-Broder): start at (%d, %d); switch to Wilson's at %d/%d cells.", cur.X, cur.Y, threshold, total),
		Active:  Ptr(cur),
		Marks:   []CellMark{Mark(cur, StateVisited)},
	})

	var nbrBuf [4]NeighborEdge
	for visitedCount < threshold {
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
	})

	// Phase 2: Wilson's loop-erased random walks for the remaining cells.
	candidates := make([]Coord, 0, total)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			c := Coord{X: x, Y: y}
			if !visited[grid.Index(c)] {
				candidates = append(candidates, c)
			}
		}
	}
	rng.Shuffle(len(candidates), func(i, j int) {
		candidates[i], candidates[j] = candidates[j], candidates[i]
	})

	const maxWalkTraceSteps = 5000
	walkIndex := make([]int, total)
	for i := range walkIndex {
		walkIndex[i] = -1
	}
	walkPath := make([]Coord, 0, 64)
	for _, start := range candidates {
		if visitedCount == total {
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
			Message: fmt.Sprintf("Wilson phase: walk from (%d, %d) (%d remaining).", start.X, start.Y, total-visitedCount),
			Active:  Ptr(start),
			Marks:   []CellMark{Mark(start, StateWalk)},
		})

		for {
			cur := walkPath[len(walkPath)-1]
			nNbr := grid.NeighborsInto(cur, &nbrBuf)
			chosen := nbrBuf[rng.IntN(nNbr)]
			next := chosen.Coord
			nextIdx := grid.Index(next)

			if visited[nextIdx] {
				for _, c := range walkPath {
					walkIndex[grid.Index(c)] = -1
				}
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
					visitedCount++
					kind := StepCarve
					if i == 0 {
						kind = StepCommitWalk
					}
					rec.Record(Step{
						Kind:    kind,
						Message: fmt.Sprintf("Wilson commit: (%d, %d) —%s→ (%d, %d) (%d/%d).", a.X, a.Y, dir, b.X, b.Y, visitedCount, total),
						Active:  Ptr(a),
						WallOp:  CarveOp(a, b, dir),
						Marks:   []CellMark{Mark(a, StateVisited)},
					})
				}
				break
			}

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
					Message:   fmt.Sprintf("Wilson loop erased at (%d, %d) (%d cells).", next.X, next.Y, len(erased)),
					Active:    Ptr(next),
					Marks:     marks,
					Highlight: erased,
				})
				continue
			}

			walkIndex[nextIdx] = len(walkPath)
			walkPath = append(walkPath, next)
			if rec.Len() < maxWalkTraceSteps || len(walkPath)%4 == 0 {
				rec.Record(Step{
					Kind:    StepWalk,
					Message: fmt.Sprintf("Wilson walk %s to (%d, %d) (len %d).", chosen.Dir, next.X, next.Y, len(walkPath)),
					Active:  Ptr(next),
					Marks:   []CellMark{Mark(next, StateWalk)},
				})
			} else {
				rec.Record(Step{
					Kind:    StepWalk,
					Message: fmt.Sprintf("Wilson walk %s to (%d, %d) (len %d).", chosen.Dir, next.X, next.Y, len(walkPath)),
					Marks:   []CellMark{Mark(next, StateWalk)},
				})
			}
		}
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Houston's complete: phase-switch hybrid finished.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
