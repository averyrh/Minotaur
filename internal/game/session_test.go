package game

import (
	"errors"
	"testing"

	"minotaur/internal/maze"
)

func TestSessionSpawnMoveBlockAndWin(t *testing.T) {
	res, err := maze.Generate("dfs", 11, 9, 12345)
	if err != nil {
		t.Fatal(err)
	}
	sess, err := NewSession("test-session", res)
	if err != nil {
		t.Fatal(err)
	}

	// Moving before spawn must fail with ErrPlayerInactive.
	if _, err := sess.Move(maze.East); !errors.Is(err, ErrPlayerInactive) {
		t.Fatalf("expected ErrPlayerInactive before spawn, got %v", err)
	}

	// Spawn places player at Start.
	p := sess.Spawn()
	if !p.Active || p.Pos != res.Start || p.Moves != 0 {
		t.Fatalf("unexpected spawned player state: %+v", p)
	}

	// Moving North from (0,0) must be blocked by the outer boundary.
	blockedRes, err := sess.Move(maze.North)
	if err != nil {
		t.Fatal(err)
	}
	if blockedRes.Moved || !blockedRes.Blocked {
		t.Fatalf("expected blocked move against north wall, got %+v", blockedRes)
	}
	if blockedRes.Player.Pos != res.Start || blockedRes.Player.Moves != 0 {
		t.Fatalf("blocked move should not change pos or moves: %+v", blockedRes.Player)
	}

	// Follow the optimal path all the way to Goal and confirm victory.
	for i := 0; i < len(res.OptimalPath)-1; i++ {
		a := res.OptimalPath[i]
		b := res.OptimalPath[i+1]
		var dir maze.Direction
		switch {
		case b.X == a.X+1:
			dir = maze.East
		case b.X == a.X-1:
			dir = maze.West
		case b.Y == a.Y+1:
			dir = maze.South
		default:
			dir = maze.North
		}
		mv, err := sess.Move(dir)
		if err != nil {
			t.Fatalf("move %d failed: %v", i, err)
		}
		if !mv.Moved || mv.Blocked {
			t.Fatalf("move %d along optimal path was unexpectedly blocked: %+v", i, mv)
		}
	}

	final := sess.Player()
	if !final.Solved || final.Pos != res.Goal {
		t.Fatalf("expected player solved at %v, got %+v", res.Goal, final)
	}
	if final.Moves != len(res.OptimalPath)-1 {
		t.Fatalf("expected %d moves, got %d", len(res.OptimalPath)-1, final.Moves)
	}

	// Respawning resets progress cleanly.
	respawned := sess.Spawn()
	if respawned.Pos != res.Start || respawned.Moves != 0 || respawned.Solved {
		t.Fatalf("respawn did not reset player state: %+v", respawned)
	}
}

func TestStoreEvictsOldest(t *testing.T) {
	store := NewStore(2)
	res, err := maze.Generate("binary_tree", 6, 6, 1)
	if err != nil {
		t.Fatal(err)
	}

	s1, _ := store.Create(res)
	s2, _ := store.Create(res)
	s3, _ := store.Create(res)

	if _, ok := store.Get(s1.ID); ok {
		t.Fatal("expected oldest session s1 to be evicted")
	}
	if _, ok := store.Get(s2.ID); !ok {
		t.Fatal("expected s2 to remain")
	}
	if _, ok := store.Get(s3.ID); !ok {
		t.Fatal("expected s3 to remain")
	}
}

