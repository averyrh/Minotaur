package game

import (
	"errors"
	"fmt"
	"math"
	"math/rand/v2"
	"time"

	"minotaur/internal/maze"
)

func graphMeta(res *maze.GenerationResult) (startCell, goalCell int, optimalCells, cellDistances []int, ok bool) {
	if res == nil {
		return 0, 0, nil, nil, false
	}
	if res.Hyper4D != nil {
		return res.Hyper4D.StartCell, res.Hyper4D.GoalCell, res.Hyper4D.OptimalCells, res.Hyper4D.CellDistances, true
	}
	if res.Cube3D != nil {
		return res.Cube3D.StartCell, res.Cube3D.GoalCell, res.Cube3D.OptimalCells, res.Cube3D.CellDistances, true
	}
	if res.Poly != nil {
		return res.Poly.StartCell, res.Poly.GoalCell, res.Poly.OptimalCells, res.Poly.CellDistances, true
	}
	return 0, 0, nil, nil, false
}

func (s *Session) syncPos3DLocked() {
	if s.Result == nil || s.Result.Cube3D == nil {
		return
	}
	c := maze.CellCoord3D(s.Result.Cube3D, s.player.PosCell)
	s.player.Pos3D = &c
}

func (s *Session) syncPos4DLocked() {
	if s.Result == nil || s.Result.Hyper4D == nil {
		return
	}
	c := maze.CellCoord4D(s.Result.Hyper4D, s.player.PosCell)
	s.player.Pos4D = &c
}

func dirTo3D(dir maze.Direction) (maze.Direction3D, bool) {
	switch dir {
	case maze.North:
		return maze.Dir3North, true
	case maze.East:
		return maze.Dir3East, true
	case maze.South:
		return maze.Dir3South, true
	case maze.West:
		return maze.Dir3West, true
	default:
		return 0, false
	}
}

func dirTo4D(dir maze.Direction) (maze.Direction4D, bool) {
	switch dir {
	case maze.North:
		return maze.Dir4North, true
	case maze.East:
		return maze.Dir4East, true
	case maze.South:
		return maze.Dir4South, true
	case maze.West:
		return maze.Dir4West, true
	default:
		return 0, false
	}
}

