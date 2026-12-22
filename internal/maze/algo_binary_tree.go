package maze

import (
	"fmt"
	"math/rand/v2"
)

// BinaryTreeGenerator implements the classic Binary Tree maze algorithm.
//
// # Intuition
//
// Binary Tree is the simplest possible maze generator — so simple you can do it
// with a coin and zero memory! Visit every cell independently and flip a coin:
// carve North or carve West. If only one of those directions stays inside the
// grid, carve that one. If neither does (the top-left origin corner), do nothing.
//
// # Step-by-Step Mechanics
//
// For each cell (x, y) in row-major order:
//  1. Build a list of valid directions from {North, West}:
//     - Include North if y > 0.
//     - Include West  if x > 0.
//  2. If the list is non-empty, pick one uniformly at random and carve it.
//
// Because every cell except (0, 0) chooses exactly one parent in the North/West
// quadrant, the resulting graph is automatically a rooted spanning tree with
// zero cycles and exactly W × H - 1 passages.
//
// # Complexity
//
//   - Time:  O(W × H) — single pass, constant work per cell.
//   - Space: O(1) auxiliary space beyond the grid itself!
//
// # Visual Texture & Bias
//
// Exhibits the strongest directional bias of all eleven algorithms: the entire
// top row AND the entire left column are always single unbroken straight corridors,
// and every passage trends strongly diagonally toward the top-left corner (0, 0).
type BinaryTreeGenerator struct{}

// Info returns educational metadata for the Binary Tree algorithm.
func (BinaryTreeGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "binary_tree",
		Name:            "Binary Tree (NW Bias)",
		Category:        "Baseline Biased",
		Summary:         "Visits each cell independently and randomly carves either North or West.",
		HowItWorks:      "Iterates through every cell once with zero extra memory. For each cell it flips a coin to carve either North or West whenever in bounds (forced West along the top row, forced North along the left column).",
		BiasAndTexture:  "Extreme diagonal bias: both the top row and left column are always unbroken straight corridors converging on (0, 0).",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(1)",
		GridOnly:        true,
	}
}

// Generate runs the Binary Tree (North/West bias) algorithm on a closed grid.
func (BinaryTreeGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(width * height)

	choices := make([]Direction, 0, 2)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			cur := Coord{X: x, Y: y}
			choices = choices[:0]
			if y > 0 {
				choices = append(choices, North)
			}
			if x > 0 {
				choices = append(choices, West)
			}

			if len(choices) == 0 {
				rec.Record(Step{
					Kind:    StepVisit,
					Message: "Origin cell (0, 0) has no North or West neighbor — acts as tree root.",
					Active:  Ptr(cur),
					Marks:   []CellMark{Mark(cur, StateVisited)},
				})
				continue
			}

			dir := choices[rng.IntN(len(choices))]
			next, _ := grid.Carve(cur, dir)

			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("Cell (%d, %d): choose %s and carve to (%d, %d).", cur.X, cur.Y, dir, next.X, next.Y),
				Active:  Ptr(cur),
				WallOp:  CarveOp(cur, next, dir),
				Marks:   []CellMark{Mark(cur, StateVisited)},
			})
		}
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: "Binary Tree complete: top row and left column form straight unbroken corridors.",
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
