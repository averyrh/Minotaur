package maze

import (
	"fmt"
	"math/rand/v2"
)

const (
	// MinSize is the minimum allowed width or height of a maze.
	MinSize = 5
	// MaxWidth caps horizontal dimensions so rendering and JSON traces stay responsive.
	MaxWidth = 45
	// MaxHeight caps vertical dimensions so rendering and JSON traces stay responsive.
	MaxHeight = 35
)

// Generator is the common contract implemented by every maze algorithm in this package.
// Implementations must be stateless and deterministic with respect to rng.
type Generator interface {
	Info() AlgorithmInfo
	Generate(width, height int, rng *rand.Rand) (grid *Grid, initialWalls []uint8, initialStates []CellState, steps []Step)
}

// Registry maintains an ordered list of available maze generation algorithms.
type Registry struct {
	order []Generator
	byID  map[string]Generator
}

// NewRegistry constructs a Registry containing all eleven built-in algorithms,
// ordered thoughtfully from classic carving techniques to unbiased walks,
// wall-adding division, streaming row builders, and biased baselines.
func NewRegistry() *Registry {
	generators := []Generator{
		DFSGenerator{},
		KruskalGenerator{},
		PrimGenerator{},
		WilsonGenerator{},
		AldousBroderGenerator{},
		HuntAndKillGenerator{},
		RecursiveDivisionGenerator{},
		EllerGenerator{},
		GrowingTreeGenerator{},
		SidewinderGenerator{},
		BinaryTreeGenerator{},
		OriginShiftGenerator{},
		NoiseMSTGenerator{},
		VoronoiCrystalGenerator{},
		HoustonGenerator{},
		BackbiteGenerator{},
		WFCGenerator{},
		CellularAutomataGenerator{},
		WeaveGenerator{},
	}

	byID := make(map[string]Generator, len(generators))
	for _, gen := range generators {
		byID[gen.Info().ID] = gen
	}
	return &Registry{
		order: generators,
		byID:  byID,
	}
}

// List returns metadata for every registered algorithm in display order.
func (r *Registry) List() []AlgorithmInfo {
	out := make([]AlgorithmInfo, len(r.order))
	for i, gen := range r.order {
		out[i] = gen.Info()
	}
	return out
}

// Get looks up a Generator by its stable string ID.
func (r *Registry) Get(id string) (Generator, bool) {
	gen, ok := r.byID[id]
	return gen, ok
}

// Generate runs the named algorithm on the classic square grid topology.
func (r *Registry) Generate(algoID string, width, height int, seed uint64) (*GenerationResult, error) {
	return r.GenerateWithTopology(TopologySquare, algoID, width, height, seed)
}

