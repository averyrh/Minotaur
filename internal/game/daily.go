package game

import (
	"fmt"
	"hash/fnv"
	"time"

	"minotaur/internal/maze"
)

// PuzzleSpec describes a curated or daily maze puzzle configuration.
type PuzzleSpec struct {
	ID             string             `json:"id"`
	Title          string             `json:"title"`
	Description    string             `json:"description,omitempty"`
	Topology       string             `json:"topology"`
	Algorithm      string             `json:"algorithm"`
	Width          int                `json:"width"`
	Height         int                `json:"height"`
	Depth          int                `json:"depth,omitempty"`
	SizeT          int                `json:"sizeT,omitempty"`
	Seed           uint64             `json:"seed"`
	Date           string             `json:"date,omitempty"`
	Chaos          *maze.ChaosOptions `json:"chaos,omitempty"`
	PlayMode       PlayMode           `json:"playMode"`
	TrialRule      TrialRule          `json:"trialRule,omitempty"`
	FirstMoveClock bool               `json:"firstMoveClock"`
	WaystoneCount  int                `json:"waystoneCount,omitempty"`
	FogRadius      int                `json:"fogRadius,omitempty"`
	AllowUndo      bool               `json:"allowUndo,omitempty"`
	Mutators       []string           `json:"mutators,omitempty"`
}

// StudyChapter groups four related guided puzzles.
type StudyChapter struct {
	ID       string       `json:"id"`
	Numeral  string       `json:"numeral"`
	Title    string       `json:"title"`
	Subtitle string       `json:"subtitle,omitempty"`
	Studies  []PuzzleSpec `json:"studies"`
}

// TrialSeriesSpec defines a multi-stage continuous flow trial series.
type TrialSeriesSpec struct {
	ID          string       `json:"id"`
	Title       string       `json:"title"`
	Description string       `json:"description,omitempty"`
	Stages      []PuzzleSpec `json:"stages"`
}

// StudiesCatalog is the complete curated catalog returned by GET /api/studies.
type StudiesCatalog struct {
	Chapters []StudyChapter    `json:"chapters"`
	Series   []TrialSeriesSpec `json:"series"`
}

type dailyCandidate struct {
	topology string
	algo     string
	width    int
	height   int
	depth    int
	sizeT    int
	label    string
}

