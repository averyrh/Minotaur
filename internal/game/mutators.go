package game

import (
	"fmt"
	"slices"

	"minotaur/internal/maze"
)

// Supported stackable gameplay mutator IDs.
const (
	MutatorCrumblingThread  = "crumbling_thread"
	MutatorPrismEchoes      = "prism_echoes"
	MutatorLivingLabyrinth  = "living_labyrinth"
	MutatorBlindCompass     = "blind_compass"
	livingLabyrinthInterval = 12
	blindCompassRevealDist  = 3
)

func normalizeMutators(raw []string) ([]string, map[string]bool) {
	if len(raw) == 0 {
		return nil, nil
	}
	seen := make(map[string]bool, len(raw))
	out := make([]string, 0, len(raw))
	for _, m := range raw {
		switch m {
		case MutatorCrumblingThread, MutatorPrismEchoes, MutatorLivingLabyrinth, MutatorBlindCompass:
			if !seen[m] {
				seen[m] = true
				out = append(out, m)
			}
		}
	}
	if len(out) == 0 {
		return nil, nil
	}
	return out, seen
}

func (s *Session) hasMutatorLocked(id string) bool {
	return s.mutatorSet != nil && s.mutatorSet[id]
}

// applyCarryStatsLocked applies carried RPG stats from a previous Hunt floor.
func applyCarryStatsLocked(p *PlayerState, opts SpawnOptions) {
	if !opts.RPG {
		return
	}
	p.Level = 1
	p.HP = basePlayerHP
	p.MaxHP = basePlayerHP
	p.Attack = basePlayerAttack
	p.XP = 0
	p.XPToNext = baseXPToNext

	if opts.CarryLevel <= 0 {
		return
	}
	lvl := max(1, opts.CarryLevel)
	maxHP := opts.CarryMaxHP
	if maxHP < basePlayerHP {
		maxHP = basePlayerHP + (lvl-1)*levelUpMaxHPGain
	}
	hp := opts.CarryHP
	if hp <= 0 {
		hp = maxHP
	} else if hp > maxHP {
		hp = maxHP
	}
	atk := opts.CarryAttack
	if atk < basePlayerAttack {
		atk = basePlayerAttack + (lvl - 1)
	}
	xpToNext := opts.CarryXPToNext
	if xpToNext <= 0 {
		xpToNext = 4 * lvl
	}
	xp := max(0, opts.CarryXP)

	p.Level = lvl
	p.MaxHP = maxHP
	p.HP = hp
	p.Attack = atk
	p.XP = xp
	p.XPToNext = xpToNext
}

// shouldSpawnGuardian returns whether a Minotaur Guardian boss should spawn.
func shouldSpawnGuardian(opts SpawnOptions, totalCells int) bool {
	if !opts.Enemies || !opts.RPG {
		return false
	}
	return opts.ForceGuardian || totalCells >= 36
}

// spawnGridGuardian appends one Minotaur Guardian 1-3 BFS steps from Goal.
func spawnGridGuardian(res *maze.GenerationResult, playGrid *maze.Grid, weave []uint8, playStart, playGoal maze.Coord, enemies []Enemy) []Enemy {
	if playGrid == nil {
		return enemies
	}
	occupied := make(map[maze.Coord]bool, len(enemies))
	maxID := 0
	for i := range enemies {
		if enemies[i].ID > maxID {
			maxID = enemies[i].ID
		}
		if enemies[i].Alive {
			occupied[enemies[i].Pos] = true
		}
	}
	goalDists := computeBoundedDistances(playGrid, weave, playGoal, 3)
	best := maze.Coord{}
	found := false
	bestDist := 999
	for idx, d := range goalDists {
		if d < 1 || d > 3 {
			continue
		}
		c := playGrid.CoordAt(idx)
		if c == playStart || c == playGoal || occupied[c] {
			continue
		}
		if len(weave) == playGrid.Width*playGrid.Height && weave[idx] != maze.WeaveNone {
			continue
		}
		if d < bestDist || (d == bestDist && (c.Y < best.Y || (c.Y == best.Y && c.X < best.X))) {
			best = c
			bestDist = d
			found = true
		}
	}
	if !found {
		return enemies
	}
	g := newEnemy(maxID+1, EnemyGuardian, best)
	if len(enemies) >= 20 {
		g.ID = enemies[len(enemies)-1].ID
		enemies[len(enemies)-1] = g
		return enemies
	}
	return append(enemies, g)
}

