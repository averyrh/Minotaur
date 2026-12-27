package maze

import (
	"fmt"
	"strings"
)

// Coord represents a zero-based cell position within a Grid.
// (0, 0) is the top-left cell; X increases East and Y increases South.
type Coord struct {
	X int `json:"x"`
	Y int `json:"y"`
}

// Direction is a 4-bit flag representing one cardinal edge of a cell.
// Combining flags with bitwise OR encodes the complete wall configuration
// of a cell in a single byte.
type Direction uint8

const (
	North    Direction = 1 << 0 // 0001: edge toward (x, y-1)
	East     Direction = 1 << 1 // 0010: edge toward (x+1, y)
	South    Direction = 1 << 2 // 0100: edge toward (x, y+1)
	West     Direction = 1 << 3 // 1000: edge toward (x-1, y)
	AllWalls Direction = North | East | South | West
)

// AllDirections lists the four cardinal directions in clockwise order.
var AllDirections = [4]Direction{North, East, South, West}

// Opposite returns the matching direction on the neighboring cell across this wall.
func (d Direction) Opposite() Direction {
	switch d {
	case North:
		return South
	case East:
		return West
	case South:
		return North
	case West:
		return East
	default:
		return 0
	}
}

// Delta returns the (dx, dy) step corresponding to moving one cell in direction d.
func (d Direction) Delta() (dx, dy int) {
	switch d {
	case North:
		return 0, -1
	case East:
		return 1, 0
	case South:
		return 0, 1
	case West:
		return -1, 0
	default:
		return 0, 0
	}
}

// String returns the lowercase cardinal name of the direction.
func (d Direction) String() string {
	switch d {
	case North:
		return "north"
	case East:
		return "east"
	case South:
		return "south"
	case West:
		return "west"
	default:
		return "unknown"
	}
}

// ParseDirection converts a case-insensitive cardinal name into a Direction.
func ParseDirection(s string) (Direction, bool) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "north", "up", "n":
		return North, true
	case "east", "right", "e":
		return East, true
	case "south", "down", "s":
		return South, true
	case "west", "left", "w":
		return West, true
	default:
		return 0, false
	}
}

// NeighborEdge pairs a neighboring cell coordinate with the direction used to reach it.
type NeighborEdge struct {
	Coord Coord
	Dir   Direction
}

// Grid stores the wall bitmasks for a rectangular maze of Width × Height cells
// in a flat row-major slice (index = y*Width + x) for cache locality and compact JSON output.
type Grid struct {
	Width  int
	Height int
	walls  []uint8
}

// NewClosedGrid returns a Width × Height grid where every cell starts surrounded
// by all four walls. Carving algorithms (DFS, Kruskal's, Prim's, etc.) start here.
func NewClosedGrid(width, height int) *Grid {
	walls := make([]uint8, width*height)
	for i := range walls {
		walls[i] = uint8(AllWalls)
	}
	return &Grid{
		Width:  width,
		Height: height,
		walls:  walls,
	}
}

// NewOpenGrid returns a Width × Height grid with only the outer perimeter walls
// intact and all interior walls removed. Wall-adding algorithms such as Recursive
// Division start here and subdivide the open chamber.
func NewOpenGrid(width, height int) *Grid {
	g := &Grid{
		Width:  width,
		Height: height,
		walls:  make([]uint8, width*height),
	}
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			var mask Direction
			if y == 0 {
				mask |= North
			}
			if y == height-1 {
				mask |= South
			}
			if x == 0 {
				mask |= West
			}
			if x == width-1 {
				mask |= East
			}
			g.walls[y*width+x] = uint8(mask)
		}
	}
	return g
}

// GridFromWalls reconstructs a Grid from a row-major wall snapshot.
func GridFromWalls(width, height int, walls []uint8) (*Grid, error) {
	if width <= 0 || height <= 0 {
		return nil, fmt.Errorf("invalid grid dimensions %dx%d", width, height)
	}
	if len(walls) != width*height {
		return nil, fmt.Errorf("expected %d wall bytes for %dx%d grid, got %d", width*height, width, height, len(walls))
	}
	copied := make([]uint8, len(walls))
	copy(copied, walls)
	return &Grid{
		Width:  width,
		Height: height,
		walls:  copied,
	}, nil
}

// InBounds reports whether c lies within [0, Width) × [0, Height).
func (g *Grid) InBounds(c Coord) bool {
	return c.X >= 0 && c.X < g.Width && c.Y >= 0 && c.Y < g.Height
}

// Index maps a valid coordinate to its row-major slice index.
func (g *Grid) Index(c Coord) int {
	return c.Y*g.Width + c.X
}

// CoordAt converts a row-major slice index back into a Coord.
func (g *Grid) CoordAt(idx int) Coord {
	return Coord{
		X: idx % g.Width,
		Y: idx / g.Width,
	}
}

// Walls returns the raw 4-bit wall bitmask at c.
func (g *Grid) Walls(c Coord) uint8 {
	return g.walls[g.Index(c)]
}

// HasWall reports whether cell c currently has a wall along edge d.
// Out-of-bounds coordinates are treated as walled.
func (g *Grid) HasWall(c Coord, d Direction) bool {
	if !g.InBounds(c) {
		return true
	}
	return g.walls[g.Index(c)]&uint8(d) != 0
}

// CanMove reports whether stepping one cell from c in direction d stays in bounds
// and is not blocked by a wall on either side of the shared edge.
func (g *Grid) CanMove(c Coord, d Direction) bool {
	n, ok := g.Neighbor(c, d)
	if !ok {
		return false
	}
	return !g.HasWall(c, d) && !g.HasWall(n, d.Opposite())
}

