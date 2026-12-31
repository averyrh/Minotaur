package game

import (
	"sync"
	"testing"
	"time"

	"minotaur/internal/maze"
)

func TestNewSessionAndStoreRejectNilResult(t *testing.T) {
	if _, err := NewSession("nil", nil); err == nil {
		t.Fatal("expected error for nil GenerationResult in NewSession")
	}
	store := NewStore(4)
	if _, err := store.Create(nil); err == nil {
		t.Fatal("expected error for nil GenerationResult in Store.Create")
	}
}

func TestSnapshotDeepCopyIsolation(t *testing.T) {
	res, err := maze.Generate("dfs", 11, 9, 4242)
	if err != nil {
		t.Fatal(err)
	}
	sess, err := NewSession("iso", res)
	if err != nil {
		t.Fatal(err)
	}
	snap := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:      PlayModeExplore,
		WaystoneCount: 2,
		FogRadius:     3,
		AllowUndo:     true,
	})
	if len(snap.Visited) == 0 || len(snap.Waystones) != 2 || len(snap.VisibleCells) == 0 || len(snap.RevealedCells) == 0 || snap.Par == nil {
		t.Fatalf("expected populated snapshot fields, got %+v", snap)
	}

	origVisited := snap.Visited[0]
	origWS := snap.Waystones[0].Collected
	origVis := snap.VisibleCells[0]
	origRev := snap.RevealedCells[0]
	origGold := snap.Par.GoldMs

	snap.Visited[0] = maze.Coord{X: 999, Y: 999}
	snap.Waystones[0].Collected = !origWS
	snap.VisibleCells[0] = -999
	snap.RevealedCells[0] = -999
	snap.Par.GoldMs = 1

	fresh := sess.Player()
	if fresh.Visited[0] != origVisited {
		t.Fatalf("mutating snapshot Visited aliased internal state: %+v vs %+v", fresh.Visited[0], origVisited)
	}
	if fresh.Waystones[0].Collected != origWS {
		t.Fatalf("mutating snapshot Waystones aliased internal state")
	}
	if fresh.VisibleCells[0] != origVis {
		t.Fatalf("mutating snapshot VisibleCells aliased internal state")
	}
	if fresh.RevealedCells[0] != origRev {
		t.Fatalf("mutating snapshot RevealedCells aliased internal state")
	}
	if fresh.Par.GoldMs != origGold {
		t.Fatalf("mutating snapshot Par aliased internal state")
	}
}

func TestConcurrentSessionContention(t *testing.T) {
	res, err := maze.Generate("dfs", 15, 11, 9999)
	if err != nil {
		t.Fatal(err)
	}
	sess, err := NewSession("contention", res)
	if err != nil {
		t.Fatal(err)
	}
	sess.SpawnWithOptions(SpawnOptions{
		PlayMode:      PlayModeExplore,
		WaystoneCount: 2,
		FogRadius:     3,
		AllowUndo:     true,
	})

	var wg sync.WaitGroup
	dirs := maze.AllDirections
	for g := range 8 {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			for step := range 40 {
				switch (id + step) % 5 {
				case 0:
					_, _ = sess.Move(dirs[step%len(dirs)])
				case 1:
					_, _ = sess.Undo()
				case 2:
					_, _ = sess.UseHint()
				case 3:
					p := sess.Player()
					if len(p.VisibleCells) > 0 {
						p.VisibleCells[0] = -1
					}
					if len(p.Visited) > 0 {
						p.Visited[0].X = -1
					}
				case 4:
					_ = sess.CheckTimeout()
				}
			}
		}(g)
	}
	wg.Wait()

	final := sess.Player()
	if !final.Active {
		t.Fatal("session unexpectedly inactive after concurrent operations")
	}
	if len(final.VisibleCells) > 0 && final.VisibleCells[0] == -1 {
		t.Fatal("concurrent snapshot mutation leaked into session VisibleCells")
	}
	if len(final.Visited) > 0 && final.Visited[0].X == -1 {
		t.Fatal("concurrent snapshot mutation leaked into session Visited")
	}
}

