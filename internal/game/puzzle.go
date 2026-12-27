package game

import (
	"math"
	"slices"
	"time"

	"minotaur/internal/maze"
)

// Waystone is a relaxing optional-order relic placed on a distinct branch of
// the maze that must be gathered before the Goal unlocks.
type Waystone struct {
	ID        int           `json:"id"`
	Pos       maze.Coord    `json:"pos"`
	Cell      int           `json:"cell"`
	Pos3D     *maze.Coord3D `json:"pos3d,omitempty"`
	Pos4D     *maze.Coord4D `json:"pos4d,omitempty"`
	Collected bool          `json:"collected"`
}

// ParTargets defines the medal time thresholds for a maze run.
// LimitMs is non-zero only when TrialRule is "countdown".
type ParTargets struct {
	GoldMs   int64 `json:"goldMs"`
	SilverMs int64 `json:"silverMs"`
	BronzeMs int64 `json:"bronzeMs"`
	LimitMs  int64 `json:"limitMs,omitempty"`
}

// RunSummary captures the final statistics and medal evaluation when a run ends
// (either by solving the maze or hitting a countdown timeout).
type RunSummary struct {
	OptimalMoves     int          `json:"optimalMoves"`
	ActualMoves      int          `json:"actualMoves"`
	EfficiencyPct    float64      `json:"efficiencyPct"`
	Backtracks       int          `json:"backtracks"`
	HintsUsed        int          `json:"hintsUsed"`
	UndoCount        int          `json:"undoCount"`
	WaystonesTotal   int          `json:"waystonesTotal"`
	WaystonesFound   int          `json:"waystonesFound"`
	ElapsedMs        int64        `json:"elapsedMs"`
	Medal            string       `json:"medal"`
	Flawless         bool         `json:"flawless"`
	Par              ParTargets   `json:"par"`
	OptimalTourPath  []maze.Coord `json:"optimalTourPath,omitempty"`
	OptimalTourCells []int        `json:"optimalTourCells,omitempty"`
}

// HintResult describes the next logical step toward the nearest uncollected
// Waystone (or Goal once all Waystones are gathered).
type HintResult struct {
	TargetKind  string        `json:"targetKind"`
	Distance    int           `json:"distance"`
	NextPos     *maze.Coord   `json:"nextPos,omitempty"`
	NextCell    int           `json:"nextCell"`
	Direction   string        `json:"direction,omitempty"`
	TargetPos   *maze.Coord   `json:"targetPos,omitempty"`
	TargetCell  int           `json:"targetCell"`
	TargetPos3D *maze.Coord3D `json:"targetPos3d,omitempty"`
	TargetPos4D *maze.Coord4D `json:"targetPos4d,omitempty"`
	Player      PlayerState   `json:"player"`
}

// UndoResult reports whether a move was popped from the undo history.
type UndoResult struct {
	Undone bool        `json:"undone"`
	Player PlayerState `json:"player"`
}

type moveSnapshot struct {
	pos               maze.Coord
	posCell           int
	visitedLen        int
	visitedCellsLen   int
	waystoneCollected []bool
	backtracks        int
	moves             int
	turnCount         int
	lastEvent         string
}

func normalizeSpawnOptions(opts SpawnOptions) SpawnOptions {
	if opts.PlayMode == PlayModeTimeTrial {
		opts.Enemies = false
		opts.RPG = false
		opts.WideCorridors = false
		if opts.TrialRule == TrialRuleNone {
			opts.TrialRule = TrialRuleZenPace
		}
	}
	if opts.PlayMode == PlayModeExplore {
		opts.Enemies = false
		opts.RPG = false
	}
	if !opts.Enemies {
		opts.RPG = false
	}
	if opts.Enemies {
		opts.WaystoneCount = 0
		opts.FogRadius = 0
		opts.AllowUndo = false
	} else {
		if opts.WaystoneCount < 0 {
			opts.WaystoneCount = 0
		} else if opts.WaystoneCount > 4 {
			opts.WaystoneCount = 4
		}
		if opts.FogRadius != 0 {
			if opts.FogRadius < 2 {
				opts.FogRadius = 2
			} else if opts.FogRadius > 5 {
				opts.FogRadius = 5
			}
		}
	}
	if opts.TrialRule == TrialRuleCountdown {
		opts.AllowUndo = false
	}
	return opts
}

