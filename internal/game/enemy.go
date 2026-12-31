package game

import (
	"fmt"
	"math/rand/v2"
	"time"

	"minotaur/internal/maze"
)

// Tuning constants for the optional lightweight RPG mode.
// Combat is intentionally more punishing than a casual walk-through:
//   - Lv. 1 player (10 HP, 2 ATK) cannot safely facetank a Brute (9 HP, 3 ATK).
//   - Use widened 2× corridors to sidestep Brutes/Stalkers or level up on Scouts first.
//   - Level-ups grant +3 MaxHP, a partial +5 heal (not a full heal), and +1 ATK.
const (
	basePlayerHP     = 10
	basePlayerAttack = 2
	baseXPToNext     = 4
	levelUpMaxHPGain = 3
	levelUpHeal      = 5
)

// EnemyKind identifies the square enemy tier and its stats/AI profile.
type EnemyKind string

const (
	EnemyScout    EnemyKind = "scout"    // Fast crimson square: moderate HP, chases 2-of-3 turns.
	EnemyBrute    EnemyKind = "brute"    // Larger purple square: high HP/ATK, moves every 2nd turn.
	EnemyStalker  EnemyKind = "stalker"  // Rose+gold square: long vision, relentless 3-of-4 pursuit.
	EnemyGuardian EnemyKind = "guardian" // Boss near Goal: telegraphs a charge strike, drops a guaranteed potion.
)

// displayName returns a human-readable label for narration messages.
func (k EnemyKind) displayName() string {
	switch k {
	case EnemyBrute:
		return "Brute"
	case EnemyStalker:
		return "Stalker"
	case EnemyGuardian:
		return "Minotaur Guardian"
	default:
		return "Scout"
	}
}

// enemyProfile captures the base combat stats and vision radius of one tier.
type enemyProfile struct {
	hp          int
	attack      int
	xpReward    int
	visionWide  int // Vision radius (in BFS corridor steps) when 2× corridors are enabled.
	visionTight int // Vision radius when using 1× narrow corridors.
}

func profileForKind(kind EnemyKind) enemyProfile {
	switch kind {
	case EnemyBrute:
		return enemyProfile{hp: 9, attack: 3, xpReward: 4, visionWide: 7, visionTight: 4}
	case EnemyStalker:
		return enemyProfile{hp: 7, attack: 3, xpReward: 5, visionWide: 12, visionTight: 7}
	case EnemyGuardian:
		return enemyProfile{hp: 15, attack: 4, xpReward: 10, visionWide: 10, visionTight: 6}
	default:
		return enemyProfile{hp: 5, attack: 2, xpReward: 2, visionWide: 8, visionTight: 5}
	}
}

// PlayMode selects the high-level session rule set.
type PlayMode string

const (
	PlayModeNone      PlayMode = ""
	PlayModeExplore   PlayMode = "explore"
	PlayModeTimeTrial PlayMode = "time_trial"
	PlayModeAction    PlayMode = "action"
)

// TrialRule configures the clock behavior during time trials.
type TrialRule string

const (
	TrialRuleNone      TrialRule = ""
	TrialRuleZenPace   TrialRule = "zen_pace"
	TrialRuleCountdown TrialRule = "countdown"
)

// SpawnOptions configures optional gameplay features when spawning the player.
// RPG health and leveling automatically require Enemies to be enabled.
type SpawnOptions struct {
	Enemies        bool      `json:"enemies"`
	RPG            bool      `json:"rpg"`
	WideCorridors  bool      `json:"wideCorridors"`
	PlayMode       PlayMode  `json:"playMode,omitempty"`
	TrialRule      TrialRule `json:"trialRule,omitempty"`
	FirstMoveClock bool      `json:"firstMoveClock,omitempty"`
	WaystoneCount  int       `json:"waystoneCount,omitempty"`
	FogRadius      int       `json:"fogRadius,omitempty"`
	AllowUndo      bool      `json:"allowUndo,omitempty"`
	Mutators       []string  `json:"mutators,omitempty"`
	ForceGuardian  bool      `json:"forceGuardian,omitempty"`
	CarryLevel     int       `json:"carryLevel,omitempty"`
	CarryHP        int       `json:"carryHp,omitempty"`
	CarryMaxHP     int       `json:"carryMaxHp,omitempty"`
	CarryXP        int       `json:"carryXp,omitempty"`
	CarryXPToNext  int       `json:"carryXpToNext,omitempty"`
	CarryAttack    int       `json:"carryAttack,omitempty"`
}

