package maze

import (
	"fmt"
	"math/rand/v2"
)

// OriginShiftGenerator implements the Origin Shift directed-root Markov chain
// algorithm (popularized by CaptainLuma in 2024).
//
// # Intuition
//
// Instead of carving a maze from a blank slab of rock, Origin Shift starts with
// an ALREADY valid spanning tree where every cell has a single outgoing arrow
// pointing toward one special root cell called the "origin".
//
// Each step moves the origin to a random neighbor:
//  1. Point the old origin's arrow at the chosen neighbor (carving that wall).
//  2. Remove the neighbor's old outgoing arrow (closing that wall).
//  3. The neighbor becomes the new origin.
//
// Because every cell except the origin always has out-degree 1 and paths remain
// acyclic, EVERY SINGLE INTERMEDIATE FRAME is a valid, 100% connected perfect
// maze — you literally watch corridors dissolve and rewire themselves in place!
//
// # Complexity
//
//   - Time:  O(iterations) with O(1) work per shift.
//   - Space: O(W × H) for the outgoing parent pointer array.
type OriginShiftGenerator struct{}

// Info returns educational metadata for Origin Shift.
func (OriginShiftGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "origin_shift",
		Name:            "Origin Shift (Markov Chain)",
		Category:        "Markov Chain Rewiring",
		Summary:         "Morphs a live spanning tree in place by shifting a directed root across neighbors.",
		HowItWorks:      "Begins with a trivial spanning tree where every cell points toward a single origin root at the bottom-right. Each shift points the origin at a random neighbor (opening that wall) and deletes the neighbor's old outgoing edge (closing that wall). Every frame is already a valid maze.",
		BiasAndTexture:  "Fluid, well-mixed perfect mazes after sufficient shifts; uniquely mesmerizing to watch in Duration or Stepwise mode.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs Origin Shift on a closed grid initialized to a trivial spanning tree.
func (OriginShiftGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	n := width * height

	// parent[idx] stores the direction of that cell's outgoing arrow toward origin.
	// parentDir[idx] == 0 marks the origin itself.
	parentDir := make([]Direction, n)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			c := Coord{X: x, Y: y}
			idx := grid.Index(c)
			if x < width-1 {
				grid.Carve(c, East)
				parentDir[idx] = East
			} else if y < height-1 {
				grid.Carve(c, South)
				parentDir[idx] = South
			}
		}
	}

	initialWalls := grid.Snapshot()
	initialStates := filledStates(width, height, StateVisited)
	origin := Coord{X: width - 1, Y: height - 1}

	iterations := n * 5
	if iterations < 350 {
		iterations = 350
	}
	if iterations > 2200 {
		iterations = 2200
	}

	rec := NewStepRecorder(iterations + 2)
	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Origin Shift starts with a valid spanning tree rooted at (%d, %d).", origin.X, origin.Y),
		Active:  Ptr(origin),
	})

	var nbrBuf [4]NeighborEdge
	for step := 1; step <= iterations; step++ {
		nNbr := grid.NeighborsInto(origin, &nbrBuf)
		chosen := nbrBuf[rng.IntN(nNbr)]
		next := chosen.Coord
		oldOriginIdx := grid.Index(origin)
		nextIdx := grid.Index(next)

		var ops []WallOp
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

		origin = next
		if len(ops) > 0 {
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Shift %d/%d: origin moved to (%d, %d) — rewired %d edge(s).", step, iterations, origin.X, origin.Y, len(ops)),
				Active:  Ptr(origin),
				WallOps: ops,
			})
		} else {
			rec.Record(Step{
				Kind:    StepWalk,
				Message: fmt.Sprintf("Shift %d/%d: origin moved to (%d, %d).", step, iterations, origin.X, origin.Y),
				Active:  Ptr(origin),
			})
		}
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Origin Shift complete after %d live tree rewiring steps.", iterations),
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