func round500(v float64) int64 {
	return int64(math.Round(v/500.0)) * 500
}

func computeParTargets(topology string, optMoves int, wide bool, fogRadius int, waystoneCount int, trialRule TrialRule) ParTargets {
	var perMove float64
	var buffer float64

	switch {
	case maze.Is4DTopology(topology):
		perMove = 950
		buffer = 6500
	case maze.Is3DTopology(topology):
		perMove = 700
		buffer = 4500
	case topology == maze.TopologySquare || topology == "":
		if wide {
			perMove = 240
		} else {
			perMove = 320
		}
		buffer = 2500
	default:
		perMove = 460
		buffer = 2500
	}

	raw := float64(max(0, optMoves))*perMove + buffer
	if fogRadius > 0 {
		raw *= 1.45
	}
	if waystoneCount > 0 {
		raw *= 1.0 + 0.08*float64(waystoneCount)
	}

	gold := round500(raw)
	if gold < 4000 {
		gold = 4000
	}
	silver := round500(float64(gold) * 1.45)
	bronze := round500(float64(gold) * 2.10)

	var limit int64
	if trialRule == TrialRuleCountdown {
		limit = bronze
	}
	return ParTargets{
		GoldMs:   gold,
		SilverMs: silver,
		BronzeMs: bronze,
		LimitMs:  limit,
	}
}

func countLogicalWeaveMoves(g *maze.Grid, weave []uint8, path []maze.Coord) int {
	if len(path) <= 1 {
		return 0
	}
	hasWeave := len(weave) == g.Width*g.Height
	moves := 0
	for i := 0; i < len(path)-1; {
		next := path[i+1]
		if hasWeave && weave[g.Index(next)] != maze.WeaveNone {
			moves++
			i += 2
		} else {
			moves++
			i++
		}
	}
	return moves
}

type gridBFSTree struct {
	dist   []int
	parent []int
	via    []int
}

func runGridLogicalBFS(g *maze.Grid, weave []uint8, origin maze.Coord) gridBFSTree {
	total := g.Width * g.Height
	dist := make([]int, total)
	parent := make([]int, total)
	via := make([]int, total)
	for i := range total {
		dist[i] = -1
		parent[i] = -1
		via[i] = -1
	}
	if !g.InBounds(origin) {
		return gridBFSTree{dist: dist, parent: parent, via: via}
	}
	oIdx := g.Index(origin)
	dist[oIdx] = 0
	queue := make([]maze.Coord, 0, min(total, 256))
	queue = append(queue, origin)
	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		cIdx := g.Index(cur)
		cd := dist[cIdx]
		for _, d := range maze.AllDirections {
			mid, next, ok := stepAcrossWeave(g, weave, cur, d)
			if !ok {
				continue
			}
			nIdx := g.Index(next)
			if dist[nIdx] != -1 {
				continue
			}
			dist[nIdx] = cd + 1
			parent[nIdx] = cIdx
			if mid != nil {
				via[nIdx] = g.Index(*mid)
			}
			queue = append(queue, next)
		}
	}
	return gridBFSTree{dist: dist, parent: parent, via: via}
}

func reconstructGridPath(g *maze.Grid, tree gridBFSTree, target maze.Coord) []maze.Coord {
	if !g.InBounds(target) {
		return nil
	}
	tIdx := g.Index(target)
	if tree.dist[tIdx] < 0 {
		return nil
	}
	path := make([]maze.Coord, 0, tree.dist[tIdx]+4)
	for idx := tIdx; idx != -1; idx = tree.parent[idx] {
		path = append(path, g.CoordAt(idx))
		if tree.via[idx] != -1 {
			path = append(path, g.CoordAt(tree.via[idx]))
		}
	}
	slices.Reverse(path)
	return path
}

