package maze

import "fmt"

// CellState classifies the visual state of a cell during maze generation playback.
// The frontend maps each numeric value to a distinct color so learners can see
// how the active algorithm reasons about unvisited, frontier, walk, and finalized cells.
type CellState uint8

const (
	StateUnvisited CellState = iota // Not yet touched by the algorithm (default background).
	StateVisited                    // Incorporated into the maze structure.
	StateFrontier                   // Candidate boundary cell (e.g., Prim's / Growing Tree frontier).
	StateWalk                       // Currently part of an active random walk (Wilson's / Aldous-Broder).
	StateActiveSet                  // Currently highlighted set/run (Eller's / Sidewinder / Recursive Division).
	StateHunt                       // Actively scanned during Hunt-and-Kill's hunt phase.
	StateFinalized                  // Permanently completed/backtracked cell (e.g., DFS backtrack).
)

// StepKind categorizes an atomic recorded operation for UI narration and playback styling.
type StepKind string

const (
	StepVisit      StepKind = "visit"
	StepCarve      StepKind = "carve"
	StepAddWall    StepKind = "add_wall"
	StepFrontier   StepKind = "frontier"
	StepWalk       StepKind = "walk"
	StepEraseLoop  StepKind = "erase_loop"
	StepCommitWalk StepKind = "commit_walk"
	StepHunt       StepKind = "hunt"
	StepBacktrack  StepKind = "backtrack"
	StepDivide     StepKind = "divide"
	StepComplete   StepKind = "complete"
)

// WallOp describes a symmetric wall mutation between two adjacent cells A and B.
// Action is either "carve" (remove wall) or "add" (erect wall).
type WallOp struct {
	A      Coord     `json:"a"`
	B      Coord     `json:"b"`
	Dir    Direction `json:"dir"`
	Action string    `json:"action"`
}

// CellMark updates the visual CellState of a single coordinate at a playback step.
type CellMark struct {
	X     int       `json:"x"`
	Y     int       `json:"y"`
	State CellState `json:"state"`
}

// Weave bridge mode flags for non-planar over/under intersections.
const (
	WeaveNone   uint8 = 0 // Normal planar cell.
	WeaveOverNS uint8 = 1 // North-South corridor passes OVER; East-West tunnels UNDER.
	WeaveOverEW uint8 = 2 // East-West corridor passes OVER; North-South tunnels UNDER.
)

// WeaveOp records placing an over/under bridge at cell (X, Y) during playback.
type WeaveOp struct {
	X    int   `json:"x"`
	Y    int   `json:"y"`
	Mode uint8 `json:"mode"`
}

// Step is a single deterministic frame in a maze generation trace.
// Playing all Steps forward from InitialWalls reproduces FinalWalls bit-for-bit.
type Step struct {
	Kind           StepKind       `json:"kind"`
	Message        string         `json:"message"`
	Active         *Coord         `json:"active,omitempty"`
	WallOp         *WallOp        `json:"wallOp,omitempty"`
	WallOps        []WallOp       `json:"wallOps,omitempty"`
	WeaveOp        *WeaveOp       `json:"weaveOp,omitempty"`
	Marks          []CellMark     `json:"marks,omitempty"`
	Highlight      []Coord        `json:"highlight,omitempty"`
	ActiveCell     *int           `json:"activeCell,omitempty"`
	EdgeOp         *EdgeOp        `json:"edgeOp,omitempty"`
	EdgeOps        []EdgeOp       `json:"edgeOps,omitempty"`
	CellMarks      []PolyCellMark `json:"cellMarks,omitempty"`
	HighlightCells []int          `json:"highlightCells,omitempty"`
}

// AlgorithmInfo holds human-readable educational metadata displayed in the UI
// so readers can compare how algorithms work and what visual biases they produce.
type AlgorithmInfo struct {
	ID                  string   `json:"id"`
	Name                string   `json:"name"`
	Category            string   `json:"category"`
	PersonalityTag      string   `json:"personalityTag,omitempty"`
	RecommendedTopology string   `json:"recommendedTopology,omitempty"`
	Summary             string   `json:"summary"`
	HowItWorks          string   `json:"howItWorks"`
	BiasAndTexture      string   `json:"biasAndTexture"`
	TimeComplexity      string   `json:"timeComplexity"`
	SpaceComplexity     string   `json:"spaceComplexity"`
	StartsOpen          bool     `json:"startsOpen"`
	GridOnly            bool     `json:"gridOnly,omitempty"`
	Imperfect           bool     `json:"imperfect,omitempty"`
	Weave               bool     `json:"weave,omitempty"`
	Chaos               bool     `json:"chaos,omitempty"`
	ChaosScope          string   `json:"chaosScope,omitempty"`
	MinDimension        int      `json:"minDimension,omitempty"`
	AllowedTopologies   []string `json:"allowedTopologies,omitempty"`
}

// SupportsTopology reports whether this algorithm can generate mazes on topo.
func (a AlgorithmInfo) SupportsTopology(topo TopologyInfo) bool {
	if a.GridOnly {
		return topo.ID == TopologySquare
	}
	if a.MinDimension > 0 && topo.Dimension < a.MinDimension {
		return false
	}
	if len(a.AllowedTopologies) > 0 {
		for _, id := range a.AllowedTopologies {
			if id == topo.ID {
				return true
			}
		}
		return false
	}
	return true
}

// ZoneInfo describes one regional partition inside a multi-algorithm maze (e.g., Chaos).
type ZoneInfo struct {
	ID            int    `json:"id"`
	AlgorithmID   string `json:"algorithmId"`
	AlgorithmName string `json:"algorithmName"`
	CellCount     int    `json:"cellCount"`
}