// spawnPolyGuardian appends one Minotaur Guardian 1-3 BFS steps from Goal.
func spawnPolyGuardian(pg *maze.PolyGraph, startCell, goalCell int, enemies []Enemy) []Enemy {
	if pg == nil {
		return enemies
	}
	occupied := make(map[int]bool, len(enemies))
	maxID := 0
	for i := range enemies {
		if enemies[i].ID > maxID {
			maxID = enemies[i].ID
		}
		if enemies[i].Alive {
			occupied[enemies[i].Cell] = true
		}
	}
	goalDists := computeBoundedPolyDistances(pg, goalCell, 3)
	bestCell := -1
	bestDist := 999
	for cid, d := range goalDists {
		if d < 1 || d > 3 {
			continue
		}
		if cid == startCell || cid == goalCell || occupied[cid] {
			continue
		}
		if d < bestDist {
			bestCell = cid
			bestDist = d
		}
	}
	if bestCell == -1 {
		return enemies
	}
	g := newEnemy(maxID+1, EnemyGuardian, maze.Coord{})
	g.Cell = bestCell
	g.prevCell = bestCell
	if len(enemies) >= 18 {
		g.ID = enemies[len(enemies)-1].ID
		enemies[len(enemies)-1] = g
		return enemies
	}
	return append(enemies, g)
}

// dropGuaranteedGridPotionLocked spawns a Health Potion at pos regardless of cap.
func (s *Session) dropGuaranteedGridPotionLocked(pos maze.Coord) {
	s.nextPotionID++
	s.player.Potions = append(s.player.Potions, Potion{
		ID:   s.nextPotionID,
		Pos:  pos,
		Heal: potionHealAmount,
	})
}

// dropGuaranteedPolyPotionLocked spawns a Health Potion at cellID regardless of cap.
func (s *Session) dropGuaranteedPolyPotionLocked(cellID int) {
	s.nextPotionID++
	s.player.Potions = append(s.player.Potions, Potion{
		ID:   s.nextPotionID,
		Cell: cellID,
		Heal: potionHealAmount,
	})
}

func (s *Session) isSealedCellLocked(idx int) bool {
	return s.sealedSet != nil && s.sealedSet[idx]
}

func (s *Session) isSealedCoordLocked(c maze.Coord) bool {
	if s.sealedSet == nil || s.playGrid == nil || !s.playGrid.InBounds(c) {
		return false
	}
	return s.sealedSet[s.playGrid.Index(c)]
}

func (s *Session) syncSealedLocked() {
	if len(s.sealedSet) == 0 {
		s.player.SealedCells = nil
		s.player.SealedCoords = nil
		return
	}
	cells := make([]int, 0, len(s.sealedSet))
	for id := range s.sealedSet {
		cells = append(cells, id)
	}
	slices.Sort(cells)
	s.player.SealedCells = cells
	if s.polyGraph == nil && s.playGrid != nil {
		coords := make([]maze.Coord, len(cells))
		for i, id := range cells {
			coords[i] = s.playGrid.CoordAt(id)
		}
		s.player.SealedCoords = coords
	} else {
		s.player.SealedCoords = nil
	}
}

func (s *Session) hasUncollectedWaystoneAtGridLocked(pos maze.Coord) bool {
	for i := range s.player.Waystones {
		if !s.player.Waystones[i].Collected && s.player.Waystones[i].Pos == pos {
			return true
		}
	}
	return false
}

func (s *Session) hasUncollectedWaystoneAtPolyLocked(cell int) bool {
	for i := range s.player.Waystones {
		if !s.player.Waystones[i].Collected && s.player.Waystones[i].Cell == cell {
			return true
		}
	}
	return false
}

// maybeSealGridLeafLocked seals prev if crumbling_thread is active and prev is a
// degree-1 dead-end leaf (not Start, Goal, weave bridge, or uncollected Waystone).
func (s *Session) maybeSealGridLeafLocked(prev maze.Coord) {
	if !s.hasMutatorLocked(MutatorCrumblingThread) || s.playGrid == nil {
		return
	}
	if prev == s.player.Start || prev == s.player.Goal {
		return
	}
	if s.hasUncollectedWaystoneAtGridLocked(prev) {
		return
	}
	idx := s.playGrid.Index(prev)
	weave := s.activeWeaveLocked()
	if len(weave) == s.playGrid.Width*s.playGrid.Height && weave[idx] != maze.WeaveNone {
		return
	}
	deg := 0
	for _, d := range maze.AllDirections {
		_, nb, ok := stepAcrossWeave(s.playGrid, weave, prev, d)
		if ok && !s.isSealedCoordLocked(nb) {
			deg++
		}
	}
	if deg == 1 {
		if s.sealedSet == nil {
			s.sealedSet = make(map[int]bool)
		}
		s.sealedSet[idx] = true
		s.syncSealedLocked()
		s.appendEventLocked("The dead end crumbles shut behind you!")
	}
}

