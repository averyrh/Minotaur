package maze

import (
	"fmt"
	"math"
)

// Topology identifies the tile geometry used to build a maze.
const (
	TopologySquare     = "square"
	TopologyHex        = "hex"
	TopologyPentagon   = "pentagon"
	TopologyTriangle   = "triangle"
	TopologyPolar      = "polar"
	TopologyCube3D     = "cube3d"
	TopologyHyper4D    = "hyper4d"
	TopologyHex3D      = "hex3d"
	TopologyPentagon3D = "pentagon3d"
	TopologyTriangle3D = "triangle3d"
	TopologyPolar3D    = "polar3d"
	TopologyHex4D      = "hex4d"
	TopologyPentagon4D = "pentagon4d"
	TopologyTriangle4D = "triangle4d"
	TopologyPolar4D    = "polar4d"
)

// TopologyInfo describes a maze tile geometry for the UI and API validation.
type TopologyInfo struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Dimension     int    `json:"dimension"`
	BaseShape     string `json:"baseShape"`
	CellShape     string `json:"cellShape"`
	MaxNeighbors  int    `json:"maxNeighbors"`
	Description   string `json:"description"`
	DefaultWidth  int    `json:"defaultWidth"`
	DefaultHeight int    `json:"defaultHeight"`
	DefaultDepth  int    `json:"defaultDepth,omitempty"`
	DefaultSizeT  int    `json:"defaultSizeT,omitempty"`
	MinWidth      int    `json:"minWidth"`
	MaxWidth      int    `json:"maxWidth"`
	MinHeight     int    `json:"minHeight"`
	MaxHeight     int    `json:"maxHeight"`
	MinDepth      int    `json:"minDepth,omitempty"`
	MaxDepth      int    `json:"maxDepth,omitempty"`
	MinSizeT      int    `json:"minSizeT,omitempty"`
	MaxSizeT      int    `json:"maxSizeT,omitempty"`
	SingleDim     bool   `json:"singleDim,omitempty"`
}

