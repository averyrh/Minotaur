package maze

import (
	"fmt"
	"math/rand/v2"
)

// BackbiteGenerator implements the Backbite Hamiltonian Path Markov chain.
//
// # Intuition
//
// A Hamiltonian path visits EVERY cell in the grid in one continuous, unbroken
// snake with ZERO branches and EXACTLY 2 dead ends (its head and tail).
//
// Starting from a simple zig-zag lawnmower path, each "backbite" move:
//  1. Optionally flips the path end-for-end (50% chance).
//  2. Picks a random neighbor of the tail endpoint that isn't the cell right
//     before it on the path.
//  3. Connects tail → neighbor (creating a single loop!).
//  4. Snips the edge on the loop adjacent to neighbor, reversing the tail
//     segment so the graph returns to a brand-new Hamiltonian path!
//
// # Visual Texture & Bias
//
// Produces a true 100% unicursal labyrinth (DeadEnds == 2) — every single cell
// lies along one convoluted path from Start to Goal!
type BackbiteGenerator struct{}

// Info returns educational metadata for Backbite Hamiltonian Path.
func (BackbiteGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "backbite",
		Name:            "Backbite (Unicursal Path)",
		Category:        "Hamiltonian Markov Chain",
		Summary:         "Morphs a space-filling snake into a single zero-branching labyrinth (2 dead ends).",
		HowItWorks:      "Initializes a boustrophedon zig-zag Hamiltonian path visiting every cell. Each backbite move connects an endpoint to a non-adjacent neighbor (forming one loop) and snips the loop edge, reversing the segment into a new unicursal path.",
		BiasAndTexture:  "True zero-branching unicursal labyrinth: exactly 2 dead ends, every cell lies on one continuous twisting corridor.",
		TimeComplexity:  "O(iterations · N)",
		SpaceComplexity: "O(W · H)",
		GridOnly:        true,
	}
}

// Generate runs the Backbite Markov chain on a closed grid initialized to a zig-zag path.
func (BackbiteGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	n := width * height

	// Build initial boustrophedon (zig-zag) Hamiltonian path covering all W*H cells.
	path := make([]Coord, 0, n)
	posIdx := make([]int, n)
	for y := 0; y < height; y++ {
		if y%2 == 0 {
			for x := 0; x < width; x++ {
				c := Coord{X: x, Y: y}
				posIdx[grid.Index(c)] = len(path)
				path = append(path, c)
			}
		} else {
			for x := width - 1; x >= 0; x-- {
				c := Coord{X: x, Y: y}
				posIdx[grid.Index(c)] = len(path)
				path = append(path, c)
			}
		}
	}

	// Carve the initial snake edges.
	for i := 0; i < len(path)-1; i++ {
		dir := dirBetween(path[i], path[i+1])
		grid.Carve(path[i], dir)
	}

	initialWalls := grid.Snapshot()
	initialStates := filledStates(width, height, StateVisited)

	iterations := n * 4
	if iterations < 300 {
		iterations = 300
	}
	if iterations > 3500 {
		iterations = 3500
	}

	rec := NewStepRecorder(iterations + 2)
	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Initial zig-zag Hamiltonian path (%d cells, 2 dead ends).", n),
		Active:  Ptr(path[n-1]),
	})

	reverseRange := func(lo, hi int) {
		for lo < hi {
			path[lo], path[hi] = path[hi], path[lo]
			posIdx[grid.Index(path[lo])] = lo
			posIdx[grid.Index(path[hi])] = hi
			lo++
			hi--
		}
	}

	var nbrBuf [4]NeighborEdge
	var candBuf [4]NeighborEdge
	for step := 1; step <= iterations; step++ {
		// Randomly flip head/tail so both endpoints evolve symmetrically.
		if rng.IntN(2) == 0 {
			reverseRange(0, n-1)
		}

		tail := path[n-1]
		nNbr := grid.NeighborsInto(tail, &nbrBuf)
		nCand := 0
		for i := 0; i < nNbr; i++ {
			ne := nbrBuf[i]
			k := posIdx[grid.Index(ne.Coord)]
			if k <= n-3 { // Exclude path[n-2] (already connected to tail).
				candBuf[nCand] = ne
				nCand++
			}
		}
		if nCand == 0 {
			continue
		}

		chosen := candBuf[rng.IntN(nCand)]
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
		})
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Backbite complete: true unicursal labyrinth with exactly 2 dead ends.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}

func dirBetween(a, b Coord) Direction {
	switch {
	case b.X == a.X+1:
		return East
	case b.X == a.X-1:
		return West
	case b.Y == a.Y+1:
		return South
	default:
		return North
	}
}
