package maze

import (
	"fmt"
	"math/rand/v2"
)

// WeaveCapable is implemented by non-planar maze generators that emit a weave
// bridge layer (WeaveOverNS / WeaveOverEW) alongside standard grid walls.
type WeaveCapable interface {
	GenerateWeave(width, height int, rng *rand.Rand) (grid *Grid, weave []uint8, initialWalls []uint8, initialStates []CellState, steps []Step)
}

// WeaveGenerator builds a non-planar 2.5D weave maze using Recursive Backtracker
// (DFS) with over/under bridge tunneling.
//
// # Intuition
//
// When the DFS carver reaches a straight perpendicular corridor that is already
// part of the maze, instead of treating it as a hard barrier, it can tunnel
// RIGHT UNDERNEATH it to the unvisited cell on the far side—creating a crisp
// 2.5D overpass bridge! You cannot turn inside a bridge cell; you travel
// straight across over the top or straight underneath.
type WeaveGenerator struct{}

// Info returns educational metadata for Weave Mazes.
func (WeaveGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "weave",
		Name:            "Weave Maze (2.5D Bridges)",
		Category:        "Non-Planar Over/Under",
		Summary:         "Carves DFS passages that tunnel straight underneath perpendicular corridors.",
		HowItWorks:      "Runs Recursive Backtracker (DFS) while actively checking for valid straight perpendicular corridors ahead. When found, it tunnels directly under the existing passage to reach the unvisited cell beyond, creating a non-planar 2.5D bridge.",
		BiasAndTexture:  "Long winding corridors woven with dramatic over/under bridges that break 2D planarity.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(W · H)",
		GridOnly:        true,
		Weave:           true,
	}
}

// Generate satisfies Generator by delegating to GenerateWeave.
func (w WeaveGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid, _, initialWalls, initialStates, steps := w.GenerateWeave(width, height, rng)
	return grid, initialWalls, initialStates, steps
}

// GenerateWeave builds a weave maze and returns its per-cell bridge mode slice.
func (WeaveGenerator) GenerateWeave(width, height int, rng *rand.Rand) (*Grid, []uint8, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	n := width * height
	weave := make([]uint8, n)
	visited := make([]bool, n)
	rec := NewStepRecorder(n * 2)

	start := Coord{X: rng.IntN(width), Y: rng.IntN(height)}
	visited[grid.Index(start)] = true
	stack := []Coord{start}

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Start Weave DFS at (%d, %d).", start.X, start.Y),
		Active:  Ptr(start),
		Marks:   []CellMark{Mark(start, StateVisited)},
	})

	isStraightPerp := func(c Coord, d Direction) bool {
		if weave[grid.Index(c)] != WeaveNone {
			return false
		}
		if d == East || d == West {
			// Perpendicular straight passage is North-South open, East-West closed.
			return !grid.HasWall(c, North) && !grid.HasWall(c, South) &&
				grid.HasWall(c, East) && grid.HasWall(c, West)
		}
		// Perpendicular straight passage is East-West open, North-South closed.
		return !grid.HasWall(c, East) && !grid.HasWall(c, West) &&
			grid.HasWall(c, North) && grid.HasWall(c, South)
	}

	type bridgeCand struct {
		mid  Coord
		dest Coord
		dir  Direction
		mode uint8
	}

	bridgesBuilt := 0
	for len(stack) > 0 {
		cur := stack[len(stack)-1]

		var normal []NeighborEdge
		var bridges []bridgeCand

		for _, d := range AllDirections {
			n1, ok := grid.Neighbor(cur, d)
			if !ok {
				continue
			}
			if !visited[grid.Index(n1)] {
				normal = append(normal, NeighborEdge{Coord: n1, Dir: d})
				continue
			}
			// Check for a valid tunnel straight under n1 to an unvisited n2.
			if isStraightPerp(n1, d) {
				if n2, ok2 := grid.Neighbor(n1, d); ok2 && !visited[grid.Index(n2)] {
					mode := WeaveOverNS
					if d == North || d == South {
						mode = WeaveOverEW
					}
					bridges = append(bridges, bridgeCand{mid: n1, dest: n2, dir: d, mode: mode})
				}
			}
		}

		// Strongly prefer tunneling when a valid bridge exists so weave intersections shine.
		if len(bridges) > 0 && (len(normal) == 0 || rng.IntN(4) < 3) {
			bc := bridges[rng.IntN(len(bridges))]
			grid.Carve(cur, bc.dir)
			grid.Carve(bc.mid, bc.dir)
			weave[grid.Index(bc.mid)] = bc.mode
			visited[grid.Index(bc.dest)] = true
			stack = append(stack, bc.dest)
			bridgesBuilt++

			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Tunnel %s under (%d, %d) to (%d, %d) (bridge #%d).", bc.dir, bc.mid.X, bc.mid.Y, bc.dest.X, bc.dest.Y, bridgesBuilt),
				Active:  Ptr(bc.dest),
				WallOps: []WallOp{
					*CarveOp(cur, bc.mid, bc.dir),
					*CarveOp(bc.mid, bc.dest, bc.dir),
				},
				WeaveOp: &WeaveOp{X: bc.mid.X, Y: bc.mid.Y, Mode: bc.mode},
				Marks:   []CellMark{Mark(bc.dest, StateVisited)},
			})
			continue
		}

		if len(normal) > 0 {
			chosen := normal[rng.IntN(len(normal))]
			grid.Carve(cur, chosen.Dir)
			visited[grid.Index(chosen.Coord)] = true
			stack = append(stack, chosen.Coord)

			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Carve %s from (%d, %d) to (%d, %d).", chosen.Dir, cur.X, cur.Y, chosen.Coord.X, chosen.Coord.Y),
				Active:  Ptr(chosen.Coord),
				WallOp:  CarveOp(cur, chosen.Coord, chosen.Dir),
				Marks:   []CellMark{Mark(chosen.Coord, StateVisited)},
			})
			continue
		}

		stack = stack[:len(stack)-1]
		var active *Coord
		if len(stack) > 0 {
			active = Ptr(stack[len(stack)-1])
		}
		rec.Record(Step{
			Kind:    StepBacktrack,
			Message: fmt.Sprintf("Backtrack from (%d, %d).", cur.X, cur.Y),
			Active:  active,
			Marks:   []CellMark{Mark(cur, StateFinalized)},
		})
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Weave Maze complete with %d over/under bridges.", bridgesBuilt),
	})

	return grid, weave, initialWalls, initialStates, rec.Steps()
}
