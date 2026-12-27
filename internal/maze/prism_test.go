package maze

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"
)

func TestListTopologiesAll15(t *testing.T) {
	topos := ListTopologies()
	if len(topos) != 15 {
		t.Fatalf("expected 15 topologies, got %d", len(topos))
	}

	want := map[string]struct {
		dim       int
		baseShape string
		maxNbr    int
		singleDim bool
	}{
		TopologySquare:     {2, "square", 4, false},
		TopologyHex:        {2, "hex", 6, false},
		TopologyPentagon:   {2, "pentagon", 5, false},
		TopologyTriangle:   {2, "triangle", 3, false},
		TopologyPolar:      {2, "polar", 5, true},
		TopologyCube3D:     {3, "square", 6, false},
		TopologyHex3D:      {3, "hex", 8, false},
		TopologyPentagon3D: {3, "pentagon", 7, false},
		TopologyTriangle3D: {3, "triangle", 5, false},
		TopologyPolar3D:    {3, "polar", 7, true},
		TopologyHyper4D:    {4, "square", 8, false},
		TopologyHex4D:      {4, "hex", 10, false},
		TopologyPentagon4D: {4, "pentagon", 9, false},
		TopologyTriangle4D: {4, "triangle", 7, false},
		TopologyPolar4D:    {4, "polar", 9, true},
	}

	seen := make(map[string]bool, len(topos))
	for _, info := range topos {
		if seen[info.ID] {
			t.Fatalf("duplicate topology ID %q", info.ID)
		}
		seen[info.ID] = true

		exp, ok := want[info.ID]
		if !ok {
			t.Fatalf("unexpected topology ID %q", info.ID)
		}
		if info.Dimension != exp.dim {
			t.Fatalf("%s: expected dim %d, got %d", info.ID, exp.dim, info.Dimension)
		}
		if info.BaseShape != exp.baseShape {
			t.Fatalf("%s: expected baseShape %q, got %q", info.ID, exp.baseShape, info.BaseShape)
		}
		if info.MaxNeighbors != exp.maxNbr {
			t.Fatalf("%s: expected maxNeighbors %d, got %d", info.ID, exp.maxNbr, info.MaxNeighbors)
		}
		if info.SingleDim != exp.singleDim {
			t.Fatalf("%s: expected singleDim %v, got %v", info.ID, exp.singleDim, info.SingleDim)
		}
		if info.Dimension == 3 && !Is3DTopology(info.ID) {
			t.Fatalf("%s: expected Is3DTopology=true", info.ID)
		}
		if info.Dimension == 4 && !Is4DTopology(info.ID) {
			t.Fatalf("%s: expected Is4DTopology=true", info.ID)
		}
	}

	if len(seen) != len(want) {
		t.Fatalf("missing topologies: got %d, want %d", len(seen), len(want))
	}
}

func TestPrismEdgeBaseEdgeIDJSON(t *testing.T) {
	// Ensure BaseEdgeID == 0 is ALWAYS emitted in JSON (no omitempty).
	planar := PrismEdge{ID: 0, A: 0, B: 1, Kind: "planar", BaseEdgeID: 0, Open: true}
	raw, err := json.Marshal(planar)
	if err != nil {
		t.Fatalf("marshal planar PrismEdge: %v", err)
	}
	if !strings.Contains(string(raw), `"baseEdgeId":0`) {
		t.Fatalf("expected JSON to include \"baseEdgeId\":0, got %s", string(raw))
	}

	vertical := PrismEdge{ID: 1, A: 0, B: 10, Kind: "vertical", BaseEdgeID: -1, Open: false}
	rawV, err := json.Marshal(vertical)
	if err != nil {
		t.Fatalf("marshal vertical PrismEdge: %v", err)
	}
	if !strings.Contains(string(rawV), `"baseEdgeId":-1`) {
		t.Fatalf("expected JSON to include \"baseEdgeId\":-1, got %s", string(rawV))
	}
}

