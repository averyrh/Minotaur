package maze

import (
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
	"strings"

	"minotaur/internal/noisefx"
)

// Supported regional partitioning layouts for Chaos multi-algorithm generation.
const (
	ChaosLayoutVoronoi   = "voronoi"
	ChaosLayoutPatchwork = "patchwork"
)

// ChaosOptions configures Chaos multi-algorithm maze generation.
// Zero values select smart deterministic defaults based on grid size and seed.
type ChaosOptions struct {
	Layout     string   `json:"layout,omitempty"`     // "voronoi" (default) or "patchwork" (square grid)
	Zones      int      `json:"zones,omitempty"`      // 0 = auto, or explicit count in [2, 12]
	Algorithms []string `json:"algorithms,omitempty"` // optional pool of algorithm IDs; empty = auto diverse mix
}

// GenerateOptions holds optional algorithm-specific configuration passed to Registry.GenerateWithOptions.
type GenerateOptions struct {
	Depth int           `json:"depth,omitempty"`
	SizeT int           `json:"sizeT,omitempty"`
	Chaos *ChaosOptions `json:"chaos,omitempty"`
}

// ZoneCapable is implemented by multi-region generators that emit per-cell zone metadata
// alongside the standard walls and step trace.
type ZoneCapable interface {
	GenerateWithZones(width, height int, rng *rand.Rand, opts *ChaosOptions) (
		grid *Grid,
		initialWalls []uint8,
		initialStates []CellState,
		steps []Step,
		zones []ZoneInfo,
		cellZones []int,
		layout string,
		err error,
	)
}

// chaosGraphAlgos run on any connected irregular territory (Square & all 4 Poly tilings).
var chaosGraphAlgos = []string{
	"dfs",
	"kruskal",
	"prim",
	"wilson",
	"aldous_broder",
	"hunt_and_kill",
	"growing_tree",
	"origin_shift",
	"noise_mst",
	"houston",
}

// chaosRectAlgos require a rectangular sub-chamber (Square Patchwork layout only).
var chaosRectAlgos = []string{
	"recursive_division",
	"eller",
	"sidewinder",
	"binary_tree",
	"backbite",
}

var chaosAlgoNames = map[string]string{
	"dfs":                "Recursive Backtracker (DFS)",
	"kruskal":            "Randomized Kruskal's",
	"prim":               "Randomized Prim's",
	"wilson":             "Wilson's (Loop-Erased)",
	"aldous_broder":      "Aldous-Broder",
	"hunt_and_kill":      "Hunt-and-Kill",
	"growing_tree":       "Growing Tree (50/50)",
	"origin_shift":       "Origin Shift",
	"noise_mst":          "Noise-Weighted MST",
	"houston":            "Houston's (AB → Wilson)",
	"recursive_division": "Recursive Division",
	"eller":              "Eller's Algorithm",
	"sidewinder":         "Sidewinder",
	"binary_tree":        "Binary Tree",
	"backbite":           "Backbite (Unicursal)",
}

func chaosScopeFor(algoID string) string {
	for _, id := range chaosGraphAlgos {
		if id == algoID {
			return "all"
		}
	}
	for _, id := range chaosRectAlgos {
		if id == algoID {
			return "patchwork"
		}
	}
	return ""
}

func chaosAlgoDisplayName(algoID string) string {
	if name, ok := chaosAlgoNames[algoID]; ok {
		return name
	}
	return algoID
}

// ChaosGenerator builds a multi-algorithm collage maze by partitioning the space
// into distinct connected regions, allowing a different perfect maze algorithm to
// carve each region independently, and stitching all regions together with
// minimal Kruskal bridges so the finished maze remains a single spanning tree.
type ChaosGenerator struct{}

// Info returns educational metadata for Chaos multi-algorithm generation.
func (ChaosGenerator) Info() AlgorithmInfo {
	return AlgorithmInfo{
		ID:              "chaos",
		Name:            "Chaos (Multi-Algorithm)",
		Category:        "Multi-Algorithm Collage",
		Summary:         "Partitions the maze into regions, lets a different algorithm carve each one, and links them into one spanning tree.",
		HowItWorks:      "Divides the grid into either Organic Voronoi territories or Rectangular BSP chambers, assigns contrasting algorithms to neighboring regions via graph coloring, lets every algorithm carve its own sub-tree, and punches K−1 Kruskal bridges across zone borders.",
		BiasAndTexture:  "Unpredictable patchwork of clashing textures—winding DFS corridors colliding with straight Recursive Division rooms, diagonal Binary Tree grain, Prim clusters, and organic terrain contours.",
		TimeComplexity:  "O(W · H log(W · H))",
		SpaceComplexity: "O(W · H)",
		Chaos:           true,
	}
}

// Generate satisfies Generator using default ChaosOptions (Organic Voronoi, auto zones & mix).
func (c ChaosGenerator) Generate(width, height int, rng *rand.Rand) (*Grid, []uint8, []CellState, []Step) {
	grid, initialWalls, initialStates, steps, _, _, _, _ := c.GenerateWithZones(width, height, rng, nil)
	return grid, initialWalls, initialStates, steps
}

type resolvedChaosConfig struct {
	layout    string
	numZones  int
	algoPool  []string
	isAutoMix bool
}

func resolveChaosConfig(topology string, totalCells int, opts *ChaosOptions, rng *rand.Rand) (resolvedChaosConfig, error) {
	layout := ChaosLayoutVoronoi
	reqZones := 0
	var reqAlgos []string
	if opts != nil {
		if trimmed := strings.ToLower(strings.TrimSpace(opts.Layout)); trimmed != "" {
			layout = trimmed
		}
		reqZones = opts.Zones
		reqAlgos = opts.Algorithms
	}

	if layout != ChaosLayoutVoronoi && layout != ChaosLayoutPatchwork {
		return resolvedChaosConfig{}, fmt.Errorf("unknown chaos layout %q (expected %q or %q)", layout, ChaosLayoutVoronoi, ChaosLayoutPatchwork)
	}
	if topology != TopologySquare && layout == ChaosLayoutPatchwork {
		return resolvedChaosConfig{}, fmt.Errorf("chaos layout %q only supports the square grid topology", layout)
	}
	if reqZones != 0 && (reqZones < 2 || reqZones > 12) {
		return resolvedChaosConfig{}, fmt.Errorf("chaos zones %d out of range [2, 12]", reqZones)
	}

	numZones := reqZones
	if numZones == 0 {
		numZones = int(math.Round(math.Sqrt(float64(totalCells)) / 3.2))
		if numZones < 3 {
			numZones = 3
		}
		if numZones > 9 {
			numZones = 9
		}
	}
	maxZones := max(2, totalCells/4)
	if maxZones > totalCells {
		maxZones = totalCells
	}
	if numZones > maxZones {
		numZones = maxZones
	}

	allowed := make(map[string]bool, len(chaosGraphAlgos)+len(chaosRectAlgos))
	for _, id := range chaosGraphAlgos {
		allowed[id] = true
	}
	if layout == ChaosLayoutPatchwork {
		for _, id := range chaosRectAlgos {
			allowed[id] = true
		}
	}

	var pool []string
	isAutoMix := len(reqAlgos) == 0
	if isAutoMix {
		pool = buildDiverseChaosPool(layout, rng)
	} else {
		seen := make(map[string]bool, len(reqAlgos))
		for _, raw := range reqAlgos {
			id := strings.ToLower(strings.TrimSpace(raw))
			if id == "" {
				continue
			}
			if !allowed[id] {
				return resolvedChaosConfig{}, fmt.Errorf("algorithm %q is not supported in chaos %s mode", raw, layout)
			}
			if !seen[id] {
				seen[id] = true
				pool = append(pool, id)
			}
		}
		if len(pool) == 0 {
			return resolvedChaosConfig{}, fmt.Errorf("chaos algorithm pool must include at least one supported algorithm")
		}
		rng.Shuffle(len(pool), func(i, j int) {
			pool[i], pool[j] = pool[j], pool[i]
		})
	}

	return resolvedChaosConfig{
		layout:    layout,
		numZones:  numZones,
		algoPool:  pool,
		isAutoMix: isAutoMix,
	}, nil
}

