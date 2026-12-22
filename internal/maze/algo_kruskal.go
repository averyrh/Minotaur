package maze

import (
	"fmt"
	"math/rand/v2"
)

// KruskalGenerator implements Randomized Kruskal's Minimum Spanning Tree algorithm.
//
// # Intuition
//
// Treat every cell as its own tiny island (set) separated by walls. Collect all
// interior walls, shuffle them randomly, and knock down each wall only if the
// two cells on either side belong to different islands. When you knock a wall down,
// those two islands merge into one. Repeating across all shuffled walls merges
// the entire grid into a single connected tree with zero cycles.
//
// # Step-by-Step Mechanics
//
//  1. Enumerate every unique internal edge (East and South edge of each cell).
//  2. Shuffle the edge list with Fisher-Yates (math/rand/v2.Rand.Shuffle).
//  3. Initialize a DisjointSet (Union-Find) with W × H singleton sets.
//  4. For each edge (A, B) in shuffled order:
//     - If Union(index(A), index(B)) returns true, carve the wall between A and B.
//     - Otherwise they are already connected; skip to avoid creating a loop.
//  5. Stop early as soon as W × H - 1 passages have been carved.
//
// # Complexity
//
//   - Time:  O(E log E) dominated by shuffling/iterating E ≈ 2·W·H edges (Union-Find is O(α(N))).
//   - Space: O(W × H) for the edge slice and disjoint-set arrays.
//
// # Visual Texture & Bias
//
// Uniformly grows disconnected clusters across the entire grid simultaneously,
// producing balanced, branching mazes with many short dead ends and no directional bias.
type KruskalGenerator struct{}

// Info returns educational metadata for Randomized Kruskal's algorithm.
func (KruskalGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "kruskal",
		Name:            "Randomized Kruskal's",
		Category:        "Minimum Spanning Tree",
		Summary:         "Shuffles all internal walls and carves passages joining distinct Union-Find sets.",
		HowItWorks:      "Collects every internal wall edge, shuffles them uniformly, and tests each pair of adjacent cells with a Disjoint Set (Union-Find). If the cells belong to different components, it carves the wall and merges their sets.",
		BiasAndTexture:  "Unbiased across the entire grid; visually pops up everywhere at once with balanced branching and many short dead ends.",
		TimeComplexity:  "O(W · H · α(W · H))",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs Randomized Kruskal's algorithm on a closed grid.
func (KruskalGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height)

	type wallEdge struct {
		a   Coord
		b   Coord
		dir Direction
	}

	// Enumerate each interior wall once by taking only East and South edges.
	edges := make([]wallEdge, 0, width*(height-1)+(width-1)*height)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			c := Coord{X: x, Y: y}
			if x+1 < width {
				edges = append(edges, wallEdge{a: c, b: Coord{X: x + 1, Y: y}, dir: East})
			}
			if y+1 < height {
				edges = append(edges, wallEdge{a: c, b: Coord{X: x, Y: y + 1}, dir: South})
			}
		}
	}

	// Fisher-Yates shuffle gives every wall ordering equal probability.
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
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Kruskal's complete: %d sets merged into one spanning tree.", carved+1),
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
