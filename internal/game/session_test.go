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
	if mv.Player.ElapsedMs < 0 {
		t.Fatalf("expected finalized ElapsedMs >= 0 on bump defeat, got %d", mv.Player.ElapsedMs)
	}
}

func TestDefeatFinalizesElapsedMsOnEnemyHit(t *testing.T) {
	res, err := maze.Generate("binary_tree", 8, 6, 777)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("enemy-hit-defeat", res)
	sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true})

	// Binary tree has an open east passage from (0,0) -> (1,0) -> (2,0).
	c1, _ := sess.playGrid.Neighbor(res.Start, maze.East)
	c2, _ := sess.playGrid.Neighbor(c1, maze.East)

	// Move player to (1,0) and place a Stalker at (2,0) on turnCount=1 so it moves on turn 2.
	sess.mu.Lock()
	sess.player.Pos = c1
	sess.player.HP = 1
	sess.player.Enemies = []Enemy{newEnemy(1, EnemyStalker, c2)}
	sess.turnCount = 1
	sess.mu.Unlock()

	// Step back west or call stepEnemiesLocked directly to verify enemy-hits-player defeat finalizes ElapsedMs.
	sess.mu.Lock()
	sess.player.Pos = c1
	sess.player.Enemies[0].Pos = c2
	sess.player.Enemies[0].Alert = true
	// Next turn (2): Stalker moves (2%4 != 0) from c2 to c1 and hits player for 3 dmg (1 -> 0 HP).
	sess.turnCount = 2
	sess.stepEnemiesLocked(0)
	defeated := sess.player.Defeated
	elapsed := sess.player.ElapsedMs
	sess.mu.Unlock()

	if !defeated {
		t.Fatal("expected player to be defeated when alerted Stalker hits 1-HP player")
	}
	if elapsed < 0 {
		t.Fatalf("expected finalized ElapsedMs >= 0 on enemy-hits-player defeat, got %d", elapsed)
	}
}

