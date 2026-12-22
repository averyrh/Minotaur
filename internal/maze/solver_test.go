package maze

import "testing"

func TestSolveBFSValidOptimalPath(t *testing.T) {
	res, err := Generate("wilson", 15, 11, 2026)
	if err != nil {
		t.Fatal(err)
	}
	g, _ := GridFromWalls(res.Width, res.Height, res.FinalWalls)

	if len(res.OptimalPath) == 0 {
		t.Fatal("expected non-empty optimal path")
	}
	if res.OptimalPath[0] != res.Start {
		t.Fatalf("path starts at %v, want %v", res.OptimalPath[0], res.Start)
	}
	if res.OptimalPath[len(res.OptimalPath)-1] != res.Goal {
		t.Fatalf("path ends at %v, want %v", res.OptimalPath[len(res.OptimalPath)-1], res.Goal)
	}
	if len(res.OptimalPath)-1 != res.MaxDistance {
		t.Fatalf("path length %d does not match MaxDistance %d", len(res.OptimalPath)-1, res.MaxDistance)
	}

	// Verify every consecutive step follows an open passage.
	for i := 0; i < len(res.OptimalPath)-1; i++ {
		a := res.OptimalPath[i]
		b := res.OptimalPath[i+1]
		dx := b.X - a.X
		dy := b.Y - a.Y
		var dir Direction
		switch {
		case dx == 1 && dy == 0:
			dir = East
		case dx == -1 && dy == 0:
			dir = West
		case dx == 0 && dy == 1:
			dir = South
		case dx == 0 && dy == -1:
			dir = North
		default:
			t.Fatalf("non-adjacent step %v -> %v", a, b)
		}
		if !g.CanMove(a, dir) {
			t.Fatalf("optimal path crosses closed wall at %v dir %s", a, dir)
		}
	}
}