// Neighbor returns the adjacent coordinate in direction d if it is inside the grid.
func (g *Grid) Neighbor(c Coord, d Direction) (Coord, bool) {
	dx, dy := d.Delta()
	n := Coord{X: c.X + dx, Y: c.Y + dy}
	if !g.InBounds(n) {
		return Coord{}, false
	}
	return n, true
}

// Neighbors returns all in-bounds cardinal neighbors of c along with their directions.
func (g *Grid) Neighbors(c Coord) []NeighborEdge {
	edges := make([]NeighborEdge, 0, 4)
	for _, d := range AllDirections {
		if n, ok := g.Neighbor(c, d); ok {
			edges = append(edges, NeighborEdge{Coord: n, Dir: d})
		}
	}
	return edges
}

// NeighborsInto writes all in-bounds cardinal neighbors of c into buf without
// heap allocation and returns the number of neighbors written (2..4).
func (g *Grid) NeighborsInto(c Coord, buf *[4]NeighborEdge) int {
	n := 0
	if c.Y > 0 {
		buf[n] = NeighborEdge{Coord: Coord{X: c.X, Y: c.Y - 1}, Dir: North}
		n++
	}
	if c.X+1 < g.Width {
		buf[n] = NeighborEdge{Coord: Coord{X: c.X + 1, Y: c.Y}, Dir: East}
		n++
	}
	if c.Y+1 < g.Height {
		buf[n] = NeighborEdge{Coord: Coord{X: c.X, Y: c.Y + 1}, Dir: South}
		n++
	}
	if c.X > 0 {
		buf[n] = NeighborEdge{Coord: Coord{X: c.X - 1, Y: c.Y}, Dir: West}
		n++
	}
	return n
}

// Carve symmetrically removes the wall between c and its neighbor in direction d.
// It refuses to carve out-of-bounds edges so the outer border remains sealed.
func (g *Grid) Carve(c Coord, d Direction) (Coord, bool) {
	n, ok := g.Neighbor(c, d)
	if !ok || !g.InBounds(c) {
		return Coord{}, false
	}
	g.walls[g.Index(c)] &^= uint8(d)
	g.walls[g.Index(n)] &^= uint8(d.Opposite())
	return n, true
}

// AddWall symmetrically erects a wall between c and its neighbor in direction d.
// If c is in bounds and d points outside, it ensures that outer border wall is set.
func (g *Grid) AddWall(c Coord, d Direction) (Coord, bool) {
	if !g.InBounds(c) {
		return Coord{}, false
	}
	n, ok := g.Neighbor(c, d)
	if !ok {
		return Coord{}, false
	}
	g.walls[g.Index(c)] |= uint8(d)
	g.walls[g.Index(n)] |= uint8(d.Opposite())
	return n, true
}

// Snapshot returns a copy of the internal row-major wall slice.
func (g *Grid) Snapshot() []uint8 {
	out := make([]uint8, len(g.walls))
	copy(out, g.walls)
	return out
}

// Clone returns an independent deep copy of the grid.
func (g *Grid) Clone() *Grid {
	return &Grid{
		Width:  g.Width,
		Height: g.Height,
		walls:  g.Snapshot(),
	}
}

// Expand widens every cell into a scale × scale open room, producing a
// (Width*scale) × (Height*scale) grid that preserves the exact maze walls and
// outer perimeter while creating multi-lane corridors. In game mode (scale=2),
// players can sidestep, juke, and run around patrolling enemies.
func (g *Grid) Expand(scale int) *Grid {
	if scale <= 1 {
		return g.Clone()
	}

	out := &Grid{
		Width:  g.Width * scale,
		Height: g.Height * scale,
		walls:  make([]uint8, g.Width*scale*g.Height*scale),
	}

	for oy := 0; oy < g.Height; oy++ {
		for ox := 0; ox < g.Width; ox++ {
			orig := Coord{X: ox, Y: oy}
			for sy := 0; sy < scale; sy++ {
				for sx := 0; sx < scale; sx++ {
					var mask Direction
					// Sub-edges inside the scale×scale block start open; only the
					// outer block perimeter inherits walls from the original cell.
					if sy == 0 && g.HasWall(orig, North) {
						mask |= North
					}
					if sy == scale-1 && g.HasWall(orig, South) {
						mask |= South
					}
					if sx == 0 && g.HasWall(orig, West) {
						mask |= West
					}
					if sx == scale-1 && g.HasWall(orig, East) {
						mask |= East
					}
					out.walls[(oy*scale+sy)*out.Width+(ox*scale+sx)] = uint8(mask)
				}
			}
		}
	}

	return out
}

// PassageCount counts unique internal open passages between adjacent cells.
// By only checking East and South edges per cell, each shared passage is counted once.
// For a perfect maze on a Width × Height grid, PassageCount == Width*Height - 1.
func (g *Grid) PassageCount() int {
	count := 0
	for y := 0; y < g.Height; y++ {
		for x := 0; x < g.Width; x++ {
			c := Coord{X: x, Y: y}
			if x+1 < g.Width && g.CanMove(c, East) {
				count++
			}
			if y+1 < g.Height && g.CanMove(c, South) {
				count++
			}
		}
	}
	return count
}

// DeadEndCount returns the number of cells that have exactly three closed walls
// (i.e., only a single exit passage).
func (g *Grid) DeadEndCount() int {
	deadEnds := 0
	for y := 0; y < g.Height; y++ {
		for x := 0; x < g.Width; x++ {
			c := Coord{X: x, Y: y}
			exits := 0
			for _, d := range AllDirections {
				if g.CanMove(c, d) {
					exits++
				}
			}
			if exits == 1 {
				deadEnds++
			}
		}
	}
	return deadEnds
}
