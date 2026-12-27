package maze

import (
	"fmt"
	"math"
	"math/rand/v2"
)

// VoronoiCrystalGenerator grows K competing crystal territories outward
// simultaneously from random seed nuclei, then links adjacent regions with
// minimal Kruskal bridge doorways.
//
// # Intuition
//
// Imagine dropping K mineral crystals into a petri dish. Each crystal expands
// outward until it collides with a neighboring crystal's boundary—forming a
// mosaic of distinct regional "districts". Finally, a single doorway is punched
// across just enough shared borders (K - 1 bridges) to connect all K districts
// into a single perfect maze with dramatic chokepoints between regions.
type VoronoiCrystalGenerator struct{}

// Info returns educational metadata for Voronoi Crystal Growth.
func (VoronoiCrystalGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "voronoi_crystal",
		Name:            "Voronoi Crystal Growth",
		Category:        "Regional Growth",
		Summary:         "Expands competing seed crystals concurrently, then links districts with K−1 bridges.",
		HowItWorks:      "Drops K spaced seed nuclei across the maze. Phase 1 grows all K territories simultaneously via randomized frontier carving. Phase 2 shuffles inter-territory border walls and carves exactly K−1 Kruskal bridges to form a single connected spanning tree.",
		BiasAndTexture:  "Creates distinct regional districts separated by dramatic single-door chokepoints—great for tactical enemy runs.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs Voronoi Crystal Growth on a closed grid.
func (VoronoiCrystalGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	n := width * height
	rec := NewStepRecorder(n * 2)

	numSeeds := int(math.Round(math.Sqrt(float64(n)) / 2.2))
	if numSeeds < 4 {
		numSeeds = 4
	}
	if numSeeds > 12 {
		numSeeds = 12
	}
	if numSeeds > n/2 {
		numSeeds = max(2, n/2)
	}

	// Pick K random seed coordinates.
	allCells := make([]Coord, 0, n)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			allCells = append(allCells, Coord{X: x, Y: y})
		}
	}
	rng.Shuffle(len(allCells), func(i, j int) {
		allCells[i], allCells[j] = allCells[j], allCells[i]
	})

	owner := make([]int, n)
	for i := range owner {
		owner[i] = -1
	}

	type frontierEdge struct {
		from Coord
		to   Coord
		dir  Direction
		seed int
	}
	frontier := make([]frontierEdge, 0, n*2)
	seedMarks := make([]CellMark, numSeeds)
	var nbrBuf [4]NeighborEdge
	for k := 0; k < numSeeds; k++ {
		s := allCells[k]
		owner[grid.Index(s)] = k
		st := StateVisited
		if k%2 == 1 {
			st = StateActiveSet
		}
		seedMarks[k] = Mark(s, st)
		nNbr := grid.NeighborsInto(s, &nbrBuf)
		for i := 0; i < nNbr; i++ {
			edge := nbrBuf[i]
			frontier = append(frontier, frontierEdge{from: s, to: edge.Coord, dir: edge.Dir, seed: k})
		}
	}
	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Phase 1: planted %d competing crystal seeds.", numSeeds),
		Marks:   seedMarks,
	})

	// Phase 1: expand all K territories concurrently.
	for len(frontier) > 0 {
		pick := rng.IntN(len(frontier))
		fe := frontier[pick]
		last := len(frontier) - 1
		frontier[pick] = frontier[last]
		frontier = frontier[:last]

		toIdx := grid.Index(fe.to)
		if owner[toIdx] != -1 {
			continue
		}
		owner[toIdx] = fe.seed
		grid.Carve(fe.from, fe.dir)

		st := StateVisited
		if fe.seed%2 == 1 {
			st = StateActiveSet
		}
		rec.Record(Step{
			Kind:    StepCarve,
			Message: fmt.Sprintf("Grow crystal #%d into (%d, %d) from (%d, %d).", fe.seed+1, fe.to.X, fe.to.Y, fe.from.X, fe.from.Y),
			Active:  Ptr(fe.to),
			WallOp:  CarveOp(fe.from, fe.to, fe.dir),
			Marks:   []CellMark{Mark(fe.to, st)},
		})

		nNbr := grid.NeighborsInto(fe.to, &nbrBuf)
		for i := 0; i < nNbr; i++ {
			edge := nbrBuf[i]
			if owner[grid.Index(edge.Coord)] == -1 {
				frontier = append(frontier, frontierEdge{from: fe.to, to: edge.Coord, dir: edge.Dir, seed: fe.seed})
			}
		}
	}

	// Phase 2: collect border walls between distinct territories and carve K-1 Kruskal bridges.
	type borderEdge struct {
		a, b Coord
		dir  Direction
		oa   int
		ob   int
	}
	borders := make([]borderEdge, 0, n)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			c := Coord{X: x, Y: y}
			oc := owner[grid.Index(c)]
			if x+1 < width {
				east := Coord{X: x + 1, Y: y}
				oe := owner[grid.Index(east)]
				if oc != oe {
					borders = append(borders, borderEdge{a: c, b: east, dir: East, oa: oc, ob: oe})
				}
			}
			if y+1 < height {
				south := Coord{X: x, Y: y + 1}
				os := owner[grid.Index(south)]
				if oc != os {
					borders = append(borders, borderEdge{a: c, b: south, dir: South, oa: oc, ob: os})
				}
			}
		}
	}
	rng.Shuffle(len(borders), func(i, j int) {
		borders[i], borders[j] = borders[j], borders[i]
	})

	ds := NewDisjointSet(numSeeds)
	bridges := 0
	for _, be := range borders {
		if ds.Union(be.oa, be.ob) {
			grid.Carve(be.a, be.dir)
			bridges++
			rec.Record(Step{
				Kind:    StepHunt,
				Message: fmt.Sprintf("Phase 2 bridge %d/%d: link crystal #%d & #%d at (%d, %d).", bridges, numSeeds-1, be.oa+1, be.ob+1, be.a.X, be.a.Y),
				Active:  Ptr(be.a),
				WallOp:  CarveOp(be.a, be.b, be.dir),
				Marks:   []CellMark{Mark(be.a, StateFrontier), Mark(be.b, StateFrontier)},
			})
			if bridges == numSeeds-1 {
				break
			}
		}
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Voronoi Crystal complete: %d territories joined by %d chokepoint bridges.", numSeeds, bridges),
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
