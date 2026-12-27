package game

import (
	"testing"
	"time"

	"minotaur/internal/maze"
)

func TestDailyConfigDeterminismAnd365DaysGenerate(t *testing.T) {
	if _, err := DailyConfig("not-a-date"); err == nil {
		t.Fatal("expected error for invalid date string")
	}

	d1, err := DailyConfig("2026-12-27")
	if err != nil {
		t.Fatal(err)
	}
	d2, err := DailyConfig("2026-12-27")
	if err != nil {
		t.Fatal(err)
	}
	if d1.Seed != d2.Seed || d1.Topology != d2.Topology || d1.Algorithm != d2.Algorithm {
		t.Fatalf("DailyConfig not deterministic: %+v vs %+v", d1, d2)
	}
	if d1.PlayMode != PlayModeTimeTrial || d1.TrialRule != TrialRuleZenPace || !d1.FirstMoveClock {
		t.Fatalf("unexpected DailyConfig mode flags: %+v", d1)
	}

	start := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	for i := range 365 {
		ds := start.AddDate(0, 0, i).Format("2006-01-02")
		spec, err := DailyConfig(ds)
		if err != nil {
			t.Fatalf("DailyConfig(%s) failed: %v", ds, err)
		}
		var opts *maze.GenerateOptions
		if spec.Depth > 0 || spec.SizeT > 0 || spec.Chaos != nil {
			opts = &maze.GenerateOptions{Depth: spec.Depth, SizeT: spec.SizeT, Chaos: spec.Chaos}
		}
		if _, err := maze.DefaultRegistry.GenerateWithOptions(spec.Topology, spec.Algorithm, spec.Width, spec.Height, spec.Seed, opts); err != nil {
			t.Fatalf("DailyConfig(%s) generated error for %+v: %v", ds, spec, err)
		}
	}
}

func TestStudiesCatalogAndSeriesGenerate(t *testing.T) {
	cat := GetStudiesCatalog()
	if len(cat.Chapters) != 4 {
		t.Fatalf("expected 4 chapters, got %d", len(cat.Chapters))
	}
	if len(cat.Series) != 4 {
		t.Fatalf("expected 4 series, got %d", len(cat.Series))
	}

	totalStudies := 0
	for _, ch := range cat.Chapters {
		if len(ch.Studies) != 4 {
			t.Fatalf("chapter %s expected 4 studies, got %d", ch.ID, len(ch.Studies))
		}
		for _, spec := range ch.Studies {
			totalStudies++
			var opts *maze.GenerateOptions
			if spec.Depth > 0 || spec.SizeT > 0 || spec.Chaos != nil {
				opts = &maze.GenerateOptions{Depth: spec.Depth, SizeT: spec.SizeT, Chaos: spec.Chaos}
			}
			if _, err := maze.DefaultRegistry.GenerateWithOptions(spec.Topology, spec.Algorithm, spec.Width, spec.Height, spec.Seed, opts); err != nil {
				t.Fatalf("study %s (%+v) failed to generate: %v", spec.ID, spec, err)
			}
		}
	}
	if totalStudies != 16 {
		t.Fatalf("expected 16 total studies, got %d", totalStudies)
	}

	for _, s := range cat.Series {
		if len(s.Stages) != 3 {
			t.Fatalf("series %s expected 3 stages, got %d", s.ID, len(s.Stages))
		}
		for _, spec := range s.Stages {
			var opts *maze.GenerateOptions
			if spec.Depth > 0 || spec.SizeT > 0 || spec.Chaos != nil {
				opts = &maze.GenerateOptions{Depth: spec.Depth, SizeT: spec.SizeT, Chaos: spec.Chaos}
			}
			if _, err := maze.DefaultRegistry.GenerateWithOptions(spec.Topology, spec.Algorithm, spec.Width, spec.Height, spec.Seed, opts); err != nil {
				t.Fatalf("series %s stage %s (%+v) failed to generate: %v", s.ID, spec.ID, spec, err)
			}
		}
	}
}