func placeGridWaystones(g *maze.Grid, weave []uint8, start, goal maze.Coord, count int) []Waystone {
	if count <= 0 {
		return nil
	}
	total := g.Width * g.Height
	hasWeave := len(weave) == total

	startTree := runGridLogicalBFS(g, weave, start)
	goalTree := runGridLogicalBFS(g, weave, goal)

	minDist := make([]int, total)
	for i := range total {
		ds := startTree.dist[i]
		dg := goalTree.dist[i]
		if ds < 0 || dg < 0 {
			minDist[i] = -1
			continue
		}
		if ds < dg {
			minDist[i] = ds
		} else {
			minDist[i] = dg
		}
	}

	used := make([]bool, total)
	used[g.Index(start)] = true
	used[g.Index(goal)] = true

	waystones := make([]Waystone, 0, count)
	for k := 0; k < count; k++ {
		bestIdx := -1
		bestD := -1
		for idx := 0; idx < total; idx++ {
			if used[idx] || minDist[idx] < 0 {
				continue
			}
			if hasWeave && weave[idx] != maze.WeaveNone {
				continue
			}
			if minDist[idx] > bestD {
				bestD = minDist[idx]
				bestIdx = idx
			}
		}
		if bestIdx == -1 {
			break
		}
		used[bestIdx] = true
		c := g.CoordAt(bestIdx)
		waystones = append(waystones, Waystone{
			ID:        k + 1,
			Pos:       c,
			Cell:      bestIdx,
			Collected: false,
		})
		tree := runGridLogicalBFS(g, weave, c)
		for idx := 0; idx < total; idx++ {
			if tree.dist[idx] >= 0 && (minDist[idx] < 0 || tree.dist[idx] < minDist[idx]) {
				minDist[idx] = tree.dist[idx]
			}
		}
	}
	return waystones
}

func heldKarpOrder(dist [][]int, k int) (bestDist int, order []int) {
	if k == 0 {
		return dist[0][1], nil
	}
	full := 1 << k
	const inf = int(1e9)
	dp := make([][]int, full)
	prev := make([][]int, full)
	for m := range full {
		dp[m] = make([]int, k)
		prev[m] = make([]int, k)
		for i := range k {
			dp[m][i] = inf
			prev[m][i] = -1
		}
	}
	for i := range k {
		if dist[0][i+1] >= 0 {
			dp[1<<i][i] = dist[0][i+1]
		}
	}
	for mask := 1; mask < full; mask++ {
		for i := range k {
			if mask&(1<<i) == 0 || dp[mask][i] >= inf {
				continue
			}
			for j := range k {
				if mask&(1<<j) != 0 || dist[i+1][j+1] < 0 {
					continue
				}
				nm := mask | (1 << j)
				nd := dp[mask][i] + dist[i+1][j+1]
				if nd < dp[nm][j] {
					dp[nm][j] = nd
					prev[nm][j] = i
				}
			}
		}
	}
	bestDist = inf
	last := -1
	for i := range k {
		if dp[full-1][i] >= inf || dist[i+1][k+1] < 0 {
			continue
		}
		total := dp[full-1][i] + dist[i+1][k+1]
		if total < bestDist {
			bestDist = total
			last = i
		}
	}
	if last == -1 {
		return 0, nil
	}
	order = make([]int, k)
	mask := full - 1
	for pos := k - 1; pos >= 0; pos-- {
		order[pos] = last
		p := prev[mask][last]
		mask &^= 1 << last
		last = p
	}
	return bestDist, order
}