func (s *Session) spawnPolyLocked(opts SpawnOptions) {
	opts.WideCorridors = false

	// Rebuild polyGraph from original Result if a previous Living Labyrinth run mutated edges.
	if s.player.MutationCount > 0 {
		if s.Result.Hyper4D != nil {
			s.polyGraph = maze.PolyGraphFromHyper4D(s.Result.Hyper4D)
		} else if s.Result.Cube3D != nil {
			s.polyGraph = maze.PolyGraphFromCube3D(s.Result.Cube3D)
		} else if s.Result.Poly != nil {
			s.polyGraph = maze.PolyGraphFromData(s.Result.Poly)
		}
	}

	s.rng = rand.New(rand.NewPCG(s.Result.Seed^0x517cc1b727220a95, s.Result.Seed+1))
	s.turnCount = 0
	s.nextPotionID = 0
	s.history = nil
	s.backtracks = 0
	s.revealedSet = nil
	s.sealedSet = nil
	s.optimalTourPath = nil

	mutators, mutSet := normalizeMutators(opts.Mutators)
	s.mutatorSet = mutSet

	timerStarted := true
	if opts.FirstMoveClock {
		s.startedAt = time.Time{}
		timerStarted = false
	} else {
		s.startedAt = time.Now()
	}

	startCell, goalCell, _, _, _ := graphMeta(s.Result)

	enemies := []Enemy{}
	if opts.Enemies {
		enemies = spawnPolyEnemies(s.Result, s.rng)
		if shouldSpawnGuardian(opts, len(s.polyGraph.Cells)) {
			enemies = spawnPolyGuardian(s.polyGraph, startCell, goalCell, enemies)
		}
	}

	waystones := placePolyWaystones(s.Result, s.polyGraph, startCell, goalCell, opts.WaystoneCount)
	optMoves, tourCells := computePolyTour(s.polyGraph, startCell, goalCell, waystones)
	s.optimalTourCells = tourCells

	par := computeParTargets(s.Result.Topology, optMoves, false, opts.FogRadius, len(waystones), opts.TrialRule)

	p := PlayerState{
		Active:         true,
		Topology:       s.Result.Topology,
		PosCell:        startCell,
		StartCell:      startCell,
		GoalCell:       goalCell,
		VisitedCells:   []int{startCell},
		Visited:        []maze.Coord{},
		Moves:          0,
		Solved:         startCell == goalCell,
		Defeated:       false,
		ElapsedMs:      0,
		EnemiesEnabled: opts.Enemies,
		RPGEnabled:     opts.RPG,
		WideCorridors:  false,
		PlayScale:      1,
		OptimalMoves:   optMoves,
		Enemies:        enemies,
		Potions:        []Potion{},
		PlayMode:       opts.PlayMode,
		TrialRule:      opts.TrialRule,
		FirstMoveClock: opts.FirstMoveClock,
		TimerStarted:   timerStarted,
		TimedOut:       false,
		Par:            &par,
		Waystones:      waystones,
		FogRadius:      opts.FogRadius,
		AllowUndo:      opts.AllowUndo,
		HintsUsed:      0,
		UndoCount:      0,
		Mutators:       mutators,
		GoalHidden:     mutSet != nil && mutSet[MutatorBlindCompass] && startCell != goalCell,
	}
	if s.Result.Hyper4D != nil {
		w, h, d, sizeT := s.Result.Hyper4D.Width, s.Result.Hyper4D.Height, s.Result.Hyper4D.Depth, s.Result.Hyper4D.SizeT
		start4 := maze.CellCoord4D(s.Result.Hyper4D, startCell)
		goal4 := maze.CellCoord4D(s.Result.Hyper4D, goalCell)
		pos4 := start4
		p.Pos4D = &pos4
		p.Start4D = &start4
		p.Goal4D = &goal4
		p.PlayWidth = w
		p.PlayHeight = h
		p.PlayDepth = d
		p.PlaySizeT = sizeT
	} else if s.Result.Cube3D != nil {
		w, h, d := s.Result.Cube3D.Width, s.Result.Cube3D.Height, s.Result.Cube3D.Depth
		start3 := maze.CellCoord3D(s.Result.Cube3D, startCell)
		goal3 := maze.CellCoord3D(s.Result.Cube3D, goalCell)
		pos3 := start3
		p.Pos3D = &pos3
		p.Start3D = &start3
		p.Goal3D = &goal3
		p.PlayWidth = w
		p.PlayHeight = h
		p.PlayDepth = d
	}
	if opts.RPG {
		applyCarryStatsLocked(&p, opts)
	}
	s.player = p
	s.syncPos3DLocked()
	s.syncPos4DLocked()
	s.recomputeFogLocked()
	if s.player.Solved {
		s.buildSummaryLocked()
	}
	if opts.RPG {
		initPotions := max(2, min(4, len(enemies)/2))
		s.spawnPolyPotionsLocked(initPotions)
	}
}

func spawnPolyEnemies(res *maze.GenerationResult, rng *rand.Rand) []Enemy {
	startCell, goalCell, _, cellDistances, ok := graphMeta(res)
	if !ok {
		return []Enemy{}
	}
	total := 0
	if res.Hyper4D != nil {
		if res.Hyper4D.BasePoly != nil {
			total = res.Hyper4D.LayerCells * res.Hyper4D.Depth * res.Hyper4D.SizeT
		} else {
			total = res.Hyper4D.Width * res.Hyper4D.Height * res.Hyper4D.Depth * res.Hyper4D.SizeT
		}
	} else if res.Cube3D != nil {
		if res.Cube3D.BasePoly != nil {
			total = res.Cube3D.LayerCells * res.Cube3D.Depth
		} else {
			total = res.Cube3D.Width * res.Cube3D.Height * res.Cube3D.Depth
		}
	} else if res.Poly != nil {
		total = len(res.Poly.Cells)
	}
	targetCount := total / 28
	if targetCount < 3 {
		targetCount = 3
	}
	if targetCount > 18 {
		targetCount = 18
	}

	collect := func(minDist int) []int {
		out := make([]int, 0, total)
		for cid := 0; cid < total; cid++ {
			if cid == startCell || cid == goalCell {
				continue
			}
			if cid < len(cellDistances) && cellDistances[cid] >= minDist {
				out = append(out, cid)
			}
		}
		return out
	}

	candidates := collect(3)
	if len(candidates) < targetCount {
		candidates = collect(2)
	}
	rng.Shuffle(len(candidates), func(i, j int) {
		candidates[i], candidates[j] = candidates[j], candidates[i]
	})
	if len(candidates) > targetCount {
		candidates = candidates[:targetCount]
	}

	maxDist := res.MaxDistance
	if maxDist < 1 {
		maxDist = 1
	}

	type placement struct {
		cell int
		dist int
		kind EnemyKind
	}
	placements := make([]placement, 0, len(candidates))
	hasBrute, hasStalker := false, false
	for _, cid := range candidates {
		d := 0
		if cid < len(cellDistances) {
			d = cellDistances[cid]
		}
		ratio := float64(d) / float64(maxDist)
		kind := EnemyScout
		switch {
		case ratio >= 0.68:
			kind = EnemyStalker
			hasStalker = true
		case ratio >= 0.38:
			kind = EnemyBrute
			hasBrute = true
		}
		placements = append(placements, placement{cell: cid, dist: d, kind: kind})
	}

	if len(placements) >= 4 {
		deepestIdx := 0
		secondIdx := -1
		for i := 1; i < len(placements); i++ {
			if placements[i].dist > placements[deepestIdx].dist {
				secondIdx = deepestIdx
				deepestIdx = i
			} else if secondIdx == -1 || placements[i].dist > placements[secondIdx].dist {
				secondIdx = i
			}
		}
		if !hasStalker {
			placements[deepestIdx].kind = EnemyStalker
		}
		if !hasBrute && secondIdx >= 0 && secondIdx != deepestIdx && placements[secondIdx].kind == EnemyScout {
			placements[secondIdx].kind = EnemyBrute
		}
	}

	enemies := make([]Enemy, len(placements))
	for i, pl := range placements {
		e := newEnemy(i+1, pl.kind, maze.Coord{})
		e.Cell = pl.cell
		e.prevCell = pl.cell
		enemies[i] = e
	}
	return enemies
}