// buildDiverseChaosPool interleaves visually contrasting algorithm families so
// even a 3- or 4-zone maze displays dramatically different corridor textures.
func buildDiverseChaosPool(layout string, rng *rand.Rand) []string {
	var buckets [][]string
	if layout == ChaosLayoutPatchwork {
		buckets = [][]string{
			{"recursive_division", "binary_tree", "sidewinder", "eller"},
			{"dfs", "hunt_and_kill", "backbite"},
			{"prim", "noise_mst", "growing_tree"},
			{"kruskal", "wilson", "origin_shift", "houston", "aldous_broder"},
		}
	} else {
		buckets = [][]string{
			{"dfs", "hunt_and_kill"},
			{"prim", "noise_mst", "growing_tree"},
			{"origin_shift", "kruskal", "wilson", "houston", "aldous_broder"},
		}
	}

	rng.Shuffle(len(buckets), func(i, j int) {
		buckets[i], buckets[j] = buckets[j], buckets[i]
	})
	for i := range buckets {
		b := buckets[i]
		rng.Shuffle(len(b), func(a, c int) {
			b[a], b[c] = b[c], b[a]
		})
	}

	out := make([]string, 0, len(chaosGraphAlgos)+len(chaosRectAlgos))
	for depth := 0; ; depth++ {
		added := false
		for _, b := range buckets {
			if depth < len(b) {
				out = append(out, b[depth])
				added = true
			}
		}
		if !added {
			break
		}
	}
	return out
}

// assignZoneAlgorithms performs deterministic greedy graph coloring over the
// zone adjacency graph so touching zones receive distinct algorithms whenever
// the pool permits, while maximizing overall algorithm variety.
func assignZoneAlgorithms(numZones int, adj [][]int, pool []string) []string {
	order := make([]int, numZones)
	for i := 0; i < numZones; i++ {
		order[i] = i
	}
	sort.Slice(order, func(i, j int) bool {
		di := len(adj[order[i]])
		dj := len(adj[order[j]])
		if di != dj {
			return di > dj
		}
		return order[i] < order[j]
	})

	assigned := make([]string, numZones)
	usage := make(map[string]int, len(pool))

	for _, z := range order {
		neighborUsed := make(map[string]bool, len(adj[z]))
		for _, nb := range adj[z] {
			if assigned[nb] != "" {
				neighborUsed[assigned[nb]] = true
			}
		}

		chosen := ""
		// Priority 1: brand-new algorithm not yet used anywhere and not bordering z.
		for _, algo := range pool {
			if usage[algo] == 0 && !neighborUsed[algo] {
				chosen = algo
				break
			}
		}
		// Priority 2: least-used algorithm not bordering z.
		if chosen == "" {
			bestUse := math.MaxInt
			for _, algo := range pool {
				if !neighborUsed[algo] && usage[algo] < bestUse {
					bestUse = usage[algo]
					chosen = algo
				}
			}
		}
		// Priority 3: least-used algorithm overall (only if pool <= neighbor count).
		if chosen == "" {
			bestUse := math.MaxInt
			for _, algo := range pool {
				if usage[algo] < bestUse {
					bestUse = usage[algo]
					chosen = algo
				}
			}
		}

		assigned[z] = chosen
		usage[chosen]++
	}

	return assigned
}

type chaosRect struct {
	x0, y0, x1, y1 int
}

func (r chaosRect) width() int  { return r.x1 - r.x0 + 1 }
func (r chaosRect) height() int { return r.y1 - r.y0 + 1 }
func (r chaosRect) area() int   { return r.width() * r.height() }

func partitionSquarePatchwork(width, height, targetZones int, rng *rand.Rand) ([]int, []chaosRect) {
	rects := []chaosRect{{x0: 0, y0: 0, x1: width - 1, y1: height - 1}}

	for len(rects) < targetZones {
		minDim := 4
		cands := make([]int, 0, len(rects))
		for i, r := range rects {
			if r.width() >= minDim || r.height() >= minDim {
				cands = append(cands, i)
			}
		}
		if len(cands) == 0 {
			minDim = 2
			for i, r := range rects {
				if r.width() >= minDim || r.height() >= minDim {
					cands = append(cands, i)
				}
			}
		}
		if len(cands) == 0 {
			break
		}

		// Pick a candidate weighted by area so large rooms split first with varied sizes.
		totalWeight := 0
		for _, idx := range cands {
			totalWeight += rects[idx].area()
		}
		roll := rng.IntN(totalWeight)
		pick := cands[0]
		acc := 0
		for _, idx := range cands {
			acc += rects[idx].area()
			if roll < acc {
				pick = idx
				break
			}
		}

		r := rects[pick]
		w, h := r.width(), r.height()
		canVert := w >= minDim
		canHoriz := h >= minDim

		splitVert := canVert
		if canVert && canHoriz {
			if w > h {
				splitVert = rng.IntN(4) < 3
			} else if h > w {
				splitVert = rng.IntN(4) == 0
			} else {
				splitVert = rng.IntN(2) == 0
			}
		}

		var a, b chaosRect
		if splitVert {
			minCut := 1
			if w >= 4 {
				minCut = max(2, w/4)
			}
			maxCut := w - minCut
			leftW := minCut
			if maxCut > minCut {
				leftW = minCut + rng.IntN(maxCut-minCut+1)
			}
			a = chaosRect{x0: r.x0, y0: r.y0, x1: r.x0 + leftW - 1, y1: r.y1}
			b = chaosRect{x0: r.x0 + leftW, y0: r.y0, x1: r.x1, y1: r.y1}
		} else {
			minCut := 1
			if h >= 4 {
				minCut = max(2, h/4)
			}
			maxCut := h - minCut
			topH := minCut
			if maxCut > minCut {
				topH = minCut + rng.IntN(maxCut-minCut+1)
			}
			a = chaosRect{x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y0 + topH - 1}
			b = chaosRect{x0: r.x0, y0: r.y0 + topH, x1: r.x1, y1: r.y1}
		}

		rects[pick] = a
		rects = append(rects, b)
	}

	// Sort rectangles top-to-bottom, left-to-right for natural reading & animation order.
	sort.Slice(rects, func(i, j int) bool {
		if rects[i].y0 != rects[j].y0 {
			return rects[i].y0 < rects[j].y0
		}
		return rects[i].x0 < rects[j].x0
	})

	owner := make([]int, width*height)
	for z, r := range rects {
		for y := r.y0; y <= r.y1; y++ {
			for x := r.x0; x <= r.x1; x++ {
				owner[y*width+x] = z
			}
		}
	}

	return owner, rects
}

func partitionSquareVoronoi(grid *Grid, targetZones int, rng *rand.Rand) ([]int, []Coord) {
	n := grid.Width * grid.Height
	owner := make([]int, n)
	for i := range owner {
		owner[i] = -1
	}

	// Pick well-spaced seeds via jittered farthest-point sampling.
	seeds := make([]Coord, 0, targetZones)
	first := Coord{X: rng.IntN(grid.Width), Y: rng.IntN(grid.Height)}
	seeds = append(seeds, first)

	for len(seeds) < targetZones {
		bestScore := -1.0
		bestCoord := Coord{}
		for y := 0; y < grid.Height; y++ {
			for x := 0; x < grid.Width; x++ {
				c := Coord{X: x, Y: y}
				minDistSq := math.Inf(1)
				for _, s := range seeds {
					dx := float64(c.X - s.X)
					dy := float64(c.Y - s.Y)
					d2 := dx*dx + dy*dy
					if d2 < minDistSq {
						minDistSq = d2
					}
				}
				if minDistSq == 0 {
					continue
				}
				score := minDistSq * (0.72 + 0.56*rng.Float64())
				if score > bestScore {
					bestScore = score
					bestCoord = c
				}
			}
		}
		seeds = append(seeds, bestCoord)
	}

	// Sort seeds top-to-bottom, left-to-right so zone numbering feels spatially ordered.
	sort.Slice(seeds, func(i, j int) bool {
		if seeds[i].Y != seeds[j].Y {
			return seeds[i].Y < seeds[j].Y
		}
		return seeds[i].X < seeds[j].X
	})

	frontiers := make([][]Coord, len(seeds))
	zoneSizes := make([]int, len(seeds))
	claimed := 0

	for z, s := range seeds {
		owner[grid.Index(s)] = z
		zoneSizes[z] = 1
		claimed++
		for _, nb := range grid.Neighbors(s) {
			if owner[grid.Index(nb.Coord)] == -1 {
				frontiers[z] = append(frontiers[z], nb.Coord)
			}
		}
	}

	// Expand all territories concurrently using connected frontier growth with
	// power-of-two size balancing so every zone stays connected and substantial.
	activeZones := make([]int, 0, len(seeds))
	for claimed < n {
		activeZones = activeZones[:0]
		for z := range frontiers {
			if len(frontiers[z]) > 0 {
				activeZones = append(activeZones, z)
			}
		}
		if len(activeZones) == 0 {
			break
		}

		z := activeZones[rng.IntN(len(activeZones))]
		if len(activeZones) > 1 {
			alt := activeZones[rng.IntN(len(activeZones))]
			if zoneSizes[alt] < zoneSizes[z] {
				z = alt
			}
		}

		f := frontiers[z]
		var pick int
		if rng.IntN(100) < 65 {
			// Bias toward earlier frontier cells for cohesive organic blobs.
			window := max(1, len(f)/3)
			pick = rng.IntN(window)
		} else {
			// Occasional random pick creates chaotic interlocking fingers.
			pick = rng.IntN(len(f))
		}
		cell := f[pick]
		f[pick] = f[len(f)-1]
		frontiers[z] = f[:len(f)-1]

		idx := grid.Index(cell)
		if owner[idx] != -1 {
			continue
		}
		owner[idx] = z
		zoneSizes[z]++
		claimed++

		for _, nb := range grid.Neighbors(cell) {
			if owner[grid.Index(nb.Coord)] == -1 {
				frontiers[z] = append(frontiers[z], nb.Coord)
			}
		}
	}

	return owner, seeds
}

