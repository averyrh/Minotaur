package maze

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
)

const (
	kleinMajorRadius = 0.56
	kleinMinorRadius = 0.36
)

// KleinBottleGenerator carves a 4D maze anchored to a smooth,
// non-self-intersecting Klein bottle embedded in ℝ⁴.
//
// Because the Klein bottle is non-orientable, it cannot be embedded in ℝ³
// without self-intersection, but in ℝ⁴ the extra T axis lifts the neck cleanly
// past the body. Cells within the 55th percentile of exact distance dK to the
// surface form the Klein manifold shell (split into three topological phases),
// while the remaining cells form the surrounding 4D bulk linked to the surface
// by minimal portal bridges.
type KleinBottleGenerator struct{}

// Info returns educational metadata for the Non-Intersecting Klein Bottle generator.
func (KleinBottleGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "klein_bottle",
		Name:            "Non-Intersecting Klein Bottle",
		Category:        "Topological Manifold",
		Summary:         "Carves a self-intersection-free Klein bottle shell embedded in ℝ⁴ with minimal portal bridges to the outer 4D bulk.",
		HowItWorks:      "Orients each 4D cell via a seeded hyperplane pairing and phase shift u₀, then computes its exact unsigned distance dK and local tangent basis (e_u, e_v) to the figure-free ℝ⁴ Klein bottle (R=0.56, r=0.36). Adaptively thresholds dK at the 55th percentile into the Klein shell (3 phases around u) and 4D bulk, then runs 3-tier Kruskal MST: surface first, bulk second, portals last.",
		BiasAndTexture:  "Creates a continuous, twist-seamless manifold labyrinth floating inside 4D space—corridors glide tangentially across the body, lift through the T-neck, and flip orientation across the Möbius seam.",
		TimeComplexity:  "O(E log E)",
		SpaceComplexity: "O(N + E)",
		MinDimension:    4,
		Imperfect:       false,
	}
}

// Generate returns nil because the non-intersecting Klein bottle requires 4D.
func (KleinBottleGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	return nil, nil, nil, nil
}

// kleinBottleEmbed4D returns the classic smooth non-self-intersecting Klein
// bottle embedding in ℝ⁴ for parameters (u, v) and radii R > r > 0.
func kleinBottleEmbed4D(u, v, R, r float64) [4]float64 {
	return [4]float64{
		(R + r*math.Cos(v)) * math.Cos(u),
		(R + r*math.Cos(v)) * math.Sin(u),
		r * math.Sin(v) * math.Cos(u/2.0),
		r * math.Sin(v) * math.Sin(u/2.0),
	}
}

func wrapAngle2Pi(a float64) float64 {
	const twoPi = 2.0 * math.Pi
	a = math.Mod(a, twoPi)
	if a < 0 {
		a += twoPi
	}
	return a
}

type kleinFrame struct {
	perm   [4]int
	signs  [4]float64
	cosU0  float64
	sinU0  float64
	phase0 float64
}

func newKleinFrame(rng *rand.Rand) kleinFrame {
	perm := [4]int{0, 1, 2, 3}
	rng.Shuffle(4, func(i, j int) {
		perm[i], perm[j] = perm[j], perm[i]
	})
	var signs [4]float64
	for i := 0; i < 4; i++ {
		if rng.IntN(2) == 0 {
			signs[i] = -1
		} else {
			signs[i] = 1
		}
	}
	u0 := rng.Float64() * 2.0 * math.Pi
	return kleinFrame{
		perm:   perm,
		signs:  signs,
		cosU0:  math.Cos(u0),
		sinU0:  math.Sin(u0),
		phase0: u0,
	}
}

func (f kleinFrame) apply(nx, ny, nz, nt float64) [4]float64 {
	in := [4]float64{nx, ny, nz, nt}
	rx := in[f.perm[0]] * f.signs[0]
	ry := in[f.perm[1]] * f.signs[1]
	rz := in[f.perm[2]] * f.signs[2]
	rt := in[f.perm[3]] * f.signs[3]

	// Rotate (rx, ry) by u0 so atan2 matches the phase-shifted angle u consistently.
	sx := f.cosU0*rx - f.sinU0*ry
	sy := f.sinU0*rx + f.cosU0*ry
	return [4]float64{sx, sy, rz, rt}
}

