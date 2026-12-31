package game

import (
	"slices"
	"strings"
	"testing"

	"minotaur/internal/maze"
)

func mustGenerate(t *testing.T, topo, algo string, w, h, d, sizeT int, seed uint64) *maze.GenerationResult {
	t.Helper()
	var opts *maze.GenerateOptions
	if d > 0 || sizeT > 0 {
		opts = &maze.GenerateOptions{Depth: d, SizeT: sizeT}
	}
	res, err := maze.DefaultRegistry.GenerateWithOptions(topo, algo, w, h, seed, opts)
	if err != nil {
		t.Fatalf("Generate(%s, %s, %dx%dx%dx%d, %d) failed: %v", topo, algo, w, h, d, sizeT, seed, err)
	}
	return res
}

func assertGridConnected(t *testing.T, g *maze.Grid, start, goal maze.Coord) {
	t.Helper()
	total := g.Width * g.Height
	seen := make([]bool, total)
	q := []maze.Coord{start}
	seen[g.Index(start)] = true
	for head := 0; head < len(q); head++ {
		cur := q[head]
		for _, d := range maze.AllDirections {
			if g.HasWall(cur, d) {
				continue
			}
			nb, ok := g.Neighbor(cur, d)
			if !ok {
				continue
			}
			idx := g.Index(nb)
			if !seen[idx] {
				seen[idx] = true
				q = append(q, nb)
			}
		}
	}
	if len(q) != total {
		t.Fatalf("grid disconnected: reached %d/%d cells", len(q), total)
	}
	if !seen[g.Index(goal)] {
		t.Fatalf("goal %v unreachable from start %v", goal, start)
	}
}

func assertPolyConnected(t *testing.T, g *maze.PolyGraph, start, goal int) {
	t.Helper()
	total := len(g.Cells)
	seen := make([]bool, total)
	q := []int{start}
	seen[start] = true
	for head := 0; head < len(q); head++ {
		cur := q[head]
		for _, a := range g.Adj[cur] {
			if !g.Edges[a.EdgeID].Open || seen[a.Neighbor] {
				continue
			}
			seen[a.Neighbor] = true
			q = append(q, a.Neighbor)
		}
	}
	if len(q) != total {
		t.Fatalf("poly graph disconnected: reached %d/%d cells", len(q), total)
	}
	if !seen[goal] {
		t.Fatalf("goal cell %d unreachable from start cell %d", goal, start)
	}
}