func (s *Session) resolvePrismPlanarDirectionLocked(curCell int, dir maze.Direction, sameLayerFn func(neighbor int) bool) (int, bool) {
	dx, dy := dir.Delta()
	tx := float64(dx)
	ty := float64(dy)
	cur := s.polyGraph.Cells[curCell].Center

	bestCell := -1
	bestDot := 0.30 // ~72° cone so every angled hex/pentagon/triangle/polar passage is reachable.
	for _, a := range s.polyGraph.Adj[curCell] {
		if !s.polyGraph.Edges[a.EdgeID].Open {
			continue
		}
		if sameLayerFn != nil && !sameLayerFn(a.Neighbor) {
			continue
		}
		nCenter := s.polyGraph.Cells[a.Neighbor].Center
		vx := nCenter.X - cur.X
		vy := nCenter.Y - cur.Y
		norm := math.Hypot(vx, vy)
		if norm == 0 {
			continue
		}
		dot := (vx/norm)*tx + (vy/norm)*ty
		if dot > bestDot {
			bestDot = dot
			bestCell = a.Neighbor
		}
	}
	return bestCell, bestCell != -1
}

func (s *Session) resolvePolyDirectionLocked(curCell int, dir maze.Direction) (int, bool) {
	return s.resolvePrismPlanarDirectionLocked(curCell, dir, nil)
}

func (s *Session) movePolyDirLocked(dir maze.Direction) (MoveResult, error) {
	nextCell, ok := s.resolvePolyDirectionLocked(s.player.PosCell, dir)
	if !ok {
		return MoveResult{
			Moved:     false,
			Blocked:   true,
			Direction: dir.String(),
			Player:    s.snapshotLocked(),
		}, nil
	}
	return s.stepPlayerToPolyCellLocked(nextCell, dir.String())
}

// Move3D attempts to advance the player one cell in a 3D cubic lattice direction.
func (s *Session) Move3D(dir maze.Direction3D) (MoveResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.player.Active {
		return MoveResult{}, ErrPlayerInactive
	}
	if s.Result == nil || s.Result.Cube3D == nil {
		return MoveResult{}, errors.New("move3d only applies to cube3d mazes")
	}

	if !s.player.Solved && !s.player.Defeated && !s.player.TimedOut && s.player.TimerStarted && !s.startedAt.IsZero() {
		s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
		if s.checkTimeoutLocked() {
			return MoveResult{
				Moved:     false,
				Blocked:   false,
				Direction: dir.String(),
				Player:    s.snapshotLocked(),
			}, nil
		}
	}
	if s.player.Solved || s.player.Defeated || s.player.TimedOut {
		return MoveResult{
			Moved:     false,
			Blocked:   false,
			Direction: dir.String(),
			Player:    s.snapshotLocked(),
		}, nil
	}

	s.player.LastEvent = ""
	return s.move3DLocked(dir)
}