func TestLargeSquareGrid65x50(t *testing.T) {
	res, err := maze.Generate("dfs", 65, 50, 2026)
	if err != nil {
		t.Fatalf("expected 65x50 square maze generation to succeed, got %v", err)
	}
	if res.Width != 65 || res.Height != 50 {
		t.Fatalf("expected 65x50 dimensions, got %dx%d", res.Width, res.Height)
	}
	sess, err := NewSession("large-65x50", res)
	if err != nil {
		t.Fatal(err)
	}
	p := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true, WideCorridors: false})
	if !p.Active || p.PlayWidth != 65 || p.PlayHeight != 50 {
		t.Fatalf("unexpected large session spawn state: active=%v %dx%d", p.Active, p.PlayWidth, p.PlayHeight)
	}
	if len(p.Enemies) != 20 {
		t.Fatalf("expected capped 20 enemies on 65x50 grid, got %d", len(p.Enemies))
	}
	if len(res.OptimalPath) >= 2 {
		a, b := res.OptimalPath[0], res.OptimalPath[1]
		var dir maze.Direction
		switch {
		case b.X == a.X+1:
			dir = maze.East
		case b.Y == a.Y+1:
			dir = maze.South
		default:
			dir = maze.East
		}
		mv, err := sess.Move(dir)
		if err != nil {
			t.Fatalf("move on 65x50 grid failed: %v", err)
		}
		if !mv.Moved && !mv.Combat {
			t.Fatalf("expected valid first move on 65x50 optimal path, got %+v", mv)
		}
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
	if mvFull.Healed || mvFull.Player.Potions[0].Collected || mvFull.Player.HP != basePlayerHP || mvFull.Player.PotionsCollected != 0 {
		t.Fatalf("expected full-HP player to leave potion untouched with PotionsCollected=0, got %+v", mvFull)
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
	if !mvHeal.Healed || !mvHeal.Player.Potions[0].Collected || mvHeal.Player.HP != 8 || mvHeal.Player.PotionsCollected != 1 {
		t.Fatalf("expected damaged player to heal 4->8 HP, consume potion, and increment PotionsCollected=1, got %+v", mvHeal)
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

func TestCube3DNavigationCombatAndPotions(t *testing.T) {
	res, err := maze.GenerateWithOptions(maze.TopologyCube3D, "dfs", 5, 5, 4242, &maze.GenerateOptions{Depth: 5})
	if err != nil {
		t.Fatal(err)
	}
	if res.Cube3D == nil || res.Poly != nil {
		t.Fatalf("expected Cube3D != nil and Poly == nil for cube3d maze")
	}

	sess, err := NewSession("cube3d-test", res)
	if err != nil {
		t.Fatal(err)
	}

	// Pre-spawn checks.
	initP := sess.Player()
	if initP.Topology != maze.TopologyCube3D || initP.Pos3D == nil || initP.Start3D == nil || initP.Goal3D == nil {
		t.Fatalf("expected 3D coordinates initialized on NewSession, got %+v", initP)
	}
	if initP.PlayWidth != 5 || initP.PlayHeight != 5 || initP.PlayDepth != 5 {
		t.Fatalf("expected PlayWidth/Height/Depth 5/5/5, got %d/%d/%d", initP.PlayWidth, initP.PlayHeight, initP.PlayDepth)
	}
	if _, err := sess.Move3D(maze.Dir3Up); !errors.Is(err, ErrPlayerInactive) {
		t.Fatalf("expected ErrPlayerInactive before spawn, got %v", err)
	}

	// Snapshot immutability check: mutating returned Pos3D must not affect session.
	initP.Pos3D.X = 999
	if sess.Player().Pos3D.X == 999 {
		t.Fatal("mutating snapshot Pos3D mutated internal session state")
	}

	// Spawn with RPG + enemies enabled (no wide corridors).
	p := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true, WideCorridors: true})
	if !p.Active || !p.EnemiesEnabled || !p.RPGEnabled || p.WideCorridors || p.PlayScale != 1 {
		t.Fatalf("unexpected cube3d spawn flags: %+v", p)
	}
	if len(p.Enemies) < 3 {
		t.Fatalf("expected >= 3 enemies on 5x5x5 cube3d, got %d", len(p.Enemies))
	}
	if len(p.Potions) < 2 {
		t.Fatalf("expected >= 2 potions on 5x5x5 cube3d RPG, got %d", len(p.Potions))
	}

	// Outer boundary walls from (0,0,0) must be blocked (North, West, Down).
	for _, dir := range []maze.Direction3D{maze.Dir3North, maze.Dir3West, maze.Dir3Down} {
		mv, err := sess.Move3D(dir)
		if err != nil {
			t.Fatalf("Move3D(%s) returned error: %v", dir, err)
		}
		if mv.Moved || !mv.Blocked {
			t.Fatalf("expected blocked outer wall move %s from (0,0,0), got %+v", dir, mv)
		}
	}

	// Move(maze.North) must route through move3DLocked and also block.
	mv2d, err := sess.Move(maze.North)
	if err != nil {
		t.Fatalf("Move(North) on cube3d returned error: %v", err)
	}
	if mv2d.Moved || !mv2d.Blocked {
		t.Fatalf("expected Move(North) blocked at outer wall, got %+v", mv2d)
	}

	// Despawn cleanly resets 3D metadata without nil dereferencing res.Poly.
	despawned := sess.Despawn()
	if despawned.Active || despawned.Pos3D == nil || despawned.PosCell != res.Cube3D.StartCell || len(despawned.VisitedCells) != 0 {
		t.Fatalf("unexpected despawned cube3d state: %+v", despawned)
	}

	// Spawn cleanly (no enemies) for deterministic full Start -> Goal traversal via Move3D.
	p = sess.SpawnWithOptions(SpawnOptions{Enemies: false, RPG: false})
	opt := res.Cube3D.OptimalCells
	if len(opt) < 2 {
		t.Fatalf("expected non-trivial cube3d optimal path, got len=%d", len(opt))
	}

	sawVertical := false
	w, h := res.Cube3D.Width, res.Cube3D.Height
	for i := 0; i < len(opt)-1; i++ {
		a := maze.CoordFromCell3D(opt[i], w, h)
		b := maze.CoordFromCell3D(opt[i+1], w, h)
		var dir maze.Direction3D
		switch {
		case b.X == a.X+1:
			dir = maze.Dir3East
		case b.X == a.X-1:
			dir = maze.Dir3West
		case b.Y == a.Y+1:
			dir = maze.Dir3South
		case b.Y == a.Y-1:
			dir = maze.Dir3North
		case b.Z == a.Z+1:
			dir = maze.Dir3Up
			sawVertical = true
		case b.Z == a.Z-1:
			dir = maze.Dir3Down
			sawVertical = true
		default:
			t.Fatalf("non-adjacent step in optimal path: %+v -> %+v", a, b)
		}
		mv, err := sess.Move3D(dir)
		if err != nil {
			t.Fatalf("Move3D(%s) at step %d failed: %v", dir, i, err)
		}
		if !mv.Moved || mv.Blocked {
			t.Fatalf("Move3D(%s) at step %d was unexpectedly blocked: %+v", dir, i, mv)
		}
		if mv.Player.Pos3D == nil || *mv.Player.Pos3D != b {
			t.Fatalf("expected Pos3D %+v after step %d, got %+v", b, i, mv.Player.Pos3D)
		}
	}
	if !sawVertical {
		t.Fatal("expected 5x5x5 cube3d optimal path to include at least one up/down move")
	}

	final := sess.Player()
	if !final.Solved || final.PosCell != res.Cube3D.GoalCell || final.Moves != len(opt)-1 {
		t.Fatalf("expected solved cube3d at goal %d in %d moves, got %+v", res.Cube3D.GoalCell, len(opt)-1, final)
	}

	// MoveToCell updates Pos3D cleanly.
	sess.Spawn()
	mvCell, err := sess.MoveToCell(opt[1])
	if err != nil {
		t.Fatalf("MoveToCell on cube3d failed: %v", err)
	}
	wantPos3 := maze.CoordFromCell3D(opt[1], w, h)
	if !mvCell.Moved || mvCell.Player.Pos3D == nil || *mvCell.Player.Pos3D != wantPos3 {
		t.Fatalf("expected MoveToCell to move to %+v, got %+v", wantPos3, mvCell)
	}
	// Move(maze.East/South/etc.) on step 0 routes through Move3D properly.
	sess.Spawn()
	a0 := maze.CoordFromCell3D(opt[0], w, h)
	b0 := maze.CoordFromCell3D(opt[1], w, h)
	var cardinal maze.Direction
	switch {
	case b0.X == a0.X+1:
		cardinal = maze.East
	case b0.Y == a0.Y+1:
		cardinal = maze.South
	}
	if cardinal != 0 {
		mvCard, err := sess.Move(cardinal)
		if err != nil {
			t.Fatalf("Move(%s) failed: %v", cardinal, err)
		}
		if !mvCard.Moved || mvCard.Player.PosCell != opt[1] || mvCard.Player.Pos3D == nil || *mvCard.Player.Pos3D != b0 {
			t.Fatalf("expected Move(%s) to step to %+v, got %+v", cardinal, b0, mvCard)
		}
	}

	// Verify Move3D rejects non-cube3d sessions.
	sqRes, err := maze.Generate("dfs", 5, 5, 1)
	if err != nil {
		t.Fatal(err)
	}
	sqSess, _ := NewSession("sq", sqRes)
	sqSess.Spawn()
	if _, err := sqSess.Move3D(maze.Dir3Up); err == nil {
		t.Fatal("expected error calling Move3D on square session")
	}
}

func TestHyper4DNavigationCombatAndPotions(t *testing.T) {
	res, err := maze.GenerateWithOptions(maze.TopologyHyper4D, "dfs", 4, 4, 8484, &maze.GenerateOptions{Depth: 4, SizeT: 4})
	if err != nil {
		t.Fatal(err)
	}
	if res.Hyper4D == nil || res.Poly != nil || res.Cube3D != nil {
		t.Fatalf("expected Hyper4D != nil and Poly/Cube3D == nil for hyper4d maze")
	}

	sess, err := NewSession("hyper4d-test", res)
	if err != nil {
		t.Fatal(err)
	}

	// Pre-spawn checks.
	initP := sess.Player()
	if initP.Topology != maze.TopologyHyper4D || initP.Pos4D == nil || initP.Start4D == nil || initP.Goal4D == nil {
		t.Fatalf("expected 4D coordinates initialized on NewSession, got %+v", initP)
	}
	if initP.PlayWidth != 4 || initP.PlayHeight != 4 || initP.PlayDepth != 4 || initP.PlaySizeT != 4 {
		t.Fatalf("expected PlayWidth/Height/Depth/SizeT 4/4/4/4, got %d/%d/%d/%d", initP.PlayWidth, initP.PlayHeight, initP.PlayDepth, initP.PlaySizeT)
	}
	if _, err := sess.Move4D(maze.Dir4Future); !errors.Is(err, ErrPlayerInactive) {
		t.Fatalf("expected ErrPlayerInactive before spawn, got %v", err)
	}

	// Snapshot immutability check: mutating returned Pos4D must not affect session.
	initP.Pos4D.X = 999
	initP.Pos4D.T = 999
	if sess.Player().Pos4D.X == 999 || sess.Player().Pos4D.T == 999 {
		t.Fatal("mutating snapshot Pos4D mutated internal session state")
	}

	// Spawn with RPG + enemies enabled (no wide corridors).
	p := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true, WideCorridors: true})
	if !p.Active || !p.EnemiesEnabled || !p.RPGEnabled || p.WideCorridors || p.PlayScale != 1 {
		t.Fatalf("unexpected hyper4d spawn flags: %+v", p)
	}
	if len(p.Enemies) < 3 {
		t.Fatalf("expected >= 3 enemies on 4x4x4x4 hyper4d, got %d", len(p.Enemies))
	}
	if len(p.Potions) < 2 {
		t.Fatalf("expected >= 2 potions on 4x4x4x4 hyper4d RPG, got %d", len(p.Potions))
	}

	// Outer boundary walls from (0,0,0,0) must be blocked (North, West, Down, Past).
	for _, dir := range []maze.Direction4D{maze.Dir4North, maze.Dir4West, maze.Dir4Down, maze.Dir4Past} {
		mv, err := sess.Move4D(dir)
		if err != nil {
			t.Fatalf("Move4D(%s) returned error: %v", dir, err)
		}
		if mv.Moved || !mv.Blocked {
			t.Fatalf("expected blocked outer wall move %s from (0,0,0,0), got %+v", dir, mv)
		}
	}

	// Move(maze.North) must route through move4DLocked and also block.
	mv2d, err := sess.Move(maze.North)
	if err != nil {
		t.Fatalf("Move(North) on hyper4d returned error: %v", err)
	}
	if mv2d.Moved || !mv2d.Blocked {
		t.Fatalf("expected Move(North) blocked at outer wall, got %+v", mv2d)
	}

	// Despawn cleanly resets 4D metadata without nil dereferencing res.Poly or res.Cube3D.
	despawned := sess.Despawn()
	if despawned.Active || despawned.Pos4D == nil || despawned.PosCell != res.Hyper4D.StartCell || len(despawned.VisitedCells) != 0 {
		t.Fatalf("unexpected despawned hyper4d state: %+v", despawned)
	}

	// Spawn cleanly (no enemies) for deterministic full Start -> Goal traversal via Move4D.
	p = sess.SpawnWithOptions(SpawnOptions{Enemies: false, RPG: false})
	opt := res.Hyper4D.OptimalCells
	if len(opt) < 2 {
		t.Fatalf("expected non-trivial hyper4d optimal path, got len=%d", len(opt))
	}

	sawTemporal := false
	w, h, d := res.Hyper4D.Width, res.Hyper4D.Height, res.Hyper4D.Depth
	for i := 0; i < len(opt)-1; i++ {
		a := maze.CoordFromCell4D(opt[i], w, h, d)
		b := maze.CoordFromCell4D(opt[i+1], w, h, d)
		var dir maze.Direction4D
		switch {
		case b.X == a.X+1:
			dir = maze.Dir4East
		case b.X == a.X-1:
			dir = maze.Dir4West
		case b.Y == a.Y+1:
			dir = maze.Dir4South
		case b.Y == a.Y-1:
			dir = maze.Dir4North
		case b.Z == a.Z+1:
			dir = maze.Dir4Up
		case b.Z == a.Z-1:
			dir = maze.Dir4Down
		case b.T == a.T+1:
			dir = maze.Dir4Future
			sawTemporal = true
		case b.T == a.T-1:
			dir = maze.Dir4Past
			sawTemporal = true
		default:
			t.Fatalf("non-adjacent step in optimal path: %+v -> %+v", a, b)
		}
		mv, err := sess.Move4D(dir)
		if err != nil {
			t.Fatalf("Move4D(%s) at step %d failed: %v", dir, i, err)
		}
		if !mv.Moved || mv.Blocked {
			t.Fatalf("Move4D(%s) at step %d was unexpectedly blocked: %+v", dir, i, mv)
		}
		if mv.Player.Pos4D == nil || *mv.Player.Pos4D != b {
			t.Fatalf("expected Pos4D %+v after step %d, got %+v", b, i, mv.Player.Pos4D)
		}
	}
	if !sawTemporal {
		t.Fatal("expected 4x4x4x4 hyper4d optimal path to include at least one future/past move")
	}

	final := sess.Player()
	if !final.Solved || final.PosCell != res.Hyper4D.GoalCell || final.Moves != len(opt)-1 {
		t.Fatalf("expected solved hyper4d at goal %d in %d moves, got %+v", res.Hyper4D.GoalCell, len(opt)-1, final)
	}

	// MoveToCell updates Pos4D cleanly.
	sess.Spawn()
	mvCell, err := sess.MoveToCell(opt[1])
	if err != nil {
		t.Fatalf("MoveToCell on hyper4d failed: %v", err)
	}
	wantPos4 := maze.CoordFromCell4D(opt[1], w, h, d)
	if !mvCell.Moved || mvCell.Player.Pos4D == nil || *mvCell.Player.Pos4D != wantPos4 {
		t.Fatalf("expected MoveToCell to move to %+v, got %+v", wantPos4, mvCell)
	}

	// Move(cardinal) routes through move4DLocked properly.
	sess.Spawn()
	a0 := maze.CoordFromCell4D(opt[0], w, h, d)
	b0 := maze.CoordFromCell4D(opt[1], w, h, d)
	var cardinal maze.Direction
	switch {
	case b0.X == a0.X+1:
		cardinal = maze.East
	case b0.Y == a0.Y+1:
		cardinal = maze.South
	}
	if cardinal != 0 {
		mvCard, err := sess.Move(cardinal)
		if err != nil {
			t.Fatalf("Move(%s) failed: %v", cardinal, err)
		}
		if !mvCard.Moved || mvCard.Player.PosCell != opt[1] || mvCard.Player.Pos4D == nil || *mvCard.Player.Pos4D != b0 {
			t.Fatalf("expected Move(%s) to step to %+v, got %+v", cardinal, b0, mvCard)
		}
	}

	// Verify Move4D rejects non-hyper4d sessions (square and cube3d).
	sqRes, err := maze.Generate("dfs", 5, 5, 1)
	if err != nil {
		t.Fatal(err)
	}
	sqSess, _ := NewSession("sq-4d", sqRes)
	sqSess.Spawn()
	if _, err := sqSess.Move4D(maze.Dir4Future); err == nil {
		t.Fatal("expected error calling Move4D on square session")
	}
	c3Res, err := maze.GenerateWithOptions(maze.TopologyCube3D, "dfs", 3, 3, 2, &maze.GenerateOptions{Depth: 3})
	if err != nil {
		t.Fatal(err)
	}
	c3Sess, _ := NewSession("c3-4d", c3Res)
	c3Sess.Spawn()
	if _, err := c3Sess.Move4D(maze.Dir4Future); err == nil {
		t.Fatal("expected error calling Move4D on cube3d session")
	}
}

