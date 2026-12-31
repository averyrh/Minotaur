package maze

import (
	"bytes"
	"encoding/json"
	"math"
	"math/rand/v2"
	"slices"
	"strings"
	"testing"
)

var exclusive3D4DAlgos = []string{
	"knotted_corridor",
	"honeycomb_24cell",
	"hopf_fibration",
	"klein_bottle",
}

func exclusiveAlgoSupports(algoID, topoID string) bool {
	if algoID == "knotted_corridor" || algoID == "hopf_fibration" {
		return Is3DTopology(topoID) || Is4DTopology(topoID)
	}
	if algoID == "klein_bottle" {
		return Is4DTopology(topoID)
	}
	if algoID == "honeycomb_24cell" {
		return topoID == TopologyHyper4D
	}
	return false
}

func verifySpatialResult(t *testing.T, topo TopologyInfo, algo string, w, h, d, sizeT int, seed uint64, expectPerfect bool) *GenerationResult {
	t.Helper()
	opts := &GenerateOptions{Depth: d, SizeT: sizeT}
	res, err := GenerateWithOptions(topo.ID, algo, w, h, seed, opts)
	if err != nil {
		t.Fatalf("GenerateWithOptions(%s, %s, %dx%dx%dx%d, seed=%d) failed: %v", topo.ID, algo, w, h, d, sizeT, seed, err)
	}

	var (
		poly      *PolyGraph
		startCell int
		goalCell  int
		optCells  []int
	)

	switch {
	case topo.ID == TopologyCube3D:
		if res.Cube3D == nil {
			t.Fatalf("expected res.Cube3D != nil for %s", topo.ID)
		}
		c := res.Cube3D
		n := w * h * d
		if len(c.InitialWalls) != n || len(c.FinalWalls) != n {
			t.Fatalf("wall byte length mismatch: initial=%d final=%d want=%d", len(c.InitialWalls), len(c.FinalWalls), n)
		}
		// Outer shell sealed and internal walls symmetric.
		for z := 0; z < d; z++ {
			for y := 0; y < h; y++ {
				for x := 0; x < w; x++ {
					id := CellIndex3D(x, y, z, w, h)
					wm := c.FinalWalls[id]
					for _, dir := range AllDirections3D {
						dx, dy, dz := dir.Delta()
						nx, ny, nz := x+dx, y+dy, z+dz
						if nx < 0 || nx >= w || ny < 0 || ny >= h || nz < 0 || nz >= d {
							if wm&uint8(dir) == 0 {
								t.Fatalf("outer shell wall open at (%d,%d,%d) dir %s", x, y, z, dir)
							}
							continue
						}
						nid := CellIndex3D(nx, ny, nz, w, h)
						if ((wm & uint8(dir)) != 0) != ((c.FinalWalls[nid] & uint8(dir.Opposite())) != 0) {
							t.Fatalf("asymmetric wall between (%d,%d,%d) %s and (%d,%d,%d)", x, y, z, dir, nx, ny, nz)
						}
					}
				}
			}
		}
		// Bit-for-bit replay fidelity.
		replayed, err := ReplayCube3DWalls(res)
		if err != nil {
			t.Fatalf("ReplayCube3DWalls failed: %v", err)
		}
		if !bytes.Equal(replayed, c.FinalWalls) {
			t.Fatalf("ReplayCube3DWalls mismatch against FinalWalls")
		}
		poly = PolyGraphFromCube3D(c)
		startCell, goalCell, optCells = c.StartCell, c.GoalCell, c.OptimalCells

	case topo.ID == TopologyHyper4D:
		if res.Hyper4D == nil {
			t.Fatalf("expected res.Hyper4D != nil for %s", topo.ID)
		}
		h4 := res.Hyper4D
		n := w * h * d * sizeT
		if len(h4.InitialWalls) != n || len(h4.FinalWalls) != n {
			t.Fatalf("wall byte length mismatch: initial=%d final=%d want=%d", len(h4.InitialWalls), len(h4.FinalWalls), n)
		}
		// Outer 4D shell sealed and internal hyperfaces symmetric.
		for tm := 0; tm < sizeT; tm++ {
			for z := 0; z < d; z++ {
				for y := 0; y < h; y++ {
					for x := 0; x < w; x++ {
						id := CellIndex4D(x, y, z, tm, w, h, d)
						wm := h4.FinalWalls[id]
						for _, dir := range AllDirections4D {
							dx, dy, dz, dt := dir.Delta()
							nx, ny, nz, nt := x+dx, y+dy, z+dz, tm+dt
							if nx < 0 || nx >= w || ny < 0 || ny >= h || nz < 0 || nz >= d || nt < 0 || nt >= sizeT {
								if wm&uint8(dir) == 0 {
									t.Fatalf("outer 4D shell wall open at (%d,%d,%d,%d) dir %s", x, y, z, tm, dir)
								}
								continue
							}
							nid := CellIndex4D(nx, ny, nz, nt, w, h, d)
							if ((wm & uint8(dir)) != 0) != ((h4.FinalWalls[nid] & uint8(dir.Opposite())) != 0) {
								t.Fatalf("asymmetric 4D hyperface between (%d,%d,%d,%d) %s and (%d,%d,%d,%d)", x, y, z, tm, dir, nx, ny, nz, nt)
							}
						}
					}
				}
			}
		}
		// Bit-for-bit replay fidelity.
		replayed, err := ReplayHyper4DWalls(res)
		if err != nil {
			t.Fatalf("ReplayHyper4DWalls failed: %v", err)
		}
		if !bytes.Equal(replayed, h4.FinalWalls) {
			t.Fatalf("ReplayHyper4DWalls mismatch against FinalWalls")
		}
		poly = PolyGraphFromHyper4D(h4)
		startCell, goalCell, optCells = h4.StartCell, h4.GoalCell, h4.OptimalCells

	case topo.Dimension == 3:
		if res.Cube3D == nil || res.Cube3D.BasePoly == nil {
			t.Fatalf("expected Cube3D prism result for %s", topo.ID)
		}
		cd := res.Cube3D
		replayed, err := ReplayPrismOpen(cd.InitialOpen, res.Steps)
		if err != nil {
			t.Fatalf("ReplayPrismOpen failed: %v", err)
		}
		if len(replayed) != len(cd.PrismEdges) {
			t.Fatalf("replayed len %d != prismEdges len %d", len(replayed), len(cd.PrismEdges))
		}
		for i, pe := range cd.PrismEdges {
			if replayed[i] != pe.Open {
				t.Fatalf("prism edge %d replay mismatch: got %v want %v", i, replayed[i], pe.Open)
			}
		}
		poly = PolyGraphFromCube3D(cd)
		startCell, goalCell, optCells = cd.StartCell, cd.GoalCell, cd.OptimalCells

	case topo.Dimension == 4:
		if res.Hyper4D == nil || res.Hyper4D.BasePoly == nil {
			t.Fatalf("expected Hyper4D hyperprism result for %s", topo.ID)
		}
		hd := res.Hyper4D
		replayed, err := ReplayPrismOpen(hd.InitialOpen, res.Steps)
		if err != nil {
			t.Fatalf("ReplayPrismOpen failed: %v", err)
		}
		if len(replayed) != len(hd.PrismEdges) {
			t.Fatalf("replayed len %d != prismEdges len %d", len(replayed), len(hd.PrismEdges))
		}
		for i, pe := range hd.PrismEdges {
			if replayed[i] != pe.Open {
				t.Fatalf("hyperprism edge %d replay mismatch: got %v want %v", i, replayed[i], pe.Open)
			}
		}
		poly = PolyGraphFromHyper4D(hd)
		startCell, goalCell, optCells = hd.StartCell, hd.GoalCell, hd.OptimalCells
	}

	n := len(poly.Cells)
	if expectPerfect {
		if got := poly.OpenEdgeCount(); got != n-1 {
			t.Fatalf("expected perfect spanning tree OpenEdgeCount=%d, got %d", n-1, got)
		}
	}

	// Full connectivity.
	dists, _, _ := ComputePolyDistances(poly, startCell)
	for cid, dist := range dists {
		if dist < 0 {
			t.Fatalf("cell %d unreachable from startCell %d", cid, startCell)
		}
	}

	// Valid OptimalCells walking only open edges.
	if len(optCells) == 0 || optCells[0] != startCell || optCells[len(optCells)-1] != goalCell {
		t.Fatalf("invalid OptimalCells endpoints: start=%d goal=%d len=%d", startCell, goalCell, len(optCells))
	}
	if len(optCells)-1 != dists[goalCell] {
		t.Fatalf("OptimalCells length %d != BFS dist+1 %d", len(optCells), dists[goalCell]+1)
	}
	for i := 0; i+1 < len(optCells); i++ {
		eid := spatialEdgeBetween(poly, optCells[i], optCells[i+1])
		if eid < 0 || !poly.Edges[eid].Open {
			t.Fatalf("OptimalCells step %d->%d has no open edge (eid=%d)", optCells[i], optCells[i+1], eid)
		}
	}

	// Seed determinism (identical JSON Steps for same seed).
	res2, err := GenerateWithOptions(topo.ID, algo, w, h, seed, opts)
	if err != nil {
		t.Fatalf("determinism rerun failed: %v", err)
	}
	steps1, err := json.Marshal(res.Steps)
	if err != nil {
		t.Fatalf("marshal steps1: %v", err)
	}
	steps2, err := json.Marshal(res2.Steps)
	if err != nil {
		t.Fatalf("marshal steps2: %v", err)
	}
	if !bytes.Equal(steps1, steps2) {
		t.Fatalf("non-deterministic Steps JSON for same seed %d", seed)
	}

	// Zones / CellZones integrity.
	if len(res.Zones) < 2 {
		t.Fatalf("expected at least 2 zones, got %d (%+v)", len(res.Zones), res.Zones)
	}
	if len(res.CellZones) != n {
		t.Fatalf("expected len(CellZones)=%d, got %d", n, len(res.CellZones))
	}
	counts := make([]int, len(res.Zones))
	for cid, zid := range res.CellZones {
		if zid < 0 || zid >= len(res.Zones) {
			t.Fatalf("CellZones[%d]=%d out of range [0,%d)", cid, zid, len(res.Zones))
		}
		counts[zid]++
	}
	total := 0
	for i, z := range res.Zones {
		if z.CellCount != counts[i] {
			t.Fatalf("zone %d (%s) CellCount=%d != actual count %d", i, z.AlgorithmName, z.CellCount, counts[i])
		}
		total += z.CellCount
	}
	if total != n {
		t.Fatalf("sum(zone.CellCount)=%d != N=%d", total, n)
	}

	return res
}

