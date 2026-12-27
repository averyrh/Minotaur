package maze

import (
	"fmt"
	"math"
	"math/rand/v2"
	"strings"
)

// Coord4D represents a zero-based cell position within a 4D spacetime hypercube lattice.
// (0, 0, 0, 0) is the earliest bottom-front-left cell; X increases East, Y increases South,
// Z increases Up, and T increases into the Future.
type Coord4D struct {
	X int `json:"x"`
	Y int `json:"y"`
	Z int `json:"z"`
	T int `json:"t"`
}

// Direction4D is an 8-bit wall flag representing one cubic hyperface of a tesseract cell.
// Wall bit 1 means a closed wall; 0 means an open passage.
type Direction4D uint8

const (
	Dir4North  Direction4D = 1 << 0 // 00000001 (1):   (0, -1, 0, 0)
	Dir4East   Direction4D = 1 << 1 // 00000010 (2):   (+1, 0, 0, 0)
	Dir4South  Direction4D = 1 << 2 // 00000100 (4):   (0, +1, 0, 0)
	Dir4West   Direction4D = 1 << 3 // 00001000 (8):   (-1, 0, 0, 0)
	Dir4Up     Direction4D = 1 << 4 // 00010000 (16):  (0, 0, +1, 0)
	Dir4Down   Direction4D = 1 << 5 // 00100000 (32):  (0, 0, -1, 0)
	Dir4Future Direction4D = 1 << 6 // 01000000 (64):  (0, 0, 0, +1)
	Dir4Past   Direction4D = 1 << 7 // 10000000 (128): (0, 0, 0, -1)
	AllWalls4D Direction4D = 0xFF   // 11111111 (255): all eight hyperfaces closed
)

// AllDirections4D lists the eight tesseract hyperface directions in canonical order.
var AllDirections4D = [8]Direction4D{
	Dir4North,
	Dir4East,
	Dir4South,
	Dir4West,
	Dir4Up,
	Dir4Down,
	Dir4Future,
	Dir4Past,
}

// Opposite returns the matching direction on the neighboring cell across this hyperface.
func (d Direction4D) Opposite() Direction4D {
	switch d {
	case Dir4North:
		return Dir4South
	case Dir4East:
		return Dir4West
	case Dir4South:
		return Dir4North
	case Dir4West:
		return Dir4East
	case Dir4Up:
		return Dir4Down
	case Dir4Down:
		return Dir4Up
	case Dir4Future:
		return Dir4Past
	case Dir4Past:
		return Dir4Future
	default:
		return 0
	}
}

// Delta returns the (dx, dy, dz, dt) step corresponding to moving one cell in direction d.
func (d Direction4D) Delta() (dx, dy, dz, dt int) {
	switch d {
	case Dir4North:
		return 0, -1, 0, 0
	case Dir4East:
		return 1, 0, 0, 0
	case Dir4South:
		return 0, 1, 0, 0
	case Dir4West:
		return -1, 0, 0, 0
	case Dir4Up:
		return 0, 0, 1, 0
	case Dir4Down:
		return 0, 0, -1, 0
	case Dir4Future:
		return 0, 0, 0, 1
	case Dir4Past:
		return 0, 0, 0, -1
	default:
		return 0, 0, 0, 0
	}
}

// String returns the lowercase name of the 4D direction.
func (d Direction4D) String() string {
	switch d {
	case Dir4North:
		return "north"
	case Dir4East:
		return "east"
	case Dir4South:
		return "south"
	case Dir4West:
		return "west"
	case Dir4Up:
		return "up"
	case Dir4Down:
		return "down"
	case Dir4Future:
		return "future"
	case Dir4Past:
		return "past"
	default:
		return "unknown"
	}
}

// ParseDirection4D converts a case-insensitive 4D direction name or alias into a Direction4D.
func ParseDirection4D(s string) (Direction4D, bool) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "north", "n":
		return Dir4North, true
	case "east", "e":
		return Dir4East, true
	case "south", "s":
		return Dir4South, true
	case "west", "w":
		return Dir4West, true
	case "up", "u", "ascend", "z+":
		return Dir4Up, true
	case "down", "d", "descend", "z-":
		return Dir4Down, true
	case "future", "f", "t+", "ana", "w+":
		return Dir4Future, true
	case "past", "p", "t-", "kata", "w-":
		return Dir4Past, true
	default:
		return 0, false
	}
}