func computeGridTour(g *maze.Grid, weave []uint8, start, goal maze.Coord, waystones []Waystone) (int, []maze.Coord) {
	k := len(waystones)
	if k == 0 {
		tree := runGridLogicalBFS(g, weave, start)
		path := reconstructGridPath(g, tree, goal)
		d := tree.dist[g.Index(goal)]
		if d < 0 {
			d = 0
		}
		return d, path
	}

	nodes := make([]maze.Coord, k+2)
	nodes[0] = start
	for i, w := range waystones {
		nodes[i+1] = w.Pos
	}
	nodes[k+1] = goal

	trees := make([]gridBFSTree, k+1)
	dist := make([][]int, k+2)
	for i := range k + 2 {
		dist[i] = make([]int, k+2)
	}
	for i := 0; i <= k; i++ {
		trees[i] = runGridLogicalBFS(g, weave, nodes[i])
		for j := 0; j <= k+1; j++ {
			dist[i][j] = trees[i].dist[g.Index(nodes[j])]
		}
	}

	bestDist, order := heldKarpOrder(dist, k)
	if len(order) != k {
		tree := runGridLogicalBFS(g, weave, start)
		path := reconstructGridPath(g, tree, goal)
		return max(0, tree.dist[g.Index(goal)]), path
	}

	seq := make([]int, 0, k+2)
	seq = append(seq, 0)
	for _, wi := range order {
		seq = append(seq, wi+1)
	}
	seq = append(seq, k+1)

	var tour []maze.Coord
	for s := 0; s < len(seq)-1; s++ {
		u := seq[s]
		v := seq[s+1]
		seg := reconstructGridPath(g, trees[u], nodes[v])
		if len(seg) == 0 {
			continue
		}
		if s == 0 {
			tour = append(tour, seg...)
		} else {
			tour = append(tour, seg[1:]...)
		}
	}
	return bestDist, tour
}

type polyBFSTree struct {
	dist   []int
	parent []int
}

func runPolyBFS(g *maze.PolyGraph, origin int) polyBFSTree {
	total := len(g.Cells)
	dist := make([]int, total)
	parent := make([]int, total)
	for i := range total {
		dist[i] = -1
		parent[i] = -1
	}
	if origin < 0 || origin >= total {
		return polyBFSTree{dist: dist, parent: parent}
	}
	dist[origin] = 0
	queue := make([]int, 0, min(total, 256))
	queue = append(queue, origin)
	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		cd := dist[cur]
		for _, a := range g.Adj[cur] {
			if !g.Edges[a.EdgeID].Open || dist[a.Neighbor] != -1 {
				continue
			}
			dist[a.Neighbor] = cd + 1
			parent[a.Neighbor] = cur
			queue = append(queue, a.Neighbor)
		}
	}
	return polyBFSTree{dist: dist, parent: parent}
}

func reconstructPolyPath(tree polyBFSTree, target int) []int {
	if target < 0 || target >= len(tree.dist) || tree.dist[target] < 0 {
		return nil
	}
	path := make([]int, 0, tree.dist[target]+1)
	for idx := target; idx != -1; idx = tree.parent[idx] {
		path = append(path, idx)
	}
	slices.Reverse(path)
	return path
}

func placePolyWaystones(res *maze.GenerationResult, g *maze.PolyGraph, startCell, goalCell int, count int) []Waystone {
	if count <= 0 || g == nil {
		return nil
	}
	total := len(g.Cells)
	startTree := runPolyBFS(g, startCell)
	goalTree := runPolyBFS(g, goalCell)

	minDist := make([]int, total)
	for i := range total {
		ds := startTree.dist[i]
		dg := goalTree.dist[i]
		if ds < 0 || dg < 0 {
			minDist[i] = -1
			continue
		}
		if ds < dg {
			minDist[i] = ds
		} else {
			minDist[i] = dg
		}
	}

	used := make([]bool, total)
	if startCell >= 0 && startCell < total {
		used[startCell] = true
	}
	if goalCell >= 0 && goalCell < total {
		used[goalCell] = true
	}

	waystones := make([]Waystone, 0, count)
	for k := 0; k < count; k++ {
		bestCell := -1
		bestD := -1
		for cid := 0; cid < total; cid++ {
			if used[cid] || minDist[cid] < 0 {
				continue
			}
			if minDist[cid] > bestD {
				bestD = minDist[cid]
				bestCell = cid
			}
		}
		if bestCell == -1 {
			break
		}
		used[bestCell] = true
		w := Waystone{
			ID:        k + 1,
			Cell:      bestCell,
			Collected: false,
		}
		if res.Hyper4D != nil {
			c4 := maze.CellCoord4D(res.Hyper4D, bestCell)
			w.Pos4D = &c4
		} else if res.Cube3D != nil {
			c3 := maze.CellCoord3D(res.Cube3D, bestCell)
			w.Pos3D = &c3
		}
		waystones = append(waystones, w)

		tree := runPolyBFS(g, bestCell)
		for cid := 0; cid < total; cid++ {
			if tree.dist[cid] >= 0 && (minDist[cid] < 0 || tree.dist[cid] < minDist[cid]) {
				minDist[cid] = tree.dist[cid]
			}
		}
	}
	return waystones
}