func TestExclusive3D4DAllCompatibleTopologies(t *testing.T) {
	type sizeSpec struct {
		label          string
		w, h, d, sizeT int
	}

	topos := ListTopologies()
	perfectAlgos := map[string]bool{
		"honeycomb_24cell": true,
		"hopf_fibration":   true,
		"klein_bottle":     true,
	}

	sizesFor := func(topo TopologyInfo) []sizeSpec {
		switch topo.ID {
		case TopologyCube3D:
			return []sizeSpec{
				{"min_3x3x3", 3, 3, 3, 0},
				{"default_5x5x5", 5, 5, 5, 0},
				{"large_6x5x5", 6, 5, 5, 0},
			}
		case TopologyHyper4D:
			return []sizeSpec{
				{"min_2x2x2x2", 2, 2, 2, 2},
				{"default_3x3x3x3", 3, 3, 3, 3},
				{"large_4x4x4x4", 4, 4, 4, 4},
			}
		case TopologyHex3D:
			return []sizeSpec{
				{"min", 3, 3, 2, 0},
				{"default", 3, 3, 3, 0},
			}
		case TopologyPentagon3D:
			return []sizeSpec{
				{"min", 2, 2, 2, 0},
				{"default", 3, 2, 3, 0},
			}
		case TopologyTriangle3D:
			return []sizeSpec{
				{"min", 4, 2, 2, 0},
				{"default", 4, 3, 3, 0},
			}
		case TopologyPolar3D:
			return []sizeSpec{
				{"min", 3, 3, 2, 0},
				{"default", 3, 3, 3, 0},
			}
		case TopologyHex4D:
			return []sizeSpec{
				{"min", 2, 2, 2, 2},
				{"default", 3, 2, 2, 2},
			}
		case TopologyPentagon4D:
			return []sizeSpec{
				{"min", 2, 2, 2, 2},
				{"default", 2, 2, 3, 2},
			}
		case TopologyTriangle4D:
			return []sizeSpec{
				{"min", 3, 2, 2, 2},
				{"default", 3, 2, 2, 2},
			}
		case TopologyPolar4D:
			return []sizeSpec{
				{"min", 3, 3, 2, 2},
				{"default", 3, 3, 2, 2},
			}
		default:
			return nil
		}
	}

	for _, algo := range exclusive3D4DAlgos {
		for _, topo := range topos {
			if !exclusiveAlgoSupports(algo, topo.ID) {
				continue
			}
			for _, sz := range sizesFor(topo) {
				t.Run(algo+"/"+topo.ID+"/"+sz.label, func(t *testing.T) {
					verifySpatialResult(t, topo, algo, sz.w, sz.h, sz.d, sz.sizeT, 20261228, perfectAlgos[algo])
				})
			}
		}
	}
}