func (s *Session) move3DLocked(dir maze.Direction3D) (MoveResult, error) {
	c3 := s.Result.Cube3D
	cur := maze.CellCoord3D(c3, s.player.PosCell)
	if c3.BasePoly != nil {
		if dir == maze.Dir3Up || dir == maze.Dir3Down {
			dz := 1
			if dir == maze.Dir3Down {
				dz = -1
			}
			targetZ := cur.Z + dz
			if targetZ < 0 || targetZ >= c3.Depth {
				return MoveResult{
					Moved:     false,
					Blocked:   true,
					Direction: dir.String(),
					Player:    s.snapshotLocked(),
				}, nil
			}
			nextCell := targetZ*c3.LayerCells + cur.X
			open := false
			for _, a := range s.polyGraph.Adj[s.player.PosCell] {
				if a.Neighbor == nextCell && s.polyGraph.Edges[a.EdgeID].Open {
					open = true
					break
				}
			}
			if !open {
				return MoveResult{
					Moved:     false,
					Blocked:   true,
					Direction: dir.String(),
					Player:    s.snapshotLocked(),
				}, nil
			}
			return s.stepPlayerToPolyCellLocked(nextCell, dir.String())
		}

		var planarDir maze.Direction
		switch dir {
		case maze.Dir3North:
			planarDir = maze.North
		case maze.Dir3East:
			planarDir = maze.East
		case maze.Dir3South:
			planarDir = maze.South
		case maze.Dir3West:
			planarDir = maze.West
		}
		nextCell, ok := s.resolvePrismPlanarDirectionLocked(s.player.PosCell, planarDir, func(nb int) bool {
			return maze.CellCoord3D(c3, nb).Z == cur.Z
		})
		if !ok {
			return MoveResult{
				Moved:     false,
				Blocked:   true,
				Direction: dir.String(),
				Player:    s.snapshotLocked(),
			}, nil
		}
		return s.stepPlayerToPolyCellLocked(nextCell, dir.String())
	}

	dx, dy, dz := dir.Delta()
	nx, ny, nz := cur.X+dx, cur.Y+dy, cur.Z+dz
	if nx < 0 || nx >= c3.Width || ny < 0 || ny >= c3.Height || nz < 0 || nz >= c3.Depth {
		return MoveResult{
			Moved:     false,
			Blocked:   true,
			Direction: dir.String(),
			Player:    s.snapshotLocked(),
		}, nil
	}

	nextCell := maze.CellIndex3D(nx, ny, nz, c3.Width, c3.Height)
	open := false
	for _, a := range s.polyGraph.Adj[s.player.PosCell] {
		if a.Neighbor == nextCell && s.polyGraph.Edges[a.EdgeID].Open {
			open = true
			break
		}
	}
	if !open {
		return MoveResult{
			Moved:     false,
			Blocked:   true,
			Direction: dir.String(),
			Player:    s.snapshotLocked(),
		}, nil
	}

	return s.stepPlayerToPolyCellLocked(nextCell, dir.String())
}

// Move4D attempts to advance the player one cell in a 4D spacetime hypercube direction.
func (s *Session) Move4D(dir maze.Direction4D) (MoveResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.player.Active {
		return MoveResult{}, ErrPlayerInactive
	}
	if s.Result == nil || s.Result.Hyper4D == nil {
		return MoveResult{}, errors.New("move4d only applies to hyper4d mazes")
	}

	if !s.player.Solved && !s.player.Defeated && !s.player.TimedOut && s.player.TimerStarted && !s.startedAt.IsZero() {
		s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
		if s.checkTimeoutLocked() {
			return MoveResult{
				Moved:     false,
				Blocked:   false,
				Direction: dir.String(),
				Player:    s.snapshotLocked(),
			}, nil
		}
	}
	if s.player.Solved || s.player.Defeated || s.player.TimedOut {
		return MoveResult{
			Moved:     false,
			Blocked:   false,
			Direction: dir.String(),
			Player:    s.snapshotLocked(),
		}, nil
	}

	s.player.LastEvent = ""
	return s.move4DLocked(dir)
}