func TestGuardianSpawnTelegraphKillAndPotionDrop(t *testing.T) {
	res := mustGenerate(t, maze.TopologySquare, "dfs", 9, 9, 0, 0, 42)
	sess, err := NewSession("guardian-test", res)
	if err != nil {
		t.Fatal(err)
	}

	p := sess.SpawnWithOptions(SpawnOptions{
		Enemies:  true,
		RPG:      true,
		PlayMode: PlayModeAction,
	})

	gIdx := -1
	for i := range p.Enemies {
		if p.Enemies[i].Kind == EnemyGuardian {
			gIdx = i
			break
		}
	}
	if gIdx == -1 {
		t.Fatalf("expected Minotaur Guardian to spawn on 9x9 Action RPG maze")
	}

	g := p.Enemies[gIdx]
	if g.HP != 15 || g.Attack != 4 || g.XPReward != 10 {
		t.Fatalf("unexpected guardian stats: %+v", g)
	}
	if g.Pos == p.Start || g.Pos == p.Goal {
		t.Fatalf("guardian must not spawn on Start or Goal: %+v", g.Pos)
	}

	// Verify ForceGuardian works on smaller mazes (<36 cells).
	small := mustGenerate(t, maze.TopologySquare, "dfs", 5, 5, 0, 0, 7)
	smallSess, err := NewSession("guardian-small", small)
	if err != nil {
		t.Fatal(err)
	}
	sp := smallSess.SpawnWithOptions(SpawnOptions{
		Enemies:       true,
		RPG:           true,
		ForceGuardian: true,
	})
	foundSmall := false
	for _, e := range sp.Enemies {
		if e.Kind == EnemyGuardian {
			foundSmall = true
			break
		}
	}
	if !foundSmall {
		t.Fatalf("expected ForceGuardian to spawn a Guardian on 5x5 maze")
	}

	// Test telegraph -> charge strike -> kill + guaranteed potion drop.
	sess.mu.Lock()
	var adjDir maze.Direction
	var adjPos maze.Coord
	for _, d := range maze.AllDirections {
		if nb, ok := sess.playGrid.Neighbor(sess.player.Enemies[gIdx].Pos, d); ok && !sess.playGrid.HasWall(sess.player.Enemies[gIdx].Pos, d) {
			adjDir = d.Opposite()
			adjPos = nb
			break
		}
	}
	// Remove other enemies so they don't interfere.
	sess.player.Enemies = []Enemy{sess.player.Enemies[gIdx]}
	sess.player.Pos = adjPos
	sess.player.HP = 20
	sess.player.MaxHP = 20
	sess.player.Attack = 2
	sess.turnCount = 1
	sess.stepEnemiesLocked(0)
	if !sess.player.Enemies[0].ChargeTelegraph {
		sess.mu.Unlock()
		t.Fatalf("expected Guardian to telegraph charge when player is adjacent")
	}
	if sess.player.Enemies[0].ChargeTarget == nil || *sess.player.Enemies[0].ChargeTarget != adjPos {
		sess.mu.Unlock()
		t.Fatalf("expected ChargeTarget to equal player pos %v, got %v", adjPos, sess.player.Enemies[0].ChargeTarget)
	}
	// Execute charge strike turn without player moving.
	hpBefore := sess.player.HP
	sess.turnCount++
	sess.stepEnemiesLocked(0)
	hpAfter := sess.player.HP
	if sess.player.Enemies[0].ChargeTelegraph {
		sess.mu.Unlock()
		t.Fatalf("expected ChargeTelegraph to clear after strike")
	}
	if hpBefore-hpAfter != 6 {
		sess.mu.Unlock()
		t.Fatalf("expected Guardian charge to deal bonus 6 dmg (4+2), got %d", hpBefore-hpAfter)
	}
	// Boost attack to slay Guardian in one hit.
	sess.player.Attack = 20
	potionsBefore := len(sess.player.Potions)
	xpBefore := sess.player.XP
	sess.mu.Unlock()

	mv, err := sess.Move(adjDir)
	if err != nil {
		t.Fatal(err)
	}
	if !mv.Combat || !mv.Player.GuardianSlain {
		t.Fatalf("expected GuardianSlain=true after killing Guardian, got %+v", mv.Player)
	}
	if !strings.Contains(mv.Player.LastEvent, "Minotaur Guardian") {
		t.Fatalf("expected dramatic LastEvent mentioning Minotaur Guardian, got %q", mv.Player.LastEvent)
	}
	if len(mv.Player.Potions) != potionsBefore+1 {
		t.Fatalf("expected guaranteed Health Potion drop on Guardian kill: before=%d after=%d", potionsBefore, len(mv.Player.Potions))
	}
	// 10 XP should have been awarded (may trigger level up, so check either XP or Level increased).
	if mv.Player.Level == 1 && mv.Player.XP < xpBefore+10 {
		t.Fatalf("expected +10 XP reward from Guardian kill, got level=%d xp=%d", mv.Player.Level, mv.Player.XP)
	}
}

func TestCarryOverRPGStats(t *testing.T) {
	res := mustGenerate(t, maze.TopologySquare, "dfs", 7, 7, 0, 0, 11)
	sess, err := NewSession("carry-test", res)
	if err != nil {
		t.Fatal(err)
	}

	p := sess.SpawnWithOptions(SpawnOptions{
		Enemies:       true,
		RPG:           true,
		CarryLevel:    4,
		CarryHP:       999, // should clamp to CarryMaxHP
		CarryMaxHP:    22,
		CarryXP:       5,
		CarryXPToNext: 16,
		CarryAttack:   6,
	})
	if p.Level != 4 || p.MaxHP != 22 || p.HP != 22 || p.XP != 5 || p.XPToNext != 16 || p.Attack != 6 {
		t.Fatalf("unexpected carried stats: lv=%d hp=%d/%d xp=%d/%d atk=%d", p.Level, p.HP, p.MaxHP, p.XP, p.XPToNext, p.Attack)
	}
}

