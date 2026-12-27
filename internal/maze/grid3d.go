package maze

import (
	"fmt"
	"math"
	"math/rand/v2"
	"strings"
)

// Coord3D represents a zero-based cell position within a 3D cubic lattice.
// (0, 0, 0) is the front-top-left bottom layer cell; X increases East,
// Y increases South, and Z increases Up.
type Coord3D struct {
	X int `json:"x"`
	Y int `json:"y"`
	Z int `json:"z"`
}

// Direction3D is a 6-bit wall flag representing one face of a cubic cell.
// Wall bit 1 means a closed wall; 0 means an open passage.
type Direction3D uint8

const (
	Dir3North  Direction3D = 1 << 0 // 000001 (1):  (0, -1, 0)
	Dir3East   Direction3D = 1 << 1 // 000010 (2):  (+1, 0, 0)
	Dir3South  Direction3D = 1 << 2 // 000100 (4):  (0, +1, 0)
	Dir3West   Direction3D = 1 << 3 // 001000 (8):  (-1, 0, 0)
	Dir3Up     Direction3D = 1 << 4 // 010000 (16): (0, 0, +1)
	Dir3Down   Direction3D = 1 << 5 // 100000 (32): (0, 0, -1)
	AllWalls3D Direction3D = 0x3F   // 111111 (63): all six faces closed
)

// AllDirections3D lists the six cubic face directions in canonical order.
var AllDirections3D = [6]Direction3D{
	Dir3North,
	Dir3East,
	Dir3South,
	Dir3West,
	Dir3Up,
	Dir3Down,
}

// Opposite returns the matching direction on the neighboring cell across this face.
func (d Direction3D) Opposite() Direction3D {
	switch d {
	case Dir3North:
		return Dir3South
	case Dir3East:
		return Dir3West
	case Dir3South:
		return Dir3North
	case Dir3West:
		return Dir3East
	case Dir3Up:
		return Dir3Down
	case Dir3Down:
		return Dir3Up
	default:
		return 0
	}
}

// Delta returns the (dx, dy, dz) step corresponding to moving one cell in direction d.
func (d Direction3D) Delta() (dx, dy, dz int) {
	switch d {
	case Dir3North:
		return 0, -1, 0
	case Dir3East:
		return 1, 0, 0
	case Dir3South:
		return 0, 1, 0
	case Dir3West:
		return -1, 0, 0
	case Dir3Up:
		return 0, 0, 1
	case Dir3Down:
		return 0, 0, -1
	default:
		return 0, 0, 0
	}
}

// String returns the lowercase name of the 3D direction.
func (d Direction3D) String() string {
	switch d {
	case Dir3North:
		return "north"
	case Dir3East:
		return "east"
	case Dir3South:
		return "south"
	case Dir3West:
		return "west"
	case Dir3Up:
		return "up"
	case Dir3Down:
		return "down"
	default:
		return "unknown"
	}
}

// ParseDirection3D converts a case-insensitive 3D direction name or alias into a Direction3D.
func ParseDirection3D(s string) (Direction3D, bool) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "north", "n":
		return Dir3North, true
	case "east", "e":
		return Dir3East, true
	case "south", "s":
		return Dir3South, true
	case "west", "w":
		return Dir3West, true
	case "up", "u", "ascend", "z+":
		return Dir3Up, true
	case "down", "d", "descend", "z-":
		return Dir3Down, true
	default:
		return 0, false
	}
}

// CubeEdge represents an internal carveable face shared by adjacent cubic cells A and B.
// Dir points from A to B and is always one of Dir3East, Dir3South, or Dir3Up.
type CubeEdge struct {
	ID   int         `json:"id"`
	A    int         `json:"a"`
	B    int         `json:"b"`
	Dir  Direction3D `json:"dir"`
	Open bool        `json:"open"`
}

// Cube3DData bundles everything the frontend and game engine need to render
// and navigate a true 3D cubic lattice maze or polygonal prism maze.
type Cube3DData struct {
	Width         int            `json:"width"`
	Height        int            `json:"height"`
	Depth         int            `json:"depth"`
	InitialWalls  []uint8        `json:"initialWalls"`
	FinalWalls    []uint8        `json:"finalWalls"`
	InitialStates []CellState    `json:"initialStates,omitempty"`
	Edges         []CubeEdge     `json:"edges"`
	StartCell     int            `json:"startCell"`
	GoalCell      int            `json:"goalCell"`
	OptimalCells  []int          `json:"optimalCells"`
	CellDistances []int          `json:"cellDistances"`
	BaseShape     string         `json:"baseShape,omitempty"`
	LayerCells    int            `json:"layerCells,omitempty"`
	BasePoly      *PolyLayerData `json:"basePoly,omitempty"`
	PrismEdges    []PrismEdge    `json:"prismEdges,omitempty"`
	InitialOpen   []bool         `json:"initialOpen,omitempty"`
}