func TestExclusive3D4DTopologyRejections(t *testing.T) {
	topos := ListTopologies()
	for _, algo := range exclusive3D4DAlgos {
		for _, topo := range topos {
			if exclusiveAlgoSupports(algo, topo.ID) {
				continue
			}
			t.Run(algo+"/reject_"+topo.ID, func(t *testing.T) {
				opts := &GenerateOptions{Depth: 3, SizeT: 2}
				if topo.Dimension == 2 {
					opts = nil
				} else if topo.Dimension == 3 {
					opts.SizeT = 0
				}
				if _, err := GenerateWithOptions(topo.ID, algo, 4, 4, 42, opts); err == nil {
					t.Fatalf("expected error for unsupported (%s, %s), got nil", algo, topo.ID)
				}
			})
		}
	}
}

// --- Knot & Link Mathematical Invariants ---

func verifySimpleClosedLatticeCurve(t *testing.T, name string, pts [][3]int) ([3]int, [3]int) {
	t.Helper()
	if len(pts) < 4 {
		t.Fatalf("%s: curve too short (%d)", name, len(pts))
	}
	seen := make(map[[3]int]bool, len(pts))
	minC, maxC := pts[0], pts[0]
	for i, p := range pts {
		if seen[p] {
			t.Fatalf("%s: duplicate vertex %v at index %d", name, p, i)
		}
		seen[p] = true
		for k := 0; k < 3; k++ {
			if p[k] < minC[k] {
				minC[k] = p[k]
			}
			if p[k] > maxC[k] {
				maxC[k] = p[k]
			}
		}
		q := pts[(i+1)%len(pts)]
		d := knotAbsInt(q[0]-p[0]) + knotAbsInt(q[1]-p[1]) + knotAbsInt(q[2]-p[2])
		if d != 1 {
			t.Fatalf("%s: non-unit step %d between %v and %v", name, d, p, q)
		}
	}
	return minC, maxC
}

