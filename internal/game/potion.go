package game

import (
	"fmt"

	"minotaur/internal/maze"
)

const (
	// potionHealAmount is the flat HP restored when drinking a health potion.
	potionHealAmount = 4
	// potionSpawnInterval triggers a chance to spawn a fresh potion every N turns.
	potionSpawnInterval = 12
	// maxActivePotions caps simultaneous uncollected potions in a maze.
	maxActivePotions = 4
)

// Potion represents a randomly spawned health pickup rendered as an emerald
// square with a crisp white "+" cross inside.
type Potion struct {
	ID        int        `json:"id"`
	Pos       maze.Coord `json:"pos"`
	Cell      int        `json:"cell"`
	Heal      int        `json:"heal"`
	Collected bool       `json:"collected"`
}

func (s *Session) activePotionCountLocked() int {
	count := 0
	for i := range s.player.Potions {
		if !s.player.Potions[i].Collected {
			count++
		}
	}
	return count
}

func (s *Session) livingEnemyCountLocked() int {
	count := 0
	for i := range s.player.Enemies {
		if s.player.Enemies[i].Alive {
			count++
		}
	}
	return count
}

func (s *Session) appendEventLocked(msg string) {
	if s.player.LastEvent == "" {
		s.player.LastEvent = msg
	} else {
		s.player.LastEvent += " " + msg
	}
}

// spawnGridPotionsLocked places up to count random health potions on unoccupied
// play-grid tiles away from Start, Goal, living enemies, and weave bridge cells.
// Caller must hold s.mu.
func (s *Session) spawnGridPotionsLocked(count int) {
	if count <= 0 || s.playGrid == nil {
		return
	}
	weave := s.activeWeaveLocked()
	enemyAt := make(map[maze.Coord]bool, len(s.player.Enemies))
	for i := range s.player.Enemies {
		if s.player.Enemies[i].Alive {
			enemyAt[s.player.Enemies[i].Pos] = true
		}
	}
	potionAt := make(map[maze.Coord]bool, len(s.player.Potions))
	existing := make([]maze.Coord, 0, len(s.player.Potions))
	for i := range s.player.Potions {
		if !s.player.Potions[i].Collected {
			potionAt[s.player.Potions[i].Pos] = true
			existing = append(existing, s.player.Potions[i].Pos)
		}
	}

	candidates := make([]maze.Coord, 0, s.playGrid.Width*s.playGrid.Height/2)
	for y := 0; y < s.playGrid.Height; y++ {
		for x := 0; x < s.playGrid.Width; x++ {
			c := maze.Coord{X: x, Y: y}
			if c == s.player.Pos || c == s.player.Start || c == s.player.Goal {
				continue
			}
			if enemyAt[c] || potionAt[c] {
				continue
			}
			if len(weave) == s.playGrid.Width*s.playGrid.Height && weave[s.playGrid.Index(c)] != maze.WeaveNone {
				continue
			}
			candidates = append(candidates, c)
		}
	}
	if len(candidates) == 0 {
		return
	}

	s.rng.Shuffle(len(candidates), func(i, j int) {
		candidates[i], candidates[j] = candidates[j], candidates[i]
	})

	added := 0
	// Pass 1: space potions at least Manhattan distance 2 from Start and each other.
	for _, c := range candidates {
		if added >= count {
			break
		}
		if tooClose(c, existing, 2) || tooClose(c, []maze.Coord{s.player.Start}, 2) {
			continue
		}
		s.nextPotionID++
		s.player.Potions = append(s.player.Potions, Potion{
			ID:   s.nextPotionID,
			Pos:  c,
			Heal: potionHealAmount,
		})
		existing = append(existing, c)
		potionAt[c] = true
		added++
	}
	// Pass 2: relax spacing if the maze is very small.
	for _, c := range candidates {
		if added >= count {
			break
		}
		if potionAt[c] {
			continue
		}
		s.nextPotionID++
		s.player.Potions = append(s.player.Potions, Potion{
			ID:   s.nextPotionID,
			Pos:  c,
			Heal: potionHealAmount,
		})
		potionAt[c] = true
		added++
	}
}

