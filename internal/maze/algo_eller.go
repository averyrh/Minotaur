package maze

import (
	"fmt"
	"math/rand/v2"
)

// EllerGenerator implements Eller's row-by-row streaming maze generation algorithm.
//
// # Intuition
//
// Eller's is remarkable because it builds an arbitrarily tall (even infinite!)
// perfect maze using only O(W) memory — it only ever needs to track the set
// memberships of the CURRENT row. It keeps sets connected across rows by
// guaranteeing at least one vertical drop per set, and finishes by merging any
// remaining distinct sets on the very last row.
//
// # Step-by-Step Mechanics
//
// For each row y from 0 to Height-1:
//  1. Assign a unique new set ID to every cell in row y that does not yet have one
//     (inherited from the row above).
//  2. Horizontal pass (left to right, x = 0..W-2):
//     - If cell x and cell x+1 are in DIFFERENT sets:
//     * On the final row (y == H-1): ALWAYS carve East and merge their sets.
//     * On earlier rows: randomly (50%) carve East and merge their sets.
//     - If they are already in the SAME set: NEVER merge (prevents cycles!).
//  3. Vertical pass (only when y < H-1):
//     - Group columns by their current set ID.
//     - For each set, carve South from at least one cell (chosen at random) and
//     optionally from additional cells (~40% chance), propagating the set ID
//     into row y+1.
//
// # Complexity
//
//   - Time:  O(W × H)
//   - Space: O(W) — only the current row and next row set IDs are stored!
//
// # Visual Texture & Bias
//
// Slightly faster and more balanced than Sidewinder/Binary Tree while still
// exhibiting subtle horizontal banding from the row-by-row construction.
type EllerGenerator struct{}

// Info returns educational metadata for Eller's algorithm.
func (EllerGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "eller",
		Name:            "Eller's Algorithm",
		Category:        "Row-by-Row Streaming",
		Summary:         "Constructs a perfect maze one row at a time using only O(W) set tracking.",
		HowItWorks:      "Assigns set IDs to each cell in the active row. Randomly merges adjacent cells from distinct sets (carving East), then ensures every set carves at least one passage South into the next row. On the final row, all remaining distinct sets are merged.",
		BiasAndTexture:  "Well-balanced corridors with minimal memory footprint; capable of generating infinitely tall mazes.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(W)",
		GridOnly:        true,
	}
}

// Generate runs Eller's algorithm row by row on a closed grid.
func (EllerGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height * 2)

	rowSets := make([]int, width)
	nextRowSets := make([]int, width)
	nextID := 1

	// mergeSets replaces all occurrences of oldID in rowSets with newID.
	// Using a direct slice scan is simple, allocation-free, and O(W) on narrow rows.
	mergeSets := func(a, b int) {
		if a == b {
			return
		}
		for x := range rowSets {
			if rowSets[x] == b {
				rowSets[x] = a
			}
		}
	}

	for y := 0; y < height; y++ {
		// Step 1: Give every unassigned cell in the current row a fresh singleton set ID.
		rowMarks := make([]CellMark, 0, width)
		for x := 0; x < width; x++ {
			if rowSets[x] == 0 {
				rowSets[x] = nextID
				nextID++
			}
			rowMarks = append(rowMarks, Mark(Coord{X: x, Y: y}, StateActiveSet))
		}
		rec.Record(Step{
			Kind:    StepVisit,
			Message: fmt.Sprintf("Row %d: initialize active set memberships (O(W) state).", y),
			Marks:   rowMarks,
		})

		isLastRow := y == height-1

		// Step 2: Randomly merge adjacent cells of different sets (always merge on last row).
		for x := 0; x < width-1; x++ {
			if rowSets[x] == rowSets[x+1] {
				continue // Already connected in this row; carving would create a loop.
			}
			shouldMerge := isLastRow || rng.IntN(2) == 0
			if shouldMerge {
				a := Coord{X: x, Y: y}
				b, _ := grid.Carve(a, East)
				mergeSets(rowSets[x], rowSets[x+1])

				msg := fmt.Sprintf("Row %d: merge sets across (%d, %d) —east→ (%d, %d).", y, a.X, a.Y, b.X, b.Y)
				if isLastRow {
					msg = fmt.Sprintf("Final row %d: mandatorily merge distinct sets (%d, %d) —east→ (%d, %d).", y, a.X, a.Y, b.X, b.Y)
				}
				rec.Record(Step{
					Kind:    StepCarve,
					Message: msg,
					Active:  Ptr(b),
					WallOp:  CarveOp(a, b, East),
					Marks:   []CellMark{Mark(a, StateVisited), Mark(b, StateVisited)},
				})
			}
		}

		// Finalize row cell visual state if on the last row.
		if isLastRow {
			doneMarks := make([]CellMark, 0, width)
			for x := 0; x < width; x++ {
				doneMarks = append(doneMarks, Mark(Coord{X: x, Y: y}, StateVisited))
			}
			rec.Record(Step{
				Kind:    StepVisit,
				Message: fmt.Sprintf("Final row %d merged into one spanning tree.", y),
				Marks:   doneMarks,
			})
			break
		}

		// Step 3: Group columns by set ID and carve at least one South exit per set.
		clear(nextRowSets)
		setCols := make(map[int][]int, width)
		setOrder := make([]int, 0, width)
		for x := 0; x < width; x++ {
			sid := rowSets[x]
			if _, exists := setCols[sid]; !exists {
				setOrder = append(setOrder, sid)
			}
			setCols[sid] = append(setCols[sid], x)
		}

		for _, sid := range setOrder {
			cols := setCols[sid]
			rng.Shuffle(len(cols), func(i, j int) {
				cols[i], cols[j] = cols[j], cols[i]
			})

			// Always carve at least the first shuffled column (index 0);
			// carve additional columns with 40% probability for richer branching.
			for i, col := range cols {
				if i > 0 && rng.IntN(10) >= 4 {
					continue
				}
				a := Coord{X: col, Y: y}
				b, _ := grid.Carve(a, South)
				nextRowSets[col] = sid

				rec.Record(Step{
					Kind:    StepCarve,
					Message: fmt.Sprintf("Row %d: drop set #%d south from (%d, %d) to (%d, %d).", y, sid, a.X, a.Y, b.X, b.Y),
					Active:  Ptr(b),
					WallOp:  CarveOp(a, b, South),
					Marks:   []CellMark{Mark(a, StateVisited), Mark(b, StateActiveSet)},
				})
			}
		}

		// Mark the completed row as visited before shifting nextRowSets into rowSets.
		visitedMarks := make([]CellMark, 0, width)
		for x := 0; x < width; x++ {
			visitedMarks = append(visitedMarks, Mark(Coord{X: x, Y: y}, StateVisited))
		}
		rec.Record(Step{
			Kind:    StepVisit,
			Message: fmt.Sprintf("Advance from row %d to row %d.", y, y+1),
			Marks:   visitedMarks,
		})

		copy(rowSets, nextRowSets)
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Eller's complete: row-by-row streaming produced a connected perfect maze.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