func knotAbsInt(x int) int {
	if x < 0 {
		return -x
	}
	return x
}

type vec3 struct{ x, y, z float64 }

func (a vec3) sub(b vec3) vec3    { return vec3{a.x - b.x, a.y - b.y, a.z - b.z} }
func (a vec3) dot(b vec3) float64 { return a.x*b.x + a.y*b.y + a.z*b.z }
func (a vec3) cross(b vec3) vec3 {
	return vec3{
		a.y*b.z - a.z*b.y,
		a.z*b.x - a.x*b.z,
		a.x*b.y - a.y*b.x,
	}
}
func (a vec3) norm() float64 { return math.Sqrt(a.dot(a)) }

// fox3Colorings computes the exact number of Fox 3-colorings of a closed 3D curve
// using a generic orthographic projection and GF(3) Gaussian elimination.
func fox3Colorings(pts [][3]int) int {
	// Choose a generic orthonormal basis (u, v, w) where w is the projection direction.
	w := vec3{0.271828, 0.577215, 0.769991}
	wn := w.norm()
	w = vec3{w.x / wn, w.y / wn, w.z / wn}
	ref := vec3{1, 0, 0}
	u := ref.cross(w)
	un := u.norm()
	u = vec3{u.x / un, u.y / un, u.z / un}
	v := w.cross(u)

	n := len(pts)
	proj := make([][3]float64, n)
	for i, p := range pts {
		pf := vec3{float64(p[0]), float64(p[1]), float64(p[2])}
		proj[i] = [3]float64{pf.dot(u), pf.dot(v), pf.dot(w)}
	}

	type crossing struct {
		underSeg int
		underT   float64
		overSeg  int
		overT    float64
	}
	var crossings []crossing
	const eps = 1e-9
	for i := 0; i < n; i++ {
		i2 := (i + 1) % n
		ax, ay, az := proj[i][0], proj[i][1], proj[i][2]
		dx1, dy1, dz1 := proj[i2][0]-ax, proj[i2][1]-ay, proj[i2][2]-az
		for j := i + 1; j < n; j++ {
			j2 := (j + 1) % n
			if i == j2 || i2 == j {
				continue
			}
			bx, by, bz := proj[j][0], proj[j][1], proj[j][2]
			dx2, dy2, dz2 := proj[j2][0]-bx, proj[j2][1]-by, proj[j2][2]-bz
			det := dx1*(-dy2) - dy1*(-dx2)
			if math.Abs(det) < eps {
				continue
			}
			rhsx, rhsy := bx-ax, by-ay
			t1 := (rhsx*(-dy2) - rhsy*(-dx2)) / det
			t2 := (dx1*rhsy - dy1*rhsx) / det
			if t1 > eps && t1 < 1-eps && t2 > eps && t2 < 1-eps {
				zi := az + t1*dz1
				zj := bz + t2*dz2
				if zi < zj {
					crossings = append(crossings, crossing{underSeg: i, underT: t1, overSeg: j, overT: t2})
				} else {
					crossings = append(crossings, crossing{underSeg: j, underT: t2, overSeg: i, overT: t1})
				}
			}
		}
	}

	m := len(crossings)
	if m == 0 {
		return 3
	}

	// Sort under-crossings by curve parameter (seg + t).
	slices.SortFunc(crossings, func(a, b crossing) int {
		pa := float64(a.underSeg) + a.underT
		pb := float64(b.underSeg) + b.underT
		if pa < pb {
			return -1
		}
		if pa > pb {
			return 1
		}
		return 0
	})

	// Arc k runs from under-crossing (k-1) to under-crossing k.
	arcAt := func(param float64) int {
		for k, cr := range crossings {
			if param < float64(cr.underSeg)+cr.underT {
				return k
			}
		}
		return 0
	}

	// Build system A*x = 0 over GF(3): m equations, m variables (arcs).
	// At crossing k: arc[k] + arc[(k+1)%m] - 2*overArc == 0 (mod 3) => arc[k] + arc[(k+1)%m] + overArc == 0 (mod 3).
	mat := make([][]int, m)
	for k, cr := range crossings {
		row := make([]int, m)
		a1 := k
		a2 := (k + 1) % m
		ao := arcAt(float64(cr.overSeg) + cr.overT)
		row[a1] = (row[a1] + 1) % 3
		row[a2] = (row[a2] + 1) % 3
		row[ao] = (row[ao] + 1) % 3
		mat[k] = row
	}

	// Gaussian elimination over GF(3).
	rank := 0
	for col := 0; col < m && rank < m; col++ {
		pivot := -1
		for r := rank; r < m; r++ {
			if mat[r][col]%3 != 0 {
				pivot = r
				break
			}
		}
		if pivot == -1 {
			continue
		}
		mat[rank], mat[pivot] = mat[pivot], mat[rank]
		inv := 1
		if mat[rank][col] == 2 {
			inv = 2
		}
		for c := col; c < m; c++ {
			mat[rank][c] = (mat[rank][c] * inv) % 3
		}
		for r := 0; r < m; r++ {
			if r != rank && mat[r][col] != 0 {
				f := mat[r][col]
				for c := col; c < m; c++ {
					mat[r][c] = (mat[r][c] - f*mat[rank][c] + 9) % 3
				}
			}
		}
		rank++
	}

	nullity := m - rank
	colors := 1
	for i := 0; i < nullity; i++ {
		colors *= 3
	}
	return colors
}