func TestUndoAndHintRespectExpiredCountdown(t *testing.T) {
	res, err := maze.Generate("binary_tree", 9, 7, 123)
	if err != nil {
		t.Fatal(err)
	}
	sess, err := NewSession("expired", res)
	if err != nil {
		t.Fatal(err)
	}
	p := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:  PlayModeTimeTrial,
		TrialRule: TrialRuleCountdown,
	})
	sess.mu.Lock()
	sess.startedAt = time.Now().Add(-time.Duration(p.Par.LimitMs+250) * time.Millisecond)
	sess.mu.Unlock()

	hint, err := sess.UseHint()
	if err != nil {
		t.Fatal(err)
	}
	if !hint.Player.TimedOut || hint.Player.HintsUsed != 0 {
		t.Fatalf("expected UseHint to detect expired countdown and not increment HintsUsed, got %+v", hint)
	}

	undo, err := sess.Undo()
	if err != nil {
		t.Fatal(err)
	}
	if undo.Undone || !undo.Player.TimedOut {
		t.Fatalf("expected Undo to be rejected after timeout, got %+v", undo)
	}
}

func TestCombatKillOnGoalBuildsSummaryAndStartsClock(t *testing.T) {
	res, err := maze.Generate("binary_tree", 7, 5, 333)
	if err != nil {
		t.Fatal(err)
	}
	sess, err := NewSession("kill-goal", res)
	if err != nil {
		t.Fatal(err)
	}
	sess.SpawnWithOptions(SpawnOptions{
		Enemies:        true,
		RPG:            true,
		FirstMoveClock: true,
	})

	// Move player one cell west of goal and place a 1-HP scout directly on Goal.
	var approach maze.Coord
	var dir maze.Direction
	found := false
	for _, d := range maze.AllDirections {
		if nb, ok := sess.playGrid.Neighbor(res.Goal, d); ok && sess.playGrid.CanMove(res.Goal, d) {
			approach = nb
			dir = d.Opposite()
			found = true
			break
		}
	}
	if !found {
		t.Fatal("goal had no open neighbor")
	}
	sess.mu.Lock()
	sess.player.Pos = approach
	sess.player.Visited = []maze.Coord{approach}
	e := newEnemy(99, EnemyScout, res.Goal)
	e.HP = 1
	sess.player.Enemies = []Enemy{e}
	sess.mu.Unlock()

	mv, err := sess.Move(dir)
	if err != nil {
		t.Fatal(err)
	}
	if !mv.Combat || !mv.Moved || !mv.Player.Solved {
		t.Fatalf("expected combat kill on goal to solve run, got %+v", mv)
	}
	if !mv.Player.TimerStarted {
		t.Fatal("expected combat move to start FirstMoveClock")
	}
	if mv.Player.Summary == nil {
		t.Fatal("expected RunSummary populated when solving via combat kill on Goal")
	}
}

func TestStudiesAndSeriesAllSpawnCleanly(t *testing.T) {
	cat := GetStudiesCatalog()
	all := make([]PuzzleSpec, 0, 32)
	for _, ch := range cat.Chapters {
		all = append(all, ch.Studies...)
	}
	for _, s := range cat.Series {
		all = append(all, s.Stages...)
	}
	for _, spec := range all {
		t.Run(spec.ID, func(t *testing.T) {
			var opts *maze.GenerateOptions
			if spec.Depth > 0 || spec.SizeT > 0 || spec.Chaos != nil {
				opts = &maze.GenerateOptions{Depth: spec.Depth, SizeT: spec.SizeT, Chaos: spec.Chaos}
			}
			res, err := maze.DefaultRegistry.GenerateWithOptions(spec.Topology, spec.Algorithm, spec.Width, spec.Height, spec.Seed, opts)
			if err != nil {
				t.Fatalf("generate failed: %v", err)
			}
			sess, err := NewSession(spec.ID, res)
			if err != nil {
				t.Fatalf("NewSession failed: %v", err)
			}
			p := sess.SpawnWithOptions(SpawnOptions{
				PlayMode:       spec.PlayMode,
				TrialRule:      spec.TrialRule,
				FirstMoveClock: spec.FirstMoveClock,
				WaystoneCount:  spec.WaystoneCount,
				FogRadius:      spec.FogRadius,
				AllowUndo:      spec.AllowUndo,
			})
			if !p.Active || len(p.Waystones) != spec.WaystoneCount || p.FogRadius != spec.FogRadius {
				t.Fatalf("unexpected spawn state for %s: active=%v ws=%d/%d fog=%d/%d", spec.ID, p.Active, len(p.Waystones), spec.WaystoneCount, p.FogRadius, spec.FogRadius)
			}
			hint, err := sess.UseHint()
			if err != nil {
				t.Fatalf("UseHint failed: %v", err)
			}
			if hint.Distance <= 0 && !p.Solved {
				t.Fatalf("expected positive hint distance for unsolved study %s, got %+v", spec.ID, hint)
			}
		})
	}
}

