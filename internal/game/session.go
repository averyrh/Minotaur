package game

import (
	"errors"
	"fmt"
	"math/rand/v2"
	"sync"
	"time"

	"minotaur/internal/maze"
)

// ErrPlayerInactive is returned when attempting to move before spawning the player.
var ErrPlayerInactive = errors.New("player is not active; spawn the player first")

// PlayerState is a JSON-serializable snapshot of the player character, optional
// patrolling/pursuing enemies, play-grid scale, and optional RPG stats.
type PlayerState struct {
	Active           bool          `json:"active"`
	Topology         string        `json:"topology"`
	Pos              maze.Coord    `json:"pos"`
	Start            maze.Coord    `json:"start"`
	Goal             maze.Coord    `json:"goal"`
	PosCell          int           `json:"posCell"`
	StartCell        int           `json:"startCell"`
	GoalCell         int           `json:"goalCell"`
	Pos3D            *maze.Coord3D `json:"pos3d,omitempty"`
	Start3D          *maze.Coord3D `json:"start3d,omitempty"`
	Goal3D           *maze.Coord3D `json:"goal3d,omitempty"`
	Pos4D            *maze.Coord4D `json:"pos4d,omitempty"`
	Start4D          *maze.Coord4D `json:"start4d,omitempty"`
	Goal4D           *maze.Coord4D `json:"goal4d,omitempty"`
	VisitedCells     []int         `json:"visitedCells,omitempty"`
	Moves            int           `json:"moves"`
	Visited          []maze.Coord  `json:"visited"`
	Solved           bool          `json:"solved"`
	Defeated         bool          `json:"defeated"`
	ElapsedMs        int64         `json:"elapsedMs"`
	EnemiesEnabled   bool          `json:"enemiesEnabled"`
	RPGEnabled       bool          `json:"rpgEnabled"`
	WideCorridors    bool          `json:"wideCorridors"`
	PlayWidth        int           `json:"playWidth"`
	PlayHeight       int           `json:"playHeight"`
	PlayDepth        int           `json:"playDepth,omitempty"`
	PlaySizeT        int           `json:"playSizeT,omitempty"`
	PlayScale        int           `json:"playScale"`
	OptimalMoves     int           `json:"optimalMoves"`
	HP               int           `json:"hp"`
	MaxHP            int           `json:"maxHp"`
	Level            int           `json:"level"`
	XP               int           `json:"xp"`
	XPToNext         int           `json:"xpToNext"`
	Attack           int           `json:"attack"`
	EnemiesDefeated  int           `json:"enemiesDefeated"`
	PotionsCollected int           `json:"potionsCollected,omitempty"`
	Enemies          []Enemy       `json:"enemies"`
	Potions          []Potion      `json:"potions"`
	LastEvent        string        `json:"lastEvent,omitempty"`
	PlayMode         PlayMode      `json:"playMode,omitempty"`
	TrialRule        TrialRule     `json:"trialRule,omitempty"`
	FirstMoveClock   bool          `json:"firstMoveClock,omitempty"`
	TimerStarted     bool          `json:"timerStarted"`
	TimedOut         bool          `json:"timedOut,omitempty"`
	Par              *ParTargets   `json:"par,omitempty"`
	Waystones        []Waystone    `json:"waystones,omitempty"`
	FogRadius        int           `json:"fogRadius,omitempty"`
	VisibleCells     []int         `json:"visibleCells,omitempty"`
	RevealedCells    []int         `json:"revealedCells,omitempty"`
	AllowUndo        bool          `json:"allowUndo,omitempty"`
	HintsUsed        int           `json:"hintsUsed,omitempty"`
	UndoCount        int           `json:"undoCount,omitempty"`
	Summary          *RunSummary   `json:"summary,omitempty"`
	GuardianSlain    bool          `json:"guardianSlain,omitempty"`
	Mutators         []string      `json:"mutators,omitempty"`
	GoalHidden       bool          `json:"goalHidden,omitempty"`
	SealedCells      []int         `json:"sealedCells,omitempty"`
	SealedCoords     []maze.Coord  `json:"sealedCoords,omitempty"`
	MutatedWalls     []uint8       `json:"mutatedWalls,omitempty"`
	MutatedOpen      []bool        `json:"mutatedOpen,omitempty"`
	MutatedWalls3D   []uint8       `json:"mutatedWalls3d,omitempty"`
	MutatedWalls4D   []uint8       `json:"mutatedWalls4d,omitempty"`
	MutationCount    int           `json:"mutationCount,omitempty"`
	HasUndoPreview   bool          `json:"hasUndoPreview,omitempty"`
	UndoPreviewCell  int           `json:"undoPreviewCell,omitempty"`
	UndoPreviewCoord *maze.Coord   `json:"undoPreviewCoord,omitempty"`
}

