package maze

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCodexCompletenessAndIntegrity(t *testing.T) {
	algos := DefaultRegistry.List()
	codex := ListCodex()

	if len(algos) != 24 {
		t.Fatalf("expected 24 registered algorithms, got %d", len(algos))
	}
	if len(codex) != len(algos) {
		t.Fatalf("expected %d codex entries, got %d", len(algos), len(codex))
	}

	repoRoot, err := filepath.Abs(filepath.Join("..", ".."))
	if err != nil {
		t.Fatalf("resolve repo root: %v", err)
	}

	for i, algo := range algos {
		entry := codex[i]
		if entry.ID != algo.ID {
			t.Errorf("index %d: codex order mismatch: got %q, want %q", i, entry.ID, algo.ID)
		}

		// Verify Registry.List() populated PersonalityTag & RecommendedTopology.
		if algo.PersonalityTag == "" {
			t.Errorf("%s: AlgorithmInfo.PersonalityTag is empty", algo.ID)
		}
		if algo.RecommendedTopology == "" {
			t.Errorf("%s: AlgorithmInfo.RecommendedTopology is empty", algo.ID)
		}

		// Verify required string fields are non-empty.
		required := map[string]string{
			"Name":                entry.Name,
			"Category":            entry.Category,
			"PersonalityTag":      entry.PersonalityTag,
			"RecommendedTopology": entry.RecommendedTopology,
			"Discoverer":          entry.Discoverer,
			"YearOrEra":           entry.YearOrEra,
			"OriginStory":         entry.OriginStory,
			"HowItWorks":          entry.HowItWorks,
			"BiasAndTexture":      entry.BiasAndTexture,
			"TimeComplexity":      entry.TimeComplexity,
			"SpaceComplexity":     entry.SpaceComplexity,
			"CodeFile":            entry.CodeFile,
			"CodeSymbol":          entry.CodeSymbol,
			"CodeExplanation":     entry.CodeExplanation,
			"CodeSnippet":         entry.CodeSnippet,
		}
		for field, val := range required {
			if strings.TrimSpace(val) == "" {
				t.Errorf("%s: required field %s is empty", entry.ID, field)
			}
		}
		if len(entry.Properties) == 0 {
			t.Errorf("%s: Properties must be non-empty", entry.ID)
		}

		// Verify RecommendedTopology exists and is supported by the algorithm.
		topo, ok := GetTopology(entry.RecommendedTopology)
		if !ok {
			t.Errorf("%s: unknown RecommendedTopology %q", entry.ID, entry.RecommendedTopology)
		} else if !algo.SupportsTopology(topo) {
			t.Errorf("%s: RecommendedTopology %q is not supported by algorithm", entry.ID, entry.RecommendedTopology)
		}

		// Verify CodeFile exists on disk and every non-trivial snippet line appears verbatim.
		fullPath := filepath.Join(repoRoot, filepath.FromSlash(entry.CodeFile))
		raw, err := os.ReadFile(fullPath)
		if err != nil {
			t.Errorf("%s: failed to read CodeFile %q: %v", entry.ID, fullPath, err)
			continue
		}
		src := string(raw)
		for lineNo, line := range strings.Split(entry.CodeSnippet, "\n") {
			trimmed := strings.TrimSpace(line)
			if trimmed == "" || trimmed == "}" || trimmed == "{" || trimmed == ")" || trimmed == "}," || trimmed == "continue" || trimmed == "break" {
				continue
			}
			if !strings.Contains(src, line) {
				t.Errorf("%s: CodeSnippet line %d not found verbatim in %s:\n  %q", entry.ID, lineNo+1, entry.CodeFile, line)
			}
		}
	}
}
