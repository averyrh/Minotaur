package game

import (
	"slices"
	"strings"
	"testing"
	"time"

	"minotaur/internal/maze"
)

func TestSpawnOptionsNormalization(t *testing.T) {
	// Zero-value preserves legacy behavior.
	res, err := maze.Generate("dfs", 9, 7, 11)
	if err != nil {
		t.Fatal(err)
	}
	sess, err := NewSession("norm", res)
	if err != nil {
		t.Fatal(err)
	}
	pLegacy := sess.Spawn()
	if !pLegacy.TimerStarted || pLegacy.FirstMoveClock || len(pLegacy.Waystones) != 0 || pLegacy.FogRadius != 0 || pLegacy.AllowUndo || pLegacy.EnemiesEnabled {
		t.Fatalf("unexpected legacy Spawn() state: %+v", pLegacy)
	}

	// time_trial forces Enemies/RPG/Wide off and defaults TrialRule to zen_pace.
	pTrial := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:      PlayModeTimeTrial,
		Enemies:       true,
		RPG:           true,
		WideCorridors: true,
		WaystoneCount: 99, // clamps to 4
		FogRadius:     1,  // clamps to 2
		AllowUndo:     true,
	})
	if pTrial.EnemiesEnabled || pTrial.RPGEnabled || pTrial.WideCorridors {
		t.Fatalf("time_trial must disable enemies/rpg/wide: %+v", pTrial)
	}
	if pTrial.TrialRule != TrialRuleZenPace {
		t.Fatalf("expected default trialRule zen_pace, got %q", pTrial.TrialRule)
	}
	if len(pTrial.Waystones) != 4 {
		t.Fatalf("expected WaystoneCount clamped to 4, got %d", len(pTrial.Waystones))
	}
	if pTrial.FogRadius != 2 {
		t.Fatalf("expected FogRadius clamped to 2, got %d", pTrial.FogRadius)
	}
	if !pTrial.AllowUndo {
		t.Fatalf("expected AllowUndo true for zen_pace time_trial")
	}

	// countdown forces AllowUndo off and sets LimitMs = BronzeMs.
	pCountdown := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:  PlayModeTimeTrial,
		TrialRule: TrialRuleCountdown,
		AllowUndo: true,
		FogRadius: 99, // clamps to 5
	})
	if pCountdown.AllowUndo {
		t.Fatal("countdown must force AllowUndo false")
	}
	if pCountdown.FogRadius != 5 {
		t.Fatalf("expected FogRadius clamped to 5, got %d", pCountdown.FogRadius)
	}
	if pCountdown.Par == nil || pCountdown.Par.LimitMs != pCountdown.Par.BronzeMs || pCountdown.Par.LimitMs <= 0 {
		t.Fatalf("expected countdown LimitMs == BronzeMs, got %+v", pCountdown.Par)
	}

	// enemies enabled forces WaystoneCount=0, FogRadius=0, AllowUndo=false.
	pAction := sess.SpawnWithOptions(SpawnOptions{
		Enemies:       true,
		WaystoneCount: 3,
		FogRadius:     3,
		AllowUndo:     true,
	})
	if len(pAction.Waystones) != 0 || pAction.FogRadius != 0 || pAction.AllowUndo {
		t.Fatalf("enemies must force waystones/fog/undo off: %+v", pAction)
	}
}

func TestFirstMoveClock(t *testing.T) {
	res, err := maze.Generate("binary_tree", 9, 7, 22)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("fmc", res)
	p := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:       PlayModeTimeTrial,
		FirstMoveClock: true,
	})
	if p.TimerStarted {
		t.Fatal("expected TimerStarted false on spawn when FirstMoveClock is true")
	}

	// Blocked north move from (0,0) must NOT start the clock.
	mvBlocked, err := sess.Move(maze.North)
	if err != nil {
		t.Fatal(err)
	}
	if !mvBlocked.Blocked || mvBlocked.Player.TimerStarted {
		t.Fatalf("blocked move must not start clock: %+v", mvBlocked)
	}

	// Valid east move MUST start the clock.
	mvValid, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	if !mvValid.Moved || !mvValid.Player.TimerStarted {
		t.Fatalf("first valid move must start clock: %+v", mvValid)
	}
}