// GenerateWithTopology runs the named algorithm on the requested tile topology
// (square, hex, pentagon, triangle, or polar) with deterministic PCG seeding.
func (r *Registry) GenerateWithTopology(topology, algoID string, width, height int, seed uint64) (*GenerationResult, error) {
	if topology == "" {
		topology = TopologySquare
	}
	topoInfo, ok := GetTopology(topology)
	if !ok {
		return nil, fmt.Errorf("unknown topology %q", topology)
	}

	gen, ok := r.Get(algoID)
	if !ok {
		return nil, fmt.Errorf("unknown algorithm %q", algoID)
	}

	if width < topoInfo.MinWidth || width > topoInfo.MaxWidth {
		return nil, fmt.Errorf("width %d out of range [%d, %d] for %s", width, topoInfo.MinWidth, topoInfo.MaxWidth, topology)
	}
	if !topoInfo.SingleDim && (height < topoInfo.MinHeight || height > topoInfo.MaxHeight) {
		return nil, fmt.Errorf("height %d out of range [%d, %d] for %s", height, topoInfo.MinHeight, topoInfo.MaxHeight, topology)
	}
	if topoInfo.SingleDim {
		height = width
	}

	// Derive a deterministic PCG generator from seed.
	rng := rand.New(rand.NewPCG(seed, seed^0x9e3779b97f4a7c15))

	if topology == TopologySquare {
		var (
			grid          *Grid
			finalWeave    []uint8
			initialWalls  []uint8
			initialStates []CellState
			steps         []Step
		)
		if wg, ok := gen.(WeaveCapable); ok {
			grid, finalWeave, initialWalls, initialStates, steps = wg.GenerateWeave(width, height, rng)
		} else {
			grid, initialWalls, initialStates, steps = gen.Generate(width, height, rng)
		}

		start := Coord{X: 0, Y: 0}
		// Never start on a bridge cell if weave generated one at (0,0) (rare edge case).
		var distances []int
		var goal Coord
		var maxDist int
		var optimalPath []Coord
		if len(finalWeave) > 0 {
			distances, goal, maxDist = ComputeWeaveDistances(grid, finalWeave, start)
			optimalPath = SolveWeaveBFS(grid, finalWeave, start, goal)
		} else {
			distances, goal, maxDist = ComputeDistances(grid, start)
			optimalPath = SolveBFS(grid, start, goal)
		}

		return &GenerationResult{
			Topology:      TopologySquare,
			Algorithm:     gen.Info(),
			Width:         width,
			Height:        height,
			Seed:          seed,
			InitialWalls:  initialWalls,
			InitialStates: initialStates,
			FinalWalls:    grid.Snapshot(),
			FinalWeave:    finalWeave,
			Steps:         steps,
			Start:         start,
			Goal:          goal,
			OptimalPath:   optimalPath,
			Distances:     distances,
			MaxDistance:   maxDist,
			DeadEnds:      grid.DeadEndCount(),
		}, nil
	}

	if gen.Info().GridOnly {
		return nil, fmt.Errorf("algorithm %q only supports the square grid topology", algoID)
	}

	var poly *PolyGraph
	switch topology {
	case TopologyHex:
		poly = NewHexGraph(width, height)
	case TopologyPentagon:
		poly = NewCairoPentagonGraph(width, height)
	case TopologyTriangle:
		poly = NewTriangleGraph(width, height)
	case TopologyPolar:
		poly = NewPolarGraph(width)
	}

	initialOpen, initialStates, steps, err := runPolyAlgorithm(algoID, poly, rng)
	if err != nil {
		return nil, err
	}

	startCell := 0
	cellDists, goalCell, maxDist := ComputePolyDistances(poly, startCell)
	optCells := SolvePolyBFS(poly, startCell, goalCell)

	return &GenerationResult{
		Topology:    topology,
		Algorithm:   gen.Info(),
		Width:       width,
		Height:      height,
		Seed:        seed,
		Steps:       steps,
		Start:       Coord{X: 0, Y: 0},
		Goal:        Coord{X: goalCell, Y: 0},
		MaxDistance: maxDist,
		DeadEnds:    poly.DeadEndCount(),
		Poly: &PolyMazeData{
			BoundsWidth:   poly.BoundsWidth,
			BoundsHeight:  poly.BoundsHeight,
			Cells:         poly.Cells,
			Edges:         poly.Edges,
			InitialOpen:   initialOpen,
			InitialStates: initialStates,
			StartCell:     startCell,
			GoalCell:      goalCell,
			OptimalCells:  optCells,
			CellDistances: cellDists,
		},
	}, nil
}

// GenerateWithTopology runs a built-in algorithm on a chosen topology using DefaultRegistry.
func GenerateWithTopology(topology, algoID string, width, height int, seed uint64) (*GenerationResult, error) {
	return DefaultRegistry.GenerateWithTopology(topology, algoID, width, height, seed)
}

// DefaultRegistry is a shared read-only registry of all built-in algorithms.
var DefaultRegistry = NewRegistry()

// ListAlgorithms returns metadata for all built-in algorithms in display order.
func ListAlgorithms() []AlgorithmInfo {
	return DefaultRegistry.List()
}

// Generate runs a built-in algorithm using DefaultRegistry.
func Generate(algoID string, width, height int, seed uint64) (*GenerationResult, error) {
	return DefaultRegistry.Generate(algoID, width, height, seed)
}

// emptyStates returns a zero-initialized CellState slice (all StateUnvisited).
func emptyStates(width, height int) []CellState {
	return make([]CellState, width*height)
}

// filledStates returns a CellState slice filled with a single initial state.
func filledStates(width, height int, state CellState) []CellState {
	out := make([]CellState, width*height)
	for i := range out {
		out[i] = state
	}
	return out
}