func kleinTangentBasis(u, v float64) (eu [4]float64, ev [4]float64) {
	cu, su := math.Cos(u), math.Sin(u)
	cv, sv := math.Cos(v), math.Sin(v)
	ch, sh := math.Cos(u/2.0), math.Sin(u/2.0)

	ring := kleinMajorRadius + kleinMinorRadius*cv
	dux := -ring * su
	duy := ring * cu
	duz := -0.5 * kleinMinorRadius * sv * sh
	dut := 0.5 * kleinMinorRadius * sv * ch
	e0, e1, e2, e3 := normalize4(dux, duy, duz, dut)
	eu = [4]float64{e0, e1, e2, e3}

	dvx := -kleinMinorRadius * sv * cu
	dvy := -kleinMinorRadius * sv * su
	dvz := kleinMinorRadius * cv * ch
	dvt := kleinMinorRadius * cv * sh

	// Gram-Schmidt orthogonalize e_v against e_u for a clean orthonormal 2D basis.
	proj := dvx*eu[0] + dvy*eu[1] + dvz*eu[2] + dvt*eu[3]
	dvx -= proj * eu[0]
	dvy -= proj * eu[1]
	dvz -= proj * eu[2]
	dvt -= proj * eu[3]
	f0, f1, f2, f3 := normalize4(dvx, dvy, dvz, dvt)
	ev = [4]float64{f0, f1, f2, f3}
	return eu, ev
}