func computePolyTour(g *maze.PolyGraph, startCell, goalCell int, waystones []Waystone) (int, []int) {
	k := len(waystones)
	if k == 0 {
		tree := runPolyBFS(g, startCell)
		path := reconstructPolyPath(tree, goalCell)
		return max(0, tree.dist[goalCell]), path
	}

	nodes := make([]int, k+2)
	nodes[0] = startCell
	for i, w := range waystones {
		nodes[i+1] = w.Cell
	}
	nodes[k+1] = goalCell

	trees := make([]polyBFSTree, k+1)
	dist := make([][]int, k+2)
	for i := range k + 2 {
		dist[i] = make([]int, k+2)
	}
	for i := 0; i <= k; i++ {
		trees[i] = runPolyBFS(g, nodes[i])
		for j := 0; j <= k+1; j++ {
			dist[i][j] = trees[i].dist[nodes[j]]
		}
	}

	bestDist, order := heldKarpOrder(dist, k)
	if len(order) != k {
		tree := runPolyBFS(g, startCell)
		path := reconstructPolyPath(tree, goalCell)
		return max(0, tree.dist[goalCell]), path
	}

	seq := make([]int, 0, k+2)
	seq = append(seq, 0)
	for _, wi := range order {
		seq = append(seq, wi+1)
	}
	seq = append(seq, k+1)

	var tour []int
	for s := 0; s < len(seq)-1; s++ {
		u := seq[s]
		v := seq[s+1]
		seg := reconstructPolyPath(trees[u], nodes[v])
		if len(seg) == 0 {
			continue
		}
		if s == 0 {
			tour = append(tour, seg...)
		} else {
			tour = append(tour, seg[1:]...)
		}
	}
	return bestDist, tour
}

func (s *Session) startClockOnFirstMoveLocked() {
	if !s.player.TimerStarted {
		s.startedAt = time.Now()
		s.player.TimerStarted = true
	}
}

func (s *Session) checkTimeoutLocked() bool {
	if s.player.TrialRule != TrialRuleCountdown || !s.player.TimerStarted {
		return false
	}
	if s.player.Solved || s.player.Defeated || s.player.TimedOut {
		return s.player.TimedOut
	}
	if s.player.Par == nil || s.player.Par.LimitMs <= 0 {
		return false
	}
	if time.Since(s.startedAt).Milliseconds() >= s.player.Par.LimitMs {
		s.player.TimedOut = true
		s.player.ElapsedMs = s.player.Par.LimitMs
		s.player.LastEvent = "Time's up! Press Retry (R) for another calm run."
		s.buildSummaryLocked()
		return true
	}
	return false
}

// CheckTimeout checks whether an active countdown run has expired and returns
// the latest player snapshot.
func (s *Session) CheckTimeout() PlayerState {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.player.Active && s.player.TimerStarted && !s.player.Solved && !s.player.Defeated && !s.player.TimedOut && !s.startedAt.IsZero() {
		s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
		s.checkTimeoutLocked()
	}
	return s.snapshotLocked()
}

func (s *Session) remainingWaystonesLocked() int {
	rem := 0
	for i := range s.player.Waystones {
		if !s.player.Waystones[i].Collected {
			rem++
		}
	}
	return rem
}