var dailyPool = []dailyCandidate{
	{topology: maze.TopologySquare, algo: "dfs", width: 13, height: 11, label: "Winding Square"},
	{topology: maze.TopologySquare, algo: "kruskal", width: 13, height: 11, label: "Crystalline Square"},
	{topology: maze.TopologySquare, algo: "wilson", width: 13, height: 11, label: "Unbiased Square"},
	{topology: maze.TopologySquare, algo: "prim", width: 15, height: 11, label: "Branching Square"},
	{topology: maze.TopologySquare, algo: "growing_tree", width: 15, height: 11, label: "Living Square"},
	{topology: maze.TopologySquare, algo: "hunt_and_kill", width: 13, height: 11, label: "Quiet Hunt Square"},
	{topology: maze.TopologySquare, algo: "weave", width: 13, height: 11, label: "Woven Overpass"},
	{topology: maze.TopologySquare, algo: "wfc", width: 13, height: 11, label: "Wave Function Square"},
	{topology: maze.TopologySquare, algo: "recursive_division", width: 15, height: 11, label: "Chambered Square"},
	{topology: maze.TopologyHex, algo: "prim", width: 9, height: 7, label: "Honeycomb Prim"},
	{topology: maze.TopologyHex, algo: "wilson", width: 9, height: 7, label: "Honeycomb Wilson"},
	{topology: maze.TopologyHex, algo: "dfs", width: 9, height: 7, label: "Honeycomb Drift"},
	{topology: maze.TopologyPentagon, algo: "hunt_and_kill", width: 5, height: 4, label: "Cairo Courtyard"},
	{topology: maze.TopologyPentagon, algo: "kruskal", width: 5, height: 4, label: "Cairo Mosaic"},
	{topology: maze.TopologyTriangle, algo: "growing_tree", width: 8, height: 6, label: "Delta Growing Tree"},
	{topology: maze.TopologyTriangle, algo: "prim", width: 8, height: 6, label: "Delta Prim"},
	{topology: maze.TopologyPolar, algo: "wilson", width: 6, height: 6, label: "Concentric Wilson"},
	{topology: maze.TopologyPolar, algo: "kruskal", width: 6, height: 6, label: "Concentric Kruskal"},
	{topology: maze.TopologyCube3D, algo: "dfs", width: 4, height: 4, depth: 4, label: "Ascending Cube"},
	{topology: maze.TopologyCube3D, algo: "prim", width: 4, height: 4, depth: 4, label: "Branching Cube"},
	{topology: maze.TopologyHex3D, algo: "prim", width: 4, height: 3, depth: 3, label: "Honeycomb Tower"},
	{topology: maze.TopologyPolar3D, algo: "kruskal", width: 4, height: 4, depth: 3, label: "Cylindrical Tower"},
	{topology: maze.TopologyCube3D, algo: "knotted_corridor", width: 4, height: 4, depth: 4, label: "Knotted Cube"},
	{topology: maze.TopologyHex3D, algo: "knotted_corridor", width: 4, height: 3, depth: 3, label: "Knotted Honeycomb"},
	{topology: maze.TopologyHyper4D, algo: "honeycomb_24cell", width: 3, height: 3, depth: 3, sizeT: 3, label: "24-Cell Hypercube"},
	{topology: maze.TopologyHyper4D, algo: "hopf_fibration", width: 3, height: 3, depth: 3, sizeT: 3, label: "Hopf Tesseract"},
	{topology: maze.TopologyHyper4D, algo: "klein_bottle", width: 3, height: 3, depth: 3, sizeT: 3, label: "Klein Spacetime"},
}

// DailyConfig returns the deterministic Daily Labyrinth PuzzleSpec for dateStr
// (YYYY-MM-DD). If dateStr is empty, UTC today is used.
func DailyConfig(dateStr string) (PuzzleSpec, error) {
	if dateStr == "" {
		dateStr = time.Now().UTC().Format("2006-01-02")
	}
	if _, err := time.Parse("2006-01-02", dateStr); err != nil {
		return PuzzleSpec{}, fmt.Errorf("invalid date %q: expected YYYY-MM-DD", dateStr)
	}

	h := fnv.New64a()
	_, _ = h.Write([]byte("minotaur-daily-v1:" + dateStr))
	seed := h.Sum64()
	if seed == 0 {
		seed = 1
	}

	pick := dailyPool[int(seed%uint64(len(dailyPool)))]

	waystones := 0
	fogRadius := 0
	modRoll := (seed >> 16) % 10
	switch {
	case modRoll >= 8:
		waystones = 2
	case modRoll >= 5:
		waystones = 1
	}
	if modRoll == 3 || modRoll == 4 {
		fogRadius = 3
		if maze.Is3DTopology(pick.topology) || maze.Is4DTopology(pick.topology) {
			fogRadius = 2
		}
	}

	var mutators []string
	mutRoll := (seed >> 24) % 10
	switch {
	case mutRoll == 0 && fogRadius > 0 && waystones > 0:
		mutators = []string{MutatorPrismEchoes}
	case mutRoll == 1 && pick.algo != "weave":
		mutators = []string{MutatorLivingLabyrinth}
	case mutRoll == 2 && pick.algo != "weave":
		mutators = []string{MutatorCrumblingThread}
	case mutRoll == 3:
		mutators = []string{MutatorBlindCompass}
	case mutRoll == 4 && waystones > 0:
		mutators = []string{MutatorBlindCompass}
	}

	title := "Daily Labyrinth · " + dateStr
	desc := pick.label + " (" + pick.algo + ")"
	if waystones > 0 {
		desc += fmt.Sprintf(" · %d Waystones", waystones)
	}
	if fogRadius > 0 {
		desc += fmt.Sprintf(" · Lantern radius %d", fogRadius)
	}
	if len(mutators) > 0 {
		desc += fmt.Sprintf(" · %s", mutators[0])
	}

	return PuzzleSpec{
		ID:             "daily-" + dateStr,
		Title:          title,
		Description:    desc,
		Topology:       pick.topology,
		Algorithm:      pick.algo,
		Width:          pick.width,
		Height:         pick.height,
		Depth:          pick.depth,
		SizeT:          pick.sizeT,
		Seed:           seed,
		Date:           dateStr,
		PlayMode:       PlayModeTimeTrial,
		TrialRule:      TrialRuleZenPace,
		FirstMoveClock: true,
		WaystoneCount:  waystones,
		FogRadius:      fogRadius,
		AllowUndo:      true,
		Mutators:       mutators,
	}, nil
}

