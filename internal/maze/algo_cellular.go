package maze

import (
	"fmt"
	"math/rand/v2"
)

// CellularAutomataGenerator evolves a Life-like cellular automaton using the
// famous Mazectric rule (B3/S1234):
//   - Birth:   a dead cell becomes alive with exactly 3 living Moore neighbors.
//   - Survive: a living cell stays alive with 1, 2, 3, or 4 living neighbors.
//
// After evolving organic self-organizing corridors, any remaining disconnected
// pockets are linked cleanly into one playable braided maze where every cell
// is reachable from (0, 0).
type CellularAutomataGenerator struct{}

// Info returns educational metadata for Cellular Automata (Mazectric).
func (CellularAutomataGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "cellular_automata",
		Name:            "Cellular Automata (Mazectric)",
		Category:        "Emergent Braided",
		Summary:         "Self-organizes coral-like corridors via the Life-like B3/S1234 rule.",
		HowItWorks:      "Seeds a small random soup near the center and evolves 10 generations of Mazectric (B3/S1234). Adjacent alive cells merge into sweeping corridors and loops; a final stitch pass links every remaining cell so the entire maze is playable.",
		BiasAndTexture:  "Imperfect braided maze with organic brain-coral stripes, open chambers, and multiple solution loops.",
		TimeComplexity:  "O(gen · W · H)",
		SpaceComplexity: "O(W · H)",
		GridOnly:        true,
		Imperfect:       true,
	}
}

// Generate runs Mazectric B3/S1234 evolution and bridges all components.
func (CellularAutomataGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	n := width * height
	rec := NewStepRecorder(n * 2)

	alive := make([]bool, n)
	nextAlive := make([]bool, n)

	// Seed a random soup inside the center region (~45% density).
	xLo := width / 4
	xHi := width - width/4
	yLo := height / 4
	yHi := height - height/4
	if xHi <= xLo {
		xLo, xHi = 0, width
	}
	if yHi <= yLo {
		yLo, yHi = 0, height
	}
	for y := yLo; y < yHi; y++ {
		for x := xLo; x < xHi; x++ {
			if rng.IntN(100) < 45 {
				alive[y*width+x] = true
			}
		}
	}

	prevAlive := make([]bool, n)
	hasPrev := false

	syncWalls := func() ([]WallOp, []CellMark) {
		var ops []WallOp
		var marks []CellMark
		for y := 0; y < height; y++ {
			for x := 0; x < width; x++ {
				c := Coord{X: x, Y: y}
				idx := y*width + x
				if !hasPrev {
					if alive[idx] {
						marks = append(marks, Mark(c, StateActiveSet))
					}
				} else if alive[idx] != prevAlive[idx] {
					if alive[idx] {
						marks = append(marks, Mark(c, StateActiveSet))
					} else {
						marks = append(marks, Mark(c, StateUnvisited))
					}
				}
				if x+1 < width {
					east := Coord{X: x + 1, Y: y}
					bothAlive := alive[idx] && alive[y*width+x+1]
					if bothAlive && grid.HasWall(c, East) {
						grid.Carve(c, East)
						ops = append(ops, *CarveOp(c, east, East))
					} else if !bothAlive && !grid.HasWall(c, East) {
						grid.AddWall(c, East)
						ops = append(ops, *AddWallOp(c, east, East))
					}
				}
				if y+1 < height {
					south := Coord{X: x, Y: y + 1}
					bothAlive := alive[idx] && alive[(y+1)*width+x]
					if bothAlive && grid.HasWall(c, South) {
						grid.Carve(c, South)
						ops = append(ops, *CarveOp(c, south, South))
					} else if !bothAlive && !grid.HasWall(c, South) {
						grid.AddWall(c, South)
						ops = append(ops, *AddWallOp(c, south, South))
					}
				}
			}
		}
		copy(prevAlive, alive)
		hasPrev = true
		return ops, marks
	}

	ops, marks := syncWalls()
	rec.Record(Step{
		Kind:    StepVisit,
		Message: "Generation 0: seed random Mazectric soup (B3/S1234).",
		WallOps: ops,
		Marks:   marks,
	})

	const generations = 10
	for gen := 1; gen <= generations; gen++ {
		for y := 0; y < height; y++ {
			for x := 0; x < width; x++ {
				count := 0
				for dy := -1; dy <= 1; dy++ {
					for dx := -1; dx <= 1; dx++ {
						if dx == 0 && dy == 0 {
							continue
						}
						nx, ny := x+dx, y+dy
						if nx >= 0 && nx < width && ny >= 0 && ny < height && alive[ny*width+nx] {
							count++
						}
					}
				}
				idx := y*width + x
				if alive[idx] {
					nextAlive[idx] = count >= 1 && count <= 4
				} else {
					nextAlive[idx] = count == 3
				}
			}
		}
		copy(alive, nextAlive)

		ops, marks = syncWalls()
		rec.Record(Step{
			Kind:    StepHunt,
			Message: fmt.Sprintf("Generation %d/%d: evolved Mazectric B3/S1234 (%d wall updates).", gen, generations, len(ops)),
			WallOps: ops,
			Marks:   marks,
		})
	}

	// Stitch all dead cells and disconnected alive islands using randomized Kruskal's.
	ds := NewDisjointSet(n)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			c := Coord{X: x, Y: y}
			if x+1 < width && grid.CanMove(c, East) {
				ds.Union(grid.Index(c), grid.Index(Coord{X: x + 1, Y: y}))
			}
			if y+1 < height && grid.CanMove(c, South) {
				ds.Union(grid.Index(c), grid.Index(Coord{X: x, Y: y + 1}))
			}
		}
	}

	type edge struct {
		a, b Coord
		dir  Direction
	}
	var closedEdges []edge
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			c := Coord{X: x, Y: y}
			if x+1 < width && grid.HasWall(c, East) {
				closedEdges = append(closedEdges, edge{a: c, b: Coord{X: x + 1, Y: y}, dir: East})
			}
			if y+1 < height && grid.HasWall(c, South) {
				closedEdges = append(closedEdges, edge{a: c, b: Coord{X: x, Y: y + 1}, dir: South})
			}
		}
	}
	rng.Shuffle(len(closedEdges), func(i, j int) {
		closedEdges[i], closedEdges[j] = closedEdges[j], closedEdges[i]
	})

	stitched := 0
	for _, e := range closedEdges {
		if ds.Union(grid.Index(e.a), grid.Index(e.b)) {
			grid.Carve(e.a, e.dir)
			stitched++
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Connect emergent pocket (%d, %d) —%s→ (%d, %d).", e.a.X, e.a.Y, e.dir, e.b.X, e.b.Y),
				Active:  Ptr(e.b),
				WallOp:  CarveOp(e.a, e.b, e.dir),
				Marks:   []CellMark{Mark(e.a, StateVisited), Mark(e.b, StateVisited)},
			})
		}
	}

	// Mark all cells finalized as visited at completion.
	finalMarks := make([]CellMark, 0, n)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			finalMarks = append(finalMarks, Mark(Coord{X: x, Y: y}, StateVisited))
		}
	}
	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Cellular Automata complete: Mazectric corridors + %d stitched bridges.", stitched),
		Marks:   finalMarks,
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