func (s *Session) move4DLocked(dir maze.Direction4D) (MoveResult, error) {
	h4 := s.Result.Hyper4D
	cur := maze.CellCoord4D(h4, s.player.PosCell)
	if h4.BasePoly != nil {
		switch dir {
		case maze.Dir4Up, maze.Dir4Down:
			dz := 1
			if dir == maze.Dir4Down {
				dz = -1
			}
			targetZ := cur.Z + dz
			if targetZ < 0 || targetZ >= h4.Depth {
				return MoveResult{
					Moved:     false,
					Blocked:   true,
					Direction: dir.String(),
					Player:    s.snapshotLocked(),
				}, nil
			}
			nextCell := (cur.T*h4.Depth+targetZ)*h4.LayerCells + cur.X
			open := false
			for _, a := range s.polyGraph.Adj[s.player.PosCell] {
				if a.Neighbor == nextCell && s.polyGraph.Edges[a.EdgeID].Open {
					open = true
					break
				}
			}
			if !open {
				return MoveResult{
					Moved:     false,
					Blocked:   true,
					Direction: dir.String(),
					Player:    s.snapshotLocked(),
				}, nil
			}
			return s.stepPlayerToPolyCellLocked(nextCell, dir.String())

		case maze.Dir4Future, maze.Dir4Past:
			dt := 1
			if dir == maze.Dir4Past {
				dt = -1
			}
			targetT := cur.T + dt
			if targetT < 0 || targetT >= h4.SizeT {
				return MoveResult{
					Moved:     false,
					Blocked:   true,
					Direction: dir.String(),
					Player:    s.snapshotLocked(),
				}, nil
			}
			nextCell := (targetT*h4.Depth+cur.Z)*h4.LayerCells + cur.X
			open := false
			for _, a := range s.polyGraph.Adj[s.player.PosCell] {
				if a.Neighbor == nextCell && s.polyGraph.Edges[a.EdgeID].Open {
					open = true
					break
				}
			}
			if !open {
				return MoveResult{
					Moved:     false,
					Blocked:   true,
					Direction: dir.String(),
					Player:    s.snapshotLocked(),
				}, nil
			}
			return s.stepPlayerToPolyCellLocked(nextCell, dir.String())
		}

		var planarDir maze.Direction
		switch dir {
		case maze.Dir4North:
			planarDir = maze.North
		case maze.Dir4East:
			planarDir = maze.East
		case maze.Dir4South:
			planarDir = maze.South
		case maze.Dir4West:
			planarDir = maze.West
		}
		nextCell, ok := s.resolvePrismPlanarDirectionLocked(s.player.PosCell, planarDir, func(nb int) bool {
			nc := maze.CellCoord4D(h4, nb)
			return nc.Z == cur.Z && nc.T == cur.T
		})
		if !ok {
			return MoveResult{
				Moved:     false,
				Blocked:   true,
				Direction: dir.String(),
				Player:    s.snapshotLocked(),
			}, nil
		}
		return s.stepPlayerToPolyCellLocked(nextCell, dir.String())
	}

	dx, dy, dz, dt := dir.Delta()
	nx, ny, nz, nt := cur.X+dx, cur.Y+dy, cur.Z+dz, cur.T+dt
	if nx < 0 || nx >= h4.Width || ny < 0 || ny >= h4.Height || nz < 0 || nz >= h4.Depth || nt < 0 || nt >= h4.SizeT {
		return MoveResult{
			Moved:     false,
			Blocked:   true,
			Direction: dir.String(),
			Player:    s.snapshotLocked(),
		}, nil
	}

	nextCell := maze.CellIndex4D(nx, ny, nz, nt, h4.Width, h4.Height, h4.Depth)
	open := false
	for _, a := range s.polyGraph.Adj[s.player.PosCell] {
		if a.Neighbor == nextCell && s.polyGraph.Edges[a.EdgeID].Open {
			open = true
			break
		}
	}
	if !open {
		return MoveResult{
			Moved:     false,
			Blocked:   true,
			Direction: dir.String(),
			Player:    s.snapshotLocked(),
		}, nil
	}

	return s.stepPlayerToPolyCellLocked(nextCell, dir.String())
}

// MoveToCell attempts to move the player directly to an adjacent open polygonal
// cell (used by click-to-move on non-grid canvases).
func (s *Session) MoveToCell(targetCell int) (MoveResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.player.Active {
		return MoveResult{}, ErrPlayerInactive
	}
	if s.polyGraph == nil {
		return MoveResult{}, fmt.Errorf("move-cell only applies to non-grid topologies")
	}
	if !s.player.Solved && !s.player.Defeated && !s.player.TimedOut && s.player.TimerStarted && !s.startedAt.IsZero() {
		s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
		if s.checkTimeoutLocked() {
			return MoveResult{
				Moved:     false,
				Blocked:   false,
				Direction: "cell",
				Player:    s.snapshotLocked(),
			}, nil
		}
	}
	if s.player.Solved || s.player.Defeated || s.player.TimedOut {
		return MoveResult{
			Moved:     false,
			Blocked:   false,
			Direction: "cell",
			Player:    s.snapshotLocked(),
		}, nil
	}
	s.player.LastEvent = ""

	valid := false
	for _, a := range s.polyGraph.Adj[s.player.PosCell] {
		if a.Neighbor == targetCell && s.polyGraph.Edges[a.EdgeID].Open {
			valid = true
			break
		}
	}
	if !valid {
		return MoveResult{
			Moved:     false,
			Blocked:   true,
			Direction: "cell",
			Player:    s.snapshotLocked(),
		}, nil
	}

	return s.stepPlayerToPolyCellLocked(targetCell, "cell")
}