func TestLethalCombatMoveCollectsPotion(t *testing.T) {
	t.Run("grid", func(t *testing.T) {
		res, err := maze.Generate("binary_tree", 7, 5, 444)
		if err != nil {
			t.Fatal(err)
		}
		sess, err := NewSession("kill-potion-grid", res)
		if err != nil {
			t.Fatal(err)
		}
		sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true})

		var target maze.Coord
		var dir maze.Direction
		found := false
		for _, d := range maze.AllDirections {
			if nb, ok := sess.playGrid.Neighbor(res.Start, d); ok && sess.playGrid.CanMove(res.Start, d) {
				target = nb
				dir = d
				found = true
				break
			}
		}
		if !found {
			t.Fatal("start had no open neighbor")
		}

		sess.mu.Lock()
		sess.player.HP = 5
		e := newEnemy(101, EnemyScout, target)
		e.HP = 1
		sess.player.Enemies = []Enemy{e}
		sess.player.Potions = []Potion{{ID: 1, Pos: target, Heal: 4}}
		sess.mu.Unlock()

		mv, err := sess.Move(dir)
		if err != nil {
			t.Fatal(err)
		}
		if !mv.Combat || !mv.Moved || !mv.Healed {
			t.Fatalf("expected lethal combat move onto potion tile to heal player, got %+v", mv)
		}
		if mv.Player.HP != 9 || mv.Player.PotionsCollected != 1 || !mv.Player.Potions[0].Collected {
			t.Fatalf("unexpected post-heal state: hp=%d collected=%d potion=%+v", mv.Player.HP, mv.Player.PotionsCollected, mv.Player.Potions[0])
		}
	})

	t.Run("poly", func(t *testing.T) {
		res, err := maze.GenerateWithTopology(maze.TopologyHex, "prim", 6, 5, 555)
		if err != nil {
			t.Fatal(err)
		}
		sess, err := NewSession("kill-potion-poly", res)
		if err != nil {
			t.Fatal(err)
		}
		sess.SpawnWithOptions(SpawnOptions{Enemies: true, RPG: true})

		targetCell := -1
		for _, a := range sess.polyGraph.Adj[res.Poly.StartCell] {
			if sess.polyGraph.Edges[a.EdgeID].Open {
				targetCell = a.Neighbor
				break
			}
		}
		if targetCell == -1 {
			t.Fatal("poly start had no open neighbor")
		}

		sess.mu.Lock()
		sess.player.HP = 5
		e := newEnemy(202, EnemyScout, maze.Coord{})
		e.Cell = targetCell
		e.prevCell = targetCell
		e.HP = 1
		sess.player.Enemies = []Enemy{e}
		sess.player.Potions = []Potion{{ID: 1, Cell: targetCell, Heal: 4}}
		sess.mu.Unlock()

		mv, err := sess.MoveToCell(targetCell)
		if err != nil {
			t.Fatal(err)
		}
		if !mv.Combat || !mv.Moved || !mv.Healed {
			t.Fatalf("expected lethal poly combat move onto potion tile to heal player, got %+v", mv)
		}
		if mv.Player.HP != 9 || mv.Player.PotionsCollected != 1 || !mv.Player.Potions[0].Collected {
			t.Fatalf("unexpected post-heal poly state: hp=%d collected=%d potion=%+v", mv.Player.HP, mv.Player.PotionsCollected, mv.Player.Potions[0])
		}
	})
}