func TestCrumblingThreadSealsDeadEndLeaf(t *testing.T) {
	res := mustGenerate(t, maze.TopologySquare, "dfs", 9, 9, 0, 0, 99)
	sess, err := NewSession("crumble-test", res)
	if err != nil {
		t.Fatal(err)
	}
	sess.SpawnWithOptions(SpawnOptions{
		PlayMode:  PlayModeExplore,
		Mutators:  []string{MutatorCrumblingThread},
		AllowUndo: true,
	})

	// Find a degree-1 leaf cell that isn't Start or Goal.
	var leaf maze.Coord
	var exitDir maze.Direction
	found := false
	for y := 0; y < sess.playGrid.Height && !found; y++ {
		for x := 0; x < sess.playGrid.Width && !found; x++ {
			c := maze.Coord{X: x, Y: y}
			if c == sess.player.Start || c == sess.player.Goal {
				continue
			}
			deg := 0
			var openDir maze.Direction
			for _, d := range maze.AllDirections {
				if !sess.playGrid.HasWall(c, d) {
					deg++
					openDir = d
				}
			}
			if deg == 1 {
				leaf = c
				exitDir = openDir
				found = true
			}
		}
	}
	if !found {
		t.Fatal("expected at least one degree-1 leaf in 9x9 DFS maze")
	}

	sess.mu.Lock()
	sess.player.Pos = leaf
	sess.mu.Unlock()

	mv, err := sess.Move(exitDir)
	if err != nil {
		t.Fatal(err)
	}
	if !mv.Moved {
		t.Fatalf("expected move out of leaf to succeed")
	}
	if !slices.Contains(mv.Player.SealedCoords, leaf) {
		t.Fatalf("expected leaf %v to be sealed, got %v", leaf, mv.Player.SealedCoords)
	}

	// Re-entry must be blocked.
	back, err := sess.Move(exitDir.Opposite())
	if err != nil {
		t.Fatal(err)
	}
	if back.Moved || !back.Blocked {
		t.Fatalf("expected re-entry into sealed leaf to be blocked, got %+v", back)
	}
}

func TestPrismEchoesRevealsFogBurstGridAnd3D(t *testing.T) {
	// Grid test.
	res := mustGenerate(t, maze.TopologySquare, "dfs", 11, 11, 0, 0, 55)
	sess, err := NewSession("prism-grid", res)
	if err != nil {
		t.Fatal(err)
	}
	p := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:      PlayModeExplore,
		WaystoneCount: 1,
		FogRadius:     2,
		Mutators:      []string{MutatorPrismEchoes},
	})
	if len(p.Waystones) == 0 {
		t.Fatal("expected at least 1 waystone")
	}
	ws := p.Waystones[0].Pos

	// Move player onto an open neighbor of the waystone, then step onto it.
	sess.mu.Lock()
	var stepDir maze.Direction
	for _, d := range maze.AllDirections {
		if nb, ok := sess.playGrid.Neighbor(ws, d); ok && !sess.playGrid.HasWall(ws, d) {
			sess.player.Pos = nb
			stepDir = d.Opposite()
			break
		}
	}
	sess.recomputeFogLocked()
	beforeCount := len(sess.player.RevealedCells)
	sess.mu.Unlock()

	mv, err := sess.Move(stepDir)
	if err != nil {
		t.Fatal(err)
	}
	if len(mv.Player.RevealedCells) <= beforeCount {
		t.Fatalf("expected Prism Echoes to expand RevealedCells: before=%d after=%d", beforeCount, len(mv.Player.RevealedCells))
	}

	// 3D test: verify burst spills across Z layers.
	res3 := mustGenerate(t, maze.TopologyCube3D, "dfs", 4, 4, 4, 0, 66)
	sess3, err := NewSession("prism-3d", res3)
	if err != nil {
		t.Fatal(err)
	}
	p3 := sess3.SpawnWithOptions(SpawnOptions{
		PlayMode:      PlayModeExplore,
		WaystoneCount: 1,
		FogRadius:     2,
		Mutators:      []string{MutatorPrismEchoes},
	})
	wsCell := p3.Waystones[0].Cell
	sess3.mu.Lock()
	sess3.triggerPrismEchoesPolyLocked(wsCell)
	zLayers := make(map[int]bool)
	for _, cid := range sess3.player.RevealedCells {
		zLayers[maze.CellCoord3D(res3.Cube3D, cid).Z] = true
	}
	sess3.mu.Unlock()
	if len(zLayers) < 2 {
		t.Fatalf("expected 3D Prism Echoes burst to spill across multiple Z layers, got %v", zLayers)
	}
}