func TestPrismAndHyperprismGeneration(t *testing.T) {
	algos := []string{"dfs", "prim", "kruskal", "wilson", "noise_mst", "chaos"}
	topos := []struct {
		id     string
		dim    int
		w, h   int
		d, szT int
	}{
		{TopologyHex3D, 3, 3, 3, 2, 0},
		{TopologyPentagon3D, 3, 2, 2, 2, 0},
		{TopologyTriangle3D, 3, 4, 2, 2, 0},
		{TopologyPolar3D, 3, 3, 3, 2, 0},
		{TopologyHex4D, 4, 2, 2, 2, 2},
		{TopologyPentagon4D, 4, 2, 2, 2, 2},
		{TopologyTriangle4D, 4, 3, 2, 2, 2},
		{TopologyPolar4D, 4, 3, 3, 2, 2},
	}

	for _, tc := range topos {
		for _, algo := range algos {
			t.Run(tc.id+"_"+algo, func(t *testing.T) {
				opts := &GenerateOptions{Depth: tc.d, SizeT: tc.szT}
				const seed uint64 = 424242
				res, err := GenerateWithOptions(tc.id, algo, tc.w, tc.h, seed, opts)
				if err != nil {
					t.Fatalf("generate failed: %v", err)
				}

				var (
					poly        *PolyGraph
					prismEdges  []PrismEdge
					initialOpen []bool
					optCells    []int
					startCell   int
					goalCell    int
					cellCount   int
					layerCells  int
					basePoly    *PolyLayerData
				)

				if tc.dim == 4 {
					if res.Hyper4D == nil || res.Hyper4D.BasePoly == nil {
						t.Fatalf("expected Hyper4D.BasePoly for %s", tc.id)
					}
					hd := res.Hyper4D
					poly = PolyGraphFromHyper4D(hd)
					prismEdges = hd.PrismEdges
					initialOpen = hd.InitialOpen
					optCells = hd.OptimalCells
					startCell = hd.StartCell
					goalCell = hd.GoalCell
					basePoly = hd.BasePoly
					layerCells = hd.LayerCells
					cellCount = layerCells * tc.d * tc.szT

					if len(poly.Cells) != cellCount {
						t.Fatalf("expected %d cells, got %d", cellCount, len(poly.Cells))
					}
					for cid := 0; cid < cellCount; cid++ {
						c := CellCoord4D(hd, cid)
						recomputed := (c.T*tc.d+c.Z)*layerCells + c.X
						if recomputed != cid || c.Y != 0 {
							t.Fatalf("CellCoord4D mismatch for %d: %+v", cid, c)
						}
					}
				} else {
					if res.Cube3D == nil || res.Cube3D.BasePoly == nil {
						t.Fatalf("expected Cube3D.BasePoly for %s", tc.id)
					}
					cd := res.Cube3D
					poly = PolyGraphFromCube3D(cd)
					prismEdges = cd.PrismEdges
					initialOpen = cd.InitialOpen
					optCells = cd.OptimalCells
					startCell = cd.StartCell
					goalCell = cd.GoalCell
					basePoly = cd.BasePoly
					layerCells = cd.LayerCells
					cellCount = layerCells * tc.d

					if len(poly.Cells) != cellCount {
						t.Fatalf("expected %d cells, got %d", cellCount, len(poly.Cells))
					}
					for cid := 0; cid < cellCount; cid++ {
						c := CellCoord3D(cd, cid)
						recomputed := c.Z*layerCells + c.X
						if recomputed != cid || c.Y != 0 {
							t.Fatalf("CellCoord3D mismatch for %d: %+v", cid, c)
						}
					}
				}

				if basePoly.LayerSpacing < 0.65 || basePoly.LayerSpacing > 2.0 {
					t.Fatalf("layerSpacing %f out of [0.65, 2.0]", basePoly.LayerSpacing)
				}

				// Replay animation trace bit-for-bit against PrismEdges[i].Open.
				replayed, err := ReplayPrismOpen(initialOpen, res.Steps)
				if err != nil {
					t.Fatalf("ReplayPrismOpen failed: %v", err)
				}
				if len(replayed) != len(prismEdges) {
					t.Fatalf("replayed len %d != prismEdges len %d", len(replayed), len(prismEdges))
				}
				seenPlanarZero := false
				for i, pe := range prismEdges {
					if replayed[i] != pe.Open {
						t.Fatalf("edge %d replay mismatch: replayed=%v final=%v", i, replayed[i], pe.Open)
					}
					if pe.Kind == "planar" {
						if pe.BaseEdgeID < 0 || pe.BaseEdgeID >= len(basePoly.Edges) {
							t.Fatalf("edge %d planar has invalid baseEdgeId %d", i, pe.BaseEdgeID)
						}
						if basePoly.Edges[pe.BaseEdgeID].B == -1 {
							t.Fatalf("edge %d planar references perimeter base edge %d", i, pe.BaseEdgeID)
						}
					} else if pe.BaseEdgeID != -1 {
						t.Fatalf("edge %d (%s) expected baseEdgeId -1, got %d", i, pe.Kind, pe.BaseEdgeID)
					}
					if pe.Kind == "planar" && pe.BaseEdgeID == 0 {
						seenPlanarZero = true
					}
				}
				if len(basePoly.Edges) > 0 && basePoly.Edges[0].B != -1 && !seenPlanarZero {
					t.Fatalf("expected at least one planar edge referencing BaseEdgeID 0")
				}

				// Spanning-tree / connectivity check.
				dists, _, _ := ComputePolyDistances(poly, startCell)
				for cid, dist := range dists {
					if dist < 0 {
						t.Fatalf("cell %d unreachable from startCell %d", cid, startCell)
					}
				}
				if algo != "chaos" {
					openCount := poly.OpenEdgeCount()
					if openCount != cellCount-1 {
						t.Fatalf("expected perfect spanning tree with %d open edges, got %d", cellCount-1, openCount)
					}
				}

				// Optimal path validity.
				if len(optCells) == 0 || optCells[0] != startCell || optCells[len(optCells)-1] != goalCell {
					t.Fatalf("invalid optimalCells: len=%d start=%d goal=%d", len(optCells), startCell, goalCell)
				}
				for i := 0; i+1 < len(optCells); i++ {
					u, v := optCells[i], optCells[i+1]
					linked := false
					for _, a := range poly.Adj[u] {
						if a.Neighbor == v && poly.Edges[a.EdgeID].Open {
							linked = true
							break
						}
					}
					if !linked {
						t.Fatalf("optimalCells step %d -> %d has no open edge", u, v)
					}
				}

				// Determinism check.
				res2, err := GenerateWithOptions(tc.id, algo, tc.w, tc.h, seed, opts)
				if err != nil {
					t.Fatalf("second generate failed: %v", err)
				}
				var open1, open2 []bool
				if tc.dim == 4 {
					for _, pe := range res.Hyper4D.PrismEdges {
						open1 = append(open1, pe.Open)
					}
					for _, pe := range res2.Hyper4D.PrismEdges {
						open2 = append(open2, pe.Open)
					}
				} else {
					for _, pe := range res.Cube3D.PrismEdges {
						open1 = append(open1, pe.Open)
					}
					for _, pe := range res2.Cube3D.PrismEdges {
						open2 = append(open2, pe.Open)
					}
				}
				if !slices.Equal(open1, open2) {
					t.Fatalf("non-deterministic edge open state for %s/%s", tc.id, algo)
				}
			})
		}
	}
}