// GetStudiesCatalog returns the 4x4 Studies chapters and 4 curated 3-stage
// Flow Trial Series.
func GetStudiesCatalog() StudiesCatalog {
	return StudiesCatalog{
		Chapters: []StudyChapter{
			{
				ID:       "foundations",
				Numeral:  "I",
				Title:    "Foundations",
				Subtitle: "Classic square-grid textures and bridges",
				Studies: []PuzzleSpec{
					{
						ID:             "ch1-winding-rivers",
						Title:          "Winding Rivers",
						Description:    "Follow long, meditative corridors carved by depth-first search.",
						Topology:       maze.TopologySquare,
						Algorithm:      "dfs",
						Width:          13,
						Height:         11,
						Seed:           1001,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						AllowUndo:      true,
					},
					{
						ID:             "ch1-crystalline-unions",
						Title:          "Crystalline Unions",
						Description:    "Balanced forks and frequent turns from randomized Kruskal's algorithm.",
						Topology:       maze.TopologySquare,
						Algorithm:      "kruskal",
						Width:          13,
						Height:         11,
						Seed:           1002,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						AllowUndo:      true,
					},
					{
						ID:             "ch1-unbiased-threads",
						Title:          "Unbiased Threads",
						Description:    "A uniformly random spanning tree woven by Wilson's loop-erased walk.",
						Topology:       maze.TopologySquare,
						Algorithm:      "wilson",
						Width:          13,
						Height:         11,
						Seed:           1003,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						AllowUndo:      true,
					},
					{
						ID:             "ch1-over-and-under",
						Title:          "Over & Under",
						Description:    "Cross weave bridges to gather two Waystones before unlocking the Goal.",
						Topology:       maze.TopologySquare,
						Algorithm:      "weave",
						Width:          13,
						Height:         11,
						Seed:           1004,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						WaystoneCount:  2,
						AllowUndo:      true,
					},
				},
			},
			{
				ID:       "tessellations",
				Numeral:  "II",
				Title:    "Tessellations",
				Subtitle: "Hexagonal, pentagonal, triangular, and polar rhythms",
				Studies: []PuzzleSpec{
					{
						ID:             "ch2-honeycomb-drift",
						Title:          "Honeycomb Drift",
						Description:    "Six-neighbor hexagonal turns grown outward with Prim's frontier.",
						Topology:       maze.TopologyHex,
						Algorithm:      "prim",
						Width:          9,
						Height:         7,
						Seed:           2001,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						AllowUndo:      true,
					},
					{
						ID:             "ch2-cairo-courtyard",
						Title:          "Cairo Courtyard",
						Description:    "Asymmetric five-sided stonework traced by Hunt & Kill.",
						Topology:       maze.TopologyPentagon,
						Algorithm:      "hunt_and_kill",
						Width:          5,
						Height:         4,
						Seed:           2002,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						AllowUndo:      true,
					},
					{
						ID:             "ch2-delta-narrowing",
						Title:          "Delta Narrowing",
						Description:    "Crisp three-way triangular corridors carved by Growing Tree.",
						Topology:       maze.TopologyTriangle,
						Algorithm:      "growing_tree",
						Width:          8,
						Height:         6,
						Seed:           2003,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						AllowUndo:      true,
					},
					{
						ID:             "ch2-concentric-calm",
						Title:          "Concentric Calm",
						Description:    "Circular polar rings navigated from the center outward.",
						Topology:       maze.TopologyPolar,
						Algorithm:      "wilson",
						Width:          6,
						Height:         6,
						Seed:           2004,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						AllowUndo:      true,
					},
				},
			},
			{
				ID:       "route_memory",
				Numeral:  "III",
				Title:    "Route & Memory",
				Subtitle: "Waystones, soft lantern fog, and stitched zones",
				Studies: []PuzzleSpec{
					{
						ID:             "ch3-three-relics",
						Title:          "Three Relics",
						Description:    "Plan a short tour through three Waystones in a Wave Function maze.",
						Topology:       maze.TopologySquare,
						Algorithm:      "wfc",
						Width:          13,
						Height:         11,
						Seed:           3001,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						WaystoneCount:  3,
						AllowUndo:      true,
					},
					{
						ID:             "ch3-lantern-stacks",
						Title:          "Lantern in the Stacks",
						Description:    "Chart a hexagonal maze with a gentle lantern radius of three steps.",
						Topology:       maze.TopologyHex,
						Algorithm:      "dfs",
						Width:          9,
						Height:         7,
						Seed:           3002,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						FogRadius:      3,
						AllowUndo:      true,
					},
					{
						ID:             "ch3-the-collage",
						Title:          "The Collage",
						Description:    "Gather three Waystones across stitched Chaos patchwork regions.",
						Topology:       maze.TopologySquare,
						Algorithm:      "chaos",
						Width:          15,
						Height:         11,
						Seed:           3003,
						Chaos:          &maze.ChaosOptions{Layout: maze.ChaosLayoutPatchwork, Zones: 4},
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						WaystoneCount:  3,
						AllowUndo:      true,
					},
					{
						ID:             "ch3-blind-compass",
						Title:          "Blind Compass",
						Description:    "Follow polar arcs through soft fog to collect two Waystones.",
						Topology:       maze.TopologyPolar,
						Algorithm:      "kruskal",
						Width:          6,
						Height:         6,
						Seed:           3004,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						WaystoneCount:  2,
						FogRadius:      3,
						AllowUndo:      true,
					},
				},
			},
			{
				ID:       "higher_dimensions",
				Numeral:  "IV",
				Title:    "Higher Dimensions",
				Subtitle: "Vertical prisms and 4D spacetime lattices",
				Studies: []PuzzleSpec{
					{
						ID:             "ch4-ascending-shafts",
						Title:          "Ascending Shafts",
						Description:    "Step up and down between layers of a 4×4×4 cubic labyrinth.",
						Topology:       maze.TopologyCube3D,
						Algorithm:      "dfs",
						Width:          4,
						Height:         4,
						Depth:          4,
						Seed:           4001,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						AllowUndo:      true,
					},
					{
						ID:             "ch4-honeycomb-tower",
						Title:          "Honeycomb Tower",
						Description:    "Collect two Waystones across a stacked hexagonal prism.",
						Topology:       maze.TopologyHex3D,
						Algorithm:      "prim",
						Width:          4,
						Height:         3,
						Depth:          3,
						Seed:           4002,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						WaystoneCount:  2,
						AllowUndo:      true,
					},
					{
						ID:             "ch4-chrono-lattice",
						Title:          "Chrono Lattice",
						Description:    "Navigate space and time through a compact 3×3×3×3 hypercube.",
						Topology:       maze.TopologyHyper4D,
						Algorithm:      "dfs",
						Width:          3,
						Height:         3,
						Depth:          3,
						SizeT:          3,
						Seed:           4003,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						AllowUndo:      true,
					},
					{
						ID:             "ch4-cylindrical-lantern",
						Title:          "Cylindrical Lantern",
						Description:    "Climb a polar prism tower illuminated by a two-step lantern.",
						Topology:       maze.TopologyPolar3D,
						Algorithm:      "kruskal",
						Width:          4,
						Height:         4,
						Depth:          3,
						Seed:           4004,
						PlayMode:       PlayModeExplore,
						FirstMoveClock: true,
						FogRadius:      2,
						AllowUndo:      true,
					},
				},
			},
		},
		Series: []TrialSeriesSpec{
			{
				ID:          "morning_warmup",
				Title:       "Morning Warmup",
				Description: "Three gentle square runs that gradually widen.",
				Stages: []PuzzleSpec{
					{ID: "mw-1", Title: "Stage 1 · Square DFS", Topology: maze.TopologySquare, Algorithm: "dfs", Width: 11, Height: 9, Seed: 5101, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, AllowUndo: true},
					{ID: "mw-2", Title: "Stage 2 · Square Kruskal", Topology: maze.TopologySquare, Algorithm: "kruskal", Width: 15, Height: 11, Seed: 5102, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, AllowUndo: true},
					{ID: "mw-3", Title: "Stage 3 · Square Growing Tree", Topology: maze.TopologySquare, Algorithm: "growing_tree", Width: 19, Height: 13, Seed: 5103, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, AllowUndo: true},
				},
			},
			{
				ID:          "tessellation_tour",
				Title:       "Tessellation Tour",
				Description: "Transition from square tiles to honeycomb and polar rings.",
				Stages: []PuzzleSpec{
					{ID: "tt-1", Title: "Stage 1 · Square Wilson", Topology: maze.TopologySquare, Algorithm: "wilson", Width: 13, Height: 11, Seed: 5201, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, AllowUndo: true},
					{ID: "tt-2", Title: "Stage 2 · Hex Prim", Topology: maze.TopologyHex, Algorithm: "prim", Width: 10, Height: 8, Seed: 5202, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, AllowUndo: true},
					{ID: "tt-3", Title: "Stage 3 · Polar Wilson", Topology: maze.TopologyPolar, Algorithm: "wilson", Width: 6, Height: 6, Seed: 5203, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, AllowUndo: true},
				},
			},
			{
				ID:          "cartographers_route",
				Title:       "Cartographer's Route",
				Description: "Three Waystone tours culminating in woven overpasses.",
				Stages: []PuzzleSpec{
					{ID: "cr-1", Title: "Stage 1 · WFC (2 Waystones)", Topology: maze.TopologySquare, Algorithm: "wfc", Width: 13, Height: 11, Seed: 5301, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, WaystoneCount: 2, AllowUndo: true},
					{ID: "cr-2", Title: "Stage 2 · Hex Hunt & Kill (3 Waystones)", Topology: maze.TopologyHex, Algorithm: "hunt_and_kill", Width: 9, Height: 7, Seed: 5302, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, WaystoneCount: 3, AllowUndo: true},
					{ID: "cr-3", Title: "Stage 3 · Weave (2 Waystones)", Topology: maze.TopologySquare, Algorithm: "weave", Width: 13, Height: 11, Seed: 5303, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, WaystoneCount: 2, AllowUndo: true},
				},
			},
			{
				ID:          "dimension_ascent",
				Title:       "Dimension Ascent",
				Description: "Climb smoothly from 2D to 3D and into 4D spacetime.",
				Stages: []PuzzleSpec{
					{ID: "da-1", Title: "Stage 1 · Square DFS", Topology: maze.TopologySquare, Algorithm: "dfs", Width: 13, Height: 11, Seed: 5401, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, AllowUndo: true},
					{ID: "da-2", Title: "Stage 2 · Cube3D Prim", Topology: maze.TopologyCube3D, Algorithm: "prim", Width: 4, Height: 4, Depth: 4, Seed: 5402, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, AllowUndo: true},
					{ID: "da-3", Title: "Stage 3 · Hyper4D DFS", Topology: maze.TopologyHyper4D, Algorithm: "dfs", Width: 3, Height: 3, Depth: 3, SizeT: 3, Seed: 5403, PlayMode: PlayModeTimeTrial, TrialRule: TrialRuleZenPace, FirstMoveClock: true, AllowUndo: true},
				},
			},
		},
	}
}
