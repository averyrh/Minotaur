// Code vendored from Personal Code Library (pcl).
// Entry: math/noisefx@1.1.0 (1f262dd4)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package noisefx

import (
	"fmt"
	"math"
	"testing"
)

func TestHashesDeterministicAndRange(t *testing.T) {
	if Hash2D(3, -5, 42) != Hash2D(3, -5, 42) {
		t.Fatal("Hash2D not deterministic")
	}
	if Hash2D(3, -5, 42) == Hash2D(4, -5, 42) {
		t.Fatal("Hash2D collided on adjacent coords")
	}
	if Hash3D(1, 2, 3, 7) != Hash3D(1, 2, 3, 7) {
		t.Fatal("Hash3D not deterministic")
	}
	if Hash4D(1, 2, 3, -4, 7) != Hash4D(1, 2, 3, -4, 7) {
		t.Fatal("Hash4D not deterministic")
	}
	if Hash4D(1, 2, 3, -4, 7) == Hash4D(1, 2, 3, -3, 7) {
		t.Fatal("Hash4D collided on adjacent t coords")
	}
	for i := -10; i <= 10; i++ {
		u2 := HashFloat2D(i, i*2, 11)
		if u2 < 0 || u2 >= 1 {
			t.Fatalf("HashFloat2D out of range: %f", u2)
		}
		u3 := HashFloat3D(i, -i, i*3, 19)
		if u3 < 0 || u3 >= 1 {
			t.Fatalf("HashFloat3D out of range: %f", u3)
		}
		u4 := HashFloat4D(i, -i, i*3, i-5, 29)
		if u4 < 0 || u4 >= 1 {
			t.Fatalf("HashFloat4D out of range: %f", u4)
		}
	}
}

func TestFadeAndSmoothStep(t *testing.T) {
	if Fade(-1) != 0 || Fade(0) != 0 || Fade(1) != 1 || Fade(2) != 1 {
		t.Fatal("Fade endpoints wrong")
	}
	if math.Abs(Fade(0.5)-0.5) > 1e-9 {
		t.Fatalf("Fade(0.5) = %f, want 0.5", Fade(0.5))
	}
	if SmoothStep(2, 2, 1) != 0 || SmoothStep(2, 2, 3) != 1 {
		t.Fatal("SmoothStep degenerate edge wrong")
	}
	if math.Abs(SmoothStep(0, 10, 5)-0.5) > 1e-9 {
		t.Fatalf("SmoothStep midpoint wrong: %f", SmoothStep(0, 10, 5))
	}
}

func TestNoiseRangeContinuityAndVariance(t *testing.T) {
	minV, maxV := 1.0, 0.0
	for x := 0; x < 20; x++ {
		for y := 0; y < 20; y++ {
			fx, fy := float64(x)*0.27, float64(y)*0.31
			v2 := Value2D(fx, fy, 101)
			v3 := Value3D(fx, fy, 0.43, 101)
			v4 := Value4D(fx, fy, 0.43, 0.71, 101)
			f2 := FBM2D(fx, fy, 0, 101)
			f3 := FBM3D(fx, fy, 0.43, 3, 101)
			f4 := FBM4D(Point4D{X: fx, Y: fy, Z: 0.43, T: 0.71}, 0, 101)
			r2 := Ridged2D(fx, fy, 0, 101)
			for _, v := range []float64{v2, v3, v4, f2, f3, f4, r2} {
				if v < 0 || v > 1 || math.IsNaN(v) {
					t.Fatalf("noise value out of [0,1]: %f", v)
				}
			}
			if v2 < minV {
				minV = v2
			}
			if v2 > maxV {
				maxV = v2
			}
		}
	}
	if maxV-minV < 0.5 {
		t.Fatalf("Value2D variance too small: [%f, %f]", minV, maxV)
	}
	a := FBM3D(1.5, 2.5, 3.5, 4, 7)
	b := FBM3D(1.505, 2.5, 3.5, 4, 7)
	if math.Abs(a-b) > 0.05 {
		t.Fatalf("FBM3D discontinuity: %f -> %f", a, b)
	}
	if Ridged2D(1.2, 3.4, 3, 7) == Ridged2D(1.2, 3.4, 3, 999) {
		t.Fatal("Ridged2D ignored seed")
	}
}

func TestNoise4DContinuityVarianceAndSeed(t *testing.T) {
	minV, maxV := 1.0, 0.0
	for i := range 10 {
		for j := range 10 {
			v := Value4D(float64(i)*0.41, float64(j)*0.37, float64(i+j)*0.23, float64(i-j)*0.29, 202)
			if v < minV {
				minV = v
			}
			if v > maxV {
				maxV = v
			}
		}
	}
	if maxV-minV < 0.4 {
		t.Fatalf("Value4D variance too small: [%f, %f]", minV, maxV)
	}
	a := FBM4D(Point4D{X: 1.5, Y: 2.5, Z: 3.5, T: 4.5}, 4, 7)
	b := FBM4D(Point4D{X: 1.5, Y: 2.5, Z: 3.5, T: 4.505}, 4, 7)
	if math.Abs(a-b) > 0.05 {
		t.Fatalf("FBM4D discontinuity along t: %f -> %f", a, b)
	}
	p := Point4D{X: 1.2, Y: 3.4, Z: 5.6, T: 7.8}
	if FBM4D(p, 3, 7) == FBM4D(p, 3, 999) {
		t.Fatal("FBM4D ignored seed")
	}
	if FBM4D(p, 0, 7) != Value4D(p.X, p.Y, p.Z, p.T, 7) {
		t.Fatal("FBM4D with non-positive octaves did not match single-octave Value4D")
	}
}

func ExampleFBM2D() {
	v := FBM2D(1.25, 2.5, 3, 42)
	fmt.Println(v >= 0 && v <= 1)
	// Output:
	// true
}

func ExampleFBM4D() {
	v := FBM4D(Point4D{X: 1.25, Y: 2.5, Z: 0.75, T: 1.5}, 3, 42)
	fmt.Println(v >= 0 && v <= 1)
	// Output:
	// true
}