// maybeSpawnGridPotionLocked periodically adds a fresh health potion during RPG play.
func (s *Session) maybeSpawnGridPotionLocked() {
	if !s.player.RPGEnabled || s.player.Solved || s.player.Defeated {
		return
	}
	if s.turnCount == 0 || s.turnCount%potionSpawnInterval != 0 {
		return
	}
	if s.livingEnemyCountLocked() == 0 || s.activePotionCountLocked() >= maxActivePotions {
		return
	}
	before := len(s.player.Potions)
	s.spawnGridPotionsLocked(1)
	if len(s.player.Potions) > before {
		s.appendEventLocked("A health potion spawned in the maze!")
	}
}

// tryCollectGridPotionLocked consumes an uncollected potion at pos if the player is damaged.
// At full HP the potion is left on the floor so it is never wasted.
func (s *Session) tryCollectGridPotionLocked(pos maze.Coord) bool {
	if !s.player.RPGEnabled {
		return false
	}
	for i := range s.player.Potions {
		p := &s.player.Potions[i]
		if p.Collected || p.Pos != pos {
			continue
		}
		if s.player.HP >= s.player.MaxHP {
			if s.player.LastEvent == "" {
				s.player.LastEvent = "Full HP — left health potion for later."
			}
			return false
		}
		gained := min(s.player.MaxHP-s.player.HP, p.Heal)
		s.player.HP += gained
		p.Collected = true
		s.player.PotionsCollected++
		s.appendEventLocked(fmt.Sprintf("Drank health potion (+%d HP → %d/%d)!", gained, s.player.HP, s.player.MaxHP))
		return true
	}
	return false
}

// spawnPolyPotionsLocked places up to count random health potions on unoccupied
// polygonal cells away from Start, Goal, and living enemies. Caller must hold s.mu.
func (s *Session) spawnPolyPotionsLocked(count int) {
	if count <= 0 || s.polyGraph == nil {
		return
	}
	enemyAt := make(map[int]bool, len(s.player.Enemies))
	for i := range s.player.Enemies {
		if s.player.Enemies[i].Alive {
			enemyAt[s.player.Enemies[i].Cell] = true
		}
	}
	potionAt := make(map[int]bool, len(s.player.Potions))
	for i := range s.player.Potions {
		if !s.player.Potions[i].Collected {
			potionAt[s.player.Potions[i].Cell] = true
		}
	}

	candidates := make([]int, 0, len(s.polyGraph.Cells))
	for cid := 0; cid < len(s.polyGraph.Cells); cid++ {
		if cid == s.player.PosCell || cid == s.player.StartCell || cid == s.player.GoalCell {
			continue
		}
		if enemyAt[cid] || potionAt[cid] {
			continue
		}
		candidates = append(candidates, cid)
	}
	if len(candidates) == 0 {
		return
	}

	s.rng.Shuffle(len(candidates), func(i, j int) {
		candidates[i], candidates[j] = candidates[j], candidates[i]
	})

	limit := min(count, len(candidates))
	for i := 0; i < limit; i++ {
		s.nextPotionID++
		s.player.Potions = append(s.player.Potions, Potion{
			ID:   s.nextPotionID,
			Cell: candidates[i],
			Heal: potionHealAmount,
		})
	}
}

func (s *Session) maybeSpawnPolyPotionLocked() {
	if !s.player.RPGEnabled || s.player.Solved || s.player.Defeated {
		return
	}
	if s.turnCount == 0 || s.turnCount%potionSpawnInterval != 0 {
		return
	}
	if s.livingEnemyCountLocked() == 0 || s.activePotionCountLocked() >= maxActivePotions {
		return
	}
	before := len(s.player.Potions)
	s.spawnPolyPotionsLocked(1)
	if len(s.player.Potions) > before {
		s.appendEventLocked("A health potion spawned in the maze!")
	}
}

func (s *Session) tryCollectPolyPotionLocked(cellID int) bool {
	if !s.player.RPGEnabled {
		return false
	}
	for i := range s.player.Potions {
		p := &s.player.Potions[i]
		if p.Collected || p.Cell != cellID {
			continue
		}
		if s.player.HP >= s.player.MaxHP {
			if s.player.LastEvent == "" {
				s.player.LastEvent = "Full HP — left health potion for later."
			}
			return false
		}
		gained := min(s.player.MaxHP-s.player.HP, p.Heal)
		s.player.HP += gained
		p.Collected = true
		s.player.PotionsCollected++
		s.appendEventLocked(fmt.Sprintf("Drank health potion (+%d HP → %d/%d)!", gained, s.player.HP, s.player.MaxHP))
		return true
	}
	return false
}