// MoveResult describes the outcome of a single arrow-key move request.
type MoveResult struct {
	Moved     bool        `json:"moved"`
	Blocked   bool        `json:"blocked"`
	Combat    bool        `json:"combat,omitempty"`
	Healed    bool        `json:"healed,omitempty"`
	LeveledUp bool        `json:"leveledUp,omitempty"`
	Direction string      `json:"direction"`
	Player    PlayerState `json:"player"`
}

// Session binds one generated maze to its mutable player and enemy state.
// Grid holds the original W×H maze; playGrid holds either Grid (1×) or Grid.Expand(2) (2×).
// For non-grid topologies, polyGraph holds the planar adjacency graph.
type Session struct {
	ID        string
	Result    *maze.GenerationResult
	Grid      *maze.Grid
	playGrid  *maze.Grid
	polyGraph *maze.PolyGraph

	mu               sync.Mutex
	player           PlayerState
	startedAt        time.Time
	rng              *rand.Rand
	turnCount        int
	nextPotionID     int
	history          []moveSnapshot
	backtracks       int
	revealedSet      map[int]bool
	sealedSet        map[int]bool
	mutatorSet       map[string]bool
	optimalTourPath  []maze.Coord
	optimalTourCells []int
}

// NewSession wraps a completed maze GenerationResult in an interactive Session.
func NewSession(id string, res *maze.GenerationResult) (*Session, error) {
	if res == nil {
		return nil, errors.New("generation result cannot be nil")
	}
	if res.Hyper4D != nil || res.Cube3D != nil || res.Poly != nil {
		var pg *maze.PolyGraph
		if res.Hyper4D != nil {
			pg = maze.PolyGraphFromHyper4D(res.Hyper4D)
		} else if res.Cube3D != nil {
			pg = maze.PolyGraphFromCube3D(res.Cube3D)
		} else {
			pg = maze.PolyGraphFromData(res.Poly)
		}
		startCell, goalCell, optCells, _, _ := graphMeta(res)
		optMoves := 0
		if len(optCells) > 0 {
			optMoves = len(optCells) - 1
		}
		p := PlayerState{
			Active:       false,
			Topology:     res.Topology,
			PosCell:      startCell,
			StartCell:    startCell,
			GoalCell:     goalCell,
			VisitedCells: []int{},
			Visited:      []maze.Coord{},
			Enemies:      []Enemy{},
			Potions:      []Potion{},
			PlayScale:    1,
			OptimalMoves: optMoves,
		}
		if res.Hyper4D != nil {
			w, h, d, sizeT := res.Hyper4D.Width, res.Hyper4D.Height, res.Hyper4D.Depth, res.Hyper4D.SizeT
			start4 := maze.CellCoord4D(res.Hyper4D, startCell)
			goal4 := maze.CellCoord4D(res.Hyper4D, goalCell)
			pos4 := start4
			p.Pos4D = &pos4
			p.Start4D = &start4
			p.Goal4D = &goal4
			p.PlayWidth = w
			p.PlayHeight = h
			p.PlayDepth = d
			p.PlaySizeT = sizeT
		} else if res.Cube3D != nil {
			w, h, d := res.Cube3D.Width, res.Cube3D.Height, res.Cube3D.Depth
			start3 := maze.CellCoord3D(res.Cube3D, startCell)
			goal3 := maze.CellCoord3D(res.Cube3D, goalCell)
			pos3 := start3
			p.Pos3D = &pos3
			p.Start3D = &start3
			p.Goal3D = &goal3
			p.PlayWidth = w
			p.PlayHeight = h
			p.PlayDepth = d
		}
		return &Session{
			ID:        id,
			Result:    res,
			polyGraph: pg,
			player:    p,
		}, nil
	}

	grid, err := maze.GridFromWalls(res.Width, res.Height, res.FinalWalls)
	if err != nil {
		return nil, err
	}
	return &Session{
		ID:       id,
		Result:   res,
		Grid:     grid,
		playGrid: grid,
		player: PlayerState{
			Active:       false,
			Topology:     maze.TopologySquare,
			Pos:          res.Start,
			Start:        res.Start,
			Goal:         res.Goal,
			Visited:      []maze.Coord{},
			Enemies:      []Enemy{},
			Potions:      []Potion{},
			PlayWidth:    res.Width,
			PlayHeight:   res.Height,
			PlayScale:    1,
			OptimalMoves: max(0, len(res.OptimalPath)-1),
		},
	}, nil
}

