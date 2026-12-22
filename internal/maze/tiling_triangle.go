package maze

import "math"

// NewTriangleGraph builds an alternating equilateral triangle ("Delta") tiling
// of cols × rows triangles.
//
// Each triangle has side length 1.0 and height h = sqrt(3) / 2.
// Triangles alternate orientation by checkerboard parity (col + row) % 2:
//   - Even: up-pointing   (flat base on bottom, apex on top)
//   - Odd:  down-pointing (flat base on top, apex on bottom)
//
// Every interior cell has exactly 3 neighbors, creating tight, dramatic
// zig-zagging corridors with fewer choices per intersection than square grids.
func NewTriangleGraph(cols, rows int) *PolyGraph {
	h := math.Sqrt(3) / 2.0
	polygons := make([][]Point, 0, cols*rows)

	for row := 0; row < rows; row++ {
		y0 := float64(row) * h
		y1 := y0 + h
		for col := 0; col < cols; col++ {
			x0 := float64(col) * 0.5
			var verts []Point
			if (col+row)%2 == 0 {
				// Up-pointing triangle.
				verts = []Point{
					{X: x0, Y: y1},
					{X: x0 + 1.0, Y: y1},
					{X: x0 + 0.5, Y: y0},
				}
			} else {
				// Down-pointing triangle.
				verts = []Point{
					{X: x0, Y: y0},
					{X: x0 + 1.0, Y: y0},
					{X: x0 + 0.5, Y: y1},
				}
			}
			polygons = append(polygons, verts)
		}
	}

	return BuildPolyGraph(polygons)
}
