package maze

import (
	"fmt"
	"math/rand/v2"
)

// SpatialContext provides dimensional and geometric context to 3D/4D-exclusive
// maze generation algorithms operating on a PolyGraph.
type SpatialContext struct {
	Topology   string
	Dimension  int // 3 or 4
	Width      int
	Height     int
	Depth      int
	SizeT      int // 0 for 3D
	IsPrism    bool
	LayerCells int // len(base.Cells) when IsPrism is true
}

// SpatialAlgorithmResult holds the outputs of a 3D/4D-exclusive maze algorithm.
type SpatialAlgorithmResult struct {
	InitialOpen   []bool
	InitialStates []CellState
	Steps         []Step
	Zones         []ZoneInfo
	CellZones     []int
	ZoneLabel     string // populates GenerationResult.ChaosLayout for zone legend header
}

type spatialZoneSpec struct {
	ID   string
	Name string
}

// isSpatialExclusiveAlgo reports whether algoID is one of the 3D/4D-exclusive
// spatial algorithms dispatched via runSpatialExclusiveAlgorithm.
func isSpatialExclusiveAlgo(algoID string) bool {
	switch algoID {
	case "knotted_corridor",
		"honeycomb_24cell",
		"hopf_fibration",
		"klein_bottle":
		return true
	default:
		return false
	}
}

// runSpatialExclusiveAlgorithm dispatches to the matching 3D/4D-exclusive generator.
func runSpatialExclusiveAlgorithm(algoID string, g *PolyGraph, ctx SpatialContext, rng *rand.Rand) (SpatialAlgorithmResult, error) {
	switch algoID {
	case "knotted_corridor":
		return generateSpatialKnottedCorridor(g, ctx, rng)
	case "honeycomb_24cell":
		return generateSpatial24CellHoneycomb(g, ctx, rng)
	case "hopf_fibration":
		return generateSpatialHopfFibration(g, ctx, rng)
	case "klein_bottle":
		return generateSpatialKleinBottle(g, ctx, rng)
	default:
		return SpatialAlgorithmResult{}, fmt.Errorf("algorithm %q is not a spatial-exclusive algorithm", algoID)
	}
}

// spatialCellCenterNormalized maps a cell's center coordinates smoothly into [-1, 1]
// using BoundsWidth, BoundsHeight, BoundsDepth, and BoundsT. Axes with non-positive
// bounds return 0.0.
func spatialCellCenterNormalized(g *PolyGraph, cid int) (nx, ny, nz, nt float64) {
	if g == nil || cid < 0 || cid >= len(g.Cells) {
		return 0, 0, 0, 0
	}
	c := g.Cells[cid].Center
	if g.BoundsWidth > 0 {
		nx = (c.X/g.BoundsWidth)*2.0 - 1.0
	}
	if g.BoundsHeight > 0 {
		ny = (c.Y/g.BoundsHeight)*2.0 - 1.0
	}
	if g.BoundsDepth > 0 && cid < len(g.CenterZ) {
		nz = (g.CenterZ[cid]/g.BoundsDepth)*2.0 - 1.0
	}
	if g.BoundsT > 0 && cid < len(g.CenterT) {
		nt = (g.CenterT[cid]/g.BoundsT)*2.0 - 1.0
	}
	return nx, ny, nz, nt
}

// spatialEdgeBetween returns the EdgeID connecting cells a and b, or -1 if none exists.
func spatialEdgeBetween(g *PolyGraph, a, b int) int {
	if g == nil || a < 0 || a >= len(g.Adj) {
		return -1
	}
	for _, adj := range g.Adj[a] {
		if adj.Neighbor == b {
			return adj.EdgeID
		}
	}
	return -1
}

// buildSpatialZones compacts non-empty raw zone IDs into contiguous 0..K-1 zone
// indices with exact CellCount totals. If no spec matches any cell, it falls back
// to a single zone covering all cells so len(cellZones) == len(rawOwner) and
// sum(CellCount) == len(rawOwner) always hold.
func buildSpatialZones(rawOwner []int, specs []spatialZoneSpec) ([]ZoneInfo, []int) {
	n := len(rawOwner)
	cellZones := make([]int, n)
	if n == 0 {
		return nil, cellZones
	}

	rawToCompact := make(map[int]int, len(specs))
	counts := make([]int, 0, len(specs))
	zones := make([]ZoneInfo, 0, len(specs))

	for i, raw := range rawOwner {
		if raw < 0 || raw >= len(specs) {
			raw = 0
		}
		compact, ok := rawToCompact[raw]
		if !ok {
			if raw >= 0 && raw < len(specs) {
				compact = len(zones)
				rawToCompact[raw] = compact
				zones = append(zones, ZoneInfo{
					ID:            compact,
					AlgorithmID:   specs[raw].ID,
					AlgorithmName: specs[raw].Name,
				})
				counts = append(counts, 0)
			} else {
				compact = len(zones)
				rawToCompact[raw] = compact
				zones = append(zones, ZoneInfo{
					ID:            compact,
					AlgorithmID:   "region",
					AlgorithmName: "Region",
				})
				counts = append(counts, 0)
			}
		}
		cellZones[i] = compact
		counts[compact]++
	}

	for i := range zones {
		zones[i].CellCount = counts[i]
	}

	if len(zones) == 0 {
		zones = []ZoneInfo{{
			ID:            0,
			AlgorithmID:   "region",
			AlgorithmName: "Region",
			CellCount:     n,
		}}
		for i := range cellZones {
			cellZones[i] = 0
		}
	}

	return zones, cellZones
}

// ensureSpatialConnectivity scans all currently open edges in g into a DisjointSet,
// bridges any remaining disconnected components over shuffled closed internal edges,
// records a StepCarve for each added bridge, and returns the number of bridges added.
func ensureSpatialConnectivity(g *PolyGraph, rec *StepRecorder, rng *rand.Rand, tag string) int {
	n := len(g.Cells)
	if n <= 1 {
		return 0
	}

	ds := NewDisjointSet(n)
	closedInternal := make([]int, 0, len(g.Edges))
	for i := range g.Edges {
		e := g.Edges[i]
		if e.B == -1 {
			continue
		}
		if e.Open {
			ds.Union(e.A, e.B)
		} else {
			closedInternal = append(closedInternal, e.ID)
		}
	}

	rng.Shuffle(len(closedInternal), func(i, j int) {
		closedInternal[i], closedInternal[j] = closedInternal[j], closedInternal[i]
	})

	bridges := 0
	for _, eid := range closedInternal {
		e := g.Edges[eid]
		if ds.Union(e.A, e.B) {
			g.CarveEdge(eid)
			bridges++
			if rec != nil {
				msg := "Bridge disconnected component"
				if tag != "" {
					msg = fmt.Sprintf("%s: bridge disconnected component", tag)
				}
				rec.Record(Step{
					Kind:       StepCarve,
					Message:    msg,
					ActiveCell: IntPtr(e.B),
					EdgeOp:     &EdgeOp{EdgeID: eid, Open: true},
					CellMarks: []PolyCellMark{
						{Cell: e.A, State: StateVisited},
						{Cell: e.B, State: StateVisited},
					},
				})
			}
		}
	}
	return bridges
}