// HyperEdge represents an internal carveable hyperface shared by adjacent tesseract cells A and B.
// Dir points from A to B and is always one of Dir4East, Dir4South, Dir4Up, or Dir4Future.
type HyperEdge struct {
	ID   int         `json:"id"`
	A    int         `json:"a"`
	B    int         `json:"b"`
	Dir  Direction4D `json:"dir"`
	Open bool        `json:"open"`
}

// Hyper4DData bundles everything the frontend and game engine need to render
// and navigate a true 4D spacetime hypercube maze or polygonal hyperprism maze.
type Hyper4DData struct {
	Width         int            `json:"width"`
	Height        int            `json:"height"`
	Depth         int            `json:"depth"`
	SizeT         int            `json:"sizeT"`
	InitialWalls  []uint8        `json:"initialWalls"`
	FinalWalls    []uint8        `json:"finalWalls"`
	InitialStates []CellState    `json:"initialStates,omitempty"`
	Edges         []HyperEdge    `json:"edges"`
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

// CellIndex4D maps (x, y, z, t) to its flat cell ID in a w x h x d x sizeT hypercube lattice.
func CellIndex4D(x, y, z, t, w, h, d int) int {
	return t*(w*h*d) + z*(w*h) + y*w + x
}

// CoordFromCell4D converts a flat cell ID back to its (x, y, z, t) coordinate.
func CoordFromCell4D(cellID, w, h, d int) Coord4D {
	vol := w * h * d
	t := cellID / vol
	remT := cellID % vol
	layer := w * h
	z := remT / layer
	remZ := remT % layer
	y := remZ / w
	x := remZ % w
	return Coord4D{X: x, Y: y, Z: z, T: t}
}

// NewHypercube4DGraph builds a 4D hypercube lattice graph (internal edges only) compatible
// with all topology-agnostic PolyGraph algorithms.
func NewHypercube4DGraph(w, h, d, sizeT int) (*PolyGraph, []HyperEdge) {
	n := w * h * d * sizeT
	cells := make([]PolyCell, n)
	centerZ := make([]float64, n)
	centerT := make([]float64, n)
	adj := make([][]PolyAdj, n)

	for t := 0; t < sizeT; t++ {
		for z := 0; z < d; z++ {
			for y := 0; y < h; y++ {
				for x := 0; x < w; x++ {
					id := CellIndex4D(x, y, z, t, w, h, d)
					cells[id] = PolyCell{
						ID: id,
						Center: Point{
							X: float64(x) + 0.5,
							Y: float64(y) + 0.5,
						},
					}
					centerZ[id] = float64(z) + 0.5
					centerT[id] = float64(t) + 0.5
				}
			}
		}
	}

	maxEdges := (w-1)*h*d*sizeT + w*(h-1)*d*sizeT + w*h*(d-1)*sizeT + w*h*d*(sizeT-1)
	if maxEdges < 0 {
		maxEdges = 0
	}
	polyEdges := make([]PolyEdge, 0, maxEdges)
	hyperEdges := make([]HyperEdge, 0, maxEdges)

	addEdge := func(a, b int, dir Direction4D, mx, my float64) {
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
		hyperEdges = append(hyperEdges, HyperEdge{
			ID:   eid,
			A:    a,
			B:    b,
			Dir:  dir,
			Open: false,
		})
		adj[a] = append(adj[a], PolyAdj{Neighbor: b, EdgeID: eid})
		adj[b] = append(adj[b], PolyAdj{Neighbor: a, EdgeID: eid})
	}

	for t := 0; t < sizeT; t++ {
		for z := 0; z < d; z++ {
			for y := 0; y < h; y++ {
				for x := 0; x < w; x++ {
					a := CellIndex4D(x, y, z, t, w, h, d)
					if x+1 < w {
						b := CellIndex4D(x+1, y, z, t, w, h, d)
						addEdge(a, b, Dir4East, float64(x)+1.0, float64(y)+0.5)
					}
					if y+1 < h {
						b := CellIndex4D(x, y+1, z, t, w, h, d)
						addEdge(a, b, Dir4South, float64(x)+0.5, float64(y)+1.0)
					}
					if z+1 < d {
						b := CellIndex4D(x, y, z+1, t, w, h, d)
						addEdge(a, b, Dir4Up, float64(x)+0.5, float64(y)+0.5)
					}
					if t+1 < sizeT {
						b := CellIndex4D(x, y, z, t+1, w, h, d)
						addEdge(a, b, Dir4Future, float64(x)+0.5, float64(y)+0.5)
					}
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
		Is4D:         true,
		BoundsDepth:  float64(d),
		BoundsT:      float64(sizeT),
		CenterZ:      centerZ,
		CenterT:      centerT,
	}
	return g, hyperEdges
}

// Walls4DFromOpen converts internal edge open flags into a flat 8-bit wall bitmask slice.
func Walls4DFromOpen(w, h, d, sizeT int, edges []HyperEdge, open []bool) []uint8 {
	walls := make([]uint8, w*h*d*sizeT)
	for i := range walls {
		walls[i] = uint8(AllWalls4D)
	}
	for i, he := range edges {
		if i < len(open) && open[i] {
			walls[he.A] &^= uint8(he.Dir)
			walls[he.B] &^= uint8(he.Dir.Opposite())
		}
	}
	return walls
}

// PolyGraphFromHyper4D reconstructs a 4D PolyGraph from serialized Hyper4DData.
func PolyGraphFromHyper4D(data *Hyper4DData) *PolyGraph {
	if data.BasePoly != nil {
		return polyGraphFromPrism4D(data)
	}

	n := data.Width * data.Height * data.Depth * data.SizeT
	cells := make([]PolyCell, n)
	centerZ := make([]float64, n)
	centerT := make([]float64, n)
	adj := make([][]PolyAdj, n)

	for t := 0; t < data.SizeT; t++ {
		for z := 0; z < data.Depth; z++ {
			for y := 0; y < data.Height; y++ {
				for x := 0; x < data.Width; x++ {
					id := CellIndex4D(x, y, z, t, data.Width, data.Height, data.Depth)
					cells[id] = PolyCell{
						ID: id,
						Center: Point{
							X: float64(x) + 0.5,
							Y: float64(y) + 0.5,
						},
					}
					centerZ[id] = float64(z) + 0.5
					centerT[id] = float64(t) + 0.5
				}
			}
		}
	}

	polyEdges := make([]PolyEdge, len(data.Edges))
	for i, he := range data.Edges {
		ca := cells[he.A].Center
		cb := cells[he.B].Center
		mid := Point{X: (ca.X + cb.X) * 0.5, Y: (ca.Y + cb.Y) * 0.5}
		polyEdges[i] = PolyEdge{
			ID:   he.ID,
			A:    he.A,
			B:    he.B,
			P1:   mid,
			P2:   mid,
			Open: he.Open,
		}
		adj[he.A] = append(adj[he.A], PolyAdj{Neighbor: he.B, EdgeID: he.ID})
		adj[he.B] = append(adj[he.B], PolyAdj{Neighbor: he.A, EdgeID: he.ID})
	}

	return &PolyGraph{
		Cells:        cells,
		Edges:        polyEdges,
		Adj:          adj,
		BoundsWidth:  float64(data.Width),
		BoundsHeight: float64(data.Height),
		Is4D:         true,
		BoundsDepth:  float64(data.Depth),
		BoundsT:      float64(data.SizeT),
		CenterZ:      centerZ,
		CenterT:      centerT,
	}
}

// ReplayHyper4DWalls applies every Step.EdgeOp and Step.EdgeOps onto Hyper4D.InitialWalls
// using Hyper4D.Edges bit toggles so tests verify bit-for-bit replay fidelity.
func ReplayHyper4DWalls(res *GenerationResult) ([]uint8, error) {
	if res.Hyper4D == nil {
		return nil, fmt.Errorf("generation result has no hyper4d data")
	}
	walls := make([]uint8, len(res.Hyper4D.InitialWalls))
	copy(walls, res.Hyper4D.InitialWalls)
	edges := res.Hyper4D.Edges

	apply := func(i int, op EdgeOp) error {
		if op.EdgeID < 0 || op.EdgeID >= len(edges) {
			return fmt.Errorf("step %d: invalid hyper4d edgeId %d", i, op.EdgeID)
		}
		he := edges[op.EdgeID]
		if op.Open {
			walls[he.A] &^= uint8(he.Dir)
			walls[he.B] &^= uint8(he.Dir.Opposite())
		} else {
			walls[he.A] |= uint8(he.Dir)
			walls[he.B] |= uint8(he.Dir.Opposite())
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

// grad4Table contains the 32 canonical 4D gradient vectors pointing to the
// midpoints of the edges of a tesseract (all permutations of (±1, ±1, ±1, 0)).
var grad4Table = [32][4]float64{
	{0, 1, 1, 1}, {0, 1, 1, -1}, {0, 1, -1, 1}, {0, 1, -1, -1},
	{0, -1, 1, 1}, {0, -1, 1, -1}, {0, -1, -1, 1}, {0, -1, -1, -1},
	{1, 0, 1, 1}, {1, 0, 1, -1}, {1, 0, -1, 1}, {1, 0, -1, -1},
	{-1, 0, 1, 1}, {-1, 0, 1, -1}, {-1, 0, -1, 1}, {-1, 0, -1, -1},
	{1, 1, 0, 1}, {1, 1, 0, -1}, {1, -1, 0, 1}, {1, -1, 0, -1},
	{-1, 1, 0, 1}, {-1, 1, 0, -1}, {-1, -1, 0, 1}, {-1, -1, 0, -1},
	{1, 1, 1, 0}, {1, 1, -1, 0}, {1, -1, 1, 0}, {1, -1, -1, 0},
	{-1, 1, 1, 0}, {-1, 1, -1, 0}, {-1, -1, 1, 0}, {-1, -1, -1, 0},
}

// noise4D implements a deterministic 4D Perlin gradient noise generator
// for topographic weights inside 4D spacetime hypercube mazes.
type noise4D struct {
	perm [512]int
}

func newNoise4D(rng *rand.Rand) *noise4D {
	var p [256]int
	for i := range p {
		p[i] = i
	}
	rng.Shuffle(len(p), func(i, j int) {
		p[i], p[j] = p[j], p[i]
	})
	n := &noise4D{}
	for i := 0; i < 512; i++ {
		n.perm[i] = p[i&255]
	}
	return n
}

func grad4(hash int, x, y, z, t float64) float64 {
	g := grad4Table[hash&31]
	return g[0]*x + g[1]*y + g[2]*z + g[3]*t
}

func (n *noise4D) sample(x, y, z, t float64) float64 {
	xi := int(math.Floor(x)) & 255
	yi := int(math.Floor(y)) & 255
	zi := int(math.Floor(z)) & 255
	ti := int(math.Floor(t)) & 255

	xf := x - math.Floor(x)
	yf := y - math.Floor(y)
	zf := z - math.Floor(z)
	tf := t - math.Floor(t)

	u := fade(xf)
	v := fade(yf)
	w := fade(zf)
	s := fade(tf)

	// Interpolate across the 16 corners of the unit 4D hypercube.
	var c [16]float64
	for mask := 0; mask < 16; mask++ {
		dx := mask & 1
		dy := (mask >> 1) & 1
		dz := (mask >> 2) & 1
		dt := (mask >> 3) & 1
		h := n.perm[n.perm[n.perm[n.perm[xi+dx]+yi+dy]+zi+dz]+ti+dt]
		c[mask] = grad4(h, xf-float64(dx), yf-float64(dy), zf-float64(dz), tf-float64(dt))
	}

	var xLerp [8]float64
	for i := 0; i < 8; i++ {
		xLerp[i] = lerp(c[i*2], c[i*2+1], u)
	}
	var yLerp [4]float64
	for i := 0; i < 4; i++ {
		yLerp[i] = lerp(xLerp[i*2], xLerp[i*2+1], v)
	}
	zLerp0 := lerp(yLerp[0], yLerp[1], w)
	zLerp1 := lerp(yLerp[2], yLerp[3], w)
	return lerp(zLerp0, zLerp1, s)
}

func (n *noise4D) fbm(x, y, z, t float64) float64 {
	// 2-octave fractal Brownian motion for smooth 4D ridges and spacetime tunnels.
	return 0.65*n.sample(x, y, z, t) + 0.35*n.sample(x*2.1+7.3, y*2.1-3.1, z*2.1+5.7, t*2.1-4.3)
}
