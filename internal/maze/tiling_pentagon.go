package maze

import "math"

// NewCairoPentagonGraph builds an authentic equilateral Cairo Pentagonal tiling
// (the dual of the snub square Archimedean tiling).
//
// # Geometry
//
// No regular pentagon can tile the Euclidean plane, so the classic Cairo tiling
// uses convex equilateral pentagons with interior angles:
//
//	90°, 90°, 131.4°, 114.3°, 114.3°
//
// Setting the short half-offset h = (sqrt(7) - 1) / 6 ≈ 0.274291885 ensures all
// 5 edges of every pentagon have the exact same length (2h)!
//
// Each unit square lattice edge hosts one pentagon whose orientation alternates
// with the checkerboard parity (i + j) % 2:
//   - Interior vertical edges between (i, j) and (i+1, j)
//   - Interior horizontal edges between (i, j) and (i, j+1)
//
// Every interior cell shares edges with exactly 5 neighbors, with zero gaps
// and zero overlaps.
func NewCairoPentagonGraph(cols, rows int) *PolyGraph {
	h := (math.Sqrt(7) - 1) / 6.0
	polygons := make([][]Point, 0, 2*cols*rows)

	// Emit one pentagon across each interior vertical lattice edge.
	for j := 0; j < rows; j++ {
		for i := 0; i < cols-1; i++ {
			fi := float64(i)
			fj := float64(j)
			var poly []Point
			if (i+j)%2 == 0 {
				poly = []Point{
					{X: fi + 0.5 + h, Y: fj + 0.5},
					{X: fi + 1.0, Y: fj + 1.0},
					{X: fi + 1.5, Y: fj + 0.5 + h},
					{X: fi + 1.5, Y: fj + 0.5 - h},
					{X: fi + 1.0, Y: fj},
				}
			} else {
				poly = []Point{
					{X: fi + 0.5, Y: fj + 0.5 - h},
					{X: fi + 0.5, Y: fj + 0.5 + h},
					{X: fi + 1.0, Y: fj + 1.0},
					{X: fi + 1.5 - h, Y: fj + 0.5},
					{X: fi + 1.0, Y: fj},
				}
			}
			polygons = append(polygons, poly)
		}
	}

	// Emit one pentagon across each interior horizontal lattice edge.
	for j := 0; j < rows-1; j++ {
		for i := 0; i < cols; i++ {
			fi := float64(i)
			fj := float64(j)
			var poly []Point
			if (i+j)%2 == 0 {
				poly = []Point{
					{X: fi + 0.5 - h, Y: fj + 0.5},
					{X: fi, Y: fj + 1.0},
					{X: fi + 0.5, Y: fj + 1.5 - h},
					{X: fi + 1.0, Y: fj + 1.0},
					{X: fi + 0.5 + h, Y: fj + 0.5},
				}
			} else {
				poly = []Point{
					{X: fi + 0.5, Y: fj + 0.5 + h},
					{X: fi, Y: fj + 1.0},
					{X: fi + 0.5 - h, Y: fj + 1.5},
					{X: fi + 0.5 + h, Y: fj + 1.5},
					{X: fi + 1.0, Y: fj + 1.0},
				}
			}
			polygons = append(polygons, poly)
		}
	}

	return BuildPolyGraph(polygons)
}