// CellIndex3D maps (x, y, z) to its flat cell ID in a w x h x d lattice.
func CellIndex3D(x, y, z, w, h int) int {
	return z*(w*h) + y*w + x
}

// CoordFromCell3D converts a flat cell ID back to its (x, y, z) coordinate.
func CoordFromCell3D(cellID, w, h int) Coord3D {
	layer := w * h
	z := cellID / layer
	rem := cellID % layer
	y := rem / w
	x := rem % w
	return Coord3D{X: x, Y: y, Z: z}
}

// NewCube3DGraph builds a 3D cubic lattice graph (internal edges only) compatible
// with all topology-agnostic PolyGraph algorithms.
func NewCube3DGraph(w, h, d int) (*PolyGraph, []CubeEdge) {
	n := w * h * d
	cells := make([]PolyCell, n)
	centerZ := make([]float64, n)
	adj := make([][]PolyAdj, n)

	for z := 0; z < d; z++ {
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				id := CellIndex3D(x, y, z, w, h)
				cells[id] = PolyCell{
					ID: id,
					Center: Point{
						X: float64(x) + 0.5,
						Y: float64(y) + 0.5,
					},
				}
				centerZ[id] = float64(z) + 0.5
			}
		}
	}

	maxEdges := (w-1)*h*d + w*(h-1)*d + w*h*(d-1)
	if maxEdges < 0 {
		maxEdges = 0
	}
	polyEdges := make([]PolyEdge, 0, maxEdges)
	cubeEdges := make([]CubeEdge, 0, maxEdges)

	addEdge := func(a, b int, dir Direction3D, mx, my float64) {
		eid := len(polyEdges)
		p := Point{X: mx, Y: my}
		polyEdges = append(polyEdges, PolyEdge{
			ID:   eid,
			A:    a,
			B:    b,
			P1:   p,
			P2:   p,
			Open: false,
		})
		cubeEdges = append(cubeEdges, CubeEdge{
			ID:   eid,
			A:    a,
			B:    b,
			Dir:  dir,
			Open: false,
		})
		adj[a] = append(adj[a], PolyAdj{Neighbor: b, EdgeID: eid})
		adj[b] = append(adj[b], PolyAdj{Neighbor: a, EdgeID: eid})
	}

	for z := 0; z < d; z++ {
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				a := CellIndex3D(x, y, z, w, h)
				if x+1 < w {
					b := CellIndex3D(x+1, y, z, w, h)
					addEdge(a, b, Dir3East, float64(x)+1.0, float64(y)+0.5)
				}
				if y+1 < h {
					b := CellIndex3D(x, y+1, z, w, h)
					addEdge(a, b, Dir3South, float64(x)+0.5, float64(y)+1.0)
				}
				if z+1 < d {
					b := CellIndex3D(x, y, z+1, w, h)
					addEdge(a, b, Dir3Up, float64(x)+0.5, float64(y)+0.5)
				}
			}
		}
	}

	g := &PolyGraph{
		Cells:        cells,
		Edges:        polyEdges,
		Adj:          adj,
		BoundsWidth:  float64(w),
		BoundsHeight: float64(h),
		Is3D:         true,
		BoundsDepth:  float64(d),
		CenterZ:      centerZ,
	}
	return g, cubeEdges
}

// Walls3DFromOpen converts internal edge open flags into a flat 6-bit wall bitmask slice.
func Walls3DFromOpen(w, h, d int, cubeEdges []CubeEdge, open []bool) []uint8 {
	walls := make([]uint8, w*h*d)
	for i := range walls {
		walls[i] = uint8(AllWalls3D)
	}
	for i, ce := range cubeEdges {
		if i < len(open) && open[i] {
			walls[ce.A] &^= uint8(ce.Dir)
			walls[ce.B] &^= uint8(ce.Dir.Opposite())
		}
	}
	return walls
}

// PolyGraphFromCube3D reconstructs a 3D PolyGraph from serialized Cube3DData.
func PolyGraphFromCube3D(data *Cube3DData) *PolyGraph {
	if data.BasePoly != nil {
		return polyGraphFromPrism3D(data)
	}

	n := data.Width * data.Height * data.Depth
	cells := make([]PolyCell, n)
	centerZ := make([]float64, n)
	adj := make([][]PolyAdj, n)

	for z := 0; z < data.Depth; z++ {
		for y := 0; y < data.Height; y++ {
			for x := 0; x < data.Width; x++ {
				id := CellIndex3D(x, y, z, data.Width, data.Height)
				cells[id] = PolyCell{
					ID: id,
					Center: Point{
						X: float64(x) + 0.5,
						Y: float64(y) + 0.5,
					},
				}
				centerZ[id] = float64(z) + 0.5
			}
		}
	}

	polyEdges := make([]PolyEdge, len(data.Edges))
	for i, ce := range data.Edges {
		ca := cells[ce.A].Center
		cb := cells[ce.B].Center
		mid := Point{X: (ca.X + cb.X) * 0.5, Y: (ca.Y + cb.Y) * 0.5}
		polyEdges[i] = PolyEdge{
			ID:   ce.ID,
			A:    ce.A,
			B:    ce.B,
			P1:   mid,
			P2:   mid,
			Open: ce.Open,
		}
		adj[ce.A] = append(adj[ce.A], PolyAdj{Neighbor: ce.B, EdgeID: ce.ID})
		adj[ce.B] = append(adj[ce.B], PolyAdj{Neighbor: ce.A, EdgeID: ce.ID})
	}

	return &PolyGraph{
		Cells:        cells,
		Edges:        polyEdges,
		Adj:          adj,
		BoundsWidth:  float64(data.Width),
		BoundsHeight: float64(data.Height),
		Is3D:         true,
		BoundsDepth:  float64(data.Depth),
		CenterZ:      centerZ,
	}
}