func TestPrismValidationBoundsAndGridOnly(t *testing.T) {
	// Out-of-range Depth on 3D prism topologies must error.
	if _, err := GenerateWithOptions(TopologyHex3D, "dfs", 3, 3, 1, &GenerateOptions{Depth: 1}); err == nil {
		t.Fatalf("expected error for hex3d depth=1")
	}
	if _, err := GenerateWithOptions(TopologyPolar3D, "dfs", 3, 3, 1, &GenerateOptions{Depth: 1}); err == nil {
		t.Fatalf("expected error for polar3d depth=1")
	}
	if _, err := GenerateWithOptions(TopologyPolar3D, "dfs", 3, 3, 1, &GenerateOptions{Depth: 99}); err == nil {
		t.Fatalf("expected error for polar3d depth=99")
	}

	// Out-of-range Depth/SizeT on 4D hyperprism topologies must error.
	if _, err := GenerateWithOptions(TopologyHex4D, "dfs", 2, 2, 1, &GenerateOptions{Depth: 1, SizeT: 2}); err == nil {
		t.Fatalf("expected error for hex4d depth=1")
	}
	if _, err := GenerateWithOptions(TopologyHex4D, "dfs", 2, 2, 1, &GenerateOptions{Depth: 2, SizeT: 9}); err == nil {
		t.Fatalf("expected error for hex4d sizeT=9")
	}
	if _, err := GenerateWithOptions(TopologyPolar4D, "dfs", 3, 3, 1, &GenerateOptions{Depth: 2, SizeT: 1}); err == nil {
		t.Fatalf("expected error for polar4d sizeT=1")
	}

	// GridOnly algorithms must be rejected on prism/hyperprism topologies.
	for _, info := range ListAlgorithms() {
		if !info.GridOnly {
			continue
		}
		if _, err := GenerateWithOptions(TopologyHex3D, info.ID, 3, 3, 1, &GenerateOptions{Depth: 2}); err == nil {
			t.Fatalf("expected gridOnly algo %q to be rejected on hex3d", info.ID)
		}
		if _, err := GenerateWithOptions(TopologyHex4D, info.ID, 2, 2, 1, &GenerateOptions{Depth: 2, SizeT: 2}); err == nil {
			t.Fatalf("expected gridOnly algo %q to be rejected on hex4d", info.ID)
		}
	}
}
