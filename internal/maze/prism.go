package maze

import (
	"fmt"
	"math"
)

// PolyLayerData captures the shared 2D polygonal cross-section extruded across
// Z layers (3D prism) and T spacetime eras (4D hyperprism).
type PolyLayerData struct {
	BoundsWidth  float64    `json:"boundsWidth"`
	BoundsHeight float64    `json:"boundsHeight"`
	LayerSpacing float64    `json:"layerSpacing"`
	Cells        []PolyCell `json:"cells"`
	Edges        []PolyEdge `json:"edges"`
}

// PrismEdge represents a single internal carveable edge in a 3D polygonal prism
// or 4D polygonal hyperprism maze.
type PrismEdge struct {
	ID         int    `json:"id"`
	A          int    `json:"a"`
	B          int    `json:"b"`
	Kind       string `json:"kind"`       // "planar", "vertical", or "temporal"
	BaseEdgeID int    `json:"baseEdgeId"` // 0-based index into BasePoly.Edges for "planar", -1 otherwise
	Open       bool   `json:"open"`
}

// NewBasePoly2D constructs the 2D cross-sectional polygonal graph for a base shape.
func NewBasePoly2D(baseShape string, w, h int) *PolyGraph {
	switch baseShape {
	case "hex":
		return NewHexGraph(w, h)
	case "pentagon":
		return NewCairoPentagonGraph(w, h)
	case "triangle":
		return NewTriangleGraph(w, h)
	case "polar":
		return NewPolarGraph(w)
	default:
		return nil
	}
}

// computeLayerSpacing returns the mean internal center-to-center distance of base,
// clamped to [0.65, 2.0] with fallback 1.0 when no internal edges exist.
func computeLayerSpacing(base *PolyGraph) float64 {
	if base == nil {
		return 1.0
	}
	var sum float64
	var count int
	for _, e := range base.Edges {
		if e.B == -1 {
			continue
		}
		ca := base.Cells[e.A].Center
		cb := base.Cells[e.B].Center
		sum += math.Hypot(cb.X-ca.X, cb.Y-ca.Y)
		count++
	}
	if count == 0 {
		return 1.0
	}
	spacing := sum / float64(count)
	if spacing < 0.65 {
		return 0.65
	}
	if spacing > 2.0 {
		return 2.0
	}
	return spacing
}

func makeLayerData(base *PolyGraph) *PolyLayerData {
	cells := make([]PolyCell, len(base.Cells))
	copy(cells, base.Cells)
	edges := make([]PolyEdge, len(base.Edges))
	copy(edges, base.Edges)
	return &PolyLayerData{
		BoundsWidth:  base.BoundsWidth,
		BoundsHeight: base.BoundsHeight,
		LayerSpacing: computeLayerSpacing(base),
		Cells:        cells,
		Edges:        edges,
	}
}