func buildSquareZoneAdjacency(grid *Grid, owner []int, numZones int) [][]int {
	seen := make([]map[int]bool, numZones)
	for i := range seen {
		seen[i] = make(map[int]bool)
	}
	for y := 0; y < grid.Height; y++ {
		for x := 0; x < grid.Width; x++ {
			oa := owner[y*grid.Width+x]
			if x+1 < grid.Width {
				ob := owner[y*grid.Width+x+1]
				if oa != ob {
					seen[oa][ob] = true
					seen[ob][oa] = true
				}
			}
			if y+1 < grid.Height {
				ob := owner[(y+1)*grid.Width+x]
				if oa != ob {
					seen[oa][ob] = true
					seen[ob][oa] = true
				}
			}
		}
	}

	adj := make([][]int, numZones)
	for z := 0; z < numZones; z++ {
		nbs := make([]int, 0, len(seen[z]))
		for nb := range seen[z] {
			nbs = append(nbs, nb)
		}
		sort.Ints(nbs)
		adj[z] = nbs
	}
	return adj
}

// GenerateWithZones runs Chaos multi-algorithm generation on a closed square grid
// and returns zone metadata so the UI can render the Algorithm Zones overlay & legend.
func (ChaosGenerator) GenerateWithZones(width, height int, rng *rand.Rand, opts *ChaosOptions) (
	*Grid, []uint8, []CellState, []Step, []ZoneInfo, []int, string, error,
) {
	n := width * height
	cfg, err := resolveChaosConfig(TopologySquare, n, opts, rng)
	if err != nil {
		return nil, nil, nil, nil, nil, nil, "", err
	}

	grid := NewClosedGrid(width, height)
	initialWalls := grid.Snapshot()
	initialStates := emptyStates(width, height)
	rec := NewStepRecorder(n * 3)

	var (
		owner []int
		rects []chaosRect
		seeds []Coord
	)
	if cfg.layout == ChaosLayoutPatchwork {
		owner, rects = partitionSquarePatchwork(width, height, cfg.numZones, rng)
	} else {
		owner, seeds = partitionSquareVoronoi(grid, cfg.numZones, rng)
	}

	numZones := cfg.numZones
	if cfg.layout == ChaosLayoutPatchwork {
		numZones = len(rects)
	} else {
		numZones = len(seeds)
	}

	zoneCells := make([][]Coord, numZones)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			z := owner[y*width+x]
			zoneCells[z] = append(zoneCells[z], Coord{X: x, Y: y})
		}
	}

	zoneAdj := buildSquareZoneAdjacency(grid, owner, numZones)
	zoneAlgos := assignZoneAlgorithms(numZones, zoneAdj, cfg.algoPool)

	zones := make([]ZoneInfo, numZones)
	for z := 0; z < numZones; z++ {
		zones[z] = ZoneInfo{
			ID:            z,
			AlgorithmID:   zoneAlgos[z],
			AlgorithmName: chaosAlgoDisplayName(zoneAlgos[z]),
			CellCount:     len(zoneCells[z]),
		}
	}

	layoutLabel := "Organic Voronoi"
	if cfg.layout == ChaosLayoutPatchwork {
		layoutLabel = "Rectangular Patchwork"
	}

	// Opening overview step highlighting either seeds or chamber corners.
	var seedHighlights []Coord
	if cfg.layout == ChaosLayoutVoronoi {
		seedHighlights = seeds
	} else {
		seedHighlights = make([]Coord, len(rects))
		for i, r := range rects {
			seedHighlights[i] = Coord{X: (r.x0 + r.x1) / 2, Y: (r.y0 + r.y1) / 2}
		}
	}
	rec.Record(Step{
		Kind:      StepDivide,
		Message:   fmt.Sprintf("Chaos (%s): partitioned %d×%d maze into %d zones.", layoutLabel, width, height, numZones),
		Highlight: seedHighlights,
	})

	// Phase 2: Run each zone's assigned algorithm inside its own territory.
	for z := 0; z < numZones; z++ {
		algoID := zoneAlgos[z]
		tag := fmt.Sprintf("[Zone %d/%d • %s]", z+1, numZones, chaosAlgoDisplayName(algoID))
		cells := zoneCells[z]

		if len(cells) <= 1 {
			if len(cells) == 1 {
				rec.Record(Step{
					Kind:    StepVisit,
					Message: fmt.Sprintf("%s single-cell zone at (%d, %d).", tag, cells[0].X, cells[0].Y),
					Active:  Ptr(cells[0]),
					Marks:   []CellMark{Mark(cells[0], StateVisited)},
				})
			}
			continue
		}

		switch algoID {
		case "dfs":
			chaosSquareDFS(grid, owner, z, cells, tag, rec, rng)
		case "kruskal":
			chaosSquareKruskal(grid, owner, z, cells, tag, rec, rng)
		case "prim":
			chaosSquarePrim(grid, owner, z, cells, tag, rec, rng)
		case "wilson":
			chaosSquareWilson(grid, owner, z, cells, tag, rec, rng)
		case "aldous_broder":
			chaosSquareAldousBroder(grid, owner, z, cells, tag, rec, rng)
		case "hunt_and_kill":
			chaosSquareHuntAndKill(grid, owner, z, cells, tag, rec, rng)
		case "growing_tree":
			chaosSquareGrowingTree(grid, owner, z, cells, tag, rec, rng)
		case "origin_shift":
			chaosSquareOriginShift(grid, owner, z, cells, tag, rec, rng)
		case "noise_mst":
			chaosSquareNoiseMST(grid, owner, z, cells, tag, rec, rng)
		case "houston":
			chaosSquareHouston(grid, owner, z, cells, tag, rec, rng)
		case "recursive_division":
			chaosSquareRecursiveDiv(grid, rects[z], tag, rec, rng)
		case "eller":
			chaosSquareEller(grid, rects[z], tag, rec, rng)
		case "sidewinder":
			chaosSquareSidewinder(grid, rects[z], tag, rec, rng)
		case "binary_tree":
			chaosSquareBinaryTree(grid, rects[z], tag, rec, rng)
		case "backbite":
			chaosSquareBackbite(grid, rects[z], tag, rec, rng)
		default:
			chaosSquareDFS(grid, owner, z, cells, tag, rec, rng)
		}

		// Settle the completed zone cells to StateVisited so active states don't linger across zones.
		settleMarks := make([]CellMark, len(cells))
		for i, c := range cells {
			settleMarks[i] = Mark(c, StateVisited)
		}
		rec.Record(Step{
			Kind:    StepVisit,
			Message: fmt.Sprintf("%s finished (%d cells carved).", tag, len(cells)),
			Marks:   settleMarks,
		})
	}

	// Phase 3: Stitch all K zones into a single spanning tree with K - 1 Kruskal bridges.
	type borderEdge struct {
		a, b   Coord
		dir    Direction
		oa, ob int
	}
	borders := make([]borderEdge, 0, n)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			c := Coord{X: x, Y: y}
			oc := owner[y*width+x]
			if x+1 < width {
				east := Coord{X: x + 1, Y: y}
				oe := owner[y*width+x+1]
				if oc != oe {
					borders = append(borders, borderEdge{a: c, b: east, dir: East, oa: oc, ob: oe})
				}
			}
			if y+1 < height {
				south := Coord{X: x, Y: y + 1}
				os := owner[(y+1)*width+x]
				if oc != os {
					borders = append(borders, borderEdge{a: c, b: south, dir: South, oa: oc, ob: os})
				}
			}
		}
	}
	rng.Shuffle(len(borders), func(i, j int) {
		borders[i], borders[j] = borders[j], borders[i]
	})

	ds := NewDisjointSet(numZones)
	bridges := 0
	for _, be := range borders {
		if ds.Union(be.oa, be.ob) {
			grid.Carve(be.a, be.dir)
			bridges++
			rec.Record(Step{
				Kind:    StepHunt,
				Message: fmt.Sprintf("Bridge %d/%d: connect Zone %d (%s) & Zone %d (%s) at (%d, %d).", bridges, numZones-1, be.oa+1, zones[be.oa].AlgorithmName, be.ob+1, zones[be.ob].AlgorithmName, be.a.X, be.a.Y),
				Active:  Ptr(be.a),
				WallOp:  CarveOp(be.a, be.b, be.dir),
				Marks:   []CellMark{Mark(be.a, StateFrontier), Mark(be.b, StateFrontier)},
			})
			if bridges == numZones-1 {
				break
			}
		}
	}

	// Finalize bridge cells cleanly back to visited.
	finalMarks := make([]CellMark, n)
	for y := 0; y < height; y++ {
		for x := 0; x < width; x++ {
			finalMarks[y*width+x] = Mark(Coord{X: x, Y: y}, StateVisited)
		}
	}
	distinctAlgos := make(map[string]bool, numZones)
	for _, z := range zones {
		distinctAlgos[z.AlgorithmID] = true
	}
	rec.Record(Step{
		Kind:    StepComplete,
		Message: fmt.Sprintf("Chaos complete (%s): %d zones across %d algorithms joined by %d bridges.", layoutLabel, numZones, len(distinctAlgos), bridges),
		Marks:   finalMarks,
	})

	return grid, initialWalls, initialStates, rec.Steps(), zones, owner, cfg.layout, nil
}