// ListTopologies returns all supported maze tile geometries in display order.
func ListTopologies() []TopologyInfo {
	return []TopologyInfo{
		{
			ID:            TopologySquare,
			Name:          "Square Grid (4-sided)",
			Dimension:     2,
			BaseShape:     "square",
			CellShape:     "Square",
			MaxNeighbors:  4,
			Description:   "Classic orthogonal grid supporting all 20 algorithms and 2× wide play corridors.",
			DefaultWidth:  21,
			DefaultHeight: 15,
			MinWidth:      MinSize,
			MaxWidth:      MaxWidth,
			MinHeight:     MinSize,
			MaxHeight:     MaxHeight,
		},
		{
			ID:            TopologyHex,
			Name:          "Hexagonal Honeycomb (6-sided)",
			Dimension:     2,
			BaseShape:     "hex",
			CellShape:     "Hexagon",
			MaxNeighbors:  6,
			Description:   "Regular pointy-top hexagons with 6 neighbors per interior cell for organic branching.",
			DefaultWidth:  15,
			DefaultHeight: 11,
			MinWidth:      4,
			MaxWidth:      36,
			MinHeight:     4,
			MaxHeight:     28,
		},
		{
			ID:            TopologyPentagon,
			Name:          "Cairo Pentagonal (5-sided)",
			Dimension:     2,
			BaseShape:     "pentagon",
			CellShape:     "Cairo Pentagon",
			MaxNeighbors:  5,
			Description:   "Authentic equilateral Cairo pentagons (dual of the snub square tiling) with 5 neighbors each.",
			DefaultWidth:  8,
			DefaultHeight: 6,
			MinWidth:      3,
			MaxWidth:      20,
			MinHeight:     3,
			MaxHeight:     16,
		},
		{
			ID:            TopologyTriangle,
			Name:          "Triangular Delta (3-sided)",
			Dimension:     2,
			BaseShape:     "triangle",
			CellShape:     "Triangle",
			MaxNeighbors:  3,
			Description:   "Alternating equilateral triangles with only 3 exits per cell, creating tight jagged tunnels.",
			DefaultWidth:  18,
			DefaultHeight: 10,
			MinWidth:      6,
			MaxWidth:      44,
			MinHeight:     4,
			MaxHeight:     26,
		},
		{
			ID:            TopologyPolar,
			Name:          "Polar Circular Rings",
			Dimension:     2,
			BaseShape:     "polar",
			CellShape:     "Ring Sector",
			MaxNeighbors:  5,
			Description:   "Concentric circular rings (Theta maze) subdividing outward around a central octagon hub.",
			DefaultWidth:  8,
			DefaultHeight: 8,
			MinWidth:      4,
			MaxWidth:      16,
			MinHeight:     4,
			MaxHeight:     16,
			SingleDim:     true,
		},
		{
			ID:            TopologyCube3D,
			Name:          "3D Cube (6-faced)",
			Dimension:     3,
			BaseShape:     "square",
			CellShape:     "Cube",
			MaxNeighbors:  6,
			Description:   "True 3D cubic lattice where corridors tunnel through all 6 faces (N/S/E/W/Up/Down) with live cutaway, slice, and exploded views.",
			DefaultWidth:  5,
			DefaultHeight: 5,
			DefaultDepth:  5,
			MinWidth:      3,
			MaxWidth:      11,
			MinHeight:     3,
			MaxHeight:     11,
			MinDepth:      3,
			MaxDepth:      11,
		},
		{
			ID:            TopologyHex3D,
			Name:          "3D Hexagonal Prism (8-faced)",
			Dimension:     3,
			BaseShape:     "hex",
			CellShape:     "Hex Prism",
			MaxNeighbors:  8,
			Description:   "Extruded honeycomb lattice where each hexagonal prism links 6 planar neighbors plus Up/Down shafts across Z layers.",
			DefaultWidth:  5,
			DefaultHeight: 4,
			DefaultDepth:  4,
			MinWidth:      3,
			MaxWidth:      9,
			MinHeight:     3,
			MaxHeight:     9,
			MinDepth:      2,
			MaxDepth:      8,
		},
		{
			ID:            TopologyPentagon3D,
			Name:          "3D Cairo Pentagonal Prism (7-faced)",
			Dimension:     3,
			BaseShape:     "pentagon",
			CellShape:     "Pentagonal Prism",
			MaxNeighbors:  7,
			Description:   "Stacked equilateral Cairo pentagon layers connected by 5 planar walls and vertical Up/Down shafts.",
			DefaultWidth:  4,
			DefaultHeight: 3,
			DefaultDepth:  4,
			MinWidth:      2,
			MaxWidth:      7,
			MinHeight:     2,
			MaxHeight:     7,
			MinDepth:      2,
			MaxDepth:      6,
		},
		{
			ID:            TopologyTriangle3D,
			Name:          "3D Triangular Prism (5-faced)",
			Dimension:     3,
			BaseShape:     "triangle",
			CellShape:     "Triangular Prism",
			MaxNeighbors:  5,
			Description:   "Alternating equilateral triangular prism layers with 3 planar neighbors and vertical Up/Down shafts.",
			DefaultWidth:  6,
			DefaultHeight: 4,
			DefaultDepth:  4,
			MinWidth:      4,
			MaxWidth:      14,
			MinHeight:     2,
			MaxHeight:     8,
			MinDepth:      2,
			MaxDepth:      8,
		},
		{
			ID:            TopologyPolar3D,
			Name:          "3D Cylindrical Polar Rings",
			Dimension:     3,
			BaseShape:     "polar",
			CellShape:     "Ring Prism",
			MaxNeighbors:  7,
			Description:   "Concentric circular Theta-maze rings stacked vertically into a cylinder with radial shafts between floors.",
			DefaultWidth:  4,
			DefaultHeight: 4,
			DefaultDepth:  4,
			MinWidth:      3,
			MaxWidth:      6,
			MinHeight:     3,
			MaxHeight:     6,
			MinDepth:      2,
			MaxDepth:      8,
			SingleDim:     true,
		},
		{
			ID:            TopologyHyper4D,
			Name:          "4D Hypercube (8-faced)",
			Dimension:     4,
			BaseShape:     "square",
			CellShape:     "Tesseract",
			MaxNeighbors:  8,
			Description:   "True 4D spacetime hypercube where corridors tunnel across 3D space (N/S/E/W/Up/Down) and Time (Future/Past) with Time Morph, Time Gallery, and Tesseract 4D views.",
			DefaultWidth:  4,
			DefaultHeight: 4,
			DefaultDepth:  4,
			DefaultSizeT:  4,
			MinWidth:      2,
			MaxWidth:      6,
			MinHeight:     2,
			MaxHeight:     6,
			MinDepth:      2,
			MaxDepth:      6,
			MinSizeT:      2,
			MaxSizeT:      6,
		},
		{
			ID:            TopologyHex4D,
			Name:          "4D Hexagonal Hyperprism (10-faced)",
			Dimension:     4,
			BaseShape:     "hex",
			CellShape:     "Hex Hyperprism",
			MaxNeighbors:  10,
			Description:   "Honeycomb prism extruded across both Z space layers and T time eras with 10 possible exits per interior cell.",
			DefaultWidth:  4,
			DefaultHeight: 3,
			DefaultDepth:  3,
			DefaultSizeT:  3,
			MinWidth:      2,
			MaxWidth:      6,
			MinHeight:     2,
			MaxHeight:     6,
			MinDepth:      2,
			MaxDepth:      5,
			MinSizeT:      2,
			MaxSizeT:      5,
		},
		{
			ID:            TopologyPentagon4D,
			Name:          "4D Cairo Pentagonal Hyperprism (9-faced)",
			Dimension:     4,
			BaseShape:     "pentagon",
			CellShape:     "Pentagonal Hyperprism",
			MaxNeighbors:  9,
			Description:   "Cairo pentagonal prisms extruded across Z layers and T spacetime eras with 9 possible exits per interior cell.",
			DefaultWidth:  3,
			DefaultHeight: 3,
			DefaultDepth:  3,
			DefaultSizeT:  3,
			MinWidth:      2,
			MaxWidth:      5,
			MinHeight:     2,
			MaxHeight:     5,
			MinDepth:      2,
			MaxDepth:      5,
			MinSizeT:      2,
			MaxSizeT:      4,
		},
		{
			ID:            TopologyTriangle4D,
			Name:          "4D Triangular Hyperprism (7-faced)",
			Dimension:     4,
			BaseShape:     "triangle",
			CellShape:     "Triangular Hyperprism",
			MaxNeighbors:  7,
			Description:   "Triangular Delta prisms extruded across Z space layers and T time eras with 7 possible exits per interior cell.",
			DefaultWidth:  4,
			DefaultHeight: 3,
			DefaultDepth:  3,
			DefaultSizeT:  3,
			MinWidth:      3,
			MaxWidth:      8,
			MinHeight:     2,
			MaxHeight:     5,
			MinDepth:      2,
			MaxDepth:      5,
			MinSizeT:      2,
			MaxSizeT:      5,
		},
		{
			ID:            TopologyPolar4D,
			Name:          "4D Cylindrical Polar Spacetime",
			Dimension:     4,
			BaseShape:     "polar",
			CellShape:     "Ring Hyperprism",
			MaxNeighbors:  9,
			Description:   "Concentric circular Theta-maze cylinders extruded across Time eras with vertical and temporal portals.",
			DefaultWidth:  3,
			DefaultHeight: 3,
			DefaultDepth:  3,
			DefaultSizeT:  3,
			MinWidth:      3,
			MaxWidth:      5,
			MinHeight:     3,
			MaxHeight:     5,
			MinDepth:      2,
			MaxDepth:      5,
			MinSizeT:      2,
			MaxSizeT:      4,
			SingleDim:     true,
		},
	}
}