func (s *Session) pushHistoryLocked() {
	if !s.player.AllowUndo {
		return
	}
	ws := make([]bool, len(s.player.Waystones))
	for i := range s.player.Waystones {
		ws[i] = s.player.Waystones[i].Collected
	}
	s.history = append(s.history, moveSnapshot{
		pos:               s.player.Pos,
		posCell:           s.player.PosCell,
		visitedLen:        len(s.player.Visited),
		visitedCellsLen:   len(s.player.VisitedCells),
		waystoneCollected: ws,
		backtracks:        s.backtracks,
		moves:             s.player.Moves,
		turnCount:         s.turnCount,
		lastEvent:         s.player.LastEvent,
	})
}

func (s *Session) isVisitedGridLocked(c maze.Coord) bool {
	for _, v := range s.player.Visited {
		if v == c {
			return true
		}
	}
	return false
}

func (s *Session) isVisitedPolyLocked(cell int) bool {
	for _, v := range s.player.VisitedCells {
		if v == cell {
			return true
		}
	}
	return false
}

func (s *Session) recomputeFogLocked() {
	if s.player.FogRadius <= 0 {
		s.player.VisibleCells = nil
		s.player.RevealedCells = nil
		s.revealedSet = nil
		return
	}
	if s.revealedSet == nil {
		s.revealedSet = make(map[int]bool)
	}

	var visible []int
	if s.polyGraph != nil {
		dists := computeBoundedPolyDistances(s.polyGraph, s.player.PosCell, s.player.FogRadius)
		for cid, d := range dists {
			if d >= 0 && d <= s.player.FogRadius {
				visible = append(visible, cid)
				s.revealedSet[cid] = true
			}
		}
	} else {
		dists := computeBoundedDistances(s.playGrid, s.activeWeaveLocked(), s.player.Pos, s.player.FogRadius)
		for idx, d := range dists {
			if d >= 0 && d <= s.player.FogRadius {
				visible = append(visible, idx)
				s.revealedSet[idx] = true
			}
		}
	}

	slices.Sort(visible)
	revealed := make([]int, 0, len(s.revealedSet))
	for id := range s.revealedSet {
		revealed = append(revealed, id)
	}
	slices.Sort(revealed)

	s.player.VisibleCells = visible
	s.player.RevealedCells = revealed
}

func (s *Session) buildSummaryLocked() {
	opt := s.player.OptimalMoves
	actual := s.player.Moves
	var eff float64
	if opt == 0 && actual == 0 {
		eff = 100
	} else {
		eff = min(100, math.Round(1000*float64(opt)/float64(max(1, actual)))/10)
	}

	found := 0
	for _, w := range s.player.Waystones {
		if w.Collected {
			found++
		}
	}

	var par ParTargets
	if s.player.Par != nil {
		par = *s.player.Par
	}

	medal := "completed"
	switch {
	case s.player.TimedOut:
		medal = "timeout"
	case par.GoldMs > 0 && s.player.ElapsedMs <= par.GoldMs:
		medal = "gold"
	case par.SilverMs > 0 && s.player.ElapsedMs <= par.SilverMs:
		medal = "silver"
	case par.BronzeMs > 0 && s.player.ElapsedMs <= par.BronzeMs:
		medal = "bronze"
	}

	flawless := s.player.Solved && actual <= opt && s.player.HintsUsed == 0 && s.player.UndoCount == 0

	var tourPath []maze.Coord
	if len(s.optimalTourPath) > 0 {
		tourPath = make([]maze.Coord, len(s.optimalTourPath))
		copy(tourPath, s.optimalTourPath)
	}
	var tourCells []int
	if len(s.optimalTourCells) > 0 {
		tourCells = make([]int, len(s.optimalTourCells))
		copy(tourCells, s.optimalTourCells)
	}

	s.player.Summary = &RunSummary{
		OptimalMoves:     opt,
		ActualMoves:      actual,
		EfficiencyPct:    eff,
		Backtracks:       s.backtracks,
		HintsUsed:        s.player.HintsUsed,
		UndoCount:        s.player.UndoCount,
		WaystonesTotal:   len(s.player.Waystones),
		WaystonesFound:   found,
		ElapsedMs:        s.player.ElapsedMs,
		Medal:            medal,
		Flawless:         flawless,
		Par:              par,
		OptimalTourPath:  tourPath,
		OptimalTourCells: tourCells,
	}
}