// Enemy represents a patrolling/pursuing square enemy inside the play grid.
type Enemy struct {
	ID               int         `json:"id"`
	Kind             EnemyKind   `json:"kind"`
	Pos              maze.Coord  `json:"pos"`
	Cell             int         `json:"cell"`
	HP               int         `json:"hp"`
	MaxHP            int         `json:"maxHp"`
	Attack           int         `json:"attack"`
	XPReward         int         `json:"xpReward"`
	Alive            bool        `json:"alive"`
	Alert            bool        `json:"alert"`
	ChargeTelegraph  bool        `json:"chargeTelegraph,omitempty"`
	ChargeTarget     *maze.Coord `json:"chargeTarget,omitempty"`
	ChargeTargetCell int         `json:"chargeTargetCell,omitempty"`
	prevPos          maze.Coord
	prevCell         int
}

func (e *Enemy) vision(scale int) int {
	p := profileForKind(e.Kind)
	if scale > 1 {
		return p.visionWide
	}
	return p.visionTight
}

// shouldMove determines whether this enemy advances on turnCount.
// Unalerted enemies patrol every 2nd turn; alerted Scouts/Stalkers accelerate.
func (e *Enemy) shouldMove(turnCount int) bool {
	if !e.Alert {
		return turnCount%2 == 0
	}
	switch e.Kind {
	case EnemyBrute:
		return turnCount%2 == 0
	case EnemyStalker:
		return turnCount%4 != 0
	case EnemyGuardian:
		return true
	default: // scout
		return turnCount%3 != 0
	}
}

func newEnemy(id int, kind EnemyKind, pos maze.Coord) Enemy {
	p := profileForKind(kind)
	return Enemy{
		ID:       id,
		Kind:     kind,
		Pos:      pos,
		HP:       p.hp,
		MaxHP:    p.hp,
		Attack:   p.attack,
		XPReward: p.xpReward,
		Alive:    true,
		Alert:    false,
		prevPos:  pos,
	}
}

// spawnEnemies deterministically places tiered enemies inside the maze away
// from Start and Goal. Deeper cells host tougher Brutes and Stalkers.
func spawnEnemies(res *maze.GenerationResult, scale int, playStart, playGoal maze.Coord, rng *rand.Rand) []Enemy {
	if scale < 1 {
		scale = 1
	}

	targetCount := (res.Width * res.Height) / 32
	if targetCount < 3 {
		targetCount = 3
	}
	if targetCount > 20 {
		targetCount = 20
	}

	collectCandidates := func(minStartDist int) []maze.Coord {
		out := make([]maze.Coord, 0, res.Width*res.Height/2)
		for y := 0; y < res.Height; y++ {
			for x := 0; x < res.Width; x++ {
				c := maze.Coord{X: x, Y: y}
				if c == res.Start || c == res.Goal {
					continue
				}
				idx := y*res.Width + x
				if len(res.FinalWeave) == res.Width*res.Height && res.FinalWeave[idx] != maze.WeaveNone {
					continue // Never spawn an enemy inside a bridge cell.
				}
				if idx < len(res.Distances) && res.Distances[idx] >= minStartDist {
					out = append(out, c)
				}
			}
		}
		return out
	}

	candidates := collectCandidates(3)
	if len(candidates) < targetCount {
		candidates = collectCandidates(2)
	}

	rng.Shuffle(len(candidates), func(i, j int) {
		candidates[i], candidates[j] = candidates[j], candidates[i]
	})

	chosen := make([]maze.Coord, 0, targetCount)
	used := make(map[maze.Coord]bool, targetCount)

	// Pass 1: space enemies out by at least Manhattan distance 2 on the base grid.
	for _, c := range candidates {
		if len(chosen) >= targetCount {
			break
		}
		if tooClose(c, chosen, 2) {
			continue
		}
		chosen = append(chosen, c)
		used[c] = true
	}

	// Pass 2: fill remaining slots if spacing was too strict.
	for _, c := range candidates {
		if len(chosen) >= targetCount {
			break
		}
		if used[c] {
			continue
		}
		chosen = append(chosen, c)
		used[c] = true
	}

	maxDist := res.MaxDistance
	if maxDist < 1 {
		maxDist = 1
	}

	type placement struct {
		orig maze.Coord
		pos  maze.Coord
		dist int
		kind EnemyKind
	}

	placements := make([]placement, 0, len(chosen))
	hasBrute := false
	hasStalker := false

	for _, orig := range chosen {
		d := 0
		if idx := orig.Y*res.Width + orig.X; idx < len(res.Distances) {
			d = res.Distances[idx]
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

		// Pick a sub-cell inside the expanded scale×scale room, avoiding Start/Goal.
		pos := maze.Coord{X: orig.X * scale, Y: orig.Y * scale}
		if scale > 1 {
			sub := make([]maze.Coord, 0, scale*scale)
			for sy := 0; sy < scale; sy++ {
				for sx := 0; sx < scale; sx++ {
					cand := maze.Coord{X: orig.X*scale + sx, Y: orig.Y*scale + sy}
					if cand != playStart && cand != playGoal {
						sub = append(sub, cand)
					}
				}
			}
			if len(sub) > 0 {
				pos = sub[rng.IntN(len(sub))]
			}
		}

		placements = append(placements, placement{orig: orig, pos: pos, dist: d, kind: kind})
	}

	// Ensure at least one Brute and one Stalker on mazes with 4+ enemies so all
	// three tiers are showcased reliably.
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
		if !hasBrute && secondIdx >= 0 && secondIdx != deepestIdx {
			if placements[secondIdx].kind == EnemyScout {
				placements[secondIdx].kind = EnemyBrute
			}
		}
	}

	enemies := make([]Enemy, len(placements))
	for i, pl := range placements {
		enemies[i] = newEnemy(i+1, pl.kind, pl.pos)
	}
	return enemies
}