// maybeSealPolyLeafLocked seals prevCell if crumbling_thread is active and prevCell
// is a degree-1 dead-end leaf (not Start, Goal, or uncollected Waystone).
func (s *Session) maybeSealPolyLeafLocked(prevCell int) {
	if !s.hasMutatorLocked(MutatorCrumblingThread) || s.polyGraph == nil {
		return
	}
	if prevCell == s.player.StartCell || prevCell == s.player.GoalCell {
		return
	}
	if s.hasUncollectedWaystoneAtPolyLocked(prevCell) {
		return
	}
	deg := 0
	for _, a := range s.polyGraph.Adj[prevCell] {
		if s.polyGraph.Edges[a.EdgeID].Open && !s.isSealedCellLocked(a.Neighbor) {
			deg++
		}
	}
	if deg == 1 {
		if s.sealedSet == nil {
			s.sealedSet = make(map[int]bool)
		}
		s.sealedSet[prevCell] = true
		s.syncSealedLocked()
		s.appendEventLocked("The dead end crumbles shut behind you!")
	}
}

// triggerPrismEchoesGridLocked permanently reveals FogRadius+2 hops around pos.
func (s *Session) triggerPrismEchoesGridLocked(pos maze.Coord) {
	if !s.hasMutatorLocked(MutatorPrismEchoes) || s.player.FogRadius <= 0 || s.playGrid == nil {
		return
	}
	if s.revealedSet == nil {
		s.revealedSet = make(map[int]bool)
	}
	burstRadius := s.player.FogRadius + 2
	dists := computeBoundedDistances(s.playGrid, s.activeWeaveLocked(), pos, burstRadius)
	added := 0
	for idx, d := range dists {
		if d >= 0 && d <= burstRadius && !s.revealedSet[idx] {
			s.revealedSet[idx] = true
			added++
		}
	}
	if added > 0 {
		revealed := make([]int, 0, len(s.revealedSet))
		for id := range s.revealedSet {
			revealed = append(revealed, id)
		}
		slices.Sort(revealed)
		s.player.RevealedCells = revealed
	}
	s.appendEventLocked("Prism Echoes illuminate distant corridors!")
}

// triggerPrismEchoesPolyLocked permanently reveals FogRadius+2 hops around cell,
// spilling across Z/T layers in 3D/4D graphs.
func (s *Session) triggerPrismEchoesPolyLocked(cell int) {
	if !s.hasMutatorLocked(MutatorPrismEchoes) || s.player.FogRadius <= 0 || s.polyGraph == nil {
		return
	}
	if s.revealedSet == nil {
		s.revealedSet = make(map[int]bool)
	}
	burstRadius := s.player.FogRadius + 2
	dists := computeBoundedPolyDistances(s.polyGraph, cell, burstRadius)
	added := 0
	for cid, d := range dists {
		if d >= 0 && d <= burstRadius && !s.revealedSet[cid] {
			s.revealedSet[cid] = true
			added++
		}
	}
	if added > 0 {
		revealed := make([]int, 0, len(s.revealedSet))
		for id := range s.revealedSet {
			revealed = append(revealed, id)
		}
		slices.Sort(revealed)
		s.player.RevealedCells = revealed
	}
	s.appendEventLocked("Prism Echoes illuminate distant corridors!")
}

// checkBlindCompassLocked updates GoalHidden when player collects a Waystone,
// uses a Hint, or comes within 3 BFS steps of Goal.
func (s *Session) checkBlindCompassLocked(collectedWaystone bool) {
	if !s.hasMutatorLocked(MutatorBlindCompass) || !s.player.GoalHidden {
		return
	}
	if collectedWaystone || s.player.HintsUsed > 0 {
		s.player.GoalHidden = false
		s.appendEventLocked("Your compass awakens — the Goal is revealed!")
		return
	}
	if s.polyGraph != nil {
		dists := computeBoundedPolyDistances(s.polyGraph, s.player.PosCell, blindCompassRevealDist)
		if s.player.GoalCell >= 0 && s.player.GoalCell < len(dists) {
			if d := dists[s.player.GoalCell]; d >= 0 && d <= blindCompassRevealDist {
				s.player.GoalHidden = false
				s.appendEventLocked("You sense the Goal nearby!")
			}
		}
		return
	}
	if s.playGrid != nil {
		dists := computeBoundedDistances(s.playGrid, s.activeWeaveLocked(), s.player.Pos, blindCompassRevealDist)
		gIdx := s.playGrid.Index(s.player.Goal)
		if gIdx >= 0 && gIdx < len(dists) {
			if d := dists[gIdx]; d >= 0 && d <= blindCompassRevealDist {
				s.player.GoalHidden = false
				s.appendEventLocked("You sense the Goal nearby!")
			}
		}
	}
}