// Player returns a snapshot of the current player state.
func (s *Session) Player() PlayerState {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.snapshotLocked()
}

// Spawn places (or resets) the player character at Start with default options
// (1× narrow corridors, no enemies, no RPG stats) for backward compatibility.
func (s *Session) Spawn() PlayerState {
	return s.SpawnWithOptions(SpawnOptions{})
}

// SpawnWithOptions places (or resets) the player character at Start with
// optional 2× widened corridors, tiered pursuit enemies, and RPG health/leveling.
func (s *Session) SpawnWithOptions(opts SpawnOptions) PlayerState {
	s.mu.Lock()
	defer s.mu.Unlock()

	opts = normalizeSpawnOptions(opts)

	if s.polyGraph != nil {
		s.spawnPolyLocked(opts)
		return s.snapshotLocked()
	}

	scale := 1
	if opts.WideCorridors && len(s.Result.FinalWeave) == 0 {
		scale = 2
	} else {
		opts.WideCorridors = false
	}
	s.playGrid = s.Grid.Expand(scale)

	playStart := maze.Coord{X: s.Result.Start.X * scale, Y: s.Result.Start.Y * scale}
	playGoal := maze.Coord{
		X: s.Result.Goal.X*scale + (scale - 1),
		Y: s.Result.Goal.Y*scale + (scale - 1),
	}

	var weave []uint8
	if scale == 1 && len(s.Result.FinalWeave) == s.playGrid.Width*s.playGrid.Height {
		weave = s.Result.FinalWeave
	}

	waystones := placeGridWaystones(s.playGrid, weave, playStart, playGoal, opts.WaystoneCount)
	optMoves, tourPath := computeGridTour(s.playGrid, weave, playStart, playGoal, waystones)

	s.optimalTourPath = tourPath
	s.optimalTourCells = nil
	s.history = nil
	s.backtracks = 0
	s.revealedSet = nil
	s.sealedSet = nil

	mutators, mutSet := normalizeMutators(opts.Mutators)
	s.mutatorSet = mutSet

	s.rng = rand.New(rand.NewPCG(s.Result.Seed^0x517cc1b727220a95, s.Result.Seed+1))
	s.turnCount = 0
	s.nextPotionID = 0

	timerStarted := true
	if opts.FirstMoveClock {
		s.startedAt = time.Time{}
		timerStarted = false
	} else {
		s.startedAt = time.Now()
	}

	par := computeParTargets(maze.TopologySquare, optMoves, opts.WideCorridors, opts.FogRadius, len(waystones), opts.TrialRule)

	enemies := []Enemy{}
	if opts.Enemies {
		enemies = spawnEnemies(s.Result, scale, playStart, playGoal, s.rng)
		if shouldSpawnGuardian(opts, s.playGrid.Width*s.playGrid.Height) {
			enemies = spawnGridGuardian(s.Result, s.playGrid, weave, playStart, playGoal, enemies)
		}
	}

	p := PlayerState{
		Active:         true,
		Topology:       maze.TopologySquare,
		Pos:            playStart,
		Start:          playStart,
		Goal:           playGoal,
		Moves:          0,
		Visited:        []maze.Coord{playStart},
		Solved:         playStart == playGoal,
		Defeated:       false,
		ElapsedMs:      0,
		EnemiesEnabled: opts.Enemies,
		RPGEnabled:     opts.RPG,
		WideCorridors:  opts.WideCorridors,
		PlayWidth:      s.playGrid.Width,
		PlayHeight:     s.playGrid.Height,
		PlayScale:      scale,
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
		GoalHidden:     mutSet != nil && mutSet[MutatorBlindCompass] && playStart != playGoal,
	}

	if opts.RPG {
		applyCarryStatsLocked(&p, opts)
	}

	s.player = p
	s.recomputeFogLocked()
	if s.player.Solved {
		s.buildSummaryLocked()
	}
	if opts.RPG {
		initPotions := max(2, min(4, len(enemies)/2))
		s.spawnGridPotionsLocked(initPotions)
	}
	return s.snapshotLocked()
}