// --- Square-Grid Zone-Restricted Sub-Algorithms ---

func squareZoneNeighborsInto(grid *Grid, owner []int, zoneID int, c Coord, buf *[4]NeighborEdge) int {
	n := 0
	w := grid.Width
	base := c.Y * w
	if c.Y > 0 && owner[base-w+c.X] == zoneID {
		buf[n] = NeighborEdge{Coord: Coord{X: c.X, Y: c.Y - 1}, Dir: North}
		n++
	}
	if c.X+1 < w && owner[base+c.X+1] == zoneID {
		buf[n] = NeighborEdge{Coord: Coord{X: c.X + 1, Y: c.Y}, Dir: East}
		n++
	}
	if c.Y+1 < grid.Height && owner[base+w+c.X] == zoneID {
		buf[n] = NeighborEdge{Coord: Coord{X: c.X, Y: c.Y + 1}, Dir: South}
		n++
	}
	if c.X > 0 && owner[base+c.X-1] == zoneID {
		buf[n] = NeighborEdge{Coord: Coord{X: c.X - 1, Y: c.Y}, Dir: West}
		n++
	}
	return n
}

func chaosSquareDFS(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, grid.Width*grid.Height)
	start := cells[rng.IntN(len(cells))]
	visited[grid.Index(start)] = true
	stack := make([]Coord, 0, len(cells))
	stack = append(stack, start)

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("%s start at (%d, %d).", tag, start.X, start.Y),
		Active:  Ptr(start),
		Marks:   []CellMark{Mark(start, StateVisited)},
	})

	var nbrBuf [4]NeighborEdge
	var unvisitedBuf [4]NeighborEdge
	for len(stack) > 0 {
		cur := stack[len(stack)-1]
		nNbr := squareZoneNeighborsInto(grid, owner, zoneID, cur, &nbrBuf)
		nUnv := 0
		for i := 0; i < nNbr; i++ {
			ne := nbrBuf[i]
			if !visited[grid.Index(ne.Coord)] {
				unvisitedBuf[nUnv] = ne
				nUnv++
			}
		}
		if nUnv > 0 {
			chosen := unvisitedBuf[rng.IntN(nUnv)]
			grid.Carve(cur, chosen.Dir)
			visited[grid.Index(chosen.Coord)] = true
			stack = append(stack, chosen.Coord)
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("%s carve %s to (%d, %d).", tag, chosen.Dir, chosen.Coord.X, chosen.Coord.Y),
				Active:  Ptr(chosen.Coord),
				WallOp:  CarveOp(cur, chosen.Coord, chosen.Dir),
				Marks:   []CellMark{Mark(chosen.Coord, StateVisited)},
			})
			continue
		}
		stack = stack[:len(stack)-1]
		var active *Coord
		if len(stack) > 0 {
			active = Ptr(stack[len(stack)-1])
		}
		rec.Record(Step{
			Kind:    StepBacktrack,
			Message: fmt.Sprintf("%s backtrack from (%d, %d).", tag, cur.X, cur.Y),
			Active:  active,
			Marks:   []CellMark{Mark(cur, StateFinalized)},
		})
	}
}

func chaosSquareKruskal(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	localIdx := make(map[int]int, len(cells))
	for i, c := range cells {
		localIdx[grid.Index(c)] = i
	}

	type zEdge struct {
		a, b   Coord
		dir    Direction
		la, lb int
	}
	edges := make([]zEdge, 0, len(cells)*2)
	for i, c := range cells {
		if east, ok := grid.Neighbor(c, East); ok && owner[grid.Index(east)] == zoneID {
			edges = append(edges, zEdge{a: c, b: east, dir: East, la: i, lb: localIdx[grid.Index(east)]})
		}
		if south, ok := grid.Neighbor(c, South); ok && owner[grid.Index(south)] == zoneID {
			edges = append(edges, zEdge{a: c, b: south, dir: South, la: i, lb: localIdx[grid.Index(south)]})
		}
	}
	rng.Shuffle(len(edges), func(i, j int) {
		edges[i], edges[j] = edges[j], edges[i]
	})

	ds := NewDisjointSet(len(cells))
	target := len(cells) - 1
	carved := 0
	for _, e := range edges {
		if ds.Union(e.la, e.lb) {
			grid.Carve(e.a, e.dir)
			carved++
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("%s merge (%d, %d) —%s→ (%d, %d) (%d/%d).", tag, e.a.X, e.a.Y, e.dir, e.b.X, e.b.Y, carved, target),
				Active:  Ptr(e.b),
				WallOp:  CarveOp(e.a, e.b, e.dir),
				Marks:   []CellMark{Mark(e.a, StateVisited), Mark(e.b, StateVisited)},
			})
			if carved == target {
				break
			}
		}
	}
}

func chaosSquarePrim(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	n := grid.Width * grid.Height
	visited := make([]bool, n)
	inFrontier := make([]bool, n)
	frontier := make([]Coord, 0, len(cells))

	var nbrBuf [4]NeighborEdge
	addFrontier := func(c Coord) []CellMark {
		var marks []CellMark
		nNbr := squareZoneNeighborsInto(grid, owner, zoneID, c, &nbrBuf)
		for i := 0; i < nNbr; i++ {
			ne := nbrBuf[i]
			ni := grid.Index(ne.Coord)
			if !visited[ni] && !inFrontier[ni] {
				inFrontier[ni] = true
				frontier = append(frontier, ne.Coord)
				marks = append(marks, Mark(ne.Coord, StateFrontier))
			}
		}
		return marks
	}

	seed := cells[rng.IntN(len(cells))]
	visited[grid.Index(seed)] = true
	marks := append([]CellMark{Mark(seed, StateVisited)}, addFrontier(seed)...)
	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("%s seed at (%d, %d).", tag, seed.X, seed.Y),
		Active:  Ptr(seed),
		Marks:   marks,
	})

	var adjVisBuf [4]NeighborEdge
	for len(frontier) > 0 {
		pick := rng.IntN(len(frontier))
		cur := frontier[pick]
		frontier[pick] = frontier[len(frontier)-1]
		frontier = frontier[:len(frontier)-1]

		ci := grid.Index(cur)
		inFrontier[ci] = false
		visited[ci] = true

		nNbr := squareZoneNeighborsInto(grid, owner, zoneID, cur, &nbrBuf)
		nAdj := 0
		for i := 0; i < nNbr; i++ {
			ne := nbrBuf[i]
			if visited[grid.Index(ne.Coord)] {
				adjVisBuf[nAdj] = ne
				nAdj++
			}
		}
		chosen := adjVisBuf[rng.IntN(nAdj)]
		grid.Carve(cur, chosen.Dir)

		stepMarks := append([]CellMark{Mark(cur, StateVisited)}, addFrontier(cur)...)
		rec.Record(Step{
			Kind:    StepCarve,
			Message: fmt.Sprintf("%s connect (%d, %d) —%s→ (%d, %d).", tag, cur.X, cur.Y, chosen.Dir, chosen.Coord.X, chosen.Coord.Y),
			Active:  Ptr(cur),
			WallOp:  CarveOp(cur, chosen.Coord, chosen.Dir),
			Marks:   stepMarks,
		})
	}
}