// Undo pops the most recent valid move when Undo is enabled and the run is active.
func (s *Session) Undo() (UndoResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.player.Active {
		return UndoResult{}, ErrPlayerInactive
	}
	if !s.player.Solved && !s.player.Defeated && !s.player.TimedOut && s.player.TimerStarted && !s.startedAt.IsZero() {
		s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
		s.checkTimeoutLocked()
	}
	if !s.player.AllowUndo || s.player.Solved || s.player.Defeated || s.player.TimedOut || len(s.history) == 0 {
		return UndoResult{Undone: false, Player: s.snapshotLocked()}, nil
	}

	snap := s.history[len(s.history)-1]
	s.history = s.history[:len(s.history)-1]

	s.player.Pos = snap.pos
	s.player.PosCell = snap.posCell
	s.syncPos3DLocked()
	s.syncPos4DLocked()

	if snap.visitedLen <= len(s.player.Visited) {
		s.player.Visited = s.player.Visited[:snap.visitedLen]
	}
	if snap.visitedCellsLen <= len(s.player.VisitedCells) {
		s.player.VisitedCells = s.player.VisitedCells[:snap.visitedCellsLen]
	}
	for i := range s.player.Waystones {
		if i < len(snap.waystoneCollected) {
			s.player.Waystones[i].Collected = snap.waystoneCollected[i]
		}
	}
	s.backtracks = snap.backtracks
	s.player.Moves = snap.moves
	s.turnCount = snap.turnCount
	s.player.UndoCount++
	s.player.LastEvent = "Undid last move."
	s.recomputeFogLocked()

	return UndoResult{
		Undone: true,
		Player: s.snapshotLocked(),
	}, nil
}

// UseHint returns the next logical step toward the nearest uncollected Waystone
// (or the Goal if all Waystones are collected) and increments HintsUsed.
func (s *Session) UseHint() (HintResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.player.Active {
		return HintResult{}, ErrPlayerInactive
	}
	if !s.player.Solved && !s.player.Defeated && !s.player.TimedOut && s.player.TimerStarted && !s.startedAt.IsZero() {
		s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
		s.checkTimeoutLocked()
	}
	if s.player.Solved || s.player.Defeated || s.player.TimedOut {
		return HintResult{Player: s.snapshotLocked()}, nil
	}

	if s.polyGraph != nil {
		return s.usePolyHintLocked(), nil
	}
	return s.useGridHintLocked(), nil
}

func (s *Session) useGridHintLocked() HintResult {
	tree := runGridLogicalBFS(s.playGrid, s.activeWeaveLocked(), s.player.Pos)

	targetKind := "goal"
	targetPos := s.player.Goal
	bestDist := tree.dist[s.playGrid.Index(s.player.Goal)]

	foundWS := false
	for _, w := range s.player.Waystones {
		if w.Collected {
			continue
		}
		d := tree.dist[s.playGrid.Index(w.Pos)]
		if d >= 0 && (!foundWS || d < bestDist) {
			foundWS = true
			bestDist = d
			targetKind = "waystone"
			targetPos = w.Pos
		}
	}

	if bestDist < 0 {
		bestDist = 0
	}

	// Find first logical step from s.player.Pos toward targetPos in O(pathLen)
	// by walking the already-computed BFS parent tree backward.
	nextPos := s.player.Pos
	dirLabel := ""
	if bestDist > 0 {
		originIdx := s.playGrid.Index(s.player.Pos)
		curIdx := s.playGrid.Index(targetPos)
		for curIdx != -1 && tree.parent[curIdx] != -1 && tree.parent[curIdx] != originIdx {
			curIdx = tree.parent[curIdx]
		}
		if curIdx != -1 && tree.parent[curIdx] == originIdx {
			nextPos = s.playGrid.CoordAt(curIdx)
			for _, d := range maze.AllDirections {
				_, cand, ok := stepAcrossWeave(s.playGrid, s.activeWeaveLocked(), s.player.Pos, d)
				if ok && cand == nextPos {
					dirLabel = d.String()
					break
				}
			}
		}
	}

	s.player.HintsUsed++
	np := nextPos
	tp := targetPos
	return HintResult{
		TargetKind: targetKind,
		Distance:   bestDist,
		NextPos:    &np,
		NextCell:   s.playGrid.Index(nextPos),
		Direction:  dirLabel,
		TargetPos:  &tp,
		TargetCell: s.playGrid.Index(targetPos),
		Player:     s.snapshotLocked(),
	}
}

