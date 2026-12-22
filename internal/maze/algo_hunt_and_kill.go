package maze

import (
	"fmt"
	"math/rand/v2"
)

// HuntAndKillGenerator implements the Hunt-and-Kill maze generation algorithm.
//
// # Intuition
//
// Hunt-and-Kill behaves like Recursive Backtracker without a stack. It performs
// a random walk ("Kill" phase) until it gets stuck in a dead end. Instead of
// backtracking along a stack, it scans the grid from top-left to bottom-right
// ("Hunt" phase) searching for the very first unvisited cell that borders an
// already-visited cell. Once found, it links the two and resumes walking!
//
// # Step-by-Step Mechanics
//
//  1. Pick a random starting cell and mark it visited.
//  2. Kill phase: while `current` has at least one unvisited neighbor, pick one
//     at random, carve the wall, mark it visited, and move there.
//  3. Hunt phase: scan cells row-by-row (y = 0..H-1, x = 0..W-1) looking for an
//     unvisited cell adjacent to at least one visited cell.
//  4. If found, carve a wall to a random visited neighbor, mark the cell visited,
//     set it as `current`, and jump back to step 2.
//  5. If no unvisited cell remains, the maze is complete.
//
// # Complexity
//
//   - Time:  O((W × H)²) worst case due to repeated row-major scans (very fast in practice).
//   - Space: O(W × H) for the visited array (no explicit stack required).
//
// # Visual Texture & Bias
//
// Visually similar to Recursive Backtracker with long winding corridors, though
// with a subtle bias toward slightly shorter, more evenly spaced passages near
// the top where the Hunt phase begins each scan.
type HuntAndKillGenerator struct{}

// Info returns educational metadata for the Hunt-and-Kill algorithm.
func (HuntAndKillGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "hunt_and_kill",
		Name:            "Hunt-and-Kill",
		Category:        "Graph Traversal",
		Summary:         "Alternates between random walks and row-major scanning without needing a stack.",
		HowItWorks:      "Performs a random walk carving unvisited neighbors until trapped (Kill phase). Then scans row by row from (0, 0) for the first unvisited cell bordering a visited cell (Hunt phase), carves into it, and resumes walking.",
		BiasAndTexture:  "Long, winding corridors similar to DFS, with a slight top-to-bottom regularity from the Hunt scan.",
		TimeComplexity:  "O((W · H)²)",
		SpaceComplexity: "O(W · H)",
	}
}

// Generate runs Hunt-and-Kill on a closed grid and emits Hunt-phase scan steps.
func (HuntAndKillGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height * 2)

	visited := make([]bool, width*height)
	cur := Coord{X: rng.IntN(width), Y: rng.IntN(height)}
	visited[grid.Index(cur)] = true

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("Start Hunt-and-Kill (Kill phase) at (%d, %d).", cur.X, cur.Y),
		Active:  Ptr(cur),
		Marks:   []CellMark{Mark(cur, StateVisited)},
	})

	unvisited := make([]NeighborEdge, 0, 4)
	visitedAdj := make([]NeighborEdge, 0, 4)

	for {
		// === Kill phase: walk randomly while unvisited neighbors exist ===
		unvisited = unvisited[:0]
		for _, edge := range grid.Neighbors(cur) {
			if !visited[grid.Index(edge.Coord)] {
				unvisited = append(unvisited, edge)
			}
		}

		if len(unvisited) > 0 {
			chosen := unvisited[rng.IntN(len(unvisited))]
			next, _ := grid.Carve(cur, chosen.Dir)
			visited[grid.Index(next)] = true

			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Kill phase: carve %s from (%d, %d) to (%d, %d).", chosen.Dir, cur.X, cur.Y, next.X, next.Y),
				Active:  Ptr(next),
				WallOp:  CarveOp(cur, next, chosen.Dir),
				Marks:   []CellMark{Mark(next, StateVisited)},
			})
			cur = next
			continue
		}

		// === Hunt phase: scan row-major for the first unvisited cell touching the maze ===
		found := false
		for y := 0; y < height && !found; y++ {
			rowCells := make([]Coord, 0, width)
			for x := 0; x < width; x++ {
				rowCells = append(rowCells, Coord{X: x, Y: y})
			}

			for x := 0; x < width; x++ {
				candidate := Coord{X: x, Y: y}
				if visited[grid.Index(candidate)] {
					continue
				}
				visitedAdj = visitedAdj[:0]
				for _, edge := range grid.Neighbors(candidate) {
					if visited[grid.Index(edge.Coord)] {
						visitedAdj = append(visitedAdj, edge)
					}
				}
				if len(visitedAdj) > 0 {
					// Record the hunt highlight on the matching row and carve into the tree.
					rec.Record(Step{
						Kind:      StepHunt,
						Message:   fmt.Sprintf("Hunt phase found (%d, %d) on row %d bordering the maze.", candidate.X, candidate.Y, y),
						Active:    Ptr(candidate),
						Highlight: rowCells,
						Marks:     []CellMark{Mark(candidate, StateHunt)},
					})

					chosen := visitedAdj[rng.IntN(len(visitedAdj))]
					grid.Carve(candidate, chosen.Dir)
					visited[grid.Index(candidate)] = true

					rec.Record(Step{
						Kind:    StepCarve,
						Message: fmt.Sprintf("Resume Kill phase: connect (%d, %d) %s to (%d, %d).", candidate.X, candidate.Y, chosen.Dir, chosen.Coord.X, chosen.Coord.Y),
						Active:  Ptr(candidate),
						WallOp:  CarveOp(candidate, chosen.Coord, chosen.Dir),
						Marks:   []CellMark{Mark(candidate, StateVisited)},
					})

					cur = candidate
					found = true
					break
				}
			}

			if !found {
				// Emit a brief scan indicator only when no candidate was found on this row.
				rec.Record(Step{
					Kind:      StepHunt,
					Message:   fmt.Sprintf("Hunt phase scanning row %d — no unvisited boundary cell yet.", y),
					Highlight: rowCells,
				})
			}
		}

		if !found {
			break
		}
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Hunt-and-Kill complete: entire grid visited.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