func TestWeaveLogicalOptimalMovesFlawless(t *testing.T) {
	res, err := maze.Generate("weave", 13, 11, 909)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("weave-opt", res)
	p := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:       PlayModeTimeTrial,
		FirstMoveClock: true,
	})

	wantMoves := countLogicalWeaveMoves(sess.playGrid, res.FinalWeave, res.OptimalPath)
	if p.OptimalMoves != wantMoves {
		t.Fatalf("OptimalMoves = %d, want logical weave moves %d (raw len-1=%d)", p.OptimalMoves, wantMoves, len(res.OptimalPath)-1)
	}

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
			t.Fatalf("move failed at %d: %v", i, err)
		}
		if !mv.Moved {
			t.Fatalf("move blocked at %d", i)
		}
		if res.FinalWeave[b.Y*res.Width+b.X] != maze.WeaveNone {
			i += 2
		} else {
			i++
		}
	}

	final := sess.Player()
	if !final.Solved || final.Summary == nil {
		t.Fatalf("expected solved weave run with summary, got %+v", final)
	}
	if final.Summary.EfficiencyPct != 100.0 || !final.Summary.Flawless {
		t.Fatalf("expected 100.0%% flawless weave summary, got %+v", final.Summary)
	}
}

func TestWaystonesSealGoalAndHeldKarpTour(t *testing.T) {
	res, err := maze.Generate("dfs", 11, 9, 31415)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("ws-grid", res)
	p := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:      PlayModeExplore,
		WaystoneCount: 3,
		AllowUndo:     true,
	})
	if len(p.Waystones) != 3 {
		t.Fatalf("expected 3 waystones, got %d", len(p.Waystones))
	}
	for _, w := range p.Waystones {
		if w.Pos == p.Start || w.Pos == p.Goal || w.Collected {
			t.Fatalf("invalid waystone placement: %+v", w)
		}
	}

	// Follow the direct optimal path to Goal while waystones are uncollected.
	for i := 0; i < len(res.OptimalPath)-1; i++ {
		a, b := res.OptimalPath[i], res.OptimalPath[i+1]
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
		if _, err := sess.Move(dir); err != nil {
			t.Fatal(err)
		}
	}
	atGoal := sess.Player()
	if atGoal.Pos == atGoal.Goal && atGoal.Solved {
		t.Fatal("goal must stay sealed while waystones remain uncollected")
	}
	if atGoal.Pos == atGoal.Goal && !strings.Contains(atGoal.LastEvent, "Goal sealed") {
		t.Fatalf("expected sealed goal message, got %q", atGoal.LastEvent)
	}

	// Fresh spawn: follow the computed exact Held-Karp tour!
	p2 := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:      PlayModeExplore,
		WaystoneCount: 3,
		AllowUndo:     true,
	})
	sess.mu.Lock()
	tour := make([]maze.Coord, len(sess.optimalTourPath))
	copy(tour, sess.optimalTourPath)
	sess.mu.Unlock()

	if len(tour) != p2.OptimalMoves+1 {
		t.Fatalf("tour length %d != OptimalMoves+1 (%d)", len(tour), p2.OptimalMoves+1)
	}

	unlockedSeen := false
	for i := 0; i < len(tour)-1; i++ {
		a, b := tour[i], tour[i+1]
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
			t.Fatal(err)
		}
		if strings.Contains(mv.Player.LastEvent, "Goal is now unlocked") {
			unlockedSeen = true
		}
	}

	done := sess.Player()
	if !done.Solved || done.Moves != done.OptimalMoves || done.Summary == nil || done.Summary.WaystonesFound != 3 {
		t.Fatalf("expected optimal solved waystone tour, got moves=%d opt=%d solved=%v summary=%+v", done.Moves, done.OptimalMoves, done.Solved, done.Summary)
	}
	if !unlockedSeen {
		t.Fatal("expected unlock event when collecting last waystone")
	}
}