// GetTopology looks up TopologyInfo by ID.
func GetTopology(id string) (TopologyInfo, bool) {
	for _, info := range ListTopologies() {
		if info.ID == id {
			return info, true
		}
	}
	return TopologyInfo{}, false
}

// Is3DTopology reports whether id names a 3-dimensional maze topology.
func Is3DTopology(id string) bool {
	info, ok := GetTopology(id)
	return ok && info.Dimension == 3
}

// Is4DTopology reports whether id names a 4-dimensional maze topology.
func Is4DTopology(id string) bool {
	info, ok := GetTopology(id)
	return ok && info.Dimension == 4
}

// TopologyBaseShape returns the 2D base tiling shape for id ("square", "hex",
// "pentagon", "triangle", or "polar"), or "" if unknown.
func TopologyBaseShape(id string) string {
	info, ok := GetTopology(id)
	if !ok {
		return ""
	}
	return info.BaseShape
}

// Point is a 2D floating-point coordinate in normalized graph units.
type Point struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// PolyCell represents a single polygonal room (hexagon, pentagon, triangle, or ring sector).
type PolyCell struct {
	ID       int     `json:"id"`
	Center   Point   `json:"center"`
	Vertices []Point `json:"vertices"`
}

// PolyEdge represents a wall segment bordering cell A and optionally cell B.
// Outer perimeter edges have B == -1 and can never be carved.
type PolyEdge struct {
	ID   int   `json:"id"`
	A    int   `json:"a"`
	B    int   `json:"b"`
	P1   Point `json:"p1"`
	P2   Point `json:"p2"`
	Open bool  `json:"open"`
}

