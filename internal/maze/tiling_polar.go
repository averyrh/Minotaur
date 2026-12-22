package maze

import "math"

// NewPolarGraph builds a concentric circular ring tessellation ("Theta" maze)
// around a central octagon hub.
//
// # Adaptive Subdivision
//
// As ring radius r increases, sector arcs grow wider. Whenever the arc width
// 2πr / count reaches or exceeds 1.75 units, the next ring doubles its sector
// count so cells stay roughly square-proportioned from center to rim.
//
// # Exact Shared Vertices
//
// All vertex angles are computed from integer slot indices over maxSlots (the
// sector count of the outermost ring). When ring r+1 subdivides ring r in half,
// the parent cell emits its outer edge as two consecutive segments sharing the
// exact midpoint slot vertex—guaranteeing bitwise-identical edge matching inside
// BuildPolyGraph with zero gaps or duplicate walls.
func NewPolarGraph(rings int) *PolyGraph {
	if rings < 3 {
		rings = 3
	}

	// Determine sector count per ring (ring 0 is the single center hub).
	counts := make([]int, rings)
	counts[0] = 1
	counts[1] = 8
	for r := 2; r < rings; r++ {
		prev := counts[r-1]
		circumference := 2.0 * math.Pi * float64(r)
		if circumference/float64(prev) >= 1.75 {
			counts[r] = prev * 2
		} else {
			counts[r] = prev
		}
	}

	maxSlots := counts[rings-1]
	slotPt := func(radius float64, slot int) Point {
		angle := 2.0 * math.Pi * float64(slot) / float64(maxSlots)
		return Point{
			X: radius * math.Cos(angle),
			Y: radius * math.Sin(angle),
		}
	}

	polygons := make([][]Point, 0, maxSlots*rings)

	// Ring 0: single central hub polygon matching all ring-1 inner vertices.
	hubVerts := make([]Point, counts[1])
	step1 := maxSlots / counts[1]
	for k := 0; k < counts[1]; k++ {
		hubVerts[k] = slotPt(1.0, k*step1)
	}
	polygons = append(polygons, hubVerts)

	// Rings 1..rings-1: annular sector polygons.
	for r := 1; r < rings; r++ {
		rIn := float64(r)
		rOut := float64(r + 1)
		n := counts[r]
		step := maxSlots / n
		subdividedOuter := r+1 < rings && counts[r+1] == 2*n

		for k := 0; k < n; k++ {
			s0 := k * step
			s1 := (k + 1) * step

			var poly []Point
			if subdividedOuter {
				sMid := s0 + step/2
				// 5 vertices: inner arc (s0→s1), radial edge out (s1),
				// split outer arc (s1→sMid→s0), radial edge back (s0).
				poly = []Point{
					slotPt(rIn, s0),
					slotPt(rIn, s1),
					slotPt(rOut, s1),
					slotPt(rOut, sMid),
					slotPt(rOut, s0),
				}
			} else {
				// 4 vertices: inner arc (s0→s1), outer arc (s1→s0).
				poly = []Point{
					slotPt(rIn, s0),
					slotPt(rIn, s1),
					slotPt(rOut, s1),
					slotPt(rOut, s0),
				}
			}
			polygons = append(polygons, poly)
		}
	}

	return BuildPolyGraph(polygons)
}
