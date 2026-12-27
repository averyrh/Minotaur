package maze

import (
	"fmt"
	"math/bits"
	"math/rand/v2"
)

// WFCGenerator implements a Wave Function Collapse (WFC) maze generator using
// weighted architectural tile motifs and AC-3 constraint propagation.
//
// # Intuition
//
// Each cell starts in a "superposition" of all valid 4-bit open-passage shapes
// (straights, elbows, T-junctions, dead ends, crossroads). At every step we:
//  1. Observe the uncollapsed cell with the LOWEST entropy (fewest remaining tiles).
//  2. Collapse it by weighted random draw (favoring sleek straights & elbows).
//  3. Propagate socket compatibility constraints to neighboring cells so every
//     shared wall agrees.
//
// Because local motifs can form occasional loops or isolated islands, a final
// Kruskal stitch pass connects any disconnected components so 100% of the maze
// is reachable from (0, 0).
type WFCGenerator struct{}

// Info returns educational metadata for Wave Function Collapse.
func (WFCGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "wfc",
		Name:            "Wave Function Collapse (WFC)",
		Category:        "Constraint Propagation",
		Summary:         "Collapses lowest-entropy cells over weighted tile motifs with socket propagation.",
		HowItWorks:      "Every cell begins in a superposition of tile passage masks (straights, elbows, T-junctions, dead ends, crossroads). It repeatedly collapses the minimum-entropy cell, propagates neighbor socket rules, and stitches any isolated islands via Kruskal's.",
		BiasAndTexture:  "Imperfect braided maze with sleek architectural avenues, elbows, and multiple loops.",
		TimeComplexity:  "O(W · H)",
		SpaceComplexity: "O(W · H)",
		GridOnly:        true,
		Imperfect:       true,
	}
}

func wfcTileWeight(mask int) int {
	switch bits.OnesCount(uint(mask)) {
	case 2:
		// Straight corridors (NS or EW) get highest weight; elbows slightly less.
		if mask == int(North|South) || mask == int(East|West) {
			return 6
		}
		return 4
	case 3:
		return 3
	case 1:
		return 2
	case 4:
		return 1
	default:
		return 0
	}
}