func chaosSquareWilson(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, grid.Width*grid.Height)
	remaining := len(cells)

	seed := cells[rng.IntN(len(cells))]
	visited[grid.Index(seed)] = true
	remaining--
	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("%s seed spanning tree at (%d, %d).", tag, seed.X, seed.Y),
		Active:  Ptr(seed),
		Marks:   []CellMark{Mark(seed, StateVisited)},
	})

	order := make([]Coord, len(cells))
	copy(order, cells)
	rng.Shuffle(len(order), func(i, j int) {
		order[i], order[j] = order[j], order[i]
	})

	walkTraceBudget := max(80, len(cells)*3)
	walkStepsLogged := 0
	walkIdx := make([]int, grid.Width*grid.Height)
	for i := range walkIdx {
		walkIdx[i] = -1
	}
	walkPath := make([]Coord, 0, 32)
	var nbrBuf [4]NeighborEdge

	for _, start := range order {
		if remaining == 0 {
			break
		}
		startIdx := grid.Index(start)
		if visited[startIdx] {
			continue
		}

		walkPath = walkPath[:0]
		walkPath = append(walkPath, start)
		walkIdx[startIdx] = 0
		if walkStepsLogged < walkTraceBudget {
			walkStepsLogged++
			rec.Record(Step{
				Kind:    StepWalk,
				Message: fmt.Sprintf("%s loop-erased walk from (%d, %d).", tag, start.X, start.Y),
				Active:  Ptr(start),
				Marks:   []CellMark{Mark(start, StateWalk)},
			})
		}

		for {
			cur := walkPath[len(walkPath)-1]
			nNbr := squareZoneNeighborsInto(grid, owner, zoneID, cur, &nbrBuf)
			chosen := nbrBuf[rng.IntN(nNbr)]
			next := chosen.Coord
			nextIdx := grid.Index(next)

			if visited[nextIdx] {
				for _, c := range walkPath {
					walkIdx[grid.Index(c)] = -1
				}
				walkPath = append(walkPath, next)
				for i := 0; i < len(walkPath)-1; i++ {
					a := walkPath[i]
					b := walkPath[i+1]
					dir := dirBetween(a, b)
					grid.Carve(a, dir)
					visited[grid.Index(a)] = true
					remaining--
					kind := StepCarve
					if i == 0 {
						kind = StepCommitWalk
					}
					rec.Record(Step{
						Kind:    kind,
						Message: fmt.Sprintf("%s commit (%d, %d) —%s→ (%d, %d).", tag, a.X, a.Y, dir, b.X, b.Y),
						Active:  Ptr(a),
						WallOp:  CarveOp(a, b, dir),
						Marks:   []CellMark{Mark(a, StateVisited)},
					})
				}
				break
			}

			if idx := walkIdx[nextIdx]; idx != -1 {
				erased := make([]Coord, len(walkPath)-(idx+1))
				copy(erased, walkPath[idx+1:])
				marks := make([]CellMark, len(erased))
				for i, c := range erased {
					walkIdx[grid.Index(c)] = -1
					marks[i] = Mark(c, StateUnvisited)
				}
				walkPath = walkPath[:idx+1]
				if walkStepsLogged < walkTraceBudget {
					walkStepsLogged++
					rec.Record(Step{
						Kind:      StepEraseLoop,
						Message:   fmt.Sprintf("%s erased loop at (%d, %d) (%d cells).", tag, next.X, next.Y, len(erased)),
						Active:    Ptr(next),
						Marks:     marks,
						Highlight: erased,
					})
				}
				continue
			}

			walkIdx[nextIdx] = len(walkPath)
			walkPath = append(walkPath, next)
			if walkStepsLogged < walkTraceBudget {
				walkStepsLogged++
				rec.Record(Step{
					Kind:    StepWalk,
					Message: fmt.Sprintf("%s walk %s to (%d, %d).", tag, chosen.Dir, next.X, next.Y),
					Active:  Ptr(next),
					Marks:   []CellMark{Mark(next, StateWalk)},
				})
			}
		}
	}
}

func chaosSquareAldousBroder(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, grid.Width*grid.Height)
	remaining := len(cells)

	cur := cells[rng.IntN(len(cells))]
	visited[grid.Index(cur)] = true
	remaining--
	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("%s start random walk at (%d, %d).", tag, cur.X, cur.Y),
		Active:  Ptr(cur),
		Marks:   []CellMark{Mark(cur, StateVisited)},
	})

	walkBudget := max(60, len(cells)*2)
	walkLogged := 0
	var nbrBuf [4]NeighborEdge
	for remaining > 0 {
		nNbr := squareZoneNeighborsInto(grid, owner, zoneID, cur, &nbrBuf)
		chosen := nbrBuf[rng.IntN(nNbr)]
		next := chosen.Coord
		if !visited[grid.Index(next)] {
			grid.Carve(cur, chosen.Dir)
			visited[grid.Index(next)] = true
			remaining--
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("%s discovered (%d, %d) via %s (%d left).", tag, next.X, next.Y, chosen.Dir, remaining),
				Active:  Ptr(next),
				WallOp:  CarveOp(cur, next, chosen.Dir),
				Marks:   []CellMark{Mark(next, StateVisited)},
			})
		} else if walkLogged < walkBudget {
			walkLogged++
			rec.Record(Step{
				Kind:    StepWalk,
				Message: fmt.Sprintf("%s wander %s to (%d, %d).", tag, chosen.Dir, next.X, next.Y),
				Active:  Ptr(next),
			})
		}
		cur = next
	}
}

func chaosSquareHuntAndKill(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, grid.Width*grid.Height)
	cur := cells[rng.IntN(len(cells))]
	visited[grid.Index(cur)] = true
	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("%s start kill walk at (%d, %d).", tag, cur.X, cur.Y),
		Active:  Ptr(cur),
		Marks:   []CellMark{Mark(cur, StateVisited)},
	})

	var nbrBuf [4]NeighborEdge
	var unvisitedBuf [4]NeighborEdge
	var visitedNbrBuf [4]NeighborEdge
	for {
		nNbr := squareZoneNeighborsInto(grid, owner, zoneID, cur, &nbrBuf)
		nUnv := 0
		for i := 0; i < nNbr; i++ {
			ne := nbrBuf[i]
			if !visited[grid.Index(ne.Coord)] {
				unvisitedBuf[nUnv] = ne
				nUnv++
			}
		}
		if nUnv > 0 {
			chosen := unvisitedBuf[rng.IntN(nUnv)]
			grid.Carve(cur, chosen.Dir)
			visited[grid.Index(chosen.Coord)] = true
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("%s kill %s to (%d, %d).", tag, chosen.Dir, chosen.Coord.X, chosen.Coord.Y),
				Active:  Ptr(chosen.Coord),
				WallOp:  CarveOp(cur, chosen.Coord, chosen.Dir),
				Marks:   []CellMark{Mark(chosen.Coord, StateVisited)},
			})
			cur = chosen.Coord
			continue
		}

		found := false
		for _, c := range cells {
			if visited[grid.Index(c)] {
				continue
			}
			nNbr := squareZoneNeighborsInto(grid, owner, zoneID, c, &nbrBuf)
			nVis := 0
			for i := 0; i < nNbr; i++ {
				ne := nbrBuf[i]
				if visited[grid.Index(ne.Coord)] {
					visitedNbrBuf[nVis] = ne
					nVis++
				}
			}
			if nVis > 0 {
				chosen := visitedNbrBuf[rng.IntN(nVis)]
				grid.Carve(c, chosen.Dir)
				visited[grid.Index(c)] = true
				rec.Record(Step{
					Kind:      StepHunt,
					Message:   fmt.Sprintf("%s hunt found (%d, %d) → %s to (%d, %d).", tag, c.X, c.Y, chosen.Dir, chosen.Coord.X, chosen.Coord.Y),
					Active:    Ptr(c),
					WallOp:    CarveOp(c, chosen.Coord, chosen.Dir),
					Marks:     []CellMark{Mark(c, StateVisited)},
					Highlight: []Coord{c, chosen.Coord},
				})
				cur = c
				found = true
				break
			}
		}
		if !found {
			break
		}
	}
}