func (s *Session) findLivingPolyEnemyLocked(cellID int) int {
	for i := range s.player.Enemies {
		if s.player.Enemies[i].Alive && s.player.Enemies[i].Cell == cellID {
			return i
		}
	}
	return -1
}

func (s *Session) stepPlayerToPolyCellLocked(nextCell int, dirLabel string) (MoveResult, error) {
	if s.isSealedCellLocked(nextCell) {
		return MoveResult{
			Moved:     false,
			Blocked:   true,
			Direction: dirLabel,
			Player:    s.snapshotLocked(),
		}, nil
	}
	if enemyIdx := s.findLivingPolyEnemyLocked(nextCell); enemyIdx != -1 {
		s.startClockOnFirstMoveLocked()
		s.player.Moves++
		s.turnCount++
		e := &s.player.Enemies[enemyIdx]
		label := e.Kind.displayName()

		if !s.player.RPGEnabled {
			s.player.Defeated = true
			if !s.startedAt.IsZero() {
				s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
			}
			s.player.LastEvent = fmt.Sprintf("Caught by a %s! Press Respawn (R) to try again.", label)
			return MoveResult{Moved: false, Combat: true, Direction: dirLabel, Player: s.snapshotLocked()}, nil
		}

		enemyID := e.ID
		e.HP -= s.player.Attack
		if e.HP <= 0 {
			e.HP = 0
			e.Alive = false
			e.Alert = false
			s.player.EnemiesDefeated++
			s.player.PosCell = nextCell
			s.syncPos3DLocked()
			s.syncPos4DLocked()
			s.player.VisitedCells = append(s.player.VisitedCells, nextCell)

			s.player.XP += e.XPReward
			leveledUp := false
			for s.player.XP >= s.player.XPToNext {
				s.player.XP -= s.player.XPToNext
				s.player.Level++
				s.player.MaxHP += levelUpMaxHPGain
				s.player.HP = min(s.player.MaxHP, s.player.HP+levelUpHeal)
				s.player.Attack++
				s.player.XPToNext = 4 * s.player.Level
				leveledUp = true
			}
			if leveledUp {
				s.player.LastEvent = fmt.Sprintf("Defeated %s (+%d XP) — LEVEL UP to Lv. %d! HP %d/%d, ATK %d.", label, e.XPReward, s.player.Level, s.player.HP, s.player.MaxHP, s.player.Attack)
			} else {
				s.player.LastEvent = fmt.Sprintf("Defeated %s for %d dmg! +%d XP (%d/%d).", label, s.player.Attack, e.XPReward, s.player.XP, s.player.XPToNext)
			}

			if e.Kind == EnemyGuardian {
				s.player.GuardianSlain = true
				s.dropGuaranteedPolyPotionLocked(nextCell)
				s.player.LastEvent = fmt.Sprintf("SLAIN! The Minotaur Guardian falls (+%d XP) and dropped a Health Potion!", e.XPReward)
				if leveledUp {
					s.player.LastEvent += fmt.Sprintf(" LEVEL UP to Lv. %d! HP %d/%d, ATK %d.", s.player.Level, s.player.HP, s.player.MaxHP, s.player.Attack)
				}
			}

			healed := s.tryCollectPolyPotionLocked(nextCell)

			if nextCell == s.player.GoalCell {
				if rem := s.remainingWaystonesLocked(); rem > 0 {
					s.player.LastEvent += fmt.Sprintf(" Goal sealed — collect %d remaining Waystone(s) first.", rem)
				} else {
					s.player.Solved = true
					if !s.startedAt.IsZero() {
						s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
					}
					s.buildSummaryLocked()
				}
			} else {
				s.stepPolyEnemiesLocked(enemyID)
				s.maybeSpawnPolyPotionLocked()
			}
			s.recomputeFogLocked()
			return MoveResult{Moved: true, Combat: true, Healed: healed, LeveledUp: leveledUp, Direction: dirLabel, Player: s.snapshotLocked()}, nil
		}

		s.player.HP -= e.Attack
		if s.player.HP <= 0 {
			s.player.HP = 0
			s.player.Defeated = true
			if !s.startedAt.IsZero() {
				s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
			}
			s.player.LastEvent = fmt.Sprintf("Defeated by %s! Press Respawn (R) to try again.", label)
		} else {
			s.player.LastEvent = fmt.Sprintf("Hit %s for %d dmg (%d/%d HP left); took %d dmg.", label, s.player.Attack, e.HP, e.MaxHP, e.Attack)
			s.stepPolyEnemiesLocked(enemyID)
		}
		return MoveResult{Moved: false, Combat: true, Direction: dirLabel, Player: s.snapshotLocked()}, nil
	}

	s.startClockOnFirstMoveLocked()
	s.pushHistoryLocked()
	if s.isVisitedPolyLocked(nextCell) {
		s.backtracks++
	}
	prevCell := s.player.PosCell
	s.player.PosCell = nextCell
	s.syncPos3DLocked()
	s.syncPos4DLocked()
	s.player.Moves++
	s.turnCount++
	s.player.VisitedCells = append(s.player.VisitedCells, nextCell)

	s.maybeSealPolyLeafLocked(prevCell)

	healed := s.tryCollectPolyPotionLocked(nextCell)

	collectedWS := false
	for i := range s.player.Waystones {
		if !s.player.Waystones[i].Collected && s.player.Waystones[i].Cell == nextCell {
			s.player.Waystones[i].Collected = true
			collectedWS = true
			rem := s.remainingWaystonesLocked()
			if rem == 0 {
				s.player.LastEvent = "All Waystones gathered! The Goal is now unlocked."
			} else {
				s.player.LastEvent = fmt.Sprintf("Waystone gathered! %d remaining.", rem)
			}
		}
	}

	s.checkBlindCompassLocked(collectedWS)

	if nextCell == s.player.GoalCell {
		if rem := s.remainingWaystonesLocked(); rem > 0 {
			s.player.LastEvent = fmt.Sprintf("Goal sealed — collect %d remaining Waystone(s) first.", rem)
		} else {
			s.player.Solved = true
			if !s.startedAt.IsZero() {
				s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
			}
			s.buildSummaryLocked()
		}
	} else {
		if s.player.EnemiesEnabled {
			s.stepPolyEnemiesLocked(0)
			s.maybeSpawnPolyPotionLocked()
		}
		s.maybeMutateLabyrinthLocked()
	}

	s.recomputeFogLocked()
	if collectedWS {
		s.triggerPrismEchoesPolyLocked(nextCell)
	}

	return MoveResult{Moved: true, Healed: healed, Direction: dirLabel, Player: s.snapshotLocked()}, nil
}

