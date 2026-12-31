package maze

import (
	"fmt"
	"math/rand/v2"
)

const (
	// MinSize is the minimum allowed width or height of a maze.
	MinSize = 5
	// MaxWidth caps horizontal dimensions so rendering and JSON traces stay responsive.
	MaxWidth = 65
	// MaxHeight caps vertical dimensions so rendering and JSON traces stay responsive.
	MaxHeight = 50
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

// NewRegistry constructs a Registry containing all 24 built-in algorithms,
// ordered thoughtfully from classic carving techniques to unbiased walks,
// wall-adding division, streaming row builders, biased baselines, and
// 3D/4D topological generators.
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
		ChaosGenerator{},
		KnottedCorridorGenerator{},
		Honeycomb24CellGenerator{},
		HopfFibrationGenerator{},
		KleinBottleGenerator{},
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
		info := gen.Info()
		info.ChaosScope = chaosScopeFor(info.ID)
		if entry, ok := codexByID[info.ID]; ok {
			info.PersonalityTag = entry.PersonalityTag
			info.RecommendedTopology = entry.RecommendedTopology
		}
		out[i] = info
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
	return r.GenerateWithOptions(topology, algoID, width, height, seed, nil)
}

// GenerateWithOptions runs the named algorithm on the requested tile topology
// with optional algorithm-specific configuration (such as Chaos mode parameters).
func (r *Registry) GenerateWithOptions(topology, algoID string, width, height int, seed uint64, opts *GenerateOptions) (*GenerationResult, error) {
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

	if !gen.Info().SupportsTopology(topoInfo) {
		info := gen.Info()
		if info.GridOnly {
			return nil, fmt.Errorf("algorithm %q only supports the square grid topology", algoID)
		}
		if info.MinDimension > 0 && topoInfo.Dimension < info.MinDimension {
			return nil, fmt.Errorf("algorithm %q requires at least %dD topology, got %s (%dD)", algoID, info.MinDimension, topology, topoInfo.Dimension)
		}
		return nil, fmt.Errorf("algorithm %q does not support topology %q", algoID, topology)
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

	var chaosOpts *ChaosOptions
	if opts != nil {
		chaosOpts = opts.Chaos
	}

	if topology == TopologySquare {
		var (
			grid          *Grid
			finalWeave    []uint8
			initialWalls  []uint8
			initialStates []CellState
			steps         []Step
			zones         []ZoneInfo
			cellZones     []int
			chaosLayout   string
			err           error
		)
		if zc, ok := gen.(ZoneCapable); ok {
			grid, initialWalls, initialStates, steps, zones, cellZones, chaosLayout, err = zc.GenerateWithZones(width, height, rng, chaosOpts)
			if err != nil {
				return nil, err
			}
		} else if wg, ok := gen.(WeaveCapable); ok {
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
			ChaosLayout:   chaosLayout,
			Zones:         zones,
			CellZones:     cellZones,
		}, nil
	}

	if Is3DTopology(topology) {
		depth := topoInfo.DefaultDepth
		if opts != nil && opts.Depth != 0 {
			depth = opts.Depth
		}
		if depth < topoInfo.MinDepth || depth > topoInfo.MaxDepth {
			return nil, fmt.Errorf("depth %d out of range [%d, %d] for %s", depth, topoInfo.MinDepth, topoInfo.MaxDepth, topology)
		}

		if topology == TopologyCube3D {
			poly, cubeEdges := NewCube3DGraph(width, height, depth)

			var (
				initialOpen   []bool
				initialStates []CellState
				steps         []Step
				zones         []ZoneInfo
				cellZones     []int
				chaosLayout   string
				err           error
			)
			if algoID == "chaos" {
				initialOpen, initialStates, steps, zones, cellZones, chaosLayout, err = generatePolyChaos(topology, poly, rng, chaosOpts)
			} else if isSpatialExclusiveAlgo(algoID) {
				var sres SpatialAlgorithmResult
				sres, err = runSpatialExclusiveAlgorithm(algoID, poly, SpatialContext{
					Topology:  topology,
					Dimension: 3,
					Width:     width,
					Height:    height,
					Depth:     depth,
				}, rng)
				initialOpen, initialStates, steps, zones, cellZones, chaosLayout = sres.InitialOpen, sres.InitialStates, sres.Steps, sres.Zones, sres.CellZones, sres.ZoneLabel
			} else {
				initialOpen, initialStates, steps, err = runPolyAlgorithm(algoID, poly, rng)
			}
			if err != nil {
				return nil, err
			}

			finalOpen := poly.SnapshotOpen()
			for i := range cubeEdges {
				cubeEdges[i].Open = finalOpen[i]
			}

			initialWalls := Walls3DFromOpen(width, height, depth, cubeEdges, initialOpen)
			finalWalls := Walls3DFromOpen(width, height, depth, cubeEdges, finalOpen)

			startCell := 0
			cellDists, goalCell, maxDist := ComputePolyDistances(poly, startCell)
			optCells := SolvePolyBFS(poly, startCell, goalCell)

			return &GenerationResult{
				Topology:    TopologyCube3D,
				Algorithm:   gen.Info(),
				Width:       width,
				Height:      height,
				Depth:       depth,
				Seed:        seed,
				Steps:       steps,
				Start:       Coord{X: 0, Y: 0},
				Goal:        Coord{X: goalCell, Y: 0},
				MaxDistance: maxDist,
				DeadEnds:    poly.DeadEndCount(),
				ChaosLayout: chaosLayout,
				Zones:       zones,
				CellZones:   cellZones,
				Cube3D: &Cube3DData{
					Width:         width,
					Height:        height,
					Depth:         depth,
					InitialWalls:  initialWalls,
					FinalWalls:    finalWalls,
					InitialStates: initialStates,
					Edges:         cubeEdges,
					StartCell:     startCell,
					GoalCell:      goalCell,
					OptimalCells:  optCells,
					CellDistances: cellDists,
				},
			}, nil
		}

		base := NewBasePoly2D(topoInfo.BaseShape, width, height)
		poly, basePoly, prismEdges := NewPolyPrism3DGraph(base, depth)

		var (
			initialOpen   []bool
			initialStates []CellState
			steps         []Step
			zones         []ZoneInfo
			cellZones     []int
			chaosLayout   string
			err           error
		)
		if algoID == "chaos" {
			initialOpen, initialStates, steps, zones, cellZones, chaosLayout, err = generatePolyChaos(topology, poly, rng, chaosOpts)
		} else if isSpatialExclusiveAlgo(algoID) {
			var sres SpatialAlgorithmResult
			sres, err = runSpatialExclusiveAlgorithm(algoID, poly, SpatialContext{
				Topology:   topology,
				Dimension:  3,
				Width:      width,
				Height:     height,
				Depth:      depth,
				IsPrism:    true,
				LayerCells: len(basePoly.Cells),
			}, rng)
			initialOpen, initialStates, steps, zones, cellZones, chaosLayout = sres.InitialOpen, sres.InitialStates, sres.Steps, sres.Zones, sres.CellZones, sres.ZoneLabel
		} else {
			initialOpen, initialStates, steps, err = runPolyAlgorithm(algoID, poly, rng)
		}
		if err != nil {
			return nil, err
		}

		finalOpen := poly.SnapshotOpen()
		for i := range prismEdges {
			prismEdges[i].Open = finalOpen[i]
		}

		startCell := 0
		cellDists, goalCell, maxDist := ComputePolyDistances(poly, startCell)
		optCells := SolvePolyBFS(poly, startCell, goalCell)

		return &GenerationResult{
			Topology:    topology,
			Algorithm:   gen.Info(),
			Width:       width,
			Height:      height,
			Depth:       depth,
			Seed:        seed,
			Steps:       steps,
			Start:       Coord{X: 0, Y: 0},
			Goal:        Coord{X: goalCell, Y: 0},
			MaxDistance: maxDist,
			DeadEnds:    poly.DeadEndCount(),
			ChaosLayout: chaosLayout,
			Zones:       zones,
			CellZones:   cellZones,
			Cube3D: &Cube3DData{
				Width:         width,
				Height:        height,
				Depth:         depth,
				InitialStates: initialStates,
				StartCell:     startCell,
				GoalCell:      goalCell,
				OptimalCells:  optCells,
				CellDistances: cellDists,
				BaseShape:     topoInfo.BaseShape,
				LayerCells:    len(basePoly.Cells),
				BasePoly:      basePoly,
				PrismEdges:    prismEdges,
				InitialOpen:   initialOpen,
			},
		}, nil
	}

	if Is4DTopology(topology) {
		depth := topoInfo.DefaultDepth
		sizeT := topoInfo.DefaultSizeT
		if opts != nil {
			if opts.Depth != 0 {
				depth = opts.Depth
			}
			if opts.SizeT != 0 {
				sizeT = opts.SizeT
			}
		}
		if depth < topoInfo.MinDepth || depth > topoInfo.MaxDepth {
			return nil, fmt.Errorf("depth %d out of range [%d, %d] for %s", depth, topoInfo.MinDepth, topoInfo.MaxDepth, topology)
		}
		if sizeT < topoInfo.MinSizeT || sizeT > topoInfo.MaxSizeT {
			return nil, fmt.Errorf("sizeT %d out of range [%d, %d] for %s", sizeT, topoInfo.MinSizeT, topoInfo.MaxSizeT, topology)
		}

		if topology == TopologyHyper4D {
			poly, hyperEdges := NewHypercube4DGraph(width, height, depth, sizeT)

			var (
				initialOpen   []bool
				initialStates []CellState
				steps         []Step
				zones         []ZoneInfo
				cellZones     []int
				chaosLayout   string
				err           error
			)
			if algoID == "chaos" {
				initialOpen, initialStates, steps, zones, cellZones, chaosLayout, err = generatePolyChaos(topology, poly, rng, chaosOpts)
			} else if isSpatialExclusiveAlgo(algoID) {
				var sres SpatialAlgorithmResult
				sres, err = runSpatialExclusiveAlgorithm(algoID, poly, SpatialContext{
					Topology:  topology,
					Dimension: 4,
					Width:     width,
					Height:    height,
					Depth:     depth,
					SizeT:     sizeT,
				}, rng)
				initialOpen, initialStates, steps, zones, cellZones, chaosLayout = sres.InitialOpen, sres.InitialStates, sres.Steps, sres.Zones, sres.CellZones, sres.ZoneLabel
			} else {
				initialOpen, initialStates, steps, err = runPolyAlgorithm(algoID, poly, rng)
			}
			if err != nil {
				return nil, err
			}

			finalOpen := poly.SnapshotOpen()
			for i := range hyperEdges {
				hyperEdges[i].Open = finalOpen[i]
			}

			initialWalls := Walls4DFromOpen(width, height, depth, sizeT, hyperEdges, initialOpen)
			finalWalls := Walls4DFromOpen(width, height, depth, sizeT, hyperEdges, finalOpen)

			startCell := 0
			cellDists, goalCell, maxDist := ComputePolyDistances(poly, startCell)
			optCells := SolvePolyBFS(poly, startCell, goalCell)

			return &GenerationResult{
				Topology:    TopologyHyper4D,
				Algorithm:   gen.Info(),
				Width:       width,
				Height:      height,
				Depth:       depth,
				SizeT:       sizeT,
				Seed:        seed,
				Steps:       steps,
				Start:       Coord{X: 0, Y: 0},
				Goal:        Coord{X: goalCell, Y: 0},
				MaxDistance: maxDist,
				DeadEnds:    poly.DeadEndCount(),
				ChaosLayout: chaosLayout,
				Zones:       zones,
				CellZones:   cellZones,
				Hyper4D: &Hyper4DData{
					Width:         width,
					Height:        height,
					Depth:         depth,
					SizeT:         sizeT,
					InitialWalls:  initialWalls,
					FinalWalls:    finalWalls,
					InitialStates: initialStates,
					Edges:         hyperEdges,
					StartCell:     startCell,
					GoalCell:      goalCell,
					OptimalCells:  optCells,
					CellDistances: cellDists,
				},
			}, nil
		}

		base := NewBasePoly2D(topoInfo.BaseShape, width, height)
		poly, basePoly, prismEdges := NewPolyPrism4DGraph(base, depth, sizeT)

		var (
			initialOpen   []bool
			initialStates []CellState
			steps         []Step
			zones         []ZoneInfo
			cellZones     []int
			chaosLayout   string
			err           error
		)
		if algoID == "chaos" {
			initialOpen, initialStates, steps, zones, cellZones, chaosLayout, err = generatePolyChaos(topology, poly, rng, chaosOpts)
		} else if isSpatialExclusiveAlgo(algoID) {
			var sres SpatialAlgorithmResult
			sres, err = runSpatialExclusiveAlgorithm(algoID, poly, SpatialContext{
				Topology:   topology,
				Dimension:  4,
				Width:      width,
				Height:     height,
				Depth:      depth,
				SizeT:      sizeT,
				IsPrism:    true,
				LayerCells: len(basePoly.Cells),
			}, rng)
			initialOpen, initialStates, steps, zones, cellZones, chaosLayout = sres.InitialOpen, sres.InitialStates, sres.Steps, sres.Zones, sres.CellZones, sres.ZoneLabel
		} else {
			initialOpen, initialStates, steps, err = runPolyAlgorithm(algoID, poly, rng)
		}
		if err != nil {
			return nil, err
		}

		finalOpen := poly.SnapshotOpen()
		for i := range prismEdges {
			prismEdges[i].Open = finalOpen[i]
		}

		startCell := 0
		cellDists, goalCell, maxDist := ComputePolyDistances(poly, startCell)
		optCells := SolvePolyBFS(poly, startCell, goalCell)

		return &GenerationResult{
			Topology:    topology,
			Algorithm:   gen.Info(),
			Width:       width,
			Height:      height,
			Depth:       depth,
			SizeT:       sizeT,
			Seed:        seed,
			Steps:       steps,
			Start:       Coord{X: 0, Y: 0},
			Goal:        Coord{X: goalCell, Y: 0},
			MaxDistance: maxDist,
			DeadEnds:    poly.DeadEndCount(),
			ChaosLayout: chaosLayout,
			Zones:       zones,
			CellZones:   cellZones,
			Hyper4D: &Hyper4DData{
				Width:         width,
				Height:        height,
				Depth:         depth,
				SizeT:         sizeT,
				InitialStates: initialStates,
				StartCell:     startCell,
				GoalCell:      goalCell,
				OptimalCells:  optCells,
				CellDistances: cellDists,
				BaseShape:     topoInfo.BaseShape,
				LayerCells:    len(basePoly.Cells),
				BasePoly:      basePoly,
				PrismEdges:    prismEdges,
				InitialOpen:   initialOpen,
			},
		}, nil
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

	var (
		initialOpen   []bool
		initialStates []CellState
		steps         []Step
		zones         []ZoneInfo
		cellZones     []int
		chaosLayout   string
		err           error
	)
	if algoID == "chaos" {
		initialOpen, initialStates, steps, zones, cellZones, chaosLayout, err = generatePolyChaos(topology, poly, rng, chaosOpts)
	} else {
		initialOpen, initialStates, steps, err = runPolyAlgorithm(algoID, poly, rng)
	}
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
		ChaosLayout: chaosLayout,
		Zones:       zones,
		CellZones:   cellZones,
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

// GenerateWithOptions runs a built-in algorithm on a chosen topology with optional
// algorithm-specific settings using DefaultRegistry.
func GenerateWithOptions(topology, algoID string, width, height int, seed uint64, opts *GenerateOptions) (*GenerationResult, error) {
	return DefaultRegistry.GenerateWithOptions(topology, algoID, width, height, seed, opts)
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