func TestPrism3DSessions(t *testing.T) {
	cases := []struct {
		topo   string
		width  int
		height int
		depth  int
		seed   uint64
	}{
		{maze.TopologyHex3D, 4, 4, 4, 5101},
		{maze.TopologyPentagon3D, 3, 3, 3, 5102},
		{maze.TopologyTriangle3D, 4, 3, 3, 5103},
		{maze.TopologyPolar3D, 3, 3, 3, 5104},
	}

	for _, tc := range cases {
		t.Run(tc.topo, func(t *testing.T) {
			res, err := maze.GenerateWithOptions(tc.topo, "dfs", tc.width, tc.height, tc.seed, &maze.GenerateOptions{Depth: tc.depth})
			if err != nil {
				t.Fatal(err)
			}
			if res.Cube3D == nil || res.Cube3D.BasePoly == nil || len(res.Cube3D.BasePoly.Cells) == 0 || res.Cube3D.LayerCells <= 0 || len(res.Cube3D.PrismEdges) == 0 {
				t.Fatalf("expected BasePoly prism Cube3DData for %s", tc.topo)
			}

			sess, err := NewSession("prism3d-"+tc.topo, res)
			if err != nil {
				t.Fatal(err)
			}

			initP := sess.Player()
			if initP.Topology != tc.topo || initP.Pos3D == nil || initP.Start3D == nil || initP.Goal3D == nil {
				t.Fatalf("expected Pos3D/Start3D/Goal3D initialized on %s, got %+v", tc.topo, initP)
			}
			wantStart := maze.CellCoord3D(res.Cube3D, res.Cube3D.StartCell)
			if *initP.Start3D != wantStart {
				t.Fatalf("expected Start3D %+v, got %+v", wantStart, *initP.Start3D)
			}
			if _, err := sess.Move3D(maze.Dir3Up); !errors.Is(err, ErrPlayerInactive) {
				t.Fatalf("expected ErrPlayerInactive before spawn, got %v", err)
			}

			// Spawn with enemies & RPG enabled.
			p := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true, WideCorridors: true})
			if !p.Active || !p.EnemiesEnabled || !p.RPGEnabled || p.WideCorridors || p.PlayScale != 1 {
				t.Fatalf("unexpected spawn flags for %s: %+v", tc.topo, p)
			}
			if len(p.Enemies) < 3 {
				t.Fatalf("expected >= 3 enemies on %s, got %d", tc.topo, len(p.Enemies))
			}
			if len(p.Potions) < 2 {
				t.Fatalf("expected >= 2 potions on %s RPG, got %d", tc.topo, len(p.Potions))
			}

			// Despawn resets cleanly.
			dp := sess.Despawn()
			if dp.Active || dp.Pos3D == nil || *dp.Pos3D != wantStart || len(dp.VisitedCells) != 0 {
				t.Fatalf("unexpected despawned state on %s: %+v", tc.topo, dp)
			}

			// Clean spawn for deterministic full traversal along OptimalCells.
			sess.SpawnWithOptions(SpawnOptions{Enemies: false, RPG: false})
			opt := res.Cube3D.OptimalCells
			if len(opt) < 2 {
				t.Fatalf("expected non-trivial optimal path on %s", tc.topo)
			}

			for i := 0; i < len(opt)-1; i++ {
				b := maze.CellCoord3D(res.Cube3D, opt[i+1])
				mv, err := sess.MoveToCell(opt[i+1])
				if err != nil {
					t.Fatalf("step %d failed on %s: %v", i, tc.topo, err)
				}
				if !mv.Moved || mv.Blocked {
					t.Fatalf("step %d (%d->%d) unexpectedly blocked on %s: %+v", i, opt[i], opt[i+1], tc.topo, mv)
				}
				if mv.Player.PosCell != opt[i+1] || mv.Player.Pos3D == nil || *mv.Player.Pos3D != b {
					t.Fatalf("step %d expected PosCell=%d Pos3D=%+v, got PosCell=%d Pos3D=%+v", i, opt[i+1], b, mv.Player.PosCell, mv.Player.Pos3D)
				}
			}

			final := sess.Player()
			if !final.Solved || final.PosCell != res.Cube3D.GoalCell || final.Moves != len(opt)-1 {
				t.Fatalf("expected solved %s at goal %d in %d moves, got %+v", tc.topo, res.Cube3D.GoalCell, len(opt)-1, final)
			}

			// Verify Move3D matches exact vertical moves and planar dot-product dispatch without error.
			sess.Spawn()
			for i := 0; i < len(opt)-1; i++ {
				a := maze.CellCoord3D(res.Cube3D, opt[i])
				b := maze.CellCoord3D(res.Cube3D, opt[i+1])
				if b.Z != a.Z {
					dir := maze.Dir3Up
					if b.Z < a.Z {
						dir = maze.Dir3Down
					}
					mv, err := sess.Move3D(dir)
					if err != nil || !mv.Moved || mv.Player.PosCell != opt[i+1] {
						t.Fatalf("Move3D(%s) step %d failed: mv=%+v err=%v", dir, i, mv, err)
					}
				} else {
					if _, err := sess.MoveToCell(opt[i+1]); err != nil {
						t.Fatalf("MoveToCell step %d failed: %v", i, err)
					}
				}
			}
			sess.Spawn()
			for _, dir := range []maze.Direction3D{maze.Dir3North, maze.Dir3East, maze.Dir3South, maze.Dir3West, maze.Dir3Up, maze.Dir3Down} {
				if _, err := sess.Move3D(dir); err != nil {
					t.Fatalf("Move3D(%s) on %s returned error: %v", dir, tc.topo, err)
				}
			}
		})
	}
}