func generateSpatialKleinBottle(g *PolyGraph, ctx SpatialContext, rng *rand.Rand) (SpatialAlgorithmResult, error) {
	n := len(g.Cells)
	specs := []spatialZoneSpec{
		{ID: "klein_body", Name: "Klein Body (XYZ)"},
		{ID: "klein_neck", Name: "4D Lift Neck (T-Lift)"},
		{ID: "klein_seam", Name: "Möbius Twist Seam"},
		{ID: "klein_bulk", Name: "Non-Orientable 4D Bulk"},
	}

	if n == 0 {
		return SpatialAlgorithmResult{
			InitialOpen: g.SnapshotOpen(),
			ZoneLabel:   "Klein Manifold",
		}, nil
	}

	frame := newKleinFrame(rng)

	coords := make([][4]float64, n)
	uAngle := make([]float64, n)
	sPerp := make([]float64, n)
	dK := make([]float64, n)
	basisU := make([][4]float64, n)
	basisV := make([][4]float64, n)

	for cid := 0; cid < n; cid++ {
		nx, ny, nz, nt := spatialCellCenterNormalized(g, cid)
		c := frame.apply(nx, ny, nz, nt)
		coords[cid] = c

		x, y, z, t := c[0], c[1], c[2], c[3]
		rho := math.Hypot(x, y)
		u := wrapAngle2Pi(math.Atan2(y, x))
		ch := math.Cos(u / 2.0)
		sh := math.Sin(u / 2.0)

		sPar := z*ch + t*sh
		sp := -z*sh + t*ch
		v := math.Atan2(sPar, rho-kleinMajorRadius)
		dist := math.Hypot(math.Hypot(rho-kleinMajorRadius, sPar)-kleinMinorRadius, sp)

		uAngle[cid] = u
		sPerp[cid] = sp
		dK[cid] = dist
		eu, ev := kleinTangentBasis(u, v)
		basisU[cid] = eu
		basisV[cid] = ev
	}

	sortedDK := make([]float64, n)
	copy(sortedDK, dK)
	sort.Float64s(sortedDK)
	threshIdx := int(math.Floor(0.55 * float64(n-1)))
	tau := sortedDK[threshIdx]

	rawZone := make([]int, n)
	isSurface := make([]bool, n)
	const twoThirdsPi = 2.0 * math.Pi / 3.0
	const fourThirdsPi = 4.0 * math.Pi / 3.0

	for cid := 0; cid < n; cid++ {
		if dK[cid] <= tau {
			isSurface[cid] = true
			u := uAngle[cid]
			switch {
			case u < twoThirdsPi:
				rawZone[cid] = 0
			case u < fourThirdsPi:
				rawZone[cid] = 1
			default:
				rawZone[cid] = 2
			}
		} else {
			rawZone[cid] = 3
		}
	}

	type edgeTier uint8
	const (
		tierSurface edgeTier = iota
		tierBulk
		tierPortal
	)

	type weightedEdge struct {
		edgeID int
		a, b   int
		weight float64
		tier   edgeTier
	}

	edges := make([]weightedEdge, 0, len(g.Edges))
	for edgeID, e := range g.Edges {
		if e.B < 0 {
			continue
		}
		a, b := e.A, e.B
		sa, sb := isSurface[a], isSurface[b]
		dKa, dKb := dK[a], dK[b]

		var w float64
		var tier edgeTier

		switch {
		case sa && sb:
			tier = tierSurface
			ca, cb := coords[a], coords[b]
			ex := cb[0] - ca[0]
			ey := cb[1] - ca[1]
			ez := cb[2] - ca[2]
			et := cb[3] - ca[3]
			elen := math.Sqrt(ex*ex + ey*ey + ez*ez + et*et)

			var tangency float64
			if elen > 1e-12 {
				inv := 1.0 / elen
				ux, uy, uz, ut := ex*inv, ey*inv, ez*inv, et*inv
				ua, ub := basisU[a], basisU[b]
				va, vb := basisV[a], basisV[b]
				eu0, eu1, eu2, eu3 := normalize4(ua[0]+ub[0], ua[1]+ub[1], ua[2]+ub[2], ua[3]+ub[3])
				ev0, ev1, ev2, ev3 := normalize4(va[0]+vb[0], va[1]+vb[1], va[2]+vb[2], va[3]+vb[3])
				du := ux*eu0 + uy*eu1 + uz*eu2 + ut*eu3
				dv := ux*ev0 + uy*ev1 + uz*ev2 + ut*ev3
				tangency = math.Hypot(du, dv)
			}
			w = 0.8*(dKa+dKb) + 1.4*math.Abs(sPerp[a]-sPerp[b]) - 0.9*tangency + 0.10*rng.Float64()

		case !sa && !sb:
			tier = tierBulk
			w = 10.0 + math.Abs(dKa-dKb) + 0.15*rng.Float64()

		default:
			tier = tierPortal
			w = 20.0 + 0.5*(dKa+dKb) + 0.15*rng.Float64()
		}

		edges = append(edges, weightedEdge{
			edgeID: edgeID,
			a:      a,
			b:      b,
			weight: w,
			tier:   tier,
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

		var state CellState
		var msg string
		switch we.tier {
		case tierSurface:
			state = StateVisited
			msg = fmt.Sprintf("Klein surface carve #%d ↔ #%d (%s).", we.a, we.b, specs[rawZone[we.a]].Name)
		case tierBulk:
			state = StateActiveSet
			msg = fmt.Sprintf("4D bulk corridor #%d ↔ #%d.", we.a, we.b)
		default:
			state = StateFrontier
			msg = fmt.Sprintf("Surface↔bulk portal bridge #%d ↔ #%d.", we.a, we.b)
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

	ensureSpatialConnectivity(g, rec, rng, "Klein connectivity bridge")

	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Non-intersecting Klein bottle complete across %d cells (%d passages carved).", n, g.OpenEdgeCount()),
	})

	zones, cellZones := buildSpatialZones(rawZone, specs)
	return SpatialAlgorithmResult{
		InitialOpen: initialOpen,
		Steps:       rec.Steps(),
		Zones:       zones,
		CellZones:   cellZones,
		ZoneLabel:   "Klein Manifold",
	}, nil
}