func tooClose(c maze.Coord, existing []maze.Coord, minManhattan int) bool {
	for _, e := range existing {
		dx := c.X - e.X
		if dx < 0 {
			dx = -dx
		}
		dy := c.Y - e.Y
		if dy < 0 {
			dy = -dy
		}
		if dx+dy < minManhattan {
			return true
		}
	}
	return false
}

// stepAcrossWeave advances one logical step from cur in direction dir.
// If the adjacent cell is a weave bridge, it crosses straight through to the
// far side and returns mid != nil so the player trail draws smoothly across.
func stepAcrossWeave(g *maze.Grid, weave []uint8, cur maze.Coord, dir maze.Direction) (mid *maze.Coord, dest maze.Coord, ok bool) {
	if !g.CanMove(cur, dir) {
		return nil, maze.Coord{}, false
	}
	n1, _ := g.Neighbor(cur, dir)
	if len(weave) == g.Width*g.Height && weave[g.Index(n1)] != maze.WeaveNone {
		if !g.CanMove(n1, dir) {
			return nil, maze.Coord{}, false
		}
		n2, _ := g.Neighbor(n1, dir)
		return &n1, n2, true
	}
	return nil, n1, true
}

// computeBoundedDistances runs a Breadth-First Search outward from origin along
// open passages in g, stopping once step distance exceeds maxRadius.
// Unvisited or out-of-range cells have distance -1.
func computeBoundedDistances(g *maze.Grid, weave []uint8, origin maze.Coord, maxRadius int) []int {
	total := g.Width * g.Height
	dists := make([]int, total)
	for i := range dists {
		dists[i] = -1
	}
	if !g.InBounds(origin) || maxRadius < 0 {
		return dists
	}

	queue := make([]maze.Coord, 0, min(total, 256))
	dists[g.Index(origin)] = 0
	queue = append(queue, origin)

	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		curDist := dists[g.Index(cur)]
		if curDist >= maxRadius {
			continue
		}
		for _, d := range maze.AllDirections {
			_, next, ok := stepAcrossWeave(g, weave, cur, d)
			if !ok {
				continue
			}
			idx := g.Index(next)
			if dists[idx] != -1 {
				continue
			}
			dists[idx] = curDist + 1
			queue = append(queue, next)
		}
	}

	return dists
}

// findLivingEnemyAtLocked returns the slice index of a living enemy at pos, or -1.
// Caller must hold s.mu.
func (s *Session) findLivingEnemyAtLocked(pos maze.Coord) int {
	for i := range s.player.Enemies {
		if s.player.Enemies[i].Alive && s.player.Enemies[i].Pos == pos {
			return i
		}
	}
	return -1
}