// PolyAdj represents one graph adjacency entry from a cell to a Neighbor via EdgeID.
type PolyAdj struct {
	Neighbor int `json:"neighbor"`
	EdgeID   int `json:"edgeId"`
}

// EdgeOp describes opening or closing a single edge during polygonal step playback.
type EdgeOp struct {
	EdgeID int  `json:"edgeId"`
	Open   bool `json:"open"`
}

// PolyCellMark updates the visual CellState of a polygonal cell at a playback step.
type PolyCellMark struct {
	Cell  int       `json:"cell"`
	State CellState `json:"state"`
}

// PolyGraph is a general planar adjacency graph supporting arbitrary polygonal tilings.
// All topology-agnostic algorithms (DFS, Kruskal, Prim, Wilson, Aldous-Broder,
// Hunt-and-Kill, Growing Tree) operate directly on this abstraction.
type PolyGraph struct {
	Cells        []PolyCell
	Edges        []PolyEdge
	Adj          [][]PolyAdj
	BoundsWidth  float64
	BoundsHeight float64
	Is3D         bool      `json:"-"`
	Is4D         bool      `json:"-"`
	BoundsDepth  float64   `json:"-"`
	BoundsT      float64   `json:"-"`
	CenterZ      []float64 `json:"-"`
	CenterT      []float64 `json:"-"`
}

// PolyMazeData bundles everything the frontend and game engine need to render
// and navigate a non-grid polygonal maze.
type PolyMazeData struct {
	BoundsWidth   float64     `json:"boundsWidth"`
	BoundsHeight  float64     `json:"boundsHeight"`
	Cells         []PolyCell  `json:"cells"`
	Edges         []PolyEdge  `json:"edges"`
	InitialOpen   []bool      `json:"initialOpen"`
	InitialStates []CellState `json:"initialStates,omitempty"`
	StartCell     int         `json:"startCell"`
	GoalCell      int         `json:"goalCell"`
	OptimalCells  []int       `json:"optimalCells"`
	CellDistances []int       `json:"cellDistances"`
}

type quantPt struct {
	x int64
	y int64
}

func quantize(p Point) quantPt {
	// Quantize at 1e-4 to match shared floating-point vertices reliably across tiles.
	return quantPt{
		x: int64(math.Round(p.X * 10000)),
		y: int64(math.Round(p.Y * 10000)),
	}
}

type edgeKey struct {
	a quantPt
	b quantPt
}

func makeEdgeKey(p1, p2 Point) edgeKey {
	q1 := quantize(p1)
	q2 := quantize(p2)
	if q1.x > q2.x || (q1.x == q2.x && q1.y > q2.y) {
		q1, q2 = q2, q1
	}
	return edgeKey{a: q1, b: q2}
}