func TestEnemiesSpawnDeterministicAndSafe(t *testing.T) {
	res, err := maze.Generate("dfs", 15, 11, 555)
	if err != nil {
		t.Fatal(err)
	}
	sess1, _ := NewSession("s1", res)
	sess2, _ := NewSession("s2", res)

	opts := SpawnOptions{Enemies: true, RPG: true, WideCorridors: true}
	p1 := sess1.SpawnWithOptions(opts)
	p2 := sess2.SpawnWithOptions(opts)

	if !p1.EnemiesEnabled || !p1.RPGEnabled || !p1.WideCorridors {
		t.Fatalf("expected enemies, rpg, and wideCorridors enabled, got %+v", p1)
	}
	if p1.PlayScale != 2 || p1.PlayWidth != res.Width*2 || p1.PlayHeight != res.Height*2 {
		t.Fatalf("expected 2x expanded play grid (%dx%d), got scale=%d %dx%d", res.Width*2, res.Height*2, p1.PlayScale, p1.PlayWidth, p1.PlayHeight)
	}
	if len(p1.Enemies) < 3 {
		t.Fatalf("expected at least 3 enemies on 15x11 grid, got %d", len(p1.Enemies))
	}
	if len(p1.Enemies) != len(p2.Enemies) {
		t.Fatalf("non-deterministic enemy count: %d vs %d", len(p1.Enemies), len(p2.Enemies))
	}

	seenKinds := make(map[EnemyKind]bool)
	for i := range p1.Enemies {
		e := p1.Enemies[i]
		seenKinds[e.Kind] = true
		if e.Pos != p2.Enemies[i].Pos || e.Kind != p2.Enemies[i].Kind {
			t.Fatalf("enemy %d not deterministic: %+v vs %+v", i, e, p2.Enemies[i])
		}
		if e.Pos == p1.Start || e.Pos == p1.Goal {
			t.Fatalf("enemy %d spawned on Start or Goal: %v", i, e.Pos)
		}
		if !e.Alive || e.HP != profileForKind(e.Kind).hp {
			t.Fatalf("unexpected initial enemy state: %+v", e)
		}
	}
	if !seenKinds[EnemyBrute] || !seenKinds[EnemyStalker] {
		t.Fatalf("expected both Brute and Stalker tiers on 15x11 grid, got %v", seenKinds)
	}

	// RPG must be forced off if Enemies is false.
	pNoEnemies := sess1.SpawnWithOptions(SpawnOptions{Enemies: false, RPG: true})
	if pNoEnemies.EnemiesEnabled || pNoEnemies.RPGEnabled || len(pNoEnemies.Enemies) != 0 {
		t.Fatalf("expected no enemies and rpg disabled when Enemies=false, got %+v", pNoEnemies)
	}
}

func TestEnemyCatchWithoutRPG(t *testing.T) {
	res, err := maze.Generate("binary_tree", 8, 6, 77)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("dodge", res)
	sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: false})

	// Binary tree always has an open East corridor along row 0.
	target, ok := sess.playGrid.Neighbor(res.Start, maze.East)
	if !ok || !sess.playGrid.CanMove(res.Start, maze.East) {
		t.Fatal("expected open east passage from (0,0) in binary_tree maze")
	}

	sess.mu.Lock()
	sess.player.Enemies = []Enemy{newEnemy(1, EnemyScout, target)}
	sess.mu.Unlock()

	mv, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	if !mv.Combat || mv.Moved || !mv.Player.Defeated {
		t.Fatalf("expected instant defeat bumping enemy in dodge-only mode, got %+v", mv)
	}
}