// stepEnemiesLocked updates enemy Alert states on every turn using bounded BFS
// from the player's position, then advances enemies whose movement cadence fires.
// skipEnemyID prevents an enemy that just fought on this turn from also taking
// an immediate pursuit strike. Caller must hold s.mu.
func (s *Session) stepEnemiesLocked(skipEnemyID int) {
	if !s.player.EnemiesEnabled || s.player.Solved || s.player.Defeated {
		return
	}

	if s.rng == nil {
		s.rng = rand.New(rand.NewPCG(s.Result.Seed^0x517cc1b727220a95, s.Result.Seed+1))
	}

	scale := s.player.PlayScale
	if scale < 1 {
		scale = 1
	}

	maxVision := 0
	occupied := make(map[maze.Coord]bool, len(s.player.Enemies))
	for i := range s.player.Enemies {
		e := &s.player.Enemies[i]
		if !e.Alive {
			continue
		}
		occupied[e.Pos] = true
		if v := e.vision(scale); v > maxVision {
			maxVision = v
		}
	}

	weave := s.activeWeaveLocked()
	playerDists := computeBoundedDistances(s.playGrid, weave, s.player.Pos, maxVision)

	for i := range s.player.Enemies {
		e := &s.player.Enemies[i]
		if !e.Alive || e.ID == skipEnemyID {
			continue
		}

		dist := playerDists[s.playGrid.Index(e.Pos)]
		e.Alert = dist >= 0 && dist <= e.vision(scale)

		// Guardian boss charge telegraph / strike cycle when alerted within 3 BFS steps.
		if e.Kind == EnemyGuardian {
			if e.Alert && dist >= 0 && dist <= 3 {
				if !e.ChargeTelegraph {
					e.ChargeTelegraph = true
					target := s.player.Pos
					e.ChargeTarget = &target
					e.ChargeTargetCell = s.playGrid.Index(target)
					s.appendEventLocked("The Minotaur Guardian lowers its horns and telegraphs a charge!")
					continue
				}
				// Execute charge strike turn.
				telegraphed := e.ChargeTarget
				e.ChargeTelegraph = false
				e.ChargeTarget = nil
				e.ChargeTargetCell = 0
				if telegraphed != nil && s.player.Pos == *telegraphed {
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
				e.ChargeTarget = nil
				e.ChargeTargetCell = 0
			}
		}

		if !e.shouldMove(s.turnCount) {
			continue
		}

		var next maze.Coord
		hasMove := false

		if e.Alert && dist > 0 {
			// Pursuit: pick a shortest-path neighbor reducing BFS distance to player.
			shorter := make([]maze.Coord, 0, 4)
			flank := make([]maze.Coord, 0, 4)
			for _, dir := range maze.AllDirections {
				_, cand, ok := stepAcrossWeave(s.playGrid, weave, e.Pos, dir)
				if !ok {
					continue
				}
				if cand == s.player.Goal || occupied[cand] {
					continue
				}
				nd := playerDists[s.playGrid.Index(cand)]
				if nd >= 0 && nd < dist {
					shorter = append(shorter, cand)
				} else if nd == dist {
					flank = append(flank, cand)
				}
			}

			if len(shorter) > 0 {
				next = shorter[s.rng.IntN(len(shorter))]
				hasMove = true
			} else if len(flank) > 0 {
				// Side-step in wide corridors when an ally blocks the direct tile.
				next = flank[s.rng.IntN(len(flank))]
				hasMove = true
			}
		} else {
			// Unalerted patrol: prefer continuing forward rather than oscillating.
			preferred := make([]maze.Coord, 0, 4)
			fallback := make([]maze.Coord, 0, 4)
			for _, dir := range maze.AllDirections {
				_, cand, ok := stepAcrossWeave(s.playGrid, weave, e.Pos, dir)
				if !ok {
					continue
				}
				if cand == s.player.Goal || occupied[cand] {
					continue
				}
				if cand != e.prevPos {
					preferred = append(preferred, cand)
				} else {
					fallback = append(fallback, cand)
				}
			}
			choices := preferred
			if len(choices) == 0 {
				choices = fallback
			}
			if len(choices) > 0 {
				next = choices[s.rng.IntN(len(choices))]
				hasMove = true
			}
		}

		if !hasMove {
			continue
		}

		if next == s.player.Pos {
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

			// Classic dodge-only mode: getting caught ends the run immediately.
			delete(occupied, e.Pos)
			e.prevPos = e.Pos
			e.Pos = next
			occupied[next] = true
			s.player.Defeated = true
			if !s.startedAt.IsZero() {
				s.player.ElapsedMs = time.Since(s.startedAt).Milliseconds()
			}
			s.player.LastEvent = fmt.Sprintf("Caught by a %s! Press Respawn (R).", e.Kind.displayName())
			return
		}

		delete(occupied, e.Pos)
		e.prevPos = e.Pos
		e.Pos = next
		occupied[next] = true
	}
}