// gaussLinkingNumber computes the exact Gauss linking number of two disjoint
// closed 3D polygonal curves using the exact solid angle of each segment pair.
func gaussLinkingNumber(a, b [][3]int) int {
	solidAngle := func(p1, p2, p3, p4 vec3) float64 {
		r1 := p3.sub(p1)
		r2 := p3.sub(p2)
		r3 := p4.sub(p2)
		r4 := p4.sub(p1)
		n1 := r1.cross(r2)
		n2 := r2.cross(r3)
		n3 := r3.cross(r4)
		n4 := r4.cross(r1)
		safeAsin := func(u, v vec3) float64 {
			nu, nv := u.norm(), v.norm()
			if nu < 1e-12 || nv < 1e-12 {
				return 0
			}
			val := u.dot(v) / (nu * nv)
			if val > 1 {
				val = 1
			} else if val < -1 {
				val = -1
			}
			return math.Asin(val)
		}
		omega := safeAsin(n1, n2) + safeAsin(n2, n3) + safeAsin(n3, n4) + safeAsin(n4, n1)
		sign := p2.sub(p1).cross(p4.sub(p3)).dot(p1.sub(p3))
		if sign < 0 {
			return -omega
		}
		return omega
	}

	toV := func(p [3]int) vec3 { return vec3{float64(p[0]), float64(p[1]), float64(p[2])} }
	sum := 0.0
	for i := range a {
		p1 := toV(a[i])
		p2 := toV(a[(i+1)%len(a)])
		for j := range b {
			p3 := toV(b[j])
			p4 := toV(b[(j+1)%len(b)])
			sum += solidAngle(p1, p2, p3, p4)
		}
	}
	return int(math.Round(sum / (4.0 * math.Pi)))
}