func polyEnemyVision(kind EnemyKind) int {
	switch kind {
	case EnemyStalker:
		return 8
	case EnemyBrute:
		return 5
	case EnemyGuardian:
		return 6
	default:
		return 6
	}
}

func computeBoundedPolyDistances(g *maze.PolyGraph, origin int, maxRadius int) []int {
	dists := make([]int, len(g.Cells))
	for i := range dists {
		dists[i] = -1
	}
	if origin < 0 || origin >= len(g.Cells) || maxRadius < 0 {
		return dists
	}

	queue := make([]int, 0, min(len(g.Cells), 128))
	dists[origin] = 0
	queue = append(queue, origin)
	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		curDist := dists[cur]
		if curDist >= maxRadius {
			continue
		}
		for _, a := range g.Adj[cur] {
			if !g.Edges[a.EdgeID].Open || dists[a.Neighbor] != -1 {
				continue
			}
			dists[a.Neighbor] = curDist + 1
			queue = append(queue, a.Neighbor)
		}
	}
	return dists
}

func (s *Session) stepPolyEnemiesLocked(skipEnemyID int) {
	if !s.player.EnemiesEnabled || s.player.Solved || s.player.Defeated {
		return
	}
	if s.rng == nil {
		s.rng = rand.New(rand.NewPCG(s.Result.Seed^0x517cc1b727220a95, s.Result.Seed+1))
	}

	maxVision := 0
	occupied := make(map[int]bool, len(s.player.Enemies))
	for i := range s.player.Enemies {
		e := &s.player.Enemies[i]
		if !e.Alive {
			continue
		}
		occupied[e.Cell] = true
		if v := polyEnemyVision(e.Kind); v > maxVision {
			maxVision = v
		}
	}

	playerDists := computeBoundedPolyDistances(s.polyGraph, s.player.PosCell, maxVision)

	for i := range s.player.Enemies {
		e := &s.player.Enemies[i]
		if !e.Alive || e.ID == skipEnemyID {
			continue
		}
		dist := playerDists[e.Cell]
		e.Alert = dist >= 0 && dist <= polyEnemyVision(e.Kind)

		// Guardian boss charge telegraph / strike cycle when alerted within 3 BFS steps.
		if e.Kind == EnemyGuardian {
			if e.Alert && dist >= 0 && dist <= 3 {
				if !e.ChargeTelegraph {
					e.ChargeTelegraph = true
					e.ChargeTargetCell = s.player.PosCell
					s.appendEventLocked("The Minotaur Guardian lowers its horns and telegraphs a charge!")
					continue
				}
				telegraphedCell := e.ChargeTargetCell
				e.ChargeTelegraph = false
				e.ChargeTargetCell = 0
				if s.player.PosCell == telegraphedCell {
					bonusDmg := e.Attack + 2
					if s.player.RPGEnabled {
						s.player.HP -= bonusDmg
						if s.player.HP <= 0 {
							s.player.HP = 0
							s.player.Defeated = true
							if !s.startedAt.IsZero() {
								s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
							}
							s.player.LastEvent = "Crushed by the Minotaur Guardian's charge! Press Respawn (R)."
							return
						}
						s.appendEventLocked(fmt.Sprintf("Minotaur Guardian charges for %d dmg!", bonusDmg))
					} else {
						s.player.Defeated = true
						if !s.startedAt.IsZero() {
							s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
						}
						s.player.LastEvent = "Caught by the Minotaur Guardian's charge! Press Respawn (R)."
						return
					}
					continue
				}
				s.appendEventLocked("You sidestepped the Minotaur Guardian's charge!")
			} else if e.ChargeTelegraph {
				e.ChargeTelegraph = false
				e.ChargeTargetCell = 0
			}
		}

		if !e.shouldMove(s.turnCount) {
			continue
		}

		next := -1
		if e.Alert && dist > 0 {
			shorter := make([]int, 0, 6)
			for _, a := range s.polyGraph.Adj[e.Cell] {
				if !s.polyGraph.Edges[a.EdgeID].Open || a.Neighbor == s.player.GoalCell || occupied[a.Neighbor] {
					continue
				}
				nd := playerDists[a.Neighbor]
				if nd >= 0 && nd < dist {
					shorter = append(shorter, a.Neighbor)
				}
			}
			if len(shorter) > 0 {
				next = shorter[s.rng.IntN(len(shorter))]
			}
		} else {
			preferred := make([]int, 0, 6)
			fallback := make([]int, 0, 6)
			for _, a := range s.polyGraph.Adj[e.Cell] {
				if !s.polyGraph.Edges[a.EdgeID].Open || a.Neighbor == s.player.GoalCell || occupied[a.Neighbor] {
					continue
				}
				if a.Neighbor != e.prevCell {
					preferred = append(preferred, a.Neighbor)
				} else {
					fallback = append(fallback, a.Neighbor)
				}
			}
			choices := preferred
			if len(choices) == 0 {
				choices = fallback
			}
			if len(choices) > 0 {
				next = choices[s.rng.IntN(len(choices))]
			}
		}

		if next == -1 {
			continue
		}

		if next == s.player.PosCell {
			if s.player.RPGEnabled {
				s.player.HP -= e.Attack
				if s.player.HP <= 0 {
					s.player.HP = 0
					s.player.Defeated = true
					if !s.startedAt.IsZero() {
						s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
					}
					s.player.LastEvent = fmt.Sprintf("Defeated by a %s! Press Respawn (R).", e.Kind.displayName())
					return
				}
				msg := fmt.Sprintf("%s struck you for %d dmg!", e.Kind.displayName(), e.Attack)
				if s.player.LastEvent == "" {
					s.player.LastEvent = msg
				} else {
					s.player.LastEvent += " " + msg
				}
				continue
			}
			delete(occupied, e.Cell)
			e.prevCell = e.Cell
			e.Cell = next
			occupied[next] = true
			s.player.Defeated = true
			if !s.startedAt.IsZero() {
				s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
			}
			s.player.LastEvent = fmt.Sprintf("Caught by a %s! Press Respawn (R).", e.Kind.displayName())
			return
		}

		delete(occupied, e.Cell)
		e.prevCell = e.Cell
		e.Cell = next
		occupied[next] = true
	}
}