// maybeMutateLabyrinthLocked triggers Living Labyrinth every 12 moves.
func (s *Session) maybeMutateLabyrinthLocked() {
	if !s.hasMutatorLocked(MutatorLivingLabyrinth) || s.player.Solved || s.player.Defeated {
		return
	}
	if s.player.Moves == 0 || s.player.Moves%livingLabyrinthInterval != 0 {
		return
	}
	var swapped int
	if s.polyGraph != nil {
		swapped = s.mutatePolyLabyrinthLocked(2)
	} else {
		swapped = s.mutateGridLabyrinthLocked(2)
	}
	if swapped > 0 {
		s.player.MutationCount++
		s.appendEventLocked(fmt.Sprintf("The Living Labyrinth shifts (%d corridor(s) rewired)!", swapped))
	}
}

func (s *Session) mutateGridLabyrinthLocked(maxSwaps int) int {
	if s.playGrid == nil {
		return 0
	}
	g := s.playGrid
	total := g.Width * g.Height
	weave := s.activeWeaveLocked()
	hasWeave := len(weave) == total

	forbidden := make([]bool, total)
	mark := func(c maze.Coord) {
		if g.InBounds(c) {
			forbidden[g.Index(c)] = true
		}
	}
	mark(s.player.Pos)
	mark(s.player.Start)
	mark(s.player.Goal)
	for _, v := range s.player.Visited {
		mark(v)
	}
	for i := range s.player.Enemies {
		if s.player.Enemies[i].Alive {
			mark(s.player.Enemies[i].Pos)
		}
	}
	for i := range s.player.Waystones {
		if !s.player.Waystones[i].Collected {
			mark(s.player.Waystones[i].Pos)
		}
	}
	for id := range s.sealedSet {
		if id >= 0 && id < total {
			forbidden[id] = true
		}
	}

	type gridEdge struct {
		a, b int
		dir  maze.Direction
	}
	closed := make([]gridEdge, 0, total)
	for y := 0; y < g.Height; y++ {
		for x := 0; x < g.Width; x++ {
			a := y*g.Width + x
			if forbidden[a] || (hasWeave && weave[a] != maze.WeaveNone) {
				continue
			}
			for _, d := range [2]maze.Direction{maze.East, maze.South} {
				ca := maze.Coord{X: x, Y: y}
				nb, ok := g.Neighbor(ca, d)
				if !ok {
					continue
				}
				b := g.Index(nb)
				if forbidden[b] || (hasWeave && weave[b] != maze.WeaveNone) {
					continue
				}
				if g.HasWall(ca, d) {
					closed = append(closed, gridEdge{a: a, b: b, dir: d})
				}
			}
		}
	}
	if len(closed) == 0 || s.rng == nil {
		return 0
	}
	s.rng.Shuffle(len(closed), func(i, j int) {
		closed[i], closed[j] = closed[j], closed[i]
	})

	parent := make([]int, total)
	parentDir := make([]maze.Direction, total)
	queue := make([]int, 0, total)

	swapped := 0
	for _, ce := range closed {
		if swapped >= maxSwaps {
			break
		}
		// Double-check edge is still closed.
		ca := g.CoordAt(ce.a)
		if !g.HasWall(ca, ce.dir) {
			continue
		}
		// BFS in current open graph from ce.a to ce.b to find the cycle path.
		for i := range parent {
			parent[i] = -1
		}
		parent[ce.a] = ce.a
		queue = queue[:0]
		queue = append(queue, ce.a)
		found := false
		for head := 0; head < len(queue); head++ {
			cur := queue[head]
			if cur == ce.b {
				found = true
				break
			}
			cc := g.CoordAt(cur)
			for _, d := range maze.AllDirections {
				if g.HasWall(cc, d) {
					continue
				}
				nb, ok := g.Neighbor(cc, d)
				if !ok {
					continue
				}
				nIdx := g.Index(nb)
				if parent[nIdx] != -1 {
					continue
				}
				parent[nIdx] = cur
				parentDir[nIdx] = d
				queue = append(queue, nIdx)
			}
		}
		if !found {
			continue
		}
		// Collect removable cycle edges strictly outside forbidden cells & weave bridges.
		var cycleEdges []gridEdge
		for cur := ce.b; cur != ce.a; cur = parent[cur] {
			prev := parent[cur]
			if forbidden[prev] || forbidden[cur] {
				continue
			}
			if hasWeave && (weave[prev] != maze.WeaveNone || weave[cur] != maze.WeaveNone) {
				continue
			}
			cycleEdges = append(cycleEdges, gridEdge{a: prev, b: cur, dir: parentDir[cur]})
		}
		if len(cycleEdges) == 0 {
			continue
		}
		re := cycleEdges[s.rng.IntN(len(cycleEdges))]
		// Open ce (add cycle edge) and close re (remove different cycle edge).
		g.Carve(ca, ce.dir)
		g.AddWall(g.CoordAt(re.a), re.dir)
		swapped++
	}

	if swapped > 0 {
		s.player.MutatedWalls = g.Snapshot()
	}
	return swapped
}

