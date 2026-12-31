package maze

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
)

// HopfFibrationGenerator carves 3D and 4D mazes whose corridors follow the
// linked circular fibers of the Hopf fibration π : S³ → S².
//
// In 4D, each cell center is projected onto the unit 3-sphere S³ and guided by
// the exact Hopf tangent field (-qy, qx, -qt, qz). In 3D, each cell center is
// mapped through inverse stereographic projection onto S³ and guided by the
// pushforward Hopf vector field W = (2(xz-y), 2(yz+x), 1-x²-y²+z²). Cells are
// stratified into four nested Clifford torus shells by the Hopf base latitude
// sz ∈ [-1, 1].
type HopfFibrationGenerator struct{}

// Info returns educational metadata for the Hopf Fibration generator.
func (HopfFibrationGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "hopf_fibration",
		Name:            "Hopf Fibration (S³ → S²)",
		Category:        "Topological Fiber",
		Summary:         "Carves linked circular corridors along the exact Hopf fibers of S³ → S² inside nested Clifford torus shells.",
		HowItWorks:      "Maps every 3D cell (via inverse stereographic projection) or 4D cell (by normalization) onto the unit 3-sphere S³ with a seeded orientation. Computes the exact Hopf base point π(q) ∈ S², latitude sz, and fiber tangent vector V(q). Weighted Kruskal MST prefers short base-sphere jumps, same-shell moves, and edges aligned with V(q).",
		BiasAndTexture:  "Produces swirling, mutually linked Villarceau-like corridor rings arranged in four concentric Clifford torus shells joined by sparse inter-shell bridges.",
		TimeComplexity:  "O(E log E)",
		SpaceComplexity: "O(N + E)",
		MinDimension:    3,
		Imperfect:       false,
	}
}

// Generate returns nil because Hopf Fibration requires at least a 3D topology.
func (HopfFibrationGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	return nil, nil, nil, nil
}

// hopfTangentAt returns the unit Hopf fiber tangent vector at normalized
// coordinates (nx, ny, nz, nt) in 3D or 4D.
//
//   - For dim == 4: projects (nx, ny, nz, nt) onto unit S³ (guarding the zero
//     vector with (1, 0, 0, 0)) and returns the normalized exact Hopf tangent
//     (-qy, qx, -qt, qz).
//   - For dim == 3: scales (nx, ny, nz) by 1.25 and returns the normalized exact
//     stereographic pushforward vector field
//     W = (2(xz - y), 2(yz + x), 1 - x² - y² + z², 0).
func hopfTangentAt(dim int, nx, ny, nz, nt float64) [4]float64 {
	if dim == 4 {
		qx, qy, qz, qt := normalize4(nx, ny, nz, nt)
		vx, vy, vz, vt := normalize4(-qy, qx, -qt, qz)
		return [4]float64{vx, vy, vz, vt}
	}

	x := nx * 1.25
	y := ny * 1.25
	z := nz * 1.25
	wx := 2.0 * (x*z - y)
	wy := 2.0 * (y*z + x)
	wz := 1.0 - x*x - y*y + z*z
	n := math.Sqrt(wx*wx + wy*wy + wz*wz)
	if n < 1e-12 {
		return [4]float64{0, 0, 1, 0}
	}
	inv := 1.0 / n
	return [4]float64{wx * inv, wy * inv, wz * inv, 0}
}

func normalize4(x, y, z, t float64) (float64, float64, float64, float64) {
	n := math.Sqrt(x*x + y*y + z*z + t*t)
	if n < 1e-12 {
		return 1, 0, 0, 0
	}
	inv := 1.0 / n
	return x * inv, y * inv, z * inv, t * inv
}

func hopfMapS3ToS2(qx, qy, qz, qt float64) [3]float64 {
	sx := 2.0 * (qx*qz + qy*qt)
	sy := 2.0 * (qy*qz - qx*qt)
	sz := qx*qx + qy*qy - qz*qz - qt*qt
	return [3]float64{sx, sy, sz}
}