// BuildPolyGraph constructs a normalized, edge-matched PolyGraph from raw cell polygons.
// Shared segments between two polygons automatically become internal carveable edges;
// unshared segments become outer boundary walls (B == -1).
func BuildPolyGraph(polygons [][]Point) *PolyGraph {
	minX := math.Inf(1)
	minY := math.Inf(1)
	maxX := math.Inf(-1)
	maxY := math.Inf(-1)

	for _, poly := range polygons {
		for _, p := range poly {
			if p.X < minX {
				minX = p.X
			}
			if p.Y < minY {
				minY = p.Y
			}
			if p.X > maxX {
				maxX = p.X
			}
			if p.Y > maxY {
				maxY = p.Y
			}
		}
	}

	if len(polygons) == 0 {
		return &PolyGraph{}
	}

	cells := make([]PolyCell, len(polygons))
	adj := make([][]PolyAdj, len(polygons))
	edges := make([]PolyEdge, 0, len(polygons)*4)
	edgeByKey := make(map[edgeKey]int, len(polygons)*4)

	for cid, rawPoly := range polygons {
		verts := make([]Point, len(rawPoly))
		var cx, cy float64
		for i, p := range rawPoly {
			norm := Point{X: p.X - minX, Y: p.Y - minY}
			verts[i] = norm
			cx += norm.X
			cy += norm.Y
		}
		if len(verts) > 0 {
			cx /= float64(len(verts))
			cy /= float64(len(verts))
		}
		cells[cid] = PolyCell{
			ID:       cid,
			Center:   Point{X: cx, Y: cy},
			Vertices: verts,
		}

		// Register every polygon edge; when a second cell shares the same segment,
		// link both cells into an internal carveable edge.
		for i := 0; i < len(verts); i++ {
			p1 := verts[i]
			p2 := verts[(i+1)%len(verts)]
			key := makeEdgeKey(p1, p2)
			if key.a == key.b {
				continue // skip zero-length degenerate edge
			}
			if eid, exists := edgeByKey[key]; exists {
				e := &edges[eid]
				if e.A != cid && e.B == -1 {
					e.B = cid
					adj[e.A] = append(adj[e.A], PolyAdj{Neighbor: cid, EdgeID: eid})
					adj[cid] = append(adj[cid], PolyAdj{Neighbor: e.A, EdgeID: eid})
				}
			} else {
				eid := len(edges)
				edgeByKey[key] = eid
				edges = append(edges, PolyEdge{
					ID:   eid,
					A:    cid,
					B:    -1,
					P1:   p1,
					P2:   p2,
					Open: false,
				})
			}
		}
	}

	return &PolyGraph{
		Cells:        cells,
		Edges:        edges,
		Adj:          adj,
		BoundsWidth:  maxX - minX,
		BoundsHeight: maxY - minY,
	}
}

// PolyGraphFromData reconstructs a PolyGraph from serialized PolyMazeData for runtime navigation.
func PolyGraphFromData(data *PolyMazeData) *PolyGraph {
	edges := make([]PolyEdge, len(data.Edges))
	copy(edges, data.Edges)
	adj := make([][]PolyAdj, len(data.Cells))
	for _, e := range edges {
		if e.B == -1 {
			continue
		}
		adj[e.A] = append(adj[e.A], PolyAdj{Neighbor: e.B, EdgeID: e.ID})
		adj[e.B] = append(adj[e.B], PolyAdj{Neighbor: e.A, EdgeID: e.ID})
	}
	return &PolyGraph{
		Cells:        data.Cells,
		Edges:        edges,
		Adj:          adj,
		BoundsWidth:  data.BoundsWidth,
		BoundsHeight: data.BoundsHeight,
	}
}

// CarveEdge opens an internal wall edge. It refuses outer boundary edges (B == -1).
func (g *PolyGraph) CarveEdge(edgeID int) bool {
	if edgeID < 0 || edgeID >= len(g.Edges) {
		return false
	}
	e := &g.Edges[edgeID]
	if e.B == -1 {
		return false
	}
	e.Open = true
	return true
}

// CloseEdge closes an internal wall edge (used by Markov-chain rewiring algorithms
// such as Origin Shift).
func (g *PolyGraph) CloseEdge(edgeID int) bool {
	if edgeID < 0 || edgeID >= len(g.Edges) {
		return false
	}
	e := &g.Edges[edgeID]
	if e.B == -1 {
		return false
	}
	e.Open = false
	return true
}