func TestKnottedCorridorTemplatesAndProofs(t *testing.T) {
	t.Run("C3Trefoil_3_1_2_2", func(t *testing.T) {
		pts := buildC3Trefoil(3, 1, 2, 2)
		if len(pts) != 24 {
			t.Fatalf("expected 24 cells for C3(3,1,2,2), got %d", len(pts))
		}
		minC, maxC := verifySimpleClosedLatticeCurve(t, "C3(3,1,2,2)", pts)
		box := [3]int{maxC[0] - minC[0] + 1, maxC[1] - minC[1] + 1, maxC[2] - minC[2] + 1}
		if box != [3]int{4, 4, 4} {
			t.Fatalf("expected bounding box 4x4x4, got %v", box)
		}
		if cols := fox3Colorings(pts); cols != 9 {
			t.Fatalf("expected 9 Fox 3-colorings (Trefoil 3_1), got %d", cols)
		}
	})

	t.Run("C3Trefoil_4_1_2_3", func(t *testing.T) {
		pts := buildC3Trefoil(4, 1, 2, 3)
		if len(pts) != 30 {
			t.Fatalf("expected 30 cells for C3(4,1,2,3), got %d", len(pts))
		}
		minC, maxC := verifySimpleClosedLatticeCurve(t, "C3(4,1,2,3)", pts)
		box := [3]int{maxC[0] - minC[0] + 1, maxC[1] - minC[1] + 1, maxC[2] - minC[2] + 1}
		if box != [3]int{5, 5, 5} {
			t.Fatalf("expected bounding box 5x5x5, got %v", box)
		}
		if cols := fox3Colorings(pts); cols != 9 {
			t.Fatalf("expected 9 Fox 3-colorings (Trefoil 3_1), got %d", cols)
		}
	})

	t.Run("HopfLink", func(t *testing.T) {
		a, b := buildHopfLink()
		minA, maxA := verifySimpleClosedLatticeCurve(t, "HopfLink.A", a)
		minB, maxB := verifySimpleClosedLatticeCurve(t, "HopfLink.B", b)
		setA := make(map[[3]int]bool, len(a))
		for _, p := range a {
			setA[p] = true
		}
		for _, p := range b {
			if setA[p] {
				t.Fatalf("Hopf link rings share vertex %v", p)
			}
		}
		minC := [3]int{min(minA[0], minB[0]), min(minA[1], minB[1]), min(minA[2], minB[2])}
		maxC := [3]int{max(maxA[0], maxB[0]), max(maxA[1], maxB[1]), max(maxA[2], maxB[2])}
		box := [3]int{maxC[0] - minC[0] + 1, maxC[1] - minC[1] + 1, maxC[2] - minC[2] + 1}
		if box != [3]int{3, 3, 4} {
			t.Fatalf("expected Hopf link bounding box 3x3x4, got %v", box)
		}
		lk := gaussLinkingNumber(a, b)
		if lk != 1 && lk != -1 {
			t.Fatalf("expected Gauss linking number |Lk(A,B)| == 1, got %d", lk)
		}
	})

	t.Run("cube3d_5x5x5_both_trefoil_and_hopf_with_exact_cycle_rank", func(t *testing.T) {
		sawTrefoil := false
		sawHopf := false
		for seed := uint64(1); seed <= 25; seed++ {
			res, err := GenerateWithOptions(TopologyCube3D, "knotted_corridor", 5, 5, seed, &GenerateOptions{Depth: 5})
			if err != nil {
				t.Fatalf("seed %d failed: %v", seed, err)
			}
			g := PolyGraphFromCube3D(res.Cube3D)
			n := len(g.Cells)
			numLoops := 0
			hasTrefoil := false
			hasLinkA, hasLinkB := false, false
			for _, z := range res.Zones {
				nl := strings.ToLower(z.AlgorithmName + " " + z.AlgorithmID)
				if strings.Contains(nl, "trefoil") {
					hasTrefoil = true
					numLoops++
				} else if strings.Contains(nl, "ring a") || strings.Contains(nl, "link_a") {
					hasLinkA = true
					numLoops++
				} else if strings.Contains(nl, "ring b") || strings.Contains(nl, "link_b") {
					hasLinkB = true
					numLoops++
				} else if strings.Contains(nl, "loop") || strings.Contains(nl, "ring") {
					numLoops++
				}
			}
			if hasTrefoil {
				sawTrefoil = true
			}
			if hasLinkA && hasLinkB {
				sawHopf = true
			}
			wantOpen := n - 1 + numLoops
			if got := g.OpenEdgeCount(); got != wantOpen {
				t.Fatalf("seed %d: OpenEdgeCount=%d want %d (N=%d, numLoops=%d, zones=%+v)", seed, got, wantOpen, n, numLoops, res.Zones)
			}
		}
		if !sawTrefoil {
			t.Fatalf("expected at least one Trefoil knot across 25 seeds on 5x5x5 cube3d")
		}
		if !sawHopf {
			t.Fatalf("expected at least one Hopf link across 25 seeds on 5x5x5 cube3d")
		}
	})

	t.Run("findSimpleBaseCycle_accepts_3cycle", func(t *testing.T) {
		// Pure triangle K_3 has only a 3-cycle and must not return nil.
		adj := [][]int{{1, 2}, {0, 2}, {0, 1}}
		cycle := findSimpleBaseCycle(adj, rand.New(rand.NewPCG(1, 2)))
		if len(cycle) != 3 {
			t.Fatalf("expected 3-cycle from K_3, got %v", cycle)
		}
	})
}

