package maze

import (
	"fmt"
	"math/rand/v2"
)

// SidewinderGenerator implements the Sidewinder maze generation algorithm.
//
// # Intuition
//
// Sidewinder sweeps across the maze row by row, left to right, accumulating a
// horizontal "run" of cells. At each cell you flip a coin: either keep carving
// East to extend the run, or "close" the run by picking one random cell from it
// and carving North to link the whole horizontal group to the row above.
//
// # Step-by-Step Mechanics
//
// For each row y from 0 to Height-1:
//  1. Start with an empty horizontal `run`.
//  2. For each column x from 0 to Width-1:
//     - Append (x, y) to `run`.
//     - Decide whether to close out the run:
//     * On the top row (y == 0): you CANNOT carve North, so always carve East
//     (except at the rightmost column x == Width-1).
//     * At the rightmost column (x == Width-1): you CANNOT carve East, so close the run.
//     * Otherwise: flip a fair coin (50% close, 50% carve East).
//     - If closing the run: pick a uniformly random cell in `run`, carve North
//     from it, and clear `run`.
//     - Otherwise: carve East to (x+1, y).
//
// # Complexity
//
//   - Time:  O(W × H)
//   - Space: O(W) — only the current horizontal run is stored.
//
// # Visual Texture & Bias
//
// The entire top row is always one unbroken horizontal corridor, and every maze
// has an unmistakable vertical flow upward with horizontal shelves. Less extreme
// than Binary Tree because vertical connections aren't pinned to the corners.
type SidewinderGenerator struct{}

// Info returns educational metadata for the Sidewinder algorithm.
func (SidewinderGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "sidewinder",
		Name:            "Sidewinder",
		Category:        "Row-by-Row Biased",
		Summary:         "Groups cells into horizontal runs and links one random cell per run upward.",
		HowItWorks:      "Scans left to right across each row maintaining a horizontal run. On the top row it always carves East. On lower rows, each cell flips a coin to either extend the run East or close the run by carving North from a random cell inside it.",
		BiasAndTexture:  "The top row is always a single open corridor; lower rows show noticeable horizontal runs linked northward.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(W)",
		GridOnly:        true,
	}
}

// Generate runs Sidewinder on a closed grid and highlights each horizontal run.
func (SidewinderGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height * 2)

	run := make([]Coord, 0, width)

	for y := 0; y < height; y++ {
		run = run[:0]

		for x := 0; x < width; x++ {
			cur := Coord{X: x, Y: y}
			run = append(run, cur)

			atEasternBoundary := x == width-1
			atNorthernBoundary := y == 0

			// Close the run if we're at the eastern edge, or (when allowed to go North)
			// a random coin flip decides to finish this horizontal segment.
			shouldCloseOut := atEasternBoundary || (!atNorthernBoundary && rng.IntN(2) == 0)

			if shouldCloseOut {
				if !atNorthernBoundary {
					// Choose one random cell in the accumulated run to carve North.
					member := run[rng.IntN(len(run))]
					north, _ := grid.Carve(member, North)

					marks := make([]CellMark, len(run))
					for i, c := range run {
						marks[i] = Mark(c, StateVisited)
					}
					rec.Record(Step{
						Kind:    StepCarve,
						Message: fmt.Sprintf("Close run of %d cell(s) on row %d: carve north from (%d, %d) to (%d, %d).", len(run), y, member.X, member.Y, north.X, north.Y),
						Active:  Ptr(member),
						WallOp:  CarveOp(member, north, North),
						Marks:   marks,
					})
				} else {
					// Top-right corner: no wall to carve North or East.
					rec.Record(Step{
						Kind:    StepVisit,
						Message: fmt.Sprintf("Finish unbroken top corridor at (%d, %d).", cur.X, cur.Y),
						Active:  Ptr(cur),
						Marks:   []CellMark{Mark(cur, StateVisited)},
					})
				}
				run = run[:0]
			} else {
				// Extend the current horizontal run eastward.
				east, _ := grid.Carve(cur, East)
				rec.Record(Step{
					Kind:    StepCarve,
					Message: fmt.Sprintf("Extend run on row %d: carve east from (%d, %d) to (%d, %d) (run size %d).", y, cur.X, cur.Y, east.X, east.Y, len(run)),
					Active:  Ptr(east),
					WallOp:  CarveOp(cur, east, East),
					Marks:   []CellMark{Mark(cur, StateActiveSet), Mark(east, StateActiveSet)},
				})
			}
		}
	}

	// Ensure the top row cells are visually finalized as visited.
	topMarks := make([]CellMark, width)
	for x := 0; x < width; x++ {
		topMarks[x] = Mark(Coord{X: x, Y: 0}, StateVisited)
	}
	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Sidewinder complete: top row forms one unbroken corridor.",
		Marks:   topMarks,
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