func chaosSquareGrowingTree(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, grid.Width*grid.Height)
	active := make([]Coord, 0, len(cells))

	start := cells[rng.IntN(len(cells))]
	visited[grid.Index(start)] = true
	active = append(active, start)
	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("%s start at (%d, %d).", tag, start.X, start.Y),
		Active:  Ptr(start),
		Marks:   []CellMark{Mark(start, StateFrontier)},
	})

	var nbrBuf [4]NeighborEdge
	var unvisitedBuf [4]NeighborEdge
	for len(active) > 0 {
		idx := len(active) - 1
		if rng.IntN(2) == 1 {
			idx = rng.IntN(len(active))
		}
		cur := active[idx]

		nNbr := squareZoneNeighborsInto(grid, owner, zoneID, cur, &nbrBuf)
		nUnv := 0
		for i := 0; i < nNbr; i++ {
			ne := nbrBuf[i]
			if !visited[grid.Index(ne.Coord)] {
				unvisitedBuf[nUnv] = ne
				nUnv++
			}
		}
		if nUnv > 0 {
			chosen := unvisitedBuf[rng.IntN(nUnv)]
			grid.Carve(cur, chosen.Dir)
			visited[grid.Index(chosen.Coord)] = true
			active = append(active, chosen.Coord)
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("%s carve %s to (%d, %d).", tag, chosen.Dir, chosen.Coord.X, chosen.Coord.Y),
				Active:  Ptr(chosen.Coord),
				WallOp:  CarveOp(cur, chosen.Coord, chosen.Dir),
				Marks:   []CellMark{Mark(chosen.Coord, StateFrontier)},
			})
			continue
		}

		active[idx] = active[len(active)-1]
		active = active[:len(active)-1]
		var nextActive *Coord
		if len(active) > 0 {
			nextActive = Ptr(active[len(active)-1])
		}
		rec.Record(Step{
			Kind:    StepBacktrack,
			Message: fmt.Sprintf("%s finalize (%d, %d).", tag, cur.X, cur.Y),
			Active:  nextActive,
			Marks:   []CellMark{Mark(cur, StateVisited)},
		})
	}
}

func chaosSquareOriginShift(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	n := grid.Width * grid.Height
	parentDir := make([]Direction, n)
	visited := make([]bool, n)

	origin := cells[rng.IntN(len(cells))]
	visited[grid.Index(origin)] = true
	queue := make([]Coord, 0, len(cells))
	queue = append(queue, origin)

	initOps := make([]WallOp, 0, len(cells)-1)
	initMarks := make([]CellMark, 0, len(cells))
	initMarks = append(initMarks, Mark(origin, StateVisited))

	var nbrBuf [4]NeighborEdge
	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		nNbr := squareZoneNeighborsInto(grid, owner, zoneID, cur, &nbrBuf)
		for i := 0; i < nNbr; i++ {
			ne := nbrBuf[i]
			ni := grid.Index(ne.Coord)
			if visited[ni] {
				continue
			}
			visited[ni] = true
			parentDir[ni] = ne.Dir.Opposite()
			grid.Carve(cur, ne.Dir)
			initOps = append(initOps, *CarveOp(cur, ne.Coord, ne.Dir))
			initMarks = append(initMarks, Mark(ne.Coord, StateVisited))
			queue = append(queue, ne.Coord)
		}
	}

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("%s initialized spanning tree rooted at (%d, %d).", tag, origin.X, origin.Y),
		Active:  Ptr(origin),
		WallOps: initOps,
		Marks:   initMarks,
	})

	iterations := len(cells) * 3
	if iterations < 30 {
		iterations = 30
	}
	if iterations > 220 {
		iterations = 220
	}

	for step := 1; step <= iterations; step++ {
		nNbr := squareZoneNeighborsInto(grid, owner, zoneID, origin, &nbrBuf)
		if nNbr == 0 {
			break
		}
		chosen := nbrBuf[rng.IntN(nNbr)]
		next := chosen.Coord
		oldOriginIdx := grid.Index(origin)
		nextIdx := grid.Index(next)

		var ops []WallOp
		if oldDir := parentDir[nextIdx]; oldDir != 0 {
			if oldParent, ok := grid.Neighbor(next, oldDir); ok && oldParent != origin && !grid.HasWall(next, oldDir) {
				grid.AddWall(next, oldDir)
				ops = append(ops, *AddWallOp(next, oldParent, oldDir))
			}
			parentDir[nextIdx] = 0
		}
		if grid.HasWall(origin, chosen.Dir) {
			grid.Carve(origin, chosen.Dir)
			ops = append(ops, *CarveOp(origin, next, chosen.Dir))
		}
		parentDir[oldOriginIdx] = chosen.Dir
		origin = next

		if len(ops) > 0 {
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("%s shift %d/%d → (%d, %d).", tag, step, iterations, origin.X, origin.Y),
				Active:  Ptr(origin),
				WallOps: ops,
			})
		}
	}
}

func chaosSquareNoiseMST(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	noiseSeed := rng.Uint64()
	localIdx := make(map[int]int, len(cells))
	for i, c := range cells {
		localIdx[grid.Index(c)] = i
	}

	type wEdge struct {
		a, b   Coord
		dir    Direction
		la, lb int
		weight float64
	}
	edges := make([]wEdge, 0, len(cells)*2)
	const freq = 0.34
	for i, c := range cells {
		if east, ok := grid.Neighbor(c, East); ok && owner[grid.Index(east)] == zoneID {
			w := noisefx.FBM2D((float64(c.X)+0.5)*freq, float64(c.Y)*freq, 2, noiseSeed) + 0.04*rng.Float64()
			edges = append(edges, wEdge{a: c, b: east, dir: East, la: i, lb: localIdx[grid.Index(east)], weight: w})
		}
		if south, ok := grid.Neighbor(c, South); ok && owner[grid.Index(south)] == zoneID {
			w := noisefx.FBM2D(float64(c.X)*freq, (float64(c.Y)+0.5)*freq, 2, noiseSeed) + 0.04*rng.Float64()
			edges = append(edges, wEdge{a: c, b: south, dir: South, la: i, lb: localIdx[grid.Index(south)], weight: w})
		}
	}
	sort.Slice(edges, func(i, j int) bool {
		return edges[i].weight < edges[j].weight
	})

	ds := NewDisjointSet(len(cells))
	target := len(cells) - 1
	carved := 0
	for _, e := range edges {
		if ds.Union(e.la, e.lb) {
			grid.Carve(e.a, e.dir)
			carved++
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("%s carve valley (%d, %d) —%s→ (%d, %d) (elev %.2f).", tag, e.a.X, e.a.Y, e.dir, e.b.X, e.b.Y, e.weight),
				Active:  Ptr(e.b),
				WallOp:  CarveOp(e.a, e.b, e.dir),
				Marks:   []CellMark{Mark(e.a, StateVisited), Mark(e.b, StateVisited)},
			})
			if carved == target {
				break
			}
		}
	}
}