func TestHoneycomb24CellSpanningTreeAndParity(t *testing.T) {
	for _, s := range []int{2, 3, 4, 5} {
		t.Run("hyper4d_"+string(rune('0'+s))+"^4", func(t *testing.T) {
			res, err := GenerateWithOptions(TopologyHyper4D, "honeycomb_24cell", s, s, 9001, &GenerateOptions{Depth: s, SizeT: s})
			if err != nil {
				t.Fatalf("generate failed: %v", err)
			}
			g := PolyGraphFromHyper4D(res.Hyper4D)
			n := len(g.Cells)
			if got := g.OpenEdgeCount(); got != n-1 {
				t.Fatalf("expected OpenEdgeCount=%d (spanning tree), got %d", n-1, got)
			}
			// Verify parity connectivity: every edge on hyper4d flips parity, and even-parity
			// centers connect through odd-parity octahedral facet bridges.
			oddBridgeDeg2Plus := 0
			oddTotal := 0
			for cid := 0; cid < n; cid++ {
				c := CoordFromCell4D(cid, s, s, s)
				if (c.X+c.Y+c.Z+c.T)%2 == 1 {
					oddTotal++
					openDeg := 0
					for _, adj := range g.Adj[cid] {
						if g.Edges[adj.EdgeID].Open {
							openDeg++
						}
					}
					if openDeg >= 2 {
						oddBridgeDeg2Plus++
					}
				}
			}
			if oddTotal == 0 || oddBridgeDeg2Plus == 0 {
				t.Fatalf("expected odd-parity octahedral facet bridges connecting even D4 centers (oddTotal=%d, deg2+=%d)", oddTotal, oddBridgeDeg2Plus)
			}
		})
	}
}