// ReplayCube3DWalls applies every Step.EdgeOp and Step.EdgeOps onto Cube3D.InitialWalls
// using Cube3D.Edges bit toggles so tests verify bit-for-bit replay fidelity.
func ReplayCube3DWalls(res *GenerationResult) ([]uint8, error) {
	if res.Cube3D == nil {
		return nil, fmt.Errorf("generation result has no cube3d data")
	}
	walls := make([]uint8, len(res.Cube3D.InitialWalls))
	copy(walls, res.Cube3D.InitialWalls)
	edges := res.Cube3D.Edges

	apply := func(i int, op EdgeOp) error {
		if op.EdgeID < 0 || op.EdgeID >= len(edges) {
			return fmt.Errorf("step %d: invalid cube3d edgeId %d", i, op.EdgeID)
		}
		ce := edges[op.EdgeID]
		if op.Open {
			walls[ce.A] &^= uint8(ce.Dir)
			walls[ce.B] &^= uint8(ce.Dir.Opposite())
		} else {
			walls[ce.A] |= uint8(ce.Dir)
			walls[ce.B] |= uint8(ce.Dir.Opposite())
		}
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
	return walls, nil
}

// noise3D implements a deterministic 3D Perlin gradient noise generator
// for topographic weights inside 3D cubic lattice mazes.
type noise3D struct {
	perm [512]int
}

func newNoise3D(rng *rand.Rand) *noise3D {
	var p [256]int
	for i := range p {
		p[i] = i
	}
	rng.Shuffle(len(p), func(i, j int) {
		p[i], p[j] = p[j], p[i]
	})
	n := &noise3D{}
	for i := 0; i < 512; i++ {
		n.perm[i] = p[i&255]
	}
	return n
}

func grad3(hash int, x, y, z float64) float64 {
	h := hash & 15
	u := x
	if h >= 8 {
		u = y
	}
	v := y
	if h >= 4 {
		if h == 12 || h == 14 {
			v = x
		} else {
			v = z
		}
	}
	if h&1 != 0 {
		u = -u
	}
	if h&2 != 0 {
		v = -v
	}
	return u + v
}

func (n *noise3D) sample(x, y, z float64) float64 {
	xi := int(math.Floor(x)) & 255
	yi := int(math.Floor(y)) & 255
	zi := int(math.Floor(z)) & 255

	xf := x - math.Floor(x)
	yf := y - math.Floor(y)
	zf := z - math.Floor(z)

	u := fade(xf)
	v := fade(yf)
	w := fade(zf)

	aaa := n.perm[n.perm[n.perm[xi]+yi]+zi]
	aba := n.perm[n.perm[n.perm[xi]+yi+1]+zi]
	aab := n.perm[n.perm[n.perm[xi]+yi]+zi+1]
	abb := n.perm[n.perm[n.perm[xi]+yi+1]+zi+1]
	baa := n.perm[n.perm[n.perm[xi+1]+yi]+zi]
	bba := n.perm[n.perm[n.perm[xi+1]+yi+1]+zi]
	bab := n.perm[n.perm[n.perm[xi+1]+yi]+zi+1]
	bbb := n.perm[n.perm[n.perm[xi+1]+yi+1]+zi+1]

	x1 := lerp(grad3(aaa, xf, yf, zf), grad3(baa, xf-1, yf, zf), u)
	x2 := lerp(grad3(aba, xf, yf-1, zf), grad3(bba, xf-1, yf-1, zf), u)
	y1 := lerp(x1, x2, v)

	x1 = lerp(grad3(aab, xf, yf, zf-1), grad3(bab, xf-1, yf, zf-1), u)
	x2 = lerp(grad3(abb, xf, yf-1, zf-1), grad3(bbb, xf-1, yf-1, zf-1), u)
	y2 := lerp(x1, x2, v)

	return lerp(y1, y2, w)
}

func (n *noise3D) fbm(x, y, z float64) float64 {
	// 2-octave fractal Brownian motion for smooth 3D ridges and caverns.
	return 0.65*n.sample(x, y, z) + 0.35*n.sample(x*2.1+7.3, y*2.1-3.1, z*2.1+5.7)
}
