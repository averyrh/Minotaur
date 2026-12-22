package maze

import "testing"

func TestGridCarveAndAddSymmetry(t *testing.T) {
	g := NewClosedGrid(5, 4)

	if g.PassageCount() != 0 {
		t.Fatalf("expected 0 passages in closed grid, got %d", g.PassageCount())
	}

	a := Coord{X: 1, Y: 1}
	b, ok := g.Carve(a, East)
	if !ok {
		t.Fatal("expected carving east from (1,1) to succeed")
	}
	if b != (Coord{X: 2, Y: 1}) {
		t.Fatalf("unexpected neighbor %v", b)
	}
	if g.HasWall(a, East) || g.HasWall(b, West) {
		t.Fatal("expected shared wall between (1,1) and (2,1) to be carved symmetrically")
	}
	if !g.CanMove(a, East) || !g.CanMove(b, West) {
		t.Fatal("expected CanMove to allow travel both ways")
	}
	if g.PassageCount() != 1 {
		t.Fatalf("expected 1 passage, got %d", g.PassageCount())
	}

	if _, ok := g.AddWall(a, East); !ok {
		t.Fatal("expected AddWall east from (1,1) to succeed")
	}
	if !g.HasWall(a, East) || !g.HasWall(b, West) {
		t.Fatal("expected shared wall to be restored symmetrically")
	}
}

func TestGridBoundaryProtection(t *testing.T) {
	g := NewClosedGrid(5, 5)

	if _, ok := g.Carve(Coord{X: 0, Y: 0}, North); ok {
		t.Fatal("should refuse carving north out of bounds")
	}
	if _, ok := g.Carve(Coord{X: 0, Y: 0}, West); ok {
		t.Fatal("should refuse carving west out of bounds")
	}
	if _, ok := g.Carve(Coord{X: 4, Y: 4}, South); ok {
		t.Fatal("should refuse carving south out of bounds")
	}
	if _, ok := g.Carve(Coord{X: 4, Y: 4}, East); ok {
		t.Fatal("should refuse carving east out of bounds")
	}
}

func TestOpenGridBordersIntact(t *testing.T) {
	g := NewOpenGrid(6, 5)
	for x := 0; x < g.Width; x++ {
		if !g.HasWall(Coord{X: x, Y: 0}, North) {
			t.Fatalf("missing north border wall at x=%d", x)
		}
		if !g.HasWall(Coord{X: x, Y: g.Height - 1}, South) {
			t.Fatalf("missing south border wall at x=%d", x)
		}
	}
	for y := 0; y < g.Height; y++ {
		if !g.HasWall(Coord{X: 0, Y: y}, West) {
			t.Fatalf("missing west border wall at y=%d", y)
		}
		if !g.HasWall(Coord{X: g.Width - 1, Y: y}, East) {
			t.Fatalf("missing east border wall at y=%d", y)
		}
	}
	wantPassages := (g.Width-1)*g.Height + g.Width*(g.Height-1)
	if got := g.PassageCount(); got != wantPassages {
		t.Fatalf("expected %d interior open edges, got %d", wantPassages, got)
	}
}

func TestGridExpand(t *testing.T) {
	res, err := Generate("dfs", 7, 5, 123)
	if err != nil {
		t.Fatal(err)
	}
	orig, err := GridFromWalls(res.Width, res.Height, res.FinalWalls)
	if err != nil {
		t.Fatal(err)
	}

	expanded := orig.Expand(2)
	if expanded.Width != orig.Width*2 || expanded.Height != orig.Height*2 {
		t.Fatalf("expected %dx%d expanded grid, got %dx%d", orig.Width*2, orig.Height*2, expanded.Width, expanded.Height)
	}

	assertOuterBordersClosed(t, expanded)
	assertSymmetricWalls(t, expanded)

	// Verify every carved original edge becomes a 2-lane open passage and every
	// uncarved original edge stays walled across both lanes.
	for y := 0; y < orig.Height; y++ {
		for x := 0; x < orig.Width; x++ {
			c := Coord{X: x, Y: y}
			// Interior 2x2 sub-room edges must always be open.
			if !expanded.CanMove(Coord{X: x * 2, Y: y * 2}, East) || !expanded.CanMove(Coord{X: x * 2, Y: y * 2}, South) {
				t.Fatalf("interior sub-room at (%d,%d) is not fully open", x, y)
			}
			if x+1 < orig.Width {
				wantOpen := orig.CanMove(c, East)
				lane0 := expanded.CanMove(Coord{X: x*2 + 1, Y: y * 2}, East)
				lane1 := expanded.CanMove(Coord{X: x*2 + 1, Y: y*2 + 1}, East)
				if lane0 != wantOpen || lane1 != wantOpen {
					t.Fatalf("east edge mismatch at (%d,%d): wantOpen=%v got (%v,%v)", x, y, wantOpen, lane0, lane1)
				}
			}
			if y+1 < orig.Height {
				wantOpen := orig.CanMove(c, South)
				lane0 := expanded.CanMove(Coord{X: x * 2, Y: y*2 + 1}, South)
				lane1 := expanded.CanMove(Coord{X: x*2 + 1, Y: y*2 + 1}, South)
				if lane0 != wantOpen || lane1 != wantOpen {
					t.Fatalf("south edge mismatch at (%d,%d): wantOpen=%v got (%v,%v)", x, y, wantOpen, lane0, lane1)
				}
			}
		}
	}

	// Expanded grid must remain fully connected.
	dists, _, _ := ComputeDistances(expanded, Coord{X: 0, Y: 0})
	for i, d := range dists {
		if d < 0 {
			t.Fatalf("expanded cell %v unreachable", expanded.CoordAt(i))
		}
	}
}
