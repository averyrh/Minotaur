package maze

import "math"

// NewHexGraph builds a pointy-top regular hexagonal honeycomb tiling of cols × rows cells.
//
// Each hexagon has circumradius R = 1.0:
//   - Horizontal center spacing: dx = sqrt(3) * R
//   - Vertical center spacing:   dy = 1.5 * R
//   - Odd rows are offset right by dx / 2 ("odd-r" layout).
//
// Every interior cell has exactly 6 neighbors, giving richer diagonal branching
// and softer corridors than orthogonal 4-neighbor square grids.
func NewHexGraph(cols, rows int) *PolyGraph {
	const r = 1.0
	dx := math.Sqrt(3) * r
	dy := 1.5 * r

	polygons := make([][]Point, 0, cols*rows)
	for row := 0; row < rows; row++ {
		for col := 0; col < cols; col++ {
			cx := float64(col) * dx
			if row%2 == 1 {
				cx += dx / 2.0
			}
			cy := float64(row) * dy

			// Pointy-top vertices sit at angles -30°, +30°, +90°, +150°, +210°, +270°.
			verts := make([]Point, 6)
			for k := 0; k < 6; k++ {
				angle := float64(k)*math.Pi/3.0 - math.Pi/6.0
				verts[k] = Point{
					X: cx + r*math.Cos(angle),
					Y: cy + r*math.Sin(angle),
				}
			}
			polygons = append(polygons, verts)
		}
	}

	return BuildPolyGraph(polygons)
}