// NewPolyPrism3DGraph extrudes a 2D PolyGraph across depth Z layers.
// Flat cell IDs follow cellID = z*layerCells + baseIdx.
func NewPolyPrism3DGraph(base *PolyGraph, depth int) (*PolyGraph, *PolyLayerData, []PrismEdge) {
	layer := makeLayerData(base)
	layerCells := len(base.Cells)
	n := layerCells * depth

	cells := make([]PolyCell, n)
	centerZ := make([]float64, n)
	adj := make([][]PolyAdj, n)

	for z := 0; z < depth; z++ {
		cz := (float64(z) + 0.5) * layer.LayerSpacing
		baseOffset := z * layerCells
		for i := 0; i < layerCells; i++ {
			id := baseOffset + i
			cells[id] = PolyCell{
				ID:     id,
				Center: base.Cells[i].Center,
			}
			centerZ[id] = cz
		}
	}

	polyEdges := make([]PolyEdge, 0, len(base.Edges)*depth+layerCells*(depth-1))
	prismEdges := make([]PrismEdge, 0, len(base.Edges)*depth+layerCells*(depth-1))

	addEdge := func(a, b int, kind string, baseEdgeID int, p1, p2 Point) {
		eid := len(polyEdges)
		polyEdges = append(polyEdges, PolyEdge{
			ID:   eid,
			A:    a,
			B:    b,
			P1:   p1,
			P2:   p2,
			Open: false,
		})
		prismEdges = append(prismEdges, PrismEdge{
			ID:         eid,
			A:          a,
			B:          b,
			Kind:       kind,
			BaseEdgeID: baseEdgeID,
			Open:       false,
		})
		adj[a] = append(adj[a], PolyAdj{Neighbor: b, EdgeID: eid})
		adj[b] = append(adj[b], PolyAdj{Neighbor: a, EdgeID: eid})
	}

	for z := 0; z < depth; z++ {
		baseOffset := z * layerCells
		for beID, be := range base.Edges {
			if be.B == -1 {
				continue
			}
			addEdge(baseOffset+be.A, baseOffset+be.B, "planar", beID, be.P1, be.P2)
		}
		if z+1 < depth {
			nextOffset := (z + 1) * layerCells
			for i := 0; i < layerCells; i++ {
				c := base.Cells[i].Center
				addEdge(baseOffset+i, nextOffset+i, "vertical", -1, c, c)
			}
		}
	}

	g := &PolyGraph{
		Cells:        cells,
		Edges:        polyEdges,
		Adj:          adj,
		BoundsWidth:  base.BoundsWidth,
		BoundsHeight: base.BoundsHeight,
		Is3D:         true,
		BoundsDepth:  float64(depth) * layer.LayerSpacing,
		CenterZ:      centerZ,
	}
	return g, layer, prismEdges
}

// NewPolyPrism4DGraph extrudes a 2D PolyGraph across depth Z layers and sizeT time eras.
// Flat cell IDs follow cellID = (t*depth+z)*layerCells + baseIdx.
func NewPolyPrism4DGraph(base *PolyGraph, depth, sizeT int) (*PolyGraph, *PolyLayerData, []PrismEdge) {
	layer := makeLayerData(base)
	layerCells := len(base.Cells)
	n := layerCells * depth * sizeT

	cells := make([]PolyCell, n)
	centerZ := make([]float64, n)
	centerT := make([]float64, n)
	adj := make([][]PolyAdj, n)

	for t := 0; t < sizeT; t++ {
		ct := (float64(t) + 0.5) * layer.LayerSpacing
		for z := 0; z < depth; z++ {
			cz := (float64(z) + 0.5) * layer.LayerSpacing
			baseOffset := (t*depth + z) * layerCells
			for i := 0; i < layerCells; i++ {
				id := baseOffset + i
				cells[id] = PolyCell{
					ID:     id,
					Center: base.Cells[i].Center,
				}
				centerZ[id] = cz
				centerT[id] = ct
			}
		}
	}

	est := len(base.Edges)*depth*sizeT + layerCells*(depth-1)*sizeT + layerCells*depth*(sizeT-1)
	if est < 0 {
		est = 0
	}
	polyEdges := make([]PolyEdge, 0, est)
	prismEdges := make([]PrismEdge, 0, est)

	addEdge := func(a, b int, kind string, baseEdgeID int, p1, p2 Point) {
		eid := len(polyEdges)
		polyEdges = append(polyEdges, PolyEdge{
			ID:   eid,
			A:    a,
			B:    b,
			P1:   p1,
			P2:   p2,
			Open: false,
		})
		prismEdges = append(prismEdges, PrismEdge{
			ID:         eid,
			A:          a,
			B:          b,
			Kind:       kind,
			BaseEdgeID: baseEdgeID,
			Open:       false,
		})
		adj[a] = append(adj[a], PolyAdj{Neighbor: b, EdgeID: eid})
		adj[b] = append(adj[b], PolyAdj{Neighbor: a, EdgeID: eid})
	}

	for t := 0; t < sizeT; t++ {
		for z := 0; z < depth; z++ {
			baseOffset := (t*depth + z) * layerCells
			for beID, be := range base.Edges {
				if be.B == -1 {
					continue
				}
				addEdge(baseOffset+be.A, baseOffset+be.B, "planar", beID, be.P1, be.P2)
			}
			if z+1 < depth {
				nextOffset := (t*depth + z + 1) * layerCells
				for i := 0; i < layerCells; i++ {
					c := base.Cells[i].Center
					addEdge(baseOffset+i, nextOffset+i, "vertical", -1, c, c)
				}
			}
			if t+1 < sizeT {
				nextOffset := ((t+1)*depth + z) * layerCells
				for i := 0; i < layerCells; i++ {
					c := base.Cells[i].Center
					addEdge(baseOffset+i, nextOffset+i, "temporal", -1, c, c)
				}
			}
		}
	}

	g := &PolyGraph{
		Cells:        cells,
		Edges:        polyEdges,
		Adj:          adj,
		BoundsWidth:  base.BoundsWidth,
		BoundsHeight: base.BoundsHeight,
		Is4D:         true,
		BoundsDepth:  float64(depth) * layer.LayerSpacing,
		BoundsT:      float64(sizeT) * layer.LayerSpacing,
		CenterZ:      centerZ,
		CenterT:      centerT,
	}
	return g, layer, prismEdges
}