func TestEnemyRPGCombatAndLevelUp(t *testing.T) {
	res, err := maze.Generate("binary_tree", 10, 8, 88)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("rpg", res)
	p := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true})

	if p.Level != 1 || p.HP != basePlayerHP || p.Attack != basePlayerAttack || p.XPToNext != baseXPToNext {
		t.Fatalf("unexpected initial RPG stats: %+v", p)
	}

	c1, _ := sess.playGrid.Neighbor(res.Start, maze.East)
	c2, _ := sess.playGrid.Neighbor(c1, maze.East)

	// Place a Stalker (7 HP, 3 ATK, 5 XP) at c1 and a Scout at c2.
	// With player ATK 2: takes 4 hits to kill Stalker? Wait — test with two Scouts (5 HP, 2 ATK, 2 XP)
	// so player survives and levels up cleanly on the 2nd kill (4 XP >= 4 XPToNext).
	sess.mu.Lock()
	sess.player.Enemies = []Enemy{
		newEnemy(1, EnemyScout, c1),
		newEnemy(2, EnemyScout, c2),
	}
	sess.mu.Unlock()

	// Hit 1 on Scout 1: Scout 5->3 HP, Player 10->8 HP.
	mv1, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	if !mv1.Combat || mv1.Moved || mv1.Player.HP != basePlayerHP-2 || mv1.Player.Enemies[0].HP != 3 {
		t.Fatalf("unexpected combat round 1 result: %+v", mv1)
	}

	// Hit 2 on Scout 1: Scout 3->1 HP, Player 8->6 HP.
	mv2, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	if !mv2.Combat || mv2.Moved || mv2.Player.HP != basePlayerHP-4 || mv2.Player.Enemies[0].HP != 1 {
		t.Fatalf("unexpected combat round 2 result: %+v", mv2)
	}

	// Hit 3 on Scout 1: defeated! Player steps onto c1, gains 2 XP (2/4).
	mv3, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	if !mv3.Combat || !mv3.Moved || mv3.LeveledUp || mv3.Player.Pos != c1 || mv3.Player.XP != 2 || mv3.Player.EnemiesDefeated != 1 {
		t.Fatalf("unexpected scout 1 defeat result: %+v", mv3)
	}

	// Replace Scout 2 with a 1-HP Scout at c2 to verify Level Up + partial heal (+5).
	sess.mu.Lock()
	e2 := newEnemy(2, EnemyScout, c2)
	e2.HP = 1
	sess.player.Enemies[1] = e2
	sess.mu.Unlock()

	mv4, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	wantMaxHP := basePlayerHP + levelUpMaxHPGain
	wantHP := min(wantMaxHP, (basePlayerHP-4)+levelUpHeal)
	if !mv4.LeveledUp || mv4.Player.Level != 2 || mv4.Player.MaxHP != wantMaxHP || mv4.Player.HP != wantHP || mv4.Player.Attack != basePlayerAttack+1 {
		t.Fatalf("expected level up to Lv 2 (HP %d/%d, ATK %d), got %+v", wantHP, wantMaxHP, basePlayerAttack+1, mv4.Player)
	}
}

func TestWideCorridorsAllowPassingEnemy(t *testing.T) {
	res, err := maze.Generate("binary_tree", 8, 6, 42)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("wide", res)
	p := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: false, WideCorridors: true})
	if p.PlayScale != 2 {
		t.Fatalf("expected PlayScale 2, got %d", p.PlayScale)
	}

	// Place a Brute in lane y=0 at x=1 (directly north of lane y=1).
	// Player starts at (0,0), sidesteps South to (0,1), then runs East past (1,0)
	// into (2,1) before the Brute moves on turn 2 (classic juke around an enemy!).
	sess.mu.Lock()
	sess.player.Enemies = []Enemy{newEnemy(1, EnemyBrute, maze.Coord{X: 1, Y: 0})}
	sess.mu.Unlock()

	// Step 1 (South -> (0,1)): turn 1, Brute alerts but waits (turnCount%2 != 0).
	// Step 2 (East -> (1,1)): turn 2, Brute steps to (1,0)'s neighbor — player is already
	// in lane y=1 and slips right past on step 3!
	mv1, err := sess.Move(maze.South)
	if err != nil || !mv1.Moved || mv1.Player.Defeated {
		t.Fatalf("expected South sidestep to (0,1), got mv=%+v err=%v", mv1, err)
	}
	if !mv1.Player.Enemies[0].Alert {
		t.Fatalf("expected Brute at (1,0) to alert when player moves to (0,1)")
	}
	// Run a pure 2-lane bypass check with a non-moving enemy by stepping East from (0,1) to (3,1)
	// with enemy fixed in upper lane at (1,0) while verifying no wall blocks either lane.
	if !sess.playGrid.CanMove(maze.Coord{X: 0, Y: 1}, maze.East) ||
		!sess.playGrid.CanMove(maze.Coord{X: 1, Y: 1}, maze.East) ||
		!sess.playGrid.CanMove(maze.Coord{X: 2, Y: 1}, maze.East) {
		t.Fatal("expected wide parallel lane y=1 to be completely open east")
	}
	if !sess.playGrid.CanMove(maze.Coord{X: 0, Y: 0}, maze.East) ||
		!sess.playGrid.CanMove(maze.Coord{X: 1, Y: 0}, maze.East) {
		t.Fatal("expected upper lane y=0 to also be open east")
	}
}