func (s *Session) usePolyHintLocked() HintResult {
	tree := runPolyBFS(s.polyGraph, s.player.PosCell)

	targetKind := "goal"
	targetCell := s.player.GoalCell
	bestDist := -1
	if targetCell >= 0 && targetCell < len(tree.dist) {
		bestDist = tree.dist[targetCell]
	}

	foundWS := false
	for _, w := range s.player.Waystones {
		if w.Collected {
			continue
		}
		if w.Cell < 0 || w.Cell >= len(tree.dist) {
			continue
		}
		d := tree.dist[w.Cell]
		if d >= 0 && (!foundWS || d < bestDist) {
			foundWS = true
			bestDist = d
			targetKind = "waystone"
			targetCell = w.Cell
		}
	}

	path := reconstructPolyPath(tree, targetCell)
	nextCell := s.player.PosCell
	if len(path) >= 2 {
		nextCell = path[1]
	}
	if bestDist < 0 {
		bestDist = 0
	}

	dirLabel := s.polyStepDirectionLabelLocked(s.player.PosCell, nextCell)

	var targetPos3D *maze.Coord3D
	var targetPos4D *maze.Coord4D
	if s.Result.Hyper4D != nil {
		c4 := maze.CellCoord4D(s.Result.Hyper4D, targetCell)
		targetPos4D = &c4
	} else if s.Result.Cube3D != nil {
		c3 := maze.CellCoord3D(s.Result.Cube3D, targetCell)
		targetPos3D = &c3
	}

	s.player.HintsUsed++
	return HintResult{
		TargetKind:  targetKind,
		Distance:    bestDist,
		NextCell:    nextCell,
		Direction:   dirLabel,
		TargetCell:  targetCell,
		TargetPos3D: targetPos3D,
		TargetPos4D: targetPos4D,
		Player:      s.snapshotLocked(),
	}
}

func (s *Session) polyStepDirectionLabelLocked(fromCell, toCell int) string {
	if fromCell == toCell {
		return ""
	}
	if s.Result.Hyper4D != nil {
		h4 := s.Result.Hyper4D
		a := maze.CellCoord4D(h4, fromCell)
		b := maze.CellCoord4D(h4, toCell)
		switch {
		case b.T == a.T+1:
			return "future"
		case b.T == a.T-1:
			return "past"
		case b.Z == a.Z+1:
			return "up"
		case b.Z == a.Z-1:
			return "down"
		}
		if h4.BasePoly == nil {
			switch {
			case b.X == a.X+1:
				return "east"
			case b.X == a.X-1:
				return "west"
			case b.Y == a.Y+1:
				return "south"
			case b.Y == a.Y-1:
				return "north"
			}
		}
		return ""
	}
	if s.Result.Cube3D != nil {
		c3 := s.Result.Cube3D
		a := maze.CellCoord3D(c3, fromCell)
		b := maze.CellCoord3D(c3, toCell)
		switch {
		case b.Z == a.Z+1:
			return "up"
		case b.Z == a.Z-1:
			return "down"
		}
		if c3.BasePoly == nil {
			switch {
			case b.X == a.X+1:
				return "east"
			case b.X == a.X-1:
				return "west"
			case b.Y == a.Y+1:
				return "south"
			case b.Y == a.Y-1:
				return "north"
			}
		}
		return ""
	}
	return ""
}