func TestWaystonesPoly3DAnd4DCoords(t *testing.T) {
	for _, tc := range []struct {
		topo string
		w, h int
		opts *maze.GenerateOptions
	}{
		{maze.TopologyHex, 7, 5, nil},
		{maze.TopologyHex3D, 4, 3, &maze.GenerateOptions{Depth: 3}},
		{maze.TopologyPolar3D, 4, 4, &maze.GenerateOptions{Depth: 3}},
		{maze.TopologyHyper4D, 3, 3, &maze.GenerateOptions{Depth: 3, SizeT: 3}},
	} {
		t.Run(tc.topo, func(t *testing.T) {
			res, err := maze.DefaultRegistry.GenerateWithOptions(tc.topo, "dfs", tc.w, tc.h, 777, tc.opts)
			if err != nil {
				t.Fatal(err)
			}
			sess, err := NewSession("ws-"+tc.topo, res)
			if err != nil {
				t.Fatal(err)
			}
			p := sess.SpawnWithOptions(SpawnOptions{
				PlayMode:      PlayModeExplore,
				WaystoneCount: 2,
				FogRadius:     2,
				AllowUndo:     true,
			})
			if len(p.Waystones) != 2 {
				t.Fatalf("expected 2 waystones on %s, got %d", tc.topo, len(p.Waystones))
			}
			for _, w := range p.Waystones {
				if maze.Is3DTopology(tc.topo) && w.Pos3D == nil {
					t.Fatalf("expected Pos3D populated on %s", tc.topo)
				}
				if maze.Is4DTopology(tc.topo) && w.Pos4D == nil {
					t.Fatalf("expected Pos4D populated on %s", tc.topo)
				}
			}
			if len(p.VisibleCells) == 0 || len(p.RevealedCells) == 0 {
				t.Fatalf("expected fog visible/revealed cells populated on %s", tc.topo)
			}
		})
	}
}

func TestUndoFogMonotonicAndBacktracks(t *testing.T) {
	res, err := maze.Generate("binary_tree", 10, 8, 42)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("undo-fog", res)
	p0 := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:  PlayModeExplore,
		FogRadius: 2,
		AllowUndo: true,
	})
	rev0 := len(p0.RevealedCells)

	mv1, err := sess.Move(maze.East)
	if err != nil || !mv1.Moved {
		t.Fatalf("expected east move, got %+v err=%v", mv1, err)
	}
	rev1 := len(mv1.Player.RevealedCells)
	if rev1 < rev0 {
		t.Fatalf("revealed cells shrank after move: %d -> %d", rev0, rev1)
	}

	// Undo restores pos & decrements Moves, increments UndoCount, keeps RevealedCells monotonic.
	u, err := sess.Undo()
	if err != nil || !u.Undone {
		t.Fatalf("expected undo success, got %+v err=%v", u, err)
	}
	if u.Player.Pos != p0.Pos || u.Player.Moves != 0 || u.Player.UndoCount != 1 {
		t.Fatalf("unexpected state after undo: %+v", u.Player)
	}
	if len(u.Player.RevealedCells) < rev1 {
		t.Fatalf("revealed cells shrank after undo: %d < %d", len(u.Player.RevealedCells), rev1)
	}

	// Move east then west (backtrack).
	_, _ = sess.Move(maze.East)
	_, _ = sess.Move(maze.West)
	hint, err := sess.UseHint()
	if err != nil {
		t.Fatal(err)
	}
	if hint.TargetKind != "goal" || hint.Distance <= 0 || hint.Player.HintsUsed != 1 {
		t.Fatalf("unexpected hint result: %+v", hint)
	}
	if !slices.Contains(hint.Player.VisibleCells, res.Start.Y*res.Width+res.Start.X) {
		t.Fatal("expected start cell visible in fog")
	}

	sess.mu.Lock()
	bt := sess.backtracks
	sess.mu.Unlock()
	if bt != 1 {
		t.Fatalf("expected 1 backtrack, got %d", bt)
	}
}

func TestCountdownTimeout(t *testing.T) {
	res, err := maze.Generate("dfs", 7, 5, 101)
	if err != nil {
		t.Fatal(err)
	}
	sess, _ := NewSession("timeout", res)
	p := sess.SpawnWithOptions(SpawnOptions{
		PlayMode:  PlayModeTimeTrial,
		TrialRule: TrialRuleCountdown,
	})
	if p.Par == nil || p.Par.LimitMs <= 0 {
		t.Fatalf("expected positive LimitMs, got %+v", p.Par)
	}

	// Wind startedAt backward past LimitMs without sleeping.
	sess.mu.Lock()
	sess.startedAt = time.Now().Add(-time.Duration(p.Par.LimitMs+500) * time.Millisecond)
	sess.mu.Unlock()

	after := sess.CheckTimeout()
	if !after.TimedOut || after.Summary == nil || after.Summary.Medal != "timeout" {
		t.Fatalf("expected timeout state with timeout medal, got %+v", after)
	}
	if after.ElapsedMs != after.Par.LimitMs {
		t.Fatalf("expected ElapsedMs clamped to LimitMs %d, got %d", after.Par.LimitMs, after.ElapsedMs)
	}
	mv, err := sess.Move(maze.East)
	if err != nil {
		t.Fatal(err)
	}
	if mv.Moved {
		t.Fatal("player must not move after timeout")
	}
}