// Despawn removes the player character and enemies from the maze and clears progress.
func (s *Session) Despawn() PlayerState {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.polyGraph != nil {
		startCell, goalCell, optCells, _, _ := graphMeta(s.Result)
		p := PlayerState{
			Active:       false,
			Topology:     s.Result.Topology,
			PosCell:      startCell,
			StartCell:    startCell,
			GoalCell:     goalCell,
			VisitedCells: []int{},
			Visited:      []maze.Coord{},
			Enemies:      []Enemy{},
			Potions:      []Potion{},
			PlayScale:    1,
			OptimalMoves: max(0, len(optCells)-1),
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
		s.player = p
		s.startedAt = time.Time{}
		s.turnCount = 0
		s.history = nil
		s.backtracks = 0
		s.revealedSet = nil
		s.optimalTourPath = nil
		s.optimalTourCells = nil
		return s.snapshotLocked()
	}

	s.playGrid = s.Grid
	s.player = PlayerState{
		Active:       false,
		Topology:     maze.TopologySquare,
		Pos:          s.Result.Start,
		Start:        s.Result.Start,
		Goal:         s.Result.Goal,
		Visited:      []maze.Coord{},
		Enemies:      []Enemy{},
		Potions:      []Potion{},
		PlayWidth:    s.Result.Width,
		PlayHeight:   s.Result.Height,
		PlayScale:    1,
		OptimalMoves: max(0, len(s.Result.OptimalPath)-1),
	}
	s.startedAt = time.Time{}
	s.turnCount = 0
	s.history = nil
	s.backtracks = 0
	s.revealedSet = nil
	s.sealedSet = nil
	s.mutatorSet = nil
	s.optimalTourPath = nil
	s.optimalTourCells = nil
	return s.snapshotLocked()
}

// Move attempts to advance the player one cell in direction dir on s.playGrid.
// Wall collisions and grid boundaries are checked authoritatively on the server.
// When enemies are enabled, bumping into an enemy triggers instant defeat
// (dodge-only mode) or simple bump-to-attack combat (RPG mode).
func (s *Session) Move(dir maze.Direction) (MoveResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.player.Active {
		return MoveResult{}, ErrPlayerInactive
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

	if s.polyGraph != nil {
		if s.Result.Hyper4D != nil {
			dir4, ok := dirTo4D(dir)
			if !ok {
				return MoveResult{
					Moved:     false,
					Blocked:   true,
					Direction: dir.String(),
					Player:    s.snapshotLocked(),
				}, nil
			}
			return s.move4DLocked(dir4)
		}
		if s.Result.Cube3D != nil {
			dir3, ok := dirTo3D(dir)
			if !ok {
				return MoveResult{
					Moved:     false,
					Blocked:   true,
					Direction: dir.String(),
					Player:    s.snapshotLocked(),
				}, nil
			}
			return s.move3DLocked(dir3)
		}
		return s.movePolyDirLocked(dir)
	}

	mid, next, ok := stepAcrossWeave(s.playGrid, s.activeWeaveLocked(), s.player.Pos, dir)
	if !ok || s.isSealedCoordLocked(next) {
		return MoveResult{
			Moved:     false,
			Blocked:   true,
			Direction: dir.String(),
			Player:    s.snapshotLocked(),
		}, nil
	}

	// Check for an enemy occupying the target cell before stepping onto it.
	if enemyIdx := s.findLivingEnemyAtLocked(next); enemyIdx != -1 {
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
			return MoveResult{
				Moved:     false,
				Combat:    true,
				Direction: dir.String(),
				Player:    s.snapshotLocked(),
			}, nil
		}

		enemyID := e.ID
		e.HP -= s.player.Attack

		if e.HP <= 0 {
			e.HP = 0
			e.Alive = false
			e.Alert = false
			s.player.EnemiesDefeated++
			s.player.Pos = next
			if mid != nil {
				s.player.Visited = append(s.player.Visited, *mid)
			}
			s.player.Visited = append(s.player.Visited, next)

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
				s.dropGuaranteedGridPotionLocked(next)
				s.player.LastEvent = fmt.Sprintf("SLAIN! The Minotaur Guardian falls (+%d XP) and dropped a Health Potion!", e.XPReward)
				if leveledUp {
					s.player.LastEvent += fmt.Sprintf(" LEVEL UP to Lv. %d! HP %d/%d, ATK %d.", s.player.Level, s.player.HP, s.player.MaxHP, s.player.Attack)
				}
			}

			healed := s.tryCollectGridPotionLocked(next)

			if next == s.player.Goal {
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
				s.stepEnemiesLocked(enemyID)
				s.maybeSpawnGridPotionLocked()
			}
			s.recomputeFogLocked()

			return MoveResult{
				Moved:     true,
				Combat:    true,
				Healed:    healed,
				LeveledUp: leveledUp,
				Direction: dir.String(),
				Player:    s.snapshotLocked(),
			}, nil
		}

		// Enemy survived and counter-attacks.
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
			s.stepEnemiesLocked(enemyID)
		}

		return MoveResult{
			Moved:     false,
			Combat:    true,
			Direction: dir.String(),
			Player:    s.snapshotLocked(),
		}, nil
	}

	// Open unoccupied passage: advance player and update enemies.
	s.startClockOnFirstMoveLocked()
	s.pushHistoryLocked()
	if s.isVisitedGridLocked(next) {
		s.backtracks++
	}
	prevPos := s.player.Pos
	s.player.Pos = next
	s.player.Moves++
	s.turnCount++
	if mid != nil {
		s.player.Visited = append(s.player.Visited, *mid)
	}
	s.player.Visited = append(s.player.Visited, next)

	s.maybeSealGridLeafLocked(prevPos)

	healed := s.tryCollectGridPotionLocked(next)

	collectedWS := false
	for i := range s.player.Waystones {
		if !s.player.Waystones[i].Collected && s.player.Waystones[i].Pos == next {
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

	if next == s.player.Goal {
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
			s.stepEnemiesLocked(0)
			s.maybeSpawnGridPotionLocked()
		}
		s.maybeMutateLabyrinthLocked()
	}

	s.recomputeFogLocked()
	if collectedWS {
		s.triggerPrismEchoesGridLocked(next)
	}

	return MoveResult{
		Moved:     true,
		Blocked:   false,
		Healed:    healed,
		Direction: dir.String(),
		Player:    s.snapshotLocked(),
	}, nil
}