func (s *Session) mutatePolyLabyrinthLocked(maxSwaps int) int {
	if s.polyGraph == nil {
		return 0
	}
	g := s.polyGraph
	total := len(g.Cells)
	forbidden := make([]bool, total)
	mark := func(cid int) {
		if cid >= 0 && cid < total {
			forbidden[cid] = true
		}
	}
	mark(s.player.PosCell)
	mark(s.player.StartCell)
	mark(s.player.GoalCell)
	for _, cid := range s.player.VisitedCells {
		mark(cid)
	}
	for i := range s.player.Enemies {
		if s.player.Enemies[i].Alive {
			mark(s.player.Enemies[i].Cell)
		}
	}
	for i := range s.player.Waystones {
		if !s.player.Waystones[i].Collected {
			mark(s.player.Waystones[i].Cell)
		}
	}
	for id := range s.sealedSet {
		mark(id)
	}

	closed := make([]int, 0, len(g.Edges))
	for eid := range g.Edges {
		e := g.Edges[eid]
		if !e.Open && !forbidden[e.A] && !forbidden[e.B] {
			closed = append(closed, eid)
		}
	}
	if len(closed) == 0 || s.rng == nil {
		return 0
	}
	s.rng.Shuffle(len(closed), func(i, j int) {
		closed[i], closed[j] = closed[j], closed[i]
	})

	parent := make([]int, total)
	parentEdge := make([]int, total)
	queue := make([]int, 0, total)

	swapped := 0
	for _, ceID := range closed {
		if swapped >= maxSwaps {
			break
		}
		ce := g.Edges[ceID]
		if ce.Open {
			continue
		}
		for i := range parent {
			parent[i] = -1
		}
		parent[ce.A] = ce.A
		queue = queue[:0]
		queue = append(queue, ce.A)
		found := false
		for head := 0; head < len(queue); head++ {
			cur := queue[head]
			if cur == ce.B {
				found = true
				break
			}
			for _, a := range g.Adj[cur] {
				if !g.Edges[a.EdgeID].Open || parent[a.Neighbor] != -1 {
					continue
				}
				parent[a.Neighbor] = cur
				parentEdge[a.Neighbor] = a.EdgeID
				queue = append(queue, a.Neighbor)
			}
		}
		if !found {
			continue
		}
		var cycleEdges []int
		for cur := ce.B; cur != ce.A; cur = parent[cur] {
			prev := parent[cur]
			if forbidden[prev] || forbidden[cur] {
				continue
			}
			cycleEdges = append(cycleEdges, parentEdge[cur])
		}
		if len(cycleEdges) == 0 {
			continue
		}
		reID := cycleEdges[s.rng.IntN(len(cycleEdges))]
		g.Edges[ceID].Open = true
		g.Edges[reID].Open = false
		swapped++
	}

	if swapped > 0 {
		open := make([]bool, len(g.Edges))
		for i := range g.Edges {
			open[i] = g.Edges[i].Open
		}
		s.player.MutatedOpen = open
		if s.Result.Cube3D != nil && s.Result.Cube3D.BasePoly == nil {
			s.player.MutatedWalls3D = maze.Walls3DFromOpen(s.Result.Cube3D.Width, s.Result.Cube3D.Height, s.Result.Cube3D.Depth, s.Result.Cube3D.Edges, open)
		}
		if s.Result.Hyper4D != nil && s.Result.Hyper4D.BasePoly == nil {
			s.player.MutatedWalls4D = maze.Walls4DFromOpen(s.Result.Hyper4D.Width, s.Result.Hyper4D.Height, s.Result.Hyper4D.Depth, s.Result.Hyper4D.SizeT, s.Result.Hyper4D.Edges, open)
		}
	}
	return swapped
}