// GenerationResult bundles the initial state, full step-by-step replay trace,
// final wall layout, BFS distance field, and optimal solution path for one run.
type GenerationResult struct {
	Topology      string        `json:"topology"`
	Algorithm     AlgorithmInfo `json:"algorithm"`
	Width         int           `json:"width"`
	Height        int           `json:"height"`
	Depth         int           `json:"depth,omitempty"`
	SizeT         int           `json:"sizeT,omitempty"`
	Seed          uint64        `json:"seed"`
	InitialWalls  []uint8       `json:"initialWalls,omitempty"`
	InitialStates []CellState   `json:"initialStates,omitempty"`
	FinalWalls    []uint8       `json:"finalWalls,omitempty"`
	FinalWeave    []uint8       `json:"finalWeave,omitempty"`
	Poly          *PolyMazeData `json:"poly,omitempty"`
	Cube3D        *Cube3DData   `json:"cube3d,omitempty"`
	Hyper4D       *Hyper4DData  `json:"hyper4d,omitempty"`
	Steps         []Step        `json:"steps"`
	Start         Coord         `json:"start"`
	Goal          Coord         `json:"goal"`
	OptimalPath   []Coord       `json:"optimalPath,omitempty"`
	Distances     []int         `json:"distances,omitempty"`
	MaxDistance   int           `json:"maxDistance"`
	DeadEnds      int           `json:"deadEnds"`
	ChaosLayout   string        `json:"chaosLayout,omitempty"`
	Zones         []ZoneInfo    `json:"zones,omitempty"`
	CellZones     []int         `json:"cellZones,omitempty"`
}

// StepRecorder is a lightweight helper that appends Steps to a slice.
type StepRecorder struct {
	steps []Step
}

// NewStepRecorder returns a recorder pre-allocated with a small initial capacity.
func NewStepRecorder(capacity int) *StepRecorder {
	return &StepRecorder{
		steps: make([]Step, 0, capacity),
	}
}

// Record appends a Step to the trace.
func (r *StepRecorder) Record(step Step) {
	r.steps = append(r.steps, step)
}

// Len returns the number of recorded steps so far.
func (r *StepRecorder) Len() int {
	return len(r.steps)
}

// Steps returns the accumulated trace slice.
func (r *StepRecorder) Steps() []Step {
	return r.steps
}

// Mark is a convenience constructor for CellMark.
func Mark(c Coord, state CellState) CellMark {
	return CellMark{X: c.X, Y: c.Y, State: state}
}

// Ptr returns a heap-allocated copy of c for use in Step.Active.
func Ptr(c Coord) *Coord {
	cp := c
	return &cp
}

// IntPtr returns a heap-allocated copy of v for use in Step.ActiveCell.
func IntPtr(v int) *int {
	cp := v
	return &cp
}

// CarveOp constructs a symmetric "carve" WallOp between a and b in direction dir.
func CarveOp(a, b Coord, dir Direction) *WallOp {
	return &WallOp{A: a, B: b, Dir: dir, Action: "carve"}
}

// AddWallOp constructs a symmetric "add" WallOp between a and b in direction dir.
func AddWallOp(a, b Coord, dir Direction) *WallOp {
	return &WallOp{A: a, B: b, Dir: dir, Action: "add"}
}

// ReplayWalls applies every WallOp and WallOps entry in res.Steps onto a copy
// of res.InitialWalls. Tests use this to prove the animation trace stays
// bit-for-bit faithful to FinalWalls.
func ReplayWalls(res *GenerationResult) ([]uint8, error) {
	g, err := GridFromWalls(res.Width, res.Height, res.InitialWalls)
	if err != nil {
		return nil, err
	}
	applyOp := func(i int, op WallOp) error {
		switch op.Action {
		case "carve":
			n, ok := g.Carve(op.A, op.Dir)
			if !ok {
				return fmt.Errorf("step %d: invalid carve from %v dir %s", i, op.A, op.Dir)
			}
			if n != op.B {
				return fmt.Errorf("step %d: carve target mismatch: expected %v, got %v", i, op.B, n)
			}
		case "add":
			n, ok := g.AddWall(op.A, op.Dir)
			if !ok {
				return fmt.Errorf("step %d: invalid add wall from %v dir %s", i, op.A, op.Dir)
			}
			if n != op.B {
				return fmt.Errorf("step %d: add wall target mismatch: expected %v, got %v", i, op.B, n)
			}
		default:
			return fmt.Errorf("step %d: unknown wall action %q", i, op.Action)
		}
		return nil
	}

	for i, step := range res.Steps {
		if step.WallOp != nil {
			if err := applyOp(i, *step.WallOp); err != nil {
				return nil, err
			}
		}
		for _, op := range step.WallOps {
			if err := applyOp(i, op); err != nil {
				return nil, err
			}
		}
	}
	return g.Snapshot(), nil
}

// ReplayWeave reconstructs the final weave bridge layer by applying all WeaveOp steps.
func ReplayWeave(res *GenerationResult) ([]uint8, error) {
	out := make([]uint8, res.Width*res.Height)
	for i, step := range res.Steps {
		if step.WeaveOp == nil {
			continue
		}
		op := step.WeaveOp
		if op.X < 0 || op.X >= res.Width || op.Y < 0 || op.Y >= res.Height {
			return nil, fmt.Errorf("step %d: weave op out of bounds (%d, %d)", i, op.X, op.Y)
		}
		out[op.Y*res.Width+op.X] = op.Mode
	}
	return out, nil
}
