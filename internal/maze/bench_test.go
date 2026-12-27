package maze

import (
	"testing"
)

func BenchmarkGenerateSquareAllAlgos_Default(b *testing.B) {
	reg := NewRegistry()
	algos := reg.List()
	for _, info := range algos {
		b.Run(info.ID, func(b *testing.B) {
			b.ReportAllocs()
			var totalSteps int
			for i := 0; i < b.N; i++ {
				res, err := reg.GenerateWithTopology(TopologySquare, info.ID, 21, 15, uint64(42+i))
				if err != nil {
					b.Fatal(err)
				}
				totalSteps += len(res.Steps)
			}
			b.ReportMetric(float64(totalSteps)/float64(b.N), "steps/op")
		})
	}
}

func BenchmarkGenerateSquareKeyAlgos_MaxSize(b *testing.B) {
	reg := NewRegistry()
	keyAlgos := []string{
		"dfs", "kruskal", "prim", "wilson", "aldous_broder",
		"backbite", "wfc", "cellular_automata", "weave",
		"voronoi_crystal", "noise_mst", "origin_shift", "chaos",
	}
	for _, algoID := range keyAlgos {
		b.Run(algoID, func(b *testing.B) {
			b.ReportAllocs()
			var totalSteps int
			for i := 0; i < b.N; i++ {
				res, err := reg.GenerateWithTopology(TopologySquare, algoID, MaxWidth, MaxHeight, uint64(100+i))
				if err != nil {
					b.Fatal(err)
				}
				totalSteps += len(res.Steps)
			}
			b.ReportMetric(float64(totalSteps)/float64(b.N), "steps/op")
		})
	}
}

func BenchmarkGenerateTopologies_Default(b *testing.B) {
	reg := NewRegistry()
	cases := []struct {
		topo string
		algo string
	}{
		{TopologyHex, "dfs"},
		{TopologyHex, "wilson"},
		{TopologyHex, "chaos"},
		{TopologyPentagon, "dfs"},
		{TopologyPentagon, "chaos"},
		{TopologyTriangle, "dfs"},
		{TopologyTriangle, "chaos"},
		{TopologyPolar, "dfs"},
		{TopologyPolar, "chaos"},
		{TopologyCube3D, "dfs"},
		{TopologyCube3D, "noise_mst"},
		{TopologyCube3D, "chaos"},
		{TopologyHex3D, "dfs"},
		{TopologyHex3D, "chaos"},
		{TopologyPentagon3D, "dfs"},
		{TopologyTriangle3D, "dfs"},
		{TopologyPolar3D, "dfs"},
		{TopologyHyper4D, "dfs"},
		{TopologyHyper4D, "noise_mst"},
		{TopologyHyper4D, "chaos"},
		{TopologyHex4D, "dfs"},
		{TopologyPentagon4D, "dfs"},
		{TopologyTriangle4D, "dfs"},
		{TopologyPolar4D, "dfs"},
	}
	for _, tc := range cases {
		info, _ := GetTopology(tc.topo)
		name := tc.topo + "/" + tc.algo
		b.Run(name, func(b *testing.B) {
			b.ReportAllocs()
			var totalSteps int
			for i := 0; i < b.N; i++ {
				res, err := reg.GenerateWithTopology(tc.topo, tc.algo, info.DefaultWidth, info.DefaultHeight, uint64(77+i))
				if err != nil {
					b.Fatal(err)
				}
				totalSteps += len(res.Steps)
			}
			b.ReportMetric(float64(totalSteps)/float64(b.N), "steps/op")
		})
	}
}

func BenchmarkGenerateTopologies_MaxSize(b *testing.B) {
	reg := NewRegistry()
	cases := []struct {
		topo string
		algo string
	}{
		{TopologyHex, "chaos"},
		{TopologyPentagon, "chaos"},
		{TopologyTriangle, "chaos"},
		{TopologyPolar, "chaos"},
		{TopologyCube3D, "dfs"},
		{TopologyCube3D, "chaos"},
		{TopologyHyper4D, "dfs"},
		{TopologyHyper4D, "chaos"},
		{TopologyHex4D, "dfs"},
		{TopologyPolar4D, "dfs"},
	}
	for _, tc := range cases {
		info, _ := GetTopology(tc.topo)
		opts := &GenerateOptions{
			Depth: info.MaxDepth,
			SizeT: info.MaxSizeT,
		}
		name := tc.topo + "/" + tc.algo
		b.Run(name, func(b *testing.B) {
			b.ReportAllocs()
			var totalSteps int
			for i := 0; i < b.N; i++ {
				res, err := reg.GenerateWithOptions(tc.topo, tc.algo, info.MaxWidth, info.MaxHeight, uint64(200+i), opts)
				if err != nil {
					b.Fatal(err)
				}
				totalSteps += len(res.Steps)
			}
			b.ReportMetric(float64(totalSteps)/float64(b.N), "steps/op")
		})
	}
}

func BenchmarkSolve(b *testing.B) {
	reg := NewRegistry()
	sqRes, _ := reg.GenerateWithTopology(TopologySquare, "dfs", MaxWidth, MaxHeight, 42)
	sqGrid, _ := GridFromWalls(sqRes.Width, sqRes.Height, sqRes.FinalWalls)

	weaveRes, _ := reg.GenerateWithTopology(TopologySquare, "weave", MaxWidth, MaxHeight, 42)
	weaveGrid, _ := GridFromWalls(weaveRes.Width, weaveRes.Height, weaveRes.FinalWalls)

	cubeRes, _ := reg.GenerateWithOptions(TopologyCube3D, "dfs", 9, 9, 42, &GenerateOptions{Depth: 9})
	cubeGraph := PolyGraphFromCube3D(cubeRes.Cube3D)

	hyperRes, _ := reg.GenerateWithOptions(TopologyHyper4D, "dfs", 5, 5, 42, &GenerateOptions{Depth: 5, SizeT: 5})
	hyperGraph := PolyGraphFromHyper4D(hyperRes.Hyper4D)

	b.Run("Square_ComputeDistances", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			ComputeDistances(sqGrid, sqRes.Start)
		}
	})
	b.Run("Square_SolveBFS", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			SolveBFS(sqGrid, sqRes.Start, sqRes.Goal)
		}
	})
	b.Run("Weave_ComputeWeaveDistances", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			ComputeWeaveDistances(weaveGrid, weaveRes.FinalWeave, weaveRes.Start)
		}
	})
	b.Run("Weave_SolveWeaveBFS", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			SolveWeaveBFS(weaveGrid, weaveRes.FinalWeave, weaveRes.Start, weaveRes.Goal)
		}
	})
	b.Run("Cube3D_ComputePolyDistances", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			ComputePolyDistances(cubeGraph, cubeRes.Cube3D.StartCell)
		}
	})
	b.Run("Cube3D_SolvePolyBFS", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			SolvePolyBFS(cubeGraph, cubeRes.Cube3D.StartCell, cubeRes.Cube3D.GoalCell)
		}
	})
	b.Run("Hyper4D_ComputePolyDistances", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			ComputePolyDistances(hyperGraph, hyperRes.Hyper4D.StartCell)
		}
	})
	b.Run("Hyper4D_SolvePolyBFS", func(b *testing.B) {
		b.ReportAllocs()
		for i := 0; i < b.N; i++ {
			SolvePolyBFS(hyperGraph, hyperRes.Hyper4D.StartCell, hyperRes.Hyper4D.GoalCell)
		}
	})
}