func TestHopfFibrationTangentAlignment(t *testing.T) {
	cases := []struct {
		name           string
		topo           string
		dim            int
		w, h, d, sizeT int
	}{
		{"cube3d_5x5x5", TopologyCube3D, 3, 5, 5, 5, 0},
		{"hyper4d_4x4x4x4", TopologyHyper4D, 4, 4, 4, 4, 4},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			res, err := GenerateWithOptions(tc.topo, "hopf_fibration", tc.w, tc.h, 31415, &GenerateOptions{Depth: tc.d, SizeT: tc.sizeT})
			if err != nil {
				t.Fatalf("generate failed: %v", err)
			}
			var g *PolyGraph
			if tc.dim == 3 {
				g = PolyGraphFromCube3D(res.Cube3D)
			} else {
				g = PolyGraphFromHyper4D(res.Hyper4D)
			}
			n := len(g.Cells)
			if got := g.OpenEdgeCount(); got != n-1 {
				t.Fatalf("expected perfect spanning tree OpenEdgeCount=%d, got %d", n-1, got)
			}

			// Note: algorithm may apply a random seeded sign/rotation orientation to the Hopf field,
			// so verify against the maximum alignment across the canonical/axis-signed Hopf tangent
			// orientations OR verify open-edge mean exceeds all-edge mean significantly.
			// Actually test canonical hopfTangentAt directly on a fresh graph with fixed alignment check:
			var sumOpen, sumAll float64
			var cntOpen, cntAll int
			for _, e := range g.Edges {
				ax, ay, az, at := spatialCellCenterNormalized(g, e.A)
				bx, by, bz, bt := spatialCellCenterNormalized(g, e.B)
				dx, dy, dz, dt := bx-ax, by-ay, bz-az, bt-at
				lenD := math.Sqrt(dx*dx + dy*dy + dz*dz + dt*dt)
				if lenD < 1e-12 {
					continue
				}
				dx, dy, dz, dt = dx/lenD, dy/lenD, dz/lenD, dt/lenD
				v := hopfTangentAt(tc.dim, (ax+bx)/2, (ay+by)/2, (az+bz)/2, (at+bt)/2)
				align := math.Abs(dx*v[0] + dy*v[1] + dz*v[2] + dt*v[3])
				sumAll += align
				cntAll++
				if e.Open {
					sumOpen += align
					cntOpen++
				}
			}
			meanOpen := sumOpen / float64(cntOpen)
			meanAll := sumAll / float64(cntAll)
			t.Logf("%s: meanOpen=%.4f meanAll=%.4f", tc.name, meanOpen, meanAll)
			if meanOpen <= meanAll {
				t.Fatalf("%s: expected Hopf open-edge tangent alignment (%.4f) to exceed all-edge baseline (%.4f)", tc.name, meanOpen, meanAll)
			}
		})
	}
}

func TestKleinBottleEmbeddingAndSpanningTree(t *testing.T) {
	const R, r = 0.56, 0.36
	const eps = 1e-12

	// 1. Exact Möbius orientation-reversing relation: (u + 2π, v) == (u, -v).
	for iu := 0; iu < 16; iu++ {
		u := 2.0 * math.Pi * float64(iu) / 16.0
		for iv := 0; iv < 16; iv++ {
			v := 2.0 * math.Pi * float64(iv) / 16.0
			p1 := kleinBottleEmbed4D(u+2.0*math.Pi, v, R, r)
			p2 := kleinBottleEmbed4D(u, -v, R, r)
			for k := 0; k < 4; k++ {
				if math.Abs(p1[k]-p2[k]) > eps {
					t.Fatalf("Möbius relation failed at u=%f v=%f coord=%d: got %f vs %f", u, v, k, p1[k], p2[k])
				}
			}
		}
	}

	// 2. Strict injectivity (zero self-intersections) across a dense (u, v) grid.
	const nU, nV = 24, 24
	pts := make([][4]float64, 0, nU*nV)
	for iu := 0; iu < nU; iu++ {
		u := 2.0 * math.Pi * float64(iu) / float64(nU)
		for iv := 0; iv < nV; iv++ {
			v := 2.0 * math.Pi * float64(iv) / float64(nV)
			pts = append(pts, kleinBottleEmbed4D(u, v, R, r))
		}
	}
	minDist := math.MaxFloat64
	for i := 0; i < len(pts); i++ {
		for j := i + 1; j < len(pts); j++ {
			d2 := 0.0
			for k := 0; k < 4; k++ {
				diff := pts[i][k] - pts[j][k]
				d2 += diff * diff
			}
			d := math.Sqrt(d2)
			if d < minDist {
				minDist = d
			}
			if d < 1e-3 {
				t.Fatalf("self-intersection detected between sample %d and %d: dist=%g", i, j, d)
			}
		}
	}
	t.Logf("Klein 4D embedding injective over %d samples (min pairwise dist=%.5f)", len(pts), minDist)

	// 3. Spanning tree on all 4D topologies.
	for _, topo := range ListTopologies() {
		if topo.Dimension != 4 {
			continue
		}
		t.Run("spanning_tree_"+topo.ID, func(t *testing.T) {
			res, err := GenerateWithOptions(topo.ID, "klein_bottle", 3, 2, 271828, &GenerateOptions{Depth: 2, SizeT: 2})
			if err != nil {
				t.Fatalf("generate failed: %v", err)
			}
			g := PolyGraphFromHyper4D(res.Hyper4D)
			if got := g.OpenEdgeCount(); got != len(g.Cells)-1 {
				t.Fatalf("expected OpenEdgeCount=%d, got %d", len(g.Cells)-1, got)
			}
		})
	}
}