// OpenEdgeCount returns the number of currently open internal edges.
// For a perfect maze on V cells, OpenEdgeCount == V - 1.
func (g *PolyGraph) OpenEdgeCount() int {
	count := 0
	for i := range g.Edges {
		if g.Edges[i].B != -1 && g.Edges[i].Open {
			count++
		}
	}
	return count
}

// DeadEndCount returns the number of cells with exactly one open passage.
func (g *PolyGraph) DeadEndCount() int {
	dead := 0
	for cid := range g.Cells {
		exits := 0
		for _, a := range g.Adj[cid] {
			if g.Edges[a.EdgeID].Open {
				exits++
			}
		}
		if exits == 1 {
			dead++
		}
	}
	return dead
}

// SnapshotOpen returns a copy of the Open flags for all edges in g.
func (g *PolyGraph) SnapshotOpen() []bool {
	out := make([]bool, len(g.Edges))
	for i := range g.Edges {
		out[i] = g.Edges[i].Open
	}
	return out
}

// ComputePolyDistances runs BFS from start over open edges in g.
func ComputePolyDistances(g *PolyGraph, start int) (dists []int, farthest int, maxDist int) {
	dists = make([]int, len(g.Cells))
	for i := range dists {
		dists[i] = -1
	}
	if start < 0 || start >= len(g.Cells) {
		return dists, 0, -1
	}

	queue := make([]int, 0, len(g.Cells))
	dists[start] = 0
	queue = append(queue, start)
	farthest = start
	maxDist = 0

	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		curDist := dists[cur]
		if curDist > maxDist {
			maxDist = curDist
			farthest = cur
		}
		for _, a := range g.Adj[cur] {
			if !g.Edges[a.EdgeID].Open {
				continue
			}
			if dists[a.Neighbor] != -1 {
				continue
			}
			dists[a.Neighbor] = curDist + 1
			queue = append(queue, a.Neighbor)
		}
	}

	return dists, farthest, maxDist
}

// SolvePolyBFS returns the shortest sequence of open cells from start to goal inclusive.
func SolvePolyBFS(g *PolyGraph, start, goal int) []int {
	if start < 0 || start >= len(g.Cells) || goal < 0 || goal >= len(g.Cells) {
		return nil
	}
	if start == goal {
		return []int{start}
	}

	visited := make([]bool, len(g.Cells))
	parent := make([]int, len(g.Cells))
	for i := range parent {
		parent[i] = -1
	}

	queue := make([]int, 0, len(g.Cells))
	visited[start] = true
	queue = append(queue, start)
	found := false

	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		if cur == goal {
			found = true
			break
		}
		for _, a := range g.Adj[cur] {
			if !g.Edges[a.EdgeID].Open || visited[a.Neighbor] {
				continue
			}
			visited[a.Neighbor] = true
			parent[a.Neighbor] = cur
			queue = append(queue, a.Neighbor)
		}
	}

	if !found {
		return nil
	}

	path := make([]int, 0, 32)
	for cur := goal; cur != -1; cur = parent[cur] {
		path = append(path, cur)
	}
	for i, j := 0, len(path)-1; i < j; i, j = i+1, j-1 {
		path[i], path[j] = path[j], path[i]
	}
	return path
}

// ReplayPolyEdges applies every Step.EdgeOp and Step.EdgeOps onto InitialOpen
// so tests verify bit-for-bit replay fidelity between the animation trace and
// final graph state.
func ReplayPolyEdges(res *GenerationResult) ([]bool, error) {
	if res.Poly == nil {
		return nil, fmt.Errorf("generation result has no polygonal data")
	}
	open := make([]bool, len(res.Poly.InitialOpen))
	copy(open, res.Poly.InitialOpen)
	apply := func(i int, op EdgeOp) error {
		if op.EdgeID < 0 || op.EdgeID >= len(open) {
			return fmt.Errorf("step %d: invalid edgeId %d", i, op.EdgeID)
		}
		if res.Poly.Edges[op.EdgeID].B == -1 && op.Open {
			return fmt.Errorf("step %d: attempted to open outer boundary edge %d", i, op.EdgeID)
		}
		open[op.EdgeID] = op.Open
		return nil
	}
	for i, step := range res.Steps {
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
