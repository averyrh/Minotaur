package maze

import (
	"fmt"
	"math/rand/v2"
)

// RecursiveDivisionGenerator implements Recursive Division — a "wall-adding"
// maze generator that works in the opposite direction of every carving algorithm.
//
// # Intuition
//
// Start with a completely wide-open rectangular room enclosed only by its four
// outer walls. Slice the room in half with a straight interior wall, then punch
// exactly one doorway through that wall so both halves remain connected. Now
// recursively slice each of the two sub-rooms until no room is wide or tall
// enough to divide again.
//
// # Why It Always Produces a Perfect Maze
//
// Every split turns one connected region into two connected regions joined by
// exactly one doorway — a mathematical bridge edge. A graph built by recursively
// adding bridges between regions can never contain a cycle and never disconnects,
// so the finished grid is guaranteed to be a spanning tree with W × H - 1 passages.
//
// # Step-by-Step Mechanics
//
//  1. Initialize with NewOpenGrid(W, H) (all interior walls absent, outer walls intact).
//  2. Given chamber [x0..x1] × [y0..y1] of width w = x1-x0+1, height h = y1-y0+1:
//     - Base case: if w <= 1 || h <= 1, stop (a 1-cell-thick corridor cannot be split).
//     - Orientation: split horizontally if h > w, vertically if w > h, or flip a coin if equal.
//     - Horizontal split: pick wall row wy in [y0, y1-1] and doorway column doorX in [x0, x1].
//     Add South walls on (x, wy) for every x in [x0, x1] except doorX.
//     Recurse on top chamber [x0..x1] × [y0..wy] and bottom chamber [x0..x1] × [wy+1..y1].
//     - Vertical split: pick wall col wx in [x0, x1-1] and doorway row doorY in [y0, y1].
//     Add East walls on (wx, y) for every y in [y0, y1] except doorY.
//     Recurse on left chamber [x0..wx] × [y0..y1] and right chamber [wx+1..x1] × [y0..y1].
//
// # Complexity
//
//   - Time:  O(W × H) — each interior wall edge is placed at most once.
//   - Space: O(log(max(W, H))) average recursion stack depth.
//
// # Visual Texture & Bias
//
// Produces unmistakable long straight walls and rectangular "rooms" with
// bottleneck doorways — very distinct from all carving algorithms!
type RecursiveDivisionGenerator struct{}

// Info returns educational metadata for Recursive Division.
func (RecursiveDivisionGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "recursive_division",
		Name:            "Recursive Division",
		Category:        "Wall Adder (Fractal)",
		Summary:         "Starts with an open room and recursively bisects it with walls and one doorway.",
		HowItWorks:      "Begins completely open inside the outer border. Recursively divides each chamber with either a horizontal or vertical wall (preferring to split the longer axis), leaving exactly one random doorway open so the maze stays a spanning tree.",
		BiasAndTexture:  "Distinctive architectural feel with long straight walls, open rooms, and single-door bottlenecks.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(log(W + H))",
		StartsOpen:      true,
		GridOnly:        true,
	}
}

// Generate runs Recursive Division on an initially open grid, recording "add" WallOps.
func (RecursiveDivisionGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewOpenGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := filledStates(width, height, StateVisited)
	rec := NewStepRecorder(width * height * 2)

	rec.Record(Step{
		Kind:    StepDivide,
		Message: fmt.Sprintf("Begin Recursive Division with an open %d×%d chamber.", width, height),
	})

	var divide func(x0, y0, x1, y1 int)
	divide = func(x0, y0, x1, y1 int) {
		w := x1 - x0 + 1
		h := y1 - y0 + 1
		if w <= 1 || h <= 1 {
			return
		}

		// Choose split orientation biased toward keeping sub-chambers roughly square.
		horizontal := h > w
		if h == w {
			horizontal = rng.IntN(2) == 0
		}

		if horizontal {
			// Place a horizontal wall between row wy and row wy+1.
			wy := y0 + rng.IntN(h-1)
			doorX := x0 + rng.IntN(w)

			chamber := make([]Coord, 0, w)
			for x := x0; x <= x1; x++ {
				chamber = append(chamber, Coord{X: x, Y: wy})
			}
			rec.Record(Step{
				Kind:      StepDivide,
				Message:   fmt.Sprintf("Divide [%d..%d]×[%d..%d] horizontally below row %d, doorway at x=%d.", x0, x1, y0, y1, wy, doorX),
				Highlight: chamber,
				Active:    Ptr(Coord{X: doorX, Y: wy}),
			})

			for x := x0; x <= x1; x++ {
				if x == doorX {
					continue
				}
				a := Coord{X: x, Y: wy}
				b, ok := grid.AddWall(a, South)
				if ok {
					rec.Record(Step{
						Kind:    StepAddWall,
						Message: fmt.Sprintf("Build wall south of (%d, %d) leaving doorway at (%d, %d).", a.X, a.Y, doorX, wy),
						Active:  Ptr(a),
						WallOp:  AddWallOp(a, b, South),
					})
				}
			}

			divide(x0, y0, x1, wy)
			divide(x0, wy+1, x1, y1)
			return
		}

		// Place a vertical wall between column wx and column wx+1.
		wx := x0 + rng.IntN(w-1)
		doorY := y0 + rng.IntN(h)

		chamber := make([]Coord, 0, h)
		for y := y0; y <= y1; y++ {
			chamber = append(chamber, Coord{X: wx, Y: y})
		}
		rec.Record(Step{
			Kind:      StepDivide,
			Message:   fmt.Sprintf("Divide [%d..%d]×[%d..%d] vertically right of col %d, doorway at y=%d.", x0, x1, y0, y1, wx, doorY),
			Highlight: chamber,
			Active:    Ptr(Coord{X: wx, Y: doorY}),
		})

		for y := y0; y <= y1; y++ {
			if y == doorY {
				continue
			}
			a := Coord{X: wx, Y: y}
			b, ok := grid.AddWall(a, East)
			if ok {
				rec.Record(Step{
					Kind:    StepAddWall,
					Message: fmt.Sprintf("Build wall east of (%d, %d) leaving doorway at (%d, %d).", a.X, a.Y, wx, doorY),
					Active:  Ptr(a),
					WallOp:  AddWallOp(a, b, East),
				})
			}
		}

		divide(x0, y0, wx, y1)
		divide(wx+1, y0, x1, y1)
	}

	divide(0, 0, width-1, height-1)

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Recursive Division complete: every chamber reduced to 1-cell corridors.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