func (s *Session) activeWeaveLocked() []uint8 {
	if s.player.PlayScale == 1 && len(s.Result.FinalWeave) == s.playGrid.Width*s.playGrid.Height {
		return s.Result.FinalWeave
	}
	return nil
}

// snapshotLocked clones the slice fields of s.player while s.mu is held.
func (s *Session) snapshotLocked() PlayerState {
	visited := make([]maze.Coord, len(s.player.Visited))
	copy(visited, s.player.Visited)
	visitedCells := make([]int, len(s.player.VisitedCells))
	copy(visitedCells, s.player.VisitedCells)
	enemies := make([]Enemy, len(s.player.Enemies))
	for i, e := range s.player.Enemies {
		ec := e
		if e.ChargeTarget != nil {
			ct := *e.ChargeTarget
			ec.ChargeTarget = &ct
		}
		enemies[i] = ec
	}
	potions := make([]Potion, len(s.player.Potions))
	copy(potions, s.player.Potions)
	cp := s.player
	if s.hasMutatorLocked(MutatorBlindCompass) && cp.GoalHidden && cp.HintsUsed > 0 {
		cp.GoalHidden = false
		s.player.GoalHidden = false
	}
	if len(s.player.Mutators) > 0 {
		muts := make([]string, len(s.player.Mutators))
		copy(muts, s.player.Mutators)
		cp.Mutators = muts
	}
	if len(s.player.SealedCells) > 0 {
		sc := make([]int, len(s.player.SealedCells))
		copy(sc, s.player.SealedCells)
		cp.SealedCells = sc
	}
	if len(s.player.SealedCoords) > 0 {
		sco := make([]maze.Coord, len(s.player.SealedCoords))
		copy(sco, s.player.SealedCoords)
		cp.SealedCoords = sco
	}
	if len(s.player.MutatedWalls) > 0 {
		mw := make([]uint8, len(s.player.MutatedWalls))
		copy(mw, s.player.MutatedWalls)
		cp.MutatedWalls = mw
	}
	if len(s.player.MutatedOpen) > 0 {
		mo := make([]bool, len(s.player.MutatedOpen))
		copy(mo, s.player.MutatedOpen)
		cp.MutatedOpen = mo
	}
	if len(s.player.MutatedWalls3D) > 0 {
		mw3 := make([]uint8, len(s.player.MutatedWalls3D))
		copy(mw3, s.player.MutatedWalls3D)
		cp.MutatedWalls3D = mw3
	}
	if len(s.player.MutatedWalls4D) > 0 {
		mw4 := make([]uint8, len(s.player.MutatedWalls4D))
		copy(mw4, s.player.MutatedWalls4D)
		cp.MutatedWalls4D = mw4
	}
	if cp.AllowUndo && len(s.history) > 0 {
		top := s.history[len(s.history)-1]
		cp.HasUndoPreview = true
		cp.UndoPreviewCell = top.posCell
		if s.polyGraph == nil {
			c := top.pos
			cp.UndoPreviewCoord = &c
		}
	} else {
		cp.HasUndoPreview = false
		cp.UndoPreviewCell = 0
		cp.UndoPreviewCoord = nil
	}
	cp.Visited = visited
	cp.VisitedCells = visitedCells
	cp.Enemies = enemies
	cp.Potions = potions
	if s.player.Pos3D != nil {
		v := *s.player.Pos3D
		cp.Pos3D = &v
	}
	if s.player.Start3D != nil {
		v := *s.player.Start3D
		cp.Start3D = &v
	}
	if s.player.Goal3D != nil {
		v := *s.player.Goal3D
		cp.Goal3D = &v
	}
	if s.player.Pos4D != nil {
		v := *s.player.Pos4D
		cp.Pos4D = &v
	}
	if s.player.Start4D != nil {
		v := *s.player.Start4D
		cp.Start4D = &v
	}
	if s.player.Goal4D != nil {
		v := *s.player.Goal4D
		cp.Goal4D = &v
	}
	if s.player.Par != nil {
		v := *s.player.Par
		cp.Par = &v
	}
	if len(s.player.Waystones) > 0 {
		ws := make([]Waystone, len(s.player.Waystones))
		for i, w := range s.player.Waystones {
			wc := w
			if w.Pos3D != nil {
				v := *w.Pos3D
				wc.Pos3D = &v
			}
			if w.Pos4D != nil {
				v := *w.Pos4D
				wc.Pos4D = &v
			}
			ws[i] = wc
		}
		cp.Waystones = ws
	}
	if len(s.player.VisibleCells) > 0 {
		vis := make([]int, len(s.player.VisibleCells))
		copy(vis, s.player.VisibleCells)
		cp.VisibleCells = vis
	} else {
		cp.VisibleCells = nil
	}
	if len(s.player.RevealedCells) > 0 {
		rev := make([]int, len(s.player.RevealedCells))
		copy(rev, s.player.RevealedCells)
		cp.RevealedCells = rev
	} else {
		cp.RevealedCells = nil
	}
	if s.player.Summary != nil {
		sum := *s.player.Summary
		if len(s.player.Summary.OptimalTourPath) > 0 {
			tp := make([]maze.Coord, len(s.player.Summary.OptimalTourPath))
			copy(tp, s.player.Summary.OptimalTourPath)
			sum.OptimalTourPath = tp
		}
		if len(s.player.Summary.OptimalTourCells) > 0 {
			tc := make([]int, len(s.player.Summary.OptimalTourCells))
			copy(tc, s.player.Summary.OptimalTourCells)
			sum.OptimalTourCells = tc
		}
		cp.Summary = &sum
	}
	return cp
}