// Generate runs entropy-based Wave Function Collapse on a closed grid.
func (WFCGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	n := width * height
	rec := NewStepRecorder(n * 2)

	// Bit m in domain[idx] is set iff passage bitmask m (1..15) is still allowed.
	domain := make([]uint16, n)
	collapsed := make([]bool, n)
	chosenMask := make([]uint8, n)

	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			var dom uint16
			for m := 1; m <= 15; m++ {
				if y == 0 && (m&int(North)) != 0 {
					continue
				}
				if y == height-1 && (m&int(South)) != 0 {
					continue
				}
				if x == 0 && (m&int(West)) != 0 {
					continue
				}
				if x == width-1 && (m&int(East)) != 0 {
					continue
				}
				dom |= 1 << uint(m)
			}
			domain[y*width+x] = dom
		}
	}

	// Reusable scratch buffers to avoid O(N^2) allocations inside propagate & collapse.
	queue := make([]int, 0, n)
	inQueue := make([]int, n)
	stamp := 0

	propagate := func(startIdx int) {
		stamp++
		queue = queue[:0]
		queue = append(queue, startIdx)
		inQueue[startIdx] = stamp

		for head := 0; head < len(queue); head++ {
			idx := queue[head]
			inQueue[idx] = 0
			c := grid.CoordAt(idx)

			for _, d := range AllDirections {
				nb, ok := grid.Neighbor(c, d)
				if !ok {
					continue
				}
				nIdx := grid.Index(nb)
				if collapsed[nIdx] {
					continue
				}
				opp := d.Opposite()

				var canOpen, canClose bool
				for m := 1; m <= 15; m++ {
					if domain[idx]&(1<<uint(m)) == 0 {
						continue
					}
					if m&int(d) != 0 {
						canOpen = true
					} else {
						canClose = true
					}
					if canOpen && canClose {
						break
					}
				}

				oldDom := domain[nIdx]
				var newDom uint16
				for m := 1; m <= 15; m++ {
					if oldDom&(1<<uint(m)) == 0 {
						continue
					}
					nbOpen := m&int(opp) != 0
					if (nbOpen && canOpen) || (!nbOpen && canClose) {
						newDom |= 1 << uint(m)
					}
				}

				if newDom != 0 && newDom != oldDom {
					domain[nIdx] = newDom
					if inQueue[nIdx] != stamp {
						inQueue[nIdx] = stamp
						queue = append(queue, nIdx)
					}
				}
			}
		}
	}

	type wfcCand struct {
		mask   uint8
		weight int
	}
	ties := make([]int, 0, n)
	cands := make([]wfcCand, 0, 15)

	for done := 0; done < n; done++ {
		// Pick uncollapsed cell with minimum entropy (fewest remaining tile masks).
		bestEntropy := 100
		ties = ties[:0]
		for i := 0; i < n; i++ {
			if collapsed[i] {
				continue
			}
			ent := bits.OnesCount16(domain[i])
			if ent == 0 {
				ent = 1
			}
			if ent < bestEntropy {
				bestEntropy = ent
				ties = ties[:0]
				ties = append(ties, i)
			} else if ent == bestEntropy {
				ties = append(ties, i)
			}
		}

		idx := ties[rng.IntN(len(ties))]
		c := grid.CoordAt(idx)

		// Build compatible mask consistent with already-collapsed neighbors.
		var requiredOpen, requiredClosed uint8
		for _, d := range AllDirections {
			nb, ok := grid.Neighbor(c, d)
			if !ok {
				requiredClosed |= uint8(d)
				continue
			}
			nIdx := grid.Index(nb)
			if !collapsed[nIdx] {
				continue
			}
			if chosenMask[nIdx]&uint8(d.Opposite()) != 0 {
				requiredOpen |= uint8(d)
			} else {
				requiredClosed |= uint8(d)
			}
		}

		cands = cands[:0]
		totalW := 0
		for m := 1; m <= 15; m++ {
			if domain[idx]&(1<<uint(m)) == 0 {
				continue
			}
			if uint8(m)&requiredOpen != requiredOpen || uint8(m)&requiredClosed != 0 {
				continue
			}
			w := wfcTileWeight(m)
			cands = append(cands, wfcCand{mask: uint8(m), weight: w})
			totalW += w
		}

		var picked uint8
		if len(cands) > 0 {
			roll := rng.IntN(totalW)
			acc := 0
			for _, cd := range cands {
				acc += cd.weight
				if roll < acc {
					picked = cd.mask
					break
				}
			}
		} else {
			// Contradiction fallback: honor already-collapsed neighbors directly.
			picked = requiredOpen
			if picked == 0 {
				for _, d := range AllDirections {
					if _, ok := grid.Neighbor(c, d); ok && requiredClosed&uint8(d) == 0 {
						picked |= uint8(d)
						break
					}
				}
			}
		}

		collapsed[idx] = true
		chosenMask[idx] = picked
		domain[idx] = 1 << uint(picked)

		var ops []WallOp
		for _, d := range AllDirections {
			if picked&uint8(d) == 0 {
				continue
			}
			nb, ok := grid.Neighbor(c, d)
			if !ok {
				continue
			}
			if collapsed[grid.Index(nb)] && grid.HasWall(c, d) {
				grid.Carve(c, d)
				ops = append(ops, *CarveOp(c, nb, d))
			}
		}

		propagate(idx)

		rec.Record(Step{
			Kind:    StepCarve,
			Message: fmt.Sprintf("Collapse (%d, %d) to tile mask %04b (entropy %d, %d/%d).", c.X, c.Y, picked, bestEntropy, done+1, n),
			Active:  Ptr(c),
			WallOps: ops,
			Marks:   []CellMark{Mark(c, StateVisited)},
		})
	}

	// Final connectivity stitch pass using Kruskal's Union-Find so 100% of cells connect.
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
				Kind:    StepHunt,
				Message: fmt.Sprintf("Stitch island bridge (%d, %d) —%s→ (%d, %d).", e.a.X, e.a.Y, e.dir, e.b.X, e.b.Y),
				Active:  Ptr(e.a),
				WallOp:  CarveOp(e.a, e.b, e.dir),
				Marks:   []CellMark{Mark(e.a, StateFrontier), Mark(e.b, StateFrontier)},
			})
		}
	}

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("WFC complete: all cells collapsed (%d island bridges stitched).", stitched),
	})

	return grid, initialWalls, initialStates, rec.Steps()
}
