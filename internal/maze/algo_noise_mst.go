package maze

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
)

// noise2D implements a compact deterministic 2D gradient value-noise generator
// used to sculpt smooth topographic weights for Noise-Weighted MST mazes.
type noise2D struct {
	perm [512]int
}

func newNoise2D(rng *rand.Rand) *noise2D {
	var p [256]int
	for i := range p {
		p[i] = i
	}
	rng.Shuffle(len(p), func(i, j int) {
		p[i], p[j] = p[j], p[i]
	})
	n := &noise2D{}
	for i := 0; i < 512; i++ {
		n.perm[i] = p[i&255]
	}
	return n
}

func fade(t float64) float64 {
	return t * t * t * (t*(t*6-15) + 10)
}

func lerp(a, b, t float64) float64 {
	return a + t*(b-a)
}

func grad(hash int, x, y float64) float64 {
	switch hash & 7 {
	case 0:
		return x + y
	case 1:
		return -x + y
	case 2:
		return x - y
	case 3:
		return -x - y
	case 4:
		return x
	case 5:
		return -x
	case 6:
		return y
	default:
		return -y
	}
}

func (n *noise2D) sample(x, y float64) float64 {
	xi := int(math.Floor(x)) & 255
	yi := int(math.Floor(y)) & 255
	xf := x - math.Floor(x)
	yf := y - math.Floor(y)
	u := fade(xf)
	v := fade(yf)

	aa := n.perm[n.perm[xi]+yi]
	ab := n.perm[n.perm[xi]+yi+1]
	ba := n.perm[n.perm[xi+1]+yi]
	bb := n.perm[n.perm[xi+1]+yi+1]

	x1 := lerp(grad(aa, xf, yf), grad(ba, xf-1, yf), u)
	x2 := lerp(grad(ab, xf, yf-1), grad(bb, xf-1, yf-1), u)
	return lerp(x1, x2, v)
}

func (n *noise2D) fbm(x, y float64) float64 {
	// 2-octave fractal Brownian motion for organic valleys and ridges.
	return 0.65*n.sample(x, y) + 0.35*n.sample(x*2.1+7.3, y*2.1-3.1)
}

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

	noise := newNoise2D(rng)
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
				w := noise.fbm(mx*freq, my*freq) + 0.04*rng.Float64()
				edges = append(edges, weightedEdge{a: c, b: Coord{X: x + 1, Y: y}, dir: East, weight: w})
			}
			if y+1 < height {
				mx := float64(x)
				my := float64(y) + 0.5
				w := noise.fbm(mx*freq, my*freq) + 0.04*rng.Float64()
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