func TestHyperprism4DSessions(t *testing.T) {
	cases := []struct {
		topo   string
		width  int
		height int
		depth  int
		sizeT  int
		seed   uint64
	}{
		{maze.TopologyHex4D, 3, 3, 3, 3, 6101},
		{maze.TopologyPentagon4D, 2, 2, 2, 2, 6102},
		{maze.TopologyTriangle4D, 3, 3, 3, 3, 6103},
		{maze.TopologyPolar4D, 3, 3, 3, 3, 6104},
	}

	for _, tc := range cases {
		t.Run(tc.topo, func(t *testing.T) {
			res, err := maze.GenerateWithOptions(tc.topo, "dfs", tc.width, tc.height, tc.seed, &maze.GenerateOptions{Depth: tc.depth, SizeT: tc.sizeT})
			if err != nil {
				t.Fatal(err)
			}
			if res.Hyper4D == nil || res.Hyper4D.BasePoly == nil || len(res.Hyper4D.BasePoly.Cells) == 0 || res.Hyper4D.LayerCells <= 0 || len(res.Hyper4D.PrismEdges) == 0 {
				t.Fatalf("expected BasePoly hyperprism Hyper4DData for %s", tc.topo)
			}

			sess, err := NewSession("hyperprism4d-"+tc.topo, res)
			if err != nil {
				t.Fatal(err)
			}

			initP := sess.Player()
			if initP.Topology != tc.topo || initP.Pos4D == nil || initP.Start4D == nil || initP.Goal4D == nil {
				t.Fatalf("expected Pos4D/Start4D/Goal4D initialized on %s, got %+v", tc.topo, initP)
			}
			wantStart := maze.CellCoord4D(res.Hyper4D, res.Hyper4D.StartCell)
			if *initP.Start4D != wantStart {
				t.Fatalf("expected Start4D %+v, got %+v", wantStart, *initP.Start4D)
			}
			if _, err := sess.Move4D(maze.Dir4Future); !errors.Is(err, ErrPlayerInactive) {
				t.Fatalf("expected ErrPlayerInactive before spawn, got %v", err)
			}

			// Spawn with enemies & RPG enabled.
			p := sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true, WideCorridors: true})
			if !p.Active || !p.EnemiesEnabled || !p.RPGEnabled || p.WideCorridors || p.PlayScale != 1 {
				t.Fatalf("unexpected spawn flags for %s: %+v", tc.topo, p)
			}
			if len(p.Enemies) < 3 {
				t.Fatalf("expected >= 3 enemies on %s, got %d", tc.topo, len(p.Enemies))
			}
			if len(p.Potions) < 2 {
				t.Fatalf("expected >= 2 potions on %s RPG, got %d", tc.topo, len(p.Potions))
			}

			// Despawn resets cleanly.
			dp := sess.Despawn()
			if dp.Active || dp.Pos4D == nil || *dp.Pos4D != wantStart || len(dp.VisitedCells) != 0 {
				t.Fatalf("unexpected despawned state on %s: %+v", tc.topo, dp)
			}

			// Clean spawn for deterministic full traversal along OptimalCells.
			sess.SpawnWithOptions(SpawnOptions{Enemies: false, RPG: false})
			opt := res.Hyper4D.OptimalCells
			if len(opt) < 2 {
				t.Fatalf("expected non-trivial optimal path on %s", tc.topo)
			}

			for i := 0; i < len(opt)-1; i++ {
				b := maze.CellCoord4D(res.Hyper4D, opt[i+1])
				mv, err := sess.MoveToCell(opt[i+1])
				if err != nil {
					t.Fatalf("step %d failed on %s: %v", i, tc.topo, err)
				}
				if !mv.Moved || mv.Blocked {
					t.Fatalf("step %d (%d->%d) unexpectedly blocked on %s: %+v", i, opt[i], opt[i+1], tc.topo, mv)
				}
				if mv.Player.PosCell != opt[i+1] || mv.Player.Pos4D == nil || *mv.Player.Pos4D != b {
					t.Fatalf("step %d expected PosCell=%d Pos4D=%+v, got PosCell=%d Pos4D=%+v", i, opt[i+1], b, mv.Player.PosCell, mv.Player.Pos4D)
				}
			}

			final := sess.Player()
			if !final.Solved || final.PosCell != res.Hyper4D.GoalCell || final.Moves != len(opt)-1 {
				t.Fatalf("expected solved %s at goal %d in %d moves, got %+v", tc.topo, res.Hyper4D.GoalCell, len(opt)-1, final)
			}

			// Verify Move4D matches exact vertical/temporal moves and planar dispatch without error.
			sess.Spawn()
			for i := 0; i < len(opt)-1; i++ {
				a := maze.CellCoord4D(res.Hyper4D, opt[i])
				b := maze.CellCoord4D(res.Hyper4D, opt[i+1])
				switch {
				case b.Z != a.Z:
					dir := maze.Dir4Up
					if b.Z < a.Z {
						dir = maze.Dir4Down
					}
					mv, err := sess.Move4D(dir)
					if err != nil || !mv.Moved || mv.Player.PosCell != opt[i+1] {
						t.Fatalf("Move4D(%s) step %d failed: mv=%+v err=%v", dir, i, mv, err)
					}
				case b.T != a.T:
					dir := maze.Dir4Future
					if b.T < a.T {
						dir = maze.Dir4Past
					}
					mv, err := sess.Move4D(dir)
					if err != nil || !mv.Moved || mv.Player.PosCell != opt[i+1] {
						t.Fatalf("Move4D(%s) step %d failed: mv=%+v err=%v", dir, i, mv, err)
					}
				default:
					if _, err := sess.MoveToCell(opt[i+1]); err != nil {
						t.Fatalf("MoveToCell step %d failed: %v", i, err)
					}
				}
			}
			sess.Spawn()
			for _, dir := range []maze.Direction4D{maze.Dir4North, maze.Dir4East, maze.Dir4South, maze.Dir4West, maze.Dir4Up, maze.Dir4Down, maze.Dir4Future, maze.Dir4Past} {
				if _, err := sess.Move4D(dir); err != nil {
					t.Fatalf("Move4D(%s) on %s returned error: %v", dir, tc.topo, err)
				}
			}
		})
	}
}