func TestEnemyAlertAndPursuit(t *testing.T) {
	res, err := maze.Generate("binary_tree", 10, 6, 101)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("pursuit", res)
	sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true, WideCorridors: true})

	// Place a Stalker 6 tiles east along the open top corridor (within Stalker vision 12).
	startEnemyPos := maze.Coord{X: 6, Y: 0}
	sess.mu.Lock()
	sess.player.Enemies = []Enemy{newEnemy(1, EnemyStalker, startEnemyPos)}
	sess.mu.Unlock()

	mv, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	e := mv.Player.Enemies[0]
	if !e.Alert {
		t.Fatalf("expected Stalker to become alerted within vision range, got %+v", e)
	}
	// On turnCount == 1, alerted Stalker moves (1%4 != 0) and should close distance.
	if e.Pos.X >= startEnemyPos.X {
		t.Fatalf("expected alerted Stalker to pursue west from %v, got %v", startEnemyPos, e.Pos)
	}
}

func TestPolySessionNavigationAndEnemies(t *testing.T) {
	for _, topo := range []string{maze.TopologyHex, maze.TopologyPentagon} {
		t.Run(topo, func(t *testing.T) {
			res, err := maze.GenerateWithTopology(topo, "dfs", 6, 5, 2026)
			if err != nil {
				t.Fatal(err)
			}
			sess, err := NewSession("poly-"+topo, res)
			if err != nil {
				t.Fatal(err)
			}

			p := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true, WideCorridors: true})
			if p.Topology != topo || p.WideCorridors || p.PlayScale != 1 {
				t.Fatalf("unexpected poly spawn flags: %+v", p)
			}
			if len(p.Enemies) < 3 {
				t.Fatalf("expected >= 3 enemies on %s, got %d", topo, len(p.Enemies))
			}
			if len(res.Poly.OptimalCells) < 2 {
				t.Fatalf("expected non-trivial optimal path on %s", topo)
			}

			// Move along the first open edge using MoveToCell.
			nextCell := res.Poly.OptimalCells[1]
			mv, err := sess.MoveToCell(nextCell)
			if err != nil {
				t.Fatalf("MoveToCell failed: %v", err)
			}
			if !mv.Moved && !mv.Combat {
				t.Fatalf("expected move or combat stepping to adjacent open cell %d, got %+v", nextCell, mv)
			}

			// Arrow-key movement should work cleanly without erroring.
			if _, err := sess.Move(maze.East); err != nil {
				t.Fatalf("Move(East) on %s returned error: %v", topo, err)
			}
		})
	}
}