// polyGraphFromPrism3D reconstructs a 3D PolyGraph from serialized BasePoly and PrismEdges.
func polyGraphFromPrism3D(data *Cube3DData) *PolyGraph {
	layer := data.BasePoly
	layerCells := data.LayerCells
	if layerCells <= 0 {
		layerCells = len(layer.Cells)
	}
	n := layerCells * data.Depth
	cells := make([]PolyCell, n)
	centerZ := make([]float64, n)
	adj := make([][]PolyAdj, n)

	for z := 0; z < data.Depth; z++ {
		cz := (float64(z) + 0.5) * layer.LayerSpacing
		baseOffset := z * layerCells
		for i := 0; i < layerCells; i++ {
			id := baseOffset + i
			cells[id] = PolyCell{
				ID:     id,
				Center: layer.Cells[i].Center,
			}
			centerZ[id] = cz
		}
	}

	polyEdges := make([]PolyEdge, len(data.PrismEdges))
	for i, pe := range data.PrismEdges {
		var p1, p2 Point
		if pe.Kind == "planar" && pe.BaseEdgeID >= 0 && pe.BaseEdgeID < len(layer.Edges) {
			p1 = layer.Edges[pe.BaseEdgeID].P1
			p2 = layer.Edges[pe.BaseEdgeID].P2
		} else {
			p1 = cells[pe.A].Center
			p2 = cells[pe.B].Center
		}
		polyEdges[i] = PolyEdge{
			ID:   pe.ID,
			A:    pe.A,
			B:    pe.B,
			P1:   p1,
			P2:   p2,
			Open: pe.Open,
		}
		adj[pe.A] = append(adj[pe.A], PolyAdj{Neighbor: pe.B, EdgeID: pe.ID})
		adj[pe.B] = append(adj[pe.B], PolyAdj{Neighbor: pe.A, EdgeID: pe.ID})
	}

	return &PolyGraph{
		Cells:        cells,
		Edges:        polyEdges,
		Adj:          adj,
		BoundsWidth:  layer.BoundsWidth,
		BoundsHeight: layer.BoundsHeight,
		Is3D:         true,
		BoundsDepth:  float64(data.Depth) * layer.LayerSpacing,
		CenterZ:      centerZ,
	}
}

