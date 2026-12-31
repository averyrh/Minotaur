package maze

import (
	"fmt"
	"math/rand/v2"
	"sort"

	"minotaur/internal/noisefx"
)

// NoiseMSTGenerator implements a Topographic Noise-Weighted Minimum Spanning Tree.
//
// # Intuition
//
// Classic Kruskal's shuffles every wall with uniform random weights. Instead,
// this generator lays a smooth 2D noise landscape across the maze—think of
// valleys and mountain ridges—and weights each wall by its elevation. Kruskal's
// MST carves through low valleys first, then bridges across ridges last.
//
// # Visual Texture & Bias
//
// Corridors curl smoothly like river deltas following contour lines, producing
// dramatic organic clusters when viewed with the Distance Heatmap overlay.
type NoiseMSTGenerator struct{}

// Info returns educational metadata for Noise-Weighted MST.
func (NoiseMSTGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "noise_mst",
		Name:            "Noise-Weighted MST (Terrain)",
		Category:        "Weighted Spanning Tree",
		Summary:         "Weights every wall with smooth 2D gradient noise and carves valleys first via Kruskal's MST.",
		HowItWorks:      "Generates a 2-octave Perlin-style noise field across the maze. Each internal wall is weighted by the noise elevation at its midpoint, sorted ascending, and merged with Union-Find so corridors trace organic valleys before crossing ridges.",
		BiasAndTexture:  "Flowing river-like clusters and sweeping contour bends; try the Distance Heatmap overlay to see the valleys pop.",
		TimeComplexity:  "O(W · H log(W · H))",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs Noise-Weighted Kruskal's MST on a closed grid.
func (NoiseMSTGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height)

	noiseSeed := rng.Uint64()
	type weightedEdge struct {
		a, b   Coord
		dir    Direction
		weight float64
	}

	edges := make([]weightedEdge, 0, width*(height-1)+(width-1)*height)
	const freq = 0.28
	for y := 0; y < height; y++ {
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
	})

	ds := NewDisjointSet(width * height)
	target := width*height - 1
	carved := 0
	for _, e := range edges {
		if ds.Union(grid.Index(e.a), grid.Index(e.b)) {
			grid.Carve(e.a, e.dir)
			carved++
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Carve valley edge (%d, %d) —%s→ (%d, %d) (elev %.2f, %d/%d).", e.a.X, e.a.Y, e.dir, e.b.X, e.b.Y, e.weight, carved, target),
				Active:  Ptr(e.b),
				WallOp:  CarveOp(e.a, e.b, e.dir),
				Marks:   []CellMark{Mark(e.a, StateVisited), Mark(e.b, StateVisited)},
			})
			if carved == target {
				break
			}
		}
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Noise-Weighted MST complete: organic terrain valleys connected into one spanning tree.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