func TestLivingLabyrinthConnectivityInvariance50Ticks(t *testing.T) {
	// Grid test.
	res := mustGenerate(t, maze.TopologySquare, "kruskal", 11, 11, 0, 0, 123)
	sess, err := NewSession("living-grid", res)
	if err != nil {
		t.Fatal(err)
	}
	sess.SpawnWithOptions(SpawnOptions{
		PlayMode: PlayModeExplore,
		Mutators: []string{MutatorLivingLabyrinth},
	})
	sess.mu.Lock()
	for tick := 1; tick <= 50; tick++ {
		sess.player.Moves = tick * livingLabyrinthInterval
		sess.maybeMutateLabyrinthLocked()
		assertGridConnected(t, sess.playGrid, sess.player.Start, sess.player.Goal)
	}
	mc := sess.player.MutationCount
	mwLen := len(sess.player.MutatedWalls)
	sess.mu.Unlock()
	if mc == 0 || mwLen == 0 {
		t.Fatalf("expected grid Living Labyrinth mutations: count=%d walls=%d", mc, mwLen)
	}

	// 3D Cube test.
	res3 := mustGenerate(t, maze.TopologyCube3D, "prim", 4, 4, 4, 0, 321)
	sess3, err := NewSession("living-3d", res3)
	if err != nil {
		t.Fatal(err)
	}
	sess3.SpawnWithOptions(SpawnOptions{
		PlayMode: PlayModeExplore,
		Mutators: []string{MutatorLivingLabyrinth},
	})
	sess3.mu.Lock()
	for tick := 1; tick <= 50; tick++ {
		sess3.player.Moves = tick * livingLabyrinthInterval
		sess3.maybeMutateLabyrinthLocked()
		assertPolyConnected(t, sess3.polyGraph, sess3.player.StartCell, sess3.player.GoalCell)
	}
	if sess3.player.MutationCount == 0 || len(sess3.player.MutatedWalls3D) == 0 || len(sess3.player.MutatedOpen) == 0 {
		sess3.mu.Unlock()
		t.Fatalf("expected 3D Living Labyrinth mutations to populate MutatedWalls3D & MutatedOpen")
	}
	sess3.mu.Unlock()

	// 4D Hypercube test.
	res4 := mustGenerate(t, maze.TopologyHyper4D, "dfs", 3, 3, 3, 3, 456)
	sess4, err := NewSession("living-4d", res4)
	if err != nil {
		t.Fatal(err)
	}
	sess4.SpawnWithOptions(SpawnOptions{
		PlayMode: PlayModeExplore,
		Mutators: []string{MutatorLivingLabyrinth},
	})
	sess4.mu.Lock()
	for tick := 1; tick <= 50; tick++ {
		sess4.player.Moves = tick * livingLabyrinthInterval
		sess4.maybeMutateLabyrinthLocked()
		assertPolyConnected(t, sess4.polyGraph, sess4.player.StartCell, sess4.player.GoalCell)
	}
	if sess4.player.MutationCount == 0 || len(sess4.player.MutatedWalls4D) == 0 || len(sess4.player.MutatedOpen) == 0 {
		sess4.mu.Unlock()
		t.Fatalf("expected 4D Living Labyrinth mutations to populate MutatedWalls4D & MutatedOpen")
	}
	sess4.mu.Unlock()
}