func chaosSquareHouston(grid *Grid, owner []int, zoneID int, cells []Coord, tag string, rec *StepRecorder, rng *rand.Rand) {
	visited := make([]bool, grid.Width*grid.Height)
	total := len(cells)
	visitedCount := 0

	cur := cells[rng.IntN(total)]
	visited[grid.Index(cur)] = true
	visitedCount++
	threshold := max(1, total/3)

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("%s AB phase start at (%d, %d); switch at %d/%d.", tag, cur.X, cur.Y, threshold, total),
		Active:  Ptr(cur),
		Marks:   []CellMark{Mark(cur, StateVisited)},
	})

	var nbrBuf [4]NeighborEdge
	for visitedCount < threshold {
		nNbr := squareZoneNeighborsInto(grid, owner, zoneID, cur, &nbrBuf)
		chosen := nbrBuf[rng.IntN(nNbr)]
		next := chosen.Coord
		if !visited[grid.Index(next)] {
			grid.Carve(cur, chosen.Dir)
			visited[grid.Index(next)] = true
			visitedCount++
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("%s AB carve %s to (%d, %d) (%d/%d).", tag, chosen.Dir, next.X, next.Y, visitedCount, threshold),
				Active:  Ptr(next),
				WallOp:  CarveOp(cur, next, chosen.Dir),
				Marks:   []CellMark{Mark(next, StateVisited)},
			})
		}
		cur = next
	}

	candidates := make([]Coord, 0, total-visitedCount)
	for _, c := range cells {
		if !visited[grid.Index(c)] {
			candidates = append(candidates, c)
		}
	}
	rng.Shuffle(len(candidates), func(i, j int) {
		candidates[i], candidates[j] = candidates[j], candidates[i]
	})

	walkBudget := max(60, total*2)
	walkLogged := 0
	walkIdx := make([]int, grid.Width*grid.Height)
	for i := range walkIdx {
		walkIdx[i] = -1
	}
	walkPath := make([]Coord, 0, 32)
	for _, start := range candidates {
		if visitedCount == total {
			break
		}
		startIdx := grid.Index(start)
		if visited[startIdx] {
			continue
		}
		walkPath = walkPath[:0]
		walkPath = append(walkPath, start)
		walkIdx[startIdx] = 0
		for {
			cur := walkPath[len(walkPath)-1]
			nNbr := squareZoneNeighborsInto(grid, owner, zoneID, cur, &nbrBuf)
			chosen := nbrBuf[rng.IntN(nNbr)]
			next := chosen.Coord
			nextIdx := grid.Index(next)

			if visited[nextIdx] {
				for _, c := range walkPath {
					walkIdx[grid.Index(c)] = -1
				}
				walkPath = append(walkPath, next)
				for i := 0; i < len(walkPath)-1; i++ {
					a := walkPath[i]
					b := walkPath[i+1]
					dir := dirBetween(a, b)
					grid.Carve(a, dir)
					visited[grid.Index(a)] = true
					visitedCount++
					kind := StepCarve
					if i == 0 {
						kind = StepCommitWalk
					}
					rec.Record(Step{
						Kind:    kind,
						Message: fmt.Sprintf("%s Wilson commit (%d, %d) —%s→ (%d, %d).", tag, a.X, a.Y, dir, b.X, b.Y),
						Active:  Ptr(a),
						WallOp:  CarveOp(a, b, dir),
						Marks:   []CellMark{Mark(a, StateVisited)},
					})
				}
				break
			}

			if idx := walkIdx[nextIdx]; idx != -1 {
				erased := make([]Coord, len(walkPath)-(idx+1))
				copy(erased, walkPath[idx+1:])
				marks := make([]CellMark, len(erased))
				for i, c := range erased {
					walkIdx[grid.Index(c)] = -1
					marks[i] = Mark(c, StateUnvisited)
				}
				walkPath = walkPath[:idx+1]
				if walkLogged < walkBudget {
					walkLogged++
					rec.Record(Step{
						Kind:      StepEraseLoop,
						Message:   fmt.Sprintf("%s Wilson loop erased at (%d, %d).", tag, next.X, next.Y),
						Active:    Ptr(next),
						Marks:     marks,
						Highlight: erased,
					})
				}
				continue
			}

			walkIdx[nextIdx] = len(walkPath)
			walkPath = append(walkPath, next)
			if walkLogged < walkBudget {
				walkLogged++
				rec.Record(Step{
					Kind:    StepWalk,
					Message: fmt.Sprintf("%s Wilson walk to (%d, %d).", tag, next.X, next.Y),
					Active:  Ptr(next),
					Marks:   []CellMark{Mark(next, StateWalk)},
				})
			}
		}
	}
}

// --- Rectangular Patchwork Sub-Algorithms (Square Grid Only) ---

func chaosSquareRecursiveDiv(grid *Grid, rect chaosRect, tag string, rec *StepRecorder, rng *rand.Rand) {
	// Clear interior walls inside rect so Recursive Division can subdivide an open chamber.
	var openOps []WallOp
	marks := make([]CellMark, 0, rect.area())
	for y := rect.y0; y <= rect.y1; y++ {
		for x := rect.x0; x <= rect.x1; x++ {
			c := Coord{X: x, Y: y}
			marks = append(marks, Mark(c, StateVisited))
			if x < rect.x1 {
				east := Coord{X: x + 1, Y: y}
				grid.Carve(c, East)
				openOps = append(openOps, *CarveOp(c, east, East))
			}
			if y < rect.y1 {
				south := Coord{X: x, Y: y + 1}
				grid.Carve(c, South)
				openOps = append(openOps, *CarveOp(c, south, South))
			}
		}
	}
	rec.Record(Step{
		Kind:    StepDivide,
		Message: fmt.Sprintf("%s opened %d×%d chamber [%d..%d]×[%d..%d].", tag, rect.width(), rect.height(), rect.x0, rect.x1, rect.y0, rect.y1),
		WallOps: openOps,
		Marks:   marks,
	})

	var divide func(x0, y0, x1, y1 int)
	divide = func(x0, y0, x1, y1 int) {
		w := x1 - x0 + 1
		h := y1 - y0 + 1
		if w <= 1 || h <= 1 {
			return
		}
		horizontal := h > w
		if h == w {
			horizontal = rng.IntN(2) == 0
		}

		if horizontal {
			wy := y0 + rng.IntN(h-1)
			doorX := x0 + rng.IntN(w)
			chamber := make([]Coord, 0, w)
			for x := x0; x <= x1; x++ {
				chamber = append(chamber, Coord{X: x, Y: wy})
			}
			rec.Record(Step{
				Kind:      StepDivide,
				Message:   fmt.Sprintf("%s divide horizontally below row %d (door x=%d).", tag, wy, doorX),
				Highlight: chamber,
				Active:    Ptr(Coord{X: doorX, Y: wy}),
			})
			for x := x0; x <= x1; x++ {
				if x == doorX {
					continue
				}
				a := Coord{X: x, Y: wy}
				if b, ok := grid.AddWall(a, South); ok {
					rec.Record(Step{
						Kind:    StepAddWall,
						Message: fmt.Sprintf("%s add wall south of (%d, %d).", tag, a.X, a.Y),
						Active:  Ptr(a),
						WallOp:  AddWallOp(a, b, South),
					})
				}
			}
			divide(x0, y0, x1, wy)
			divide(x0, wy+1, x1, y1)
			return
		}

		wx := x0 + rng.IntN(w-1)
		doorY := y0 + rng.IntN(h)
		chamber := make([]Coord, 0, h)
		for y := y0; y <= y1; y++ {
			chamber = append(chamber, Coord{X: wx, Y: y})
		}
		rec.Record(Step{
			Kind:      StepDivide,
			Message:   fmt.Sprintf("%s divide vertically right of col %d (door y=%d).", tag, wx, doorY),
			Highlight: chamber,
			Active:    Ptr(Coord{X: wx, Y: doorY}),
		})
		for y := y0; y <= y1; y++ {
			if y == doorY {
				continue
			}
			a := Coord{X: wx, Y: y}
			if b, ok := grid.AddWall(a, East); ok {
				rec.Record(Step{
					Kind:    StepAddWall,
					Message: fmt.Sprintf("%s add wall east of (%d, %d).", tag, a.X, a.Y),
					Active:  Ptr(a),
					WallOp:  AddWallOp(a, b, East),
				})
			}
		}
		divide(x0, y0, wx, y1)
		divide(wx+1, y0, x1, y1)
	}

	divide(rect.x0, rect.y0, rect.x1, rect.y1)
}