// polyGraphFromPrism4D reconstructs a 4D PolyGraph from serialized BasePoly and PrismEdges.
func polyGraphFromPrism4D(data *Hyper4DData) *PolyGraph {
	layer := data.BasePoly
	layerCells := data.LayerCells
	if layerCells <= 0 {
		layerCells = len(layer.Cells)
	}
	n := layerCells * data.Depth * data.SizeT
	cells := make([]PolyCell, n)
	centerZ := make([]float64, n)
	centerT := make([]float64, n)
	adj := make([][]PolyAdj, n)

	for t := 0; t < data.SizeT; t++ {
		ct := (float64(t) + 0.5) * layer.LayerSpacing
		for z := 0; z < data.Depth; z++ {
			cz := (float64(z) + 0.5) * layer.LayerSpacing
			baseOffset := (t*data.Depth + z) * layerCells
			for i := 0; i < layerCells; i++ {
				id := baseOffset + i
				cells[id] = PolyCell{
					ID:     id,
					Center: layer.Cells[i].Center,
				}
				centerZ[id] = cz
				centerT[id] = ct
			}
		}
	}

	polyEdges := make([]PolyEdge, len(data.PrismEdges))
	for i, pe := range data.PrismEdges {
		var p1, p2 Point
		if pe.Kind == "planar" && pe.BaseEdgeID >= 0 && pe.BaseEdgeID < len(layer.Edges) {
			p1 = layer.Edges[pe.BaseEdgeID].P1
			p2 = layer.Edges[pe.BaseEdgeID].P2
		} else {
			p1 = cells[pe.A].Center
			p2 = cells[pe.B].Center
		}
		polyEdges[i] = PolyEdge{
			ID:   pe.ID,
			A:    pe.A,
			B:    pe.B,
			P1:   p1,
			P2:   p2,
			Open: pe.Open,
		}
		adj[pe.A] = append(adj[pe.A], PolyAdj{Neighbor: pe.B, EdgeID: pe.ID})
		adj[pe.B] = append(adj[pe.B], PolyAdj{Neighbor: pe.A, EdgeID: pe.ID})
	}

	return &PolyGraph{
		Cells:        cells,
		Edges:        polyEdges,
		Adj:          adj,
		BoundsWidth:  layer.BoundsWidth,
		BoundsHeight: layer.BoundsHeight,
		Is4D:         true,
		BoundsDepth:  float64(data.Depth) * layer.LayerSpacing,
		BoundsT:      float64(data.SizeT) * layer.LayerSpacing,
		CenterZ:      centerZ,
		CenterT:      centerT,
	}
}

// CellCoord3D returns the coordinate of cellID within Cube3DData.
// For polygonal prism mazes (BasePoly != nil), it returns {X: baseIdx, Y: 0, Z: z}.
func CellCoord3D(data *Cube3DData, cellID int) Coord3D {
	if data.BasePoly != nil {
		layerCells := data.LayerCells
		if layerCells <= 0 {
			layerCells = len(data.BasePoly.Cells)
		}
		if layerCells > 0 {
			return Coord3D{
				X: cellID % layerCells,
				Y: 0,
				Z: cellID / layerCells,
			}
		}
	}
	return CoordFromCell3D(cellID, data.Width, data.Height)
}

// CellCoord4D returns the coordinate of cellID within Hyper4DData.
// For polygonal hyperprism mazes (BasePoly != nil), it returns {X: baseIdx, Y: 0, Z: z, T: t}.
func CellCoord4D(data *Hyper4DData, cellID int) Coord4D {
	if data.BasePoly != nil {
		layerCells := data.LayerCells
		if layerCells <= 0 {
			layerCells = len(data.BasePoly.Cells)
		}
		if layerCells > 0 && data.Depth > 0 {
			vol := layerCells * data.Depth
			t := cellID / vol
			rem := cellID % vol
			return Coord4D{
				X: rem % layerCells,
				Y: 0,
				Z: rem / layerCells,
				T: t,
			}
		}
	}
	return CoordFromCell4D(cellID, data.Width, data.Height, data.Depth)
}

// ReplayPrismOpen applies every Step.EdgeOp and Step.EdgeOps onto initialOpen
// so tests verify bit-for-bit replay fidelity between the trace and PrismEdges.
func ReplayPrismOpen(initialOpen []bool, steps []Step) ([]bool, error) {
	open := make([]bool, len(initialOpen))
	copy(open, initialOpen)

	apply := func(i int, op EdgeOp) error {
		if op.EdgeID < 0 || op.EdgeID >= len(open) {
			return fmt.Errorf("step %d: invalid prism edgeId %d", i, op.EdgeID)
		}
		open[op.EdgeID] = op.Open
		return nil
	}

	for i, step := range steps {
		if step.EdgeOp != nil {
			if err := apply(i, *step.EdgeOp); err != nil {
				return nil, err
			}
		}
		for _, op := range step.EdgeOps {
			if err := apply(i, op); err != nil {
				return nil, err
			}
		}
	}
	return open, nil
}