func TestBlindCompassRevealTriggers(t *testing.T) {
	// 1. Revealed by Hint.
	res := mustGenerate(t, maze.TopologySquare, "dfs", 11, 11, 0, 0, 77)
	sess, err := NewSession("blind-hint", res)
	if err != nil {
		t.Fatal(err)
	}
	p := sess.SpawnWithOptions(SpawnOptions{
		PlayMode: PlayModeExplore,
		Mutators: []string{MutatorBlindCompass},
	})
	if !p.GoalHidden {
		t.Fatal("expected GoalHidden=true at spawn with blind_compass")
	}
	hr, err := sess.UseHint()
	if err != nil {
		t.Fatal(err)
	}
	if hr.Player.GoalHidden {
		t.Fatal("expected UseHint to reveal GoalHidden")
	}

	// 2. Revealed by proximity <= 3 BFS steps.
	p = sess.SpawnWithOptions(SpawnOptions{
		PlayMode: PlayModeExplore,
		Mutators: []string{MutatorBlindCompass},
	})
	if !p.GoalHidden {
		t.Fatal("expected GoalHidden=true on respawn")
	}
	sess.mu.Lock()
	goalDists := computeBoundedDistances(sess.playGrid, sess.activeWeaveLocked(), sess.player.Goal, 3)
	for idx, d := range goalDists {
		if d == 2 {
			sess.player.Pos = sess.playGrid.CoordAt(idx)
			break
		}
	}
	sess.checkBlindCompassLocked(false)
	hidden := sess.player.GoalHidden
	sess.mu.Unlock()
	if hidden {
		t.Fatal("expected proximity <= 3 steps to reveal GoalHidden")
	}

	// 3. Revealed by collecting a Waystone.
	p = sess.SpawnWithOptions(SpawnOptions{
		PlayMode:      PlayModeExplore,
		WaystoneCount: 1,
		Mutators:      []string{MutatorBlindCompass},
	})
	if !p.GoalHidden {
		t.Fatal("expected GoalHidden=true with waystone")
	}
	sess.mu.Lock()
	sess.checkBlindCompassLocked(true)
	hidden = sess.player.GoalHidden
	sess.mu.Unlock()
	if hidden {
		t.Fatal("expected collecting a Waystone to reveal GoalHidden")
	}
}

func TestUndoPreview(t *testing.T) {
	res := mustGenerate(t, maze.TopologySquare, "dfs", 7, 7, 0, 0, 88)
	sess, err := NewSession("undo-preview", res)
	if err != nil {
		t.Fatal(err)
	}
	p := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:  PlayModeExplore,
		AllowUndo: true,
	})
	if p.HasUndoPreview {
		t.Fatal("expected HasUndoPreview=false before any move")
	}

	var dir maze.Direction
	for _, d := range maze.AllDirections {
		if !sess.playGrid.HasWall(p.Pos, d) {
			dir = d
			break
		}
	}
	mv, err := sess.Move(dir)
	if err != nil {
		t.Fatal(err)
	}
	if !mv.Player.HasUndoPreview || mv.Player.UndoPreviewCoord == nil || *mv.Player.UndoPreviewCoord != p.Pos {
		t.Fatalf("expected UndoPreviewCoord=%v, got %+v", p.Pos, mv.Player.UndoPreviewCoord)
	}

	ur, err := sess.Undo()
	if err != nil {
		t.Fatal(err)
	}
	if !ur.Undone || ur.Player.HasUndoPreview {
		t.Fatalf("expected Undo to succeed and clear HasUndoPreview, got %+v", ur)
	}
}

func TestDailyPoolHasSpatialExclusiveAndMutators(t *testing.T) {
	hasSpatial := false
	for _, c := range dailyPool {
		if c.algo == "knotted_corridor" || c.algo == "honeycomb_24cell" || c.algo == "hopf_fibration" || c.algo == "klein_bottle" {
			hasSpatial = true
			break
		}
	}
	if !hasSpatial {
		t.Fatal("expected dailyPool to include spatial-exclusive 3D/4D algorithms")
	}

	// Verify determinism and that at least one day in 2026-01 has a mutator.
	specA, err := DailyConfig("2026-01-15")
	if err != nil {
		t.Fatal(err)
	}
	specB, err := DailyConfig("2026-01-15")
	if err != nil {
		t.Fatal(err)
	}
	if specA.Seed != specB.Seed || !slices.Equal(specA.Mutators, specB.Mutators) {
		t.Fatalf("DailyConfig not deterministic: %+v vs %+v", specA, specB)
	}
	foundMutator := false
	for day := 1; day <= 31; day++ {
		date := "2026-01-" + string(rune('0'+day/10)) + string(rune('0'+day%10))
		sp, err := DailyConfig(date)
		if err != nil {
			t.Fatal(err)
		}
		if len(sp.Mutators) > 0 {
			foundMutator = true
			break
		}
	}
	if !foundMutator {
		t.Fatal("expected at least one daily labyrinth in Jan 2026 to rotate a mutator")
	}
}