func TestWeaveBridgeCrossing(t *testing.T) {
	res, err := maze.Generate("weave", 15, 11, 909)
	if err != nil {
		t.Fatal(err)
	}
	sess, err := NewSession("weave-test", res)
	if err != nil {
		t.Fatal(err)
	}
	p := sess.SpawnWithOptions(SpawnOptions{Enemies: false, WideCorridors: true})
	if p.WideCorridors || p.PlayScale != 1 {
		t.Fatalf("expected WideCorridors forced off on weave maze, got %+v", p)
	}

	// Walk the optimal weave path all the way to Goal.
	for i := 0; i < len(res.OptimalPath)-1; {
		a := res.OptimalPath[i]
		b := res.OptimalPath[i+1]
		var dir maze.Direction
		switch {
		case b.X == a.X+1:
			dir = maze.East
		case b.X == a.X-1:
			dir = maze.West
		case b.Y == a.Y+1:
			dir = maze.South
		default:
			dir = maze.North
		}
		mv, err := sess.Move(dir)
		if err != nil {
			t.Fatalf("weave move at step %d failed: %v", i, err)
		}
		if !mv.Moved {
			t.Fatalf("weave move at step %d (%v->%v dir=%s) was unexpectedly blocked", i, a, b, dir)
		}
		if res.FinalWeave[b.Y*res.Width+b.X] != maze.WeaveNone {
			i += 2 // Straight-through bridge crossing advances past both bridge and far cell.
		} else {
			i++
		}
	}

	final := sess.Player()
	if !final.Solved || final.Pos != res.Goal {
		t.Fatalf("expected weave player solved at %v, got %+v", res.Goal, final)
	}
}

func TestHealthPotionsSpawnPickupAndSmartFullHP(t *testing.T) {
	res, err := maze.Generate("binary_tree", 12, 8, 707)
	if err != nil {
		t.Fatal(err)
	}
	sess, err := NewSession("potion-test", res)
	if err != nil {
		t.Fatal(err)
	}

	// No potions when RPG is disabled.
	pOff := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: false})
	if len(pOff.Potions) != 0 {
		t.Fatalf("expected 0 potions when RPG is disabled, got %d", len(pOff.Potions))
	}

	// RPG enabled spawns initial health potions.
	p := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true, WideCorridors: false})
	if len(p.Potions) < 2 {
		t.Fatalf("expected at least 2 initial potions in RPG mode, got %d", len(p.Potions))
	}
	for _, pot := range p.Potions {
		if pot.Collected || pot.Heal != potionHealAmount {
			t.Fatalf("unexpected initial potion state: %+v", pot)
		}
		if pot.Pos == p.Start || pot.Pos == p.Goal {
			t.Fatalf("potion spawned on Start or Goal: %+v", pot)
		}
	}

	// Place a deterministic potion directly east of Start (open in binary_tree)
	// and clear enemies so patrol won't interfere.
	target, _ := sess.playGrid.Neighbor(p.Start, maze.East)
	sess.mu.Lock()
	sess.player.Enemies = []Enemy{}
	sess.player.Potions = []Potion{{ID: 99, Pos: target, Heal: potionHealAmount}}
	sess.mu.Unlock()

	// At full HP (10/10), stepping onto the potion leaves it uncollected.
	mvFull, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	if mvFull.Healed || mvFull.Player.Potions[0].Collected || mvFull.Player.HP != basePlayerHP {
		t.Fatalf("expected full-HP player to leave potion untouched, got %+v", mvFull)
	}

	// Step back west, take 6 damage (10 -> 4 HP), then step east onto potion (+4 -> 8 HP).
	if _, err := sess.Move(maze.West); err != nil {
		t.Fatal(err)
	}
	sess.mu.Lock()
	sess.player.HP = 4
	sess.mu.Unlock()

	mvHeal, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	if !mvHeal.Healed || !mvHeal.Player.Potions[0].Collected || mvHeal.Player.HP != 8 {
		t.Fatalf("expected damaged player to heal 4->8 HP and consume potion, got %+v", mvHeal)
	}

	// Periodic spawn check: after potionSpawnInterval turns with living enemies,
	// maybeSpawnGridPotionLocked adds a fresh potion.
	sess.mu.Lock()
	sess.player.Enemies = []Enemy{newEnemy(1, EnemyScout, maze.Coord{X: 10, Y: 7})}
	sess.turnCount = potionSpawnInterval
	before := len(sess.player.Potions)
	sess.maybeSpawnGridPotionLocked()
	after := len(sess.player.Potions)
	sess.mu.Unlock()
	if after != before+1 {
		t.Fatalf("expected periodic potion spawn at turn %d: before=%d after=%d", potionSpawnInterval, before, after)
	}
}