func chaosSquareEller(grid *Grid, rect chaosRect, tag string, rec *StepRecorder, rng *rand.Rand) {
	w := rect.width()
	rowSets := make([]int, w)
	nextRowSets := make([]int, w)
	nextID := 1

	mergeSets := func(a, b int) {
		if a == b {
			return
		}
		for i := range rowSets {
			if rowSets[i] == b {
				rowSets[i] = a
			}
		}
	}

	for y := rect.y0; y <= rect.y1; y++ {
		for lx := 0; lx < w; lx++ {
			if rowSets[lx] == 0 {
				rowSets[lx] = nextID
				nextID++
			}
		}
		isLastRow := y == rect.y1

		for lx := 0; lx < w-1; lx++ {
			if rowSets[lx] == rowSets[lx+1] {
				continue
			}
			if isLastRow || rng.IntN(2) == 0 {
				a := Coord{X: rect.x0 + lx, Y: y}
				b, _ := grid.Carve(a, East)
				mergeSets(rowSets[lx], rowSets[lx+1])
				rec.Record(Step{
					Kind:    StepCarve,
					Message: fmt.Sprintf("%s row %d merge (%d, %d) —east→ (%d, %d).", tag, y, a.X, a.Y, b.X, b.Y),
					Active:  Ptr(b),
					WallOp:  CarveOp(a, b, East),
					Marks:   []CellMark{Mark(a, StateVisited), Mark(b, StateVisited)},
				})
			}
		}

		if isLastRow {
			break
		}

		clear(nextRowSets)
		setCols := make(map[int][]int, w)
		setOrder := make([]int, 0, w)
		for lx := 0; lx < w; lx++ {
			sid := rowSets[lx]
			if _, exists := setCols[sid]; !exists {
				setOrder = append(setOrder, sid)
			}
			setCols[sid] = append(setCols[sid], lx)
		}

		for _, sid := range setOrder {
			cols := setCols[sid]
			rng.Shuffle(len(cols), func(i, j int) {
				cols[i], cols[j] = cols[j], cols[i]
			})
			for i, lx := range cols {
				if i > 0 && rng.IntN(10) >= 4 {
					continue
				}
				a := Coord{X: rect.x0 + lx, Y: y}
				b, _ := grid.Carve(a, South)
				nextRowSets[lx] = sid
				rec.Record(Step{
					Kind:    StepCarve,
					Message: fmt.Sprintf("%s row %d drop south (%d, %d) → (%d, %d).", tag, y, a.X, a.Y, b.X, b.Y),
					Active:  Ptr(b),
					WallOp:  CarveOp(a, b, South),
					Marks:   []CellMark{Mark(a, StateVisited), Mark(b, StateActiveSet)},
				})
			}
		}

		copy(rowSets, nextRowSets)
	}
}

func chaosSquareSidewinder(grid *Grid, rect chaosRect, tag string, rec *StepRecorder, rng *rand.Rand) {
	run := make([]Coord, 0, rect.width())
	for y := rect.y0; y <= rect.y1; y++ {
		run = run[:0]
		for x := rect.x0; x <= rect.x1; x++ {
			cur := Coord{X: x, Y: y}
			run = append(run, cur)

			atEast := x == rect.x1
			atNorth := y == rect.y0
			shouldClose := atEast || (!atNorth && rng.IntN(2) == 0)

			if shouldClose {
				if !atNorth {
					member := run[rng.IntN(len(run))]
					north, _ := grid.Carve(member, North)
					marks := make([]CellMark, len(run))
					for i, c := range run {
						marks[i] = Mark(c, StateVisited)
					}
					rec.Record(Step{
						Kind:    StepCarve,
						Message: fmt.Sprintf("%s close run of %d on row %d: carve north from (%d, %d).", tag, len(run), y, member.X, member.Y),
						Active:  Ptr(member),
						WallOp:  CarveOp(member, north, North),
						Marks:   marks,
					})
				} else {
					rec.Record(Step{
						Kind:    StepVisit,
						Message: fmt.Sprintf("%s top corridor complete at (%d, %d).", tag, cur.X, cur.Y),
						Active:  Ptr(cur),
						Marks:   []CellMark{Mark(cur, StateVisited)},
					})
				}
				run = run[:0]
			} else {
				east, _ := grid.Carve(cur, East)
				rec.Record(Step{
					Kind:    StepCarve,
					Message: fmt.Sprintf("%s extend run east (%d, %d) → (%d, %d).", tag, cur.X, cur.Y, east.X, east.Y),
					Active:  Ptr(east),
					WallOp:  CarveOp(cur, east, East),
					Marks:   []CellMark{Mark(cur, StateActiveSet), Mark(east, StateActiveSet)},
				})
			}
		}
	}
}

func chaosSquareBinaryTree(grid *Grid, rect chaosRect, tag string, rec *StepRecorder, rng *rand.Rand) {
	// Pick one of the four diagonal corner biases so multiple Binary Tree patches clash unpredictably.
	vDir := North
	hDir := West
	if rng.IntN(2) == 1 {
		vDir = South
	}
	if rng.IntN(2) == 1 {
		hDir = East
	}

	choices := make([]Direction, 0, 2)
	for y := rect.y0; y <= rect.y1; y++ {
		for x := rect.x0; x <= rect.x1; x++ {
			cur := Coord{X: x, Y: y}
			choices = choices[:0]
			if vDir == North && y > rect.y0 {
				choices = append(choices, North)
			} else if vDir == South && y < rect.y1 {
				choices = append(choices, South)
			}
			if hDir == West && x > rect.x0 {
				choices = append(choices, West)
			} else if hDir == East && x < rect.x1 {
				choices = append(choices, East)
			}

			if len(choices) == 0 {
				rec.Record(Step{
					Kind:    StepVisit,
					Message: fmt.Sprintf("%s corner root at (%d, %d).", tag, cur.X, cur.Y),
					Active:  Ptr(cur),
					Marks:   []CellMark{Mark(cur, StateVisited)},
				})
				continue
			}

			dir := choices[rng.IntN(len(choices))]
			next, _ := grid.Carve(cur, dir)
			rec.Record(Step{
				Kind:    StepCarve,
				Message: fmt.Sprintf("%s carve %s from (%d, %d) to (%d, %d).", tag, dir, cur.X, cur.Y, next.X, next.Y),
				Active:  Ptr(cur),
				WallOp:  CarveOp(cur, next, dir),
				Marks:   []CellMark{Mark(cur, StateVisited)},
			})
		}
	}
}

func chaosSquareBackbite(grid *Grid, rect chaosRect, tag string, rec *StepRecorder, rng *rand.Rand) {
	m := rect.area()
	path := make([]Coord, 0, m)
	posIdx := make(map[Coord]int, m)

	for y := rect.y0; y <= rect.y1; y++ {
		if (y-rect.y0)%2 == 0 {
			for x := rect.x0; x <= rect.x1; x++ {
				c := Coord{X: x, Y: y}
				posIdx[c] = len(path)
				path = append(path, c)
			}
		} else {
			for x := rect.x1; x >= rect.x0; x-- {
				c := Coord{X: x, Y: y}
				posIdx[c] = len(path)
				path = append(path, c)
			}
		}
	}

	initOps := make([]WallOp, 0, m-1)
	initMarks := make([]CellMark, m)
	for i := 0; i < m; i++ {
		initMarks[i] = Mark(path[i], StateVisited)
		if i < m-1 {
			dir := dirBetween(path[i], path[i+1])
			grid.Carve(path[i], dir)
			initOps = append(initOps, *CarveOp(path[i], path[i+1], dir))
		}
	}

	rec.Record(Step{
		Kind:    StepVisit,
		Message: fmt.Sprintf("%s initialized %d-cell unicursal snake.", tag, m),
		Active:  Ptr(path[m-1]),
		WallOps: initOps,
		Marks:   initMarks,
	})

	reverseRange := func(lo, hi int) {
		for lo < hi {
			path[lo], path[hi] = path[hi], path[lo]
			posIdx[path[lo]] = lo
			posIdx[path[hi]] = hi
			lo++
			hi--
		}
	}

	inRect := func(c Coord) bool {
		return c.X >= rect.x0 && c.X <= rect.x1 && c.Y >= rect.y0 && c.Y <= rect.y1
	}

	iterations := m * 3
	if iterations < 30 {
		iterations = 30
	}
	if iterations > 220 {
		iterations = 220
	}

	var nbrBuf [4]NeighborEdge
	var candBuf [4]NeighborEdge
	for step := 1; step <= iterations; step++ {
		if rng.IntN(2) == 0 {
			reverseRange(0, m-1)
		}
		tail := path[m-1]
		nNbr := grid.NeighborsInto(tail, &nbrBuf)
		nCand := 0
		for i := 0; i < nNbr; i++ {
			ne := nbrBuf[i]
			if !inRect(ne.Coord) {
				continue
			}
			if posIdx[ne.Coord] <= m-3 {
				candBuf[nCand] = ne
				nCand++
			}
		}
		if nCand == 0 {
			continue
		}

		chosen := candBuf[rng.IntN(nCand)]
		k := posIdx[chosen.Coord]
		a := path[k]
		b := path[k+1]
		snipDir := dirBetween(a, b)

		grid.Carve(tail, chosen.Dir)
		grid.AddWall(a, snipDir)
		reverseRange(k+1, m-1)

		rec.Record(Step{
			Kind:    StepCarve,
			Message: fmt.Sprintf("%s backbite %d/%d: (%d, %d) → (%d, %d).", tag, step, iterations, tail.X, tail.Y, chosen.Coord.X, chosen.Coord.Y),
			Active:  Ptr(path[m-1]),
			WallOps: []WallOp{
				*CarveOp(tail, chosen.Coord, chosen.Dir),
				*AddWallOp(a, b, snipDir),
			},
		})
	}
}
