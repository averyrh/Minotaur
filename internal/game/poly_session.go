package game

import (
	"fmt"
	"math"
	"math/rand/v2"
	"time"

	"minotaur/internal/maze"
)

func (s *Session) spawnPolyLocked(opts SpawnOptions) {
	if !opts.Enemies {
		opts.RPG = false
	}
	opts.WideCorridors = false

	s.rng = rand.New(rand.NewPCG(s.Result.Seed^0x517cc1b727220a95, s.Result.Seed+1))
	s.turnCount = 0
	s.nextPotionID = 0
	s.startedAt = time.Now()

	enemies := []Enemy{}
	if opts.Enemies {
		enemies = spawnPolyEnemies(s.Result, s.rng)
	}

	optMoves := 0
	if len(s.Result.Poly.OptimalCells) > 0 {
		optMoves = len(s.Result.Poly.OptimalCells) - 1
	}

	p := PlayerState{
		Active:         true,
		Topology:       s.Result.Topology,
		PosCell:        s.Result.Poly.StartCell,
		StartCell:      s.Result.Poly.StartCell,
		GoalCell:       s.Result.Poly.GoalCell,
		VisitedCells:   []int{s.Result.Poly.StartCell},
		Visited:        []maze.Coord{},
		Moves:          0,
		Solved:         s.Result.Poly.StartCell == s.Result.Poly.GoalCell,
		Defeated:       false,
		ElapsedMs:      0,
		EnemiesEnabled: opts.Enemies,
		RPGEnabled:     opts.RPG,
		WideCorridors:  false,
		PlayScale:      1,
		OptimalMoves:   optMoves,
		Enemies:        enemies,
		Potions:        []Potion{},
	}
	if opts.RPG {
		p.Level = 1
		p.HP = basePlayerHP
		p.MaxHP = basePlayerHP
		p.Attack = basePlayerAttack
		p.XP = 0
		p.XPToNext = baseXPToNext
	}
	s.player = p
	if opts.RPG {
		initPotions := max(2, min(4, len(enemies)/2))
		s.spawnPolyPotionsLocked(initPotions)
	}
}

func spawnPolyEnemies(res *maze.GenerationResult, rng *rand.Rand) []Enemy {
	pm := res.Poly
	total := len(pm.Cells)
	targetCount := total / 28
	if targetCount < 3 {
		targetCount = 3
	}
	if targetCount > 12 {
		targetCount = 12
	}

	collect := func(minDist int) []int {
		out := make([]int, 0, total)
		for cid := 0; cid < total; cid++ {
			if cid == pm.StartCell || cid == pm.GoalCell {
				continue
			}
			if cid < len(pm.CellDistances) && pm.CellDistances[cid] >= minDist {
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
		if cid < len(pm.CellDistances) {
			d = pm.CellDistances[cid]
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

func (s *Session) resolvePolyDirectionLocked(curCell int, dir maze.Direction) (int, bool) {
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
	if !s.player.Solved && !s.player.Defeated && !s.startedAt.IsZero() {
		s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
	}
	if s.player.Solved || s.player.Defeated {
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
	if enemyIdx := s.findLivingPolyEnemyLocked(nextCell); enemyIdx != -1 {
		s.player.Moves++
		s.turnCount++
		e := &s.player.Enemies[enemyIdx]
		label := e.Kind.displayName()

		if !s.player.RPGEnabled {
			s.player.Defeated = true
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

			if nextCell == s.player.GoalCell {
				s.player.Solved = true
				if !s.startedAt.IsZero() {
					s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
				}
			} else {
				s.stepPolyEnemiesLocked(enemyID)
				s.maybeSpawnPolyPotionLocked()
			}
			return MoveResult{Moved: true, Combat: true, LeveledUp: leveledUp, Direction: dirLabel, Player: s.snapshotLocked()}, nil
		}

		s.player.HP -= e.Attack
		if s.player.HP <= 0 {
			s.player.HP = 0
			s.player.Defeated = true
			s.player.LastEvent = fmt.Sprintf("Defeated by %s! Press Respawn (R) to try again.", label)
		} else {
			s.player.LastEvent = fmt.Sprintf("Hit %s for %d dmg (%d/%d HP left); took %d dmg.", label, s.player.Attack, e.HP, e.MaxHP, e.Attack)
			s.stepPolyEnemiesLocked(enemyID)
		}
		return MoveResult{Moved: false, Combat: true, Direction: dirLabel, Player: s.snapshotLocked()}, nil
	}

	s.player.PosCell = nextCell
	s.player.Moves++
	s.turnCount++
	s.player.VisitedCells = append(s.player.VisitedCells, nextCell)

	healed := s.tryCollectPolyPotionLocked(nextCell)

	if nextCell == s.player.GoalCell {
		s.player.Solved = true
		if !s.startedAt.IsZero() {
			s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
		}
	} else if s.player.EnemiesEnabled {
		s.stepPolyEnemiesLocked(0)
		s.maybeSpawnPolyPotionLocked()
	}

	return MoveResult{Moved: true, Healed: healed, Direction: dirLabel, Player: s.snapshotLocked()}, nil
}

func polyEnemyVision(kind EnemyKind) int {
	switch kind {
	case EnemyStalker:
		return 8
	case EnemyBrute:
		return 5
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
			s.player.LastEvent = fmt.Sprintf("Caught by a %s! Press Respawn (R).", e.Kind.displayName())
			return
		}

		delete(occupied, e.Cell)
		e.prevCell = e.Cell
		e.Cell = next
		occupied[next] = true
	}
}