type hopfOrient struct {
	sx, sy, sz, st float64
	cosA, sinA     float64
	cosB, sinB     float64
	dim            int
}

func newHopfOrient(dim int, rng *rand.Rand) hopfOrient {
	sign := func() float64 {
		if rng.IntN(2) == 0 {
			return -1
		}
		return 1
	}
	a := rng.Float64() * 2.0 * math.Pi
	b := rng.Float64() * 2.0 * math.Pi
	return hopfOrient{
		sx:   sign(),
		sy:   sign(),
		sz:   sign(),
		st:   sign(),
		cosA: math.Cos(a),
		sinA: math.Sin(a),
		cosB: math.Cos(b),
		sinB: math.Sin(b),
		dim:  dim,
	}
}

func (o hopfOrient) apply(x, y, z, t float64) (float64, float64, float64, float64) {
	x *= o.sx
	y *= o.sy
	z *= o.sz
	t *= o.st

	rx := o.cosA*x - o.sinA*y
	ry := o.sinA*x + o.cosA*y
	if o.dim == 4 {
		rz := o.cosB*z - o.sinB*t
		rt := o.sinB*z + o.cosB*t
		return rx, ry, rz, rt
	}
	return rx, ry, z, 0
}

func generateSpatialHopfFibration(g *PolyGraph, ctx SpatialContext, rng *rand.Rand) (SpatialAlgorithmResult, error) {
	n := len(g.Cells)
	dim := ctx.Dimension
	if dim != 4 {
		dim = 3
	}

	specs := []spatialZoneSpec{
		{ID: "hopf_polar", Name: "Polar Axis Fiber"},
		{ID: "hopf_inner", Name: "Inner Clifford Torus"},
		{ID: "hopf_equator", Name: "Equatorial Villarceau"},
		{ID: "hopf_outer", Name: "Outer Hopf Torus"},
	}

	if n == 0 {
		return SpatialAlgorithmResult{
			InitialOpen: g.SnapshotOpen(),
			ZoneLabel:   "Hopf Fibers",
		}, nil
	}

	orient := newHopfOrient(dim, rng)

	coords := make([][4]float64, n)
	basePt := make([][3]float64, n)
	tangent := make([][4]float64, n)
	shell := make([]int, n)
	szVals := make([]float64, n)
	var shellPop [4]bool

	for cid := 0; cid < n; cid++ {
		nx, ny, nz, nt := spatialCellCenterNormalized(g, cid)
		if dim == 3 {
			nt = 0
		}
		ox, oy, oz, ot := orient.apply(nx, ny, nz, nt)
		coords[cid] = [4]float64{ox, oy, oz, ot}

		var qx, qy, qz, qt float64
		if dim == 4 {
			qx, qy, qz, qt = normalize4(ox, oy, oz, ot)
		} else {
			x := ox * 1.25
			y := oy * 1.25
			z := oz * 1.25
			r2 := x*x + y*y + z*z
			inv := 1.0 / (1.0 + r2)
			qx = 2.0 * x * inv
			qy = 2.0 * y * inv
			qz = 2.0 * z * inv
			qt = (r2 - 1.0) * inv
		}

		bp := hopfMapS3ToS2(qx, qy, qz, qt)
		basePt[cid] = bp
		tangent[cid] = hopfTangentAt(dim, ox, oy, oz, ot)

		sz := bp[2]
		szVals[cid] = sz
		var s int
		switch {
		case sz <= -0.45:
			s = 0
		case sz <= 0.0:
			s = 1
		case sz <= 0.45:
			s = 2
		default:
			s = 3
		}
		shell[cid] = s
		shellPop[s] = true
	}

	populated := 0
	for _, ok := range shellPop {
		if ok {
			populated++
		}
	}
	if populated < 2 && n >= 2 {
		// On compact topologies where all cell latitudes fall in one fixed
		// band, stratify by sorted sz rank into up to 4 Clifford torus shells
		// (breaking ties deterministically by cid).
		order := make([]int, n)
		for i := range order {
			order[i] = i
		}
		sort.Slice(order, func(i, j int) bool {
			if szVals[order[i]] != szVals[order[j]] {
				return szVals[order[i]] < szVals[order[j]]
			}
			return order[i] < order[j]
		})
		for rank, cid := range order {
			shell[cid] = (rank * 4) / n
		}
	}

	type weightedEdge struct {
		edgeID int
		a, b   int
		weight float64
		bridge bool
	}

	edges := make([]weightedEdge, 0, len(g.Edges))
	for edgeID, e := range g.Edges {
		if e.B < 0 {
			continue
		}
		a, b := e.A, e.B

		pa, pb := basePt[a], basePt[b]
		dxS := pa[0] - pb[0]
		dyS := pa[1] - pb[1]
		dzS := pa[2] - pb[2]
		dS2 := math.Sqrt(dxS*dxS + dyS*dyS + dzS*dzS)
		dSz := math.Abs(pa[2] - pb[2])

		ca, cb := coords[a], coords[b]
		ex := cb[0] - ca[0]
		ey := cb[1] - ca[1]
		ez := cb[2] - ca[2]
		et := cb[3] - ca[3]
		elen := math.Sqrt(ex*ex + ey*ey + ez*ez + et*et)

		var align float64
		if elen > 1e-12 {
			inv := 1.0 / elen
			ux, uy, uz, ut := ex*inv, ey*inv, ez*inv, et*inv
			va, vb := tangent[a], tangent[b]
			vx, vy, vz, vt := normalize4(va[0]+vb[0], va[1]+vb[1], va[2]+vb[2], va[3]+vb[3])
			align = math.Abs(ux*vx + uy*vy + uz*vz + ut*vt)
		}

		bridge := shell[a] != shell[b]
		shellPenalty := 0.0
		if bridge {
			shellPenalty = 0.75
		}

		w := 1.6*dS2 + 1.2*dSz - 0.85*align + shellPenalty + 0.12*rng.Float64()
		edges = append(edges, weightedEdge{
			edgeID: edgeID,
			a:      a,
			b:      b,
			weight: w,
			bridge: bridge,
		})
	}

	sort.Slice(edges, func(i, j int) bool {
		if edges[i].weight != edges[j].weight {
			return edges[i].weight < edges[j].weight
		}
		return edges[i].edgeID < edges[j].edgeID
	})

	initialOpen := g.SnapshotOpen()
	ds := NewDisjointSet(n)
	rec := NewStepRecorder(n + 1)

	carved := 0
	for _, we := range edges {
		if !ds.Union(we.a, we.b) {
			continue
		}
		g.CarveEdge(we.edgeID)
		carved++
		state := StateVisited
		msg := fmt.Sprintf("Hopf fiber swirl #%d ↔ #%d (%s).", we.a, we.b, specs[shell[we.a]].Name)
		if we.bridge {
			state = StateFrontier
			msg = fmt.Sprintf("Clifford torus bridge #%d ↔ #%d (%s → %s).", we.a, we.b, specs[shell[we.a]].Name, specs[shell[we.b]].Name)
		}
		rec.Record(Step{
			Kind:       StepCarve,
			Message:    msg,
			ActiveCell: IntPtr(we.b),
			EdgeOp:     &EdgeOp{EdgeID: we.edgeID, Open: true},
			CellMarks: []PolyCellMark{
				{Cell: we.a, State: state},
				{Cell: we.b, State: state},
			},
		})
		if carved == n-1 {
			break
		}
	}

	ensureSpatialConnectivity(g, rec, rng, "Hopf connectivity bridge")

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Hopf fibration complete across %d cells in %dD (%d passages carved).", n, dim, g.OpenEdgeCount()),
	})

	zones, cellZones := buildSpatialZones(shell, specs)
	return SpatialAlgorithmResult{
		InitialOpen: initialOpen,
		Steps:       rec.Steps(),
		Zones:       zones,
		CellZones:   cellZones,
		ZoneLabel:   "Hopf Fibers",
	}, nil
}
