// Code vendored from Personal Code Library (pcl).
// Entry: math/noisefx@1.1.0 (1f262dd4)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package noisefx

import "math"

// Hash2D returns a deterministic 64-bit hash for integer grid coordinates (x, y).
func Hash2D(x, y int, seed uint64) uint64 {
	h := seed
	h ^= mix64(uint64(x) * 0x9E3779B97F4A7C15)
	h ^= mix64(uint64(y)*0xBF58476D1CE4E5B9 + 0x517CC1B727220A95)
	return mix64(h)
}

// Hash3D returns a deterministic 64-bit hash for integer grid coordinates (x, y, z).
func Hash3D(x, y, z int, seed uint64) uint64 {
	h := seed
	h ^= mix64(uint64(x) * 0x9E3779B97F4A7C15)
	h ^= mix64(uint64(y)*0xBF58476D1CE4E5B9 + 0x517CC1B727220A95)
	h ^= mix64(uint64(z)*0x94D049BB133111EB + 0xD6E8FEB86659FD93)
	return mix64(h)
}

// Hash4D returns a deterministic 64-bit hash for integer grid coordinates (x, y, z, t).
func Hash4D(x, y, z, t int, seed uint64) uint64 {
	h := seed
	h ^= mix64(uint64(x) * 0x9E3779B97F4A7C15)
	h ^= mix64(uint64(y)*0xBF58476D1CE4E5B9 + 0x517CC1B727220A95)
	h ^= mix64(uint64(z)*0x94D049BB133111EB + 0xD6E8FEB86659FD93)
	h ^= mix64(uint64(t)*0xA24BAED4963EE407 + 0x9FB21C651E98DF25)
	return mix64(h)
}

// HashFloat2D maps integer coordinates (x, y) to a deterministic value in [0, 1).
func HashFloat2D(x, y int, seed uint64) float64 {
	return hashToUnit(Hash2D(x, y, seed))
}

// HashFloat3D maps integer coordinates (x, y, z) to a deterministic value in [0, 1).
func HashFloat3D(x, y, z int, seed uint64) float64 {
	return hashToUnit(Hash3D(x, y, z, seed))
}

// HashFloat4D maps integer coordinates (x, y, z, t) to a deterministic value in [0, 1).
func HashFloat4D(x, y, z, t int, seed uint64) float64 {
	return hashToUnit(Hash4D(x, y, z, t, seed))
}

// Fade applies the quintic Perlin smoothing curve 6t^5 - 15t^4 + 10t^3 for t in [0, 1].
func Fade(t float64) float64 {
	t = clamp01(t)
	return t * t * t * (t*(t*6-15) + 10)
}

// SmoothStep performs cubic Hermite interpolation between edge0 and edge1.
func SmoothStep(edge0, edge1, x float64) float64 {
	if edge0 == edge1 {
		if x < edge0 {
			return 0
		}
		return 1
	}
	t := clamp01((x - edge0) / (edge1 - edge0))
	return t * t * (3 - 2*t)
}

// Value2D samples smooth 2D value noise in [0, 1].
func Value2D(x, y float64, seed uint64) float64 {
	x0 := int(math.Floor(x))
	y0 := int(math.Floor(y))
	fx := Fade(x - float64(x0))
	fy := Fade(y - float64(y0))

	v00 := HashFloat2D(x0, y0, seed)
	v10 := HashFloat2D(x0+1, y0, seed)
	v01 := HashFloat2D(x0, y0+1, seed)
	v11 := HashFloat2D(x0+1, y0+1, seed)

	ix0 := v00 + (v10-v00)*fx
	ix1 := v01 + (v11-v01)*fx
	return ix0 + (ix1-ix0)*fy
}

// Value3D samples smooth 3D value noise in [0, 1].
func Value3D(x, y, z float64, seed uint64) float64 {
	x0 := int(math.Floor(x))
	y0 := int(math.Floor(y))
	z0 := int(math.Floor(z))
	fx := Fade(x - float64(x0))
	fy := Fade(y - float64(y0))
	fz := Fade(z - float64(z0))

	c000 := HashFloat3D(x0, y0, z0, seed)
	c100 := HashFloat3D(x0+1, y0, z0, seed)
	c010 := HashFloat3D(x0, y0+1, z0, seed)
	c110 := HashFloat3D(x0+1, y0+1, z0, seed)
	c001 := HashFloat3D(x0, y0, z0+1, seed)
	c101 := HashFloat3D(x0+1, y0, z0+1, seed)
	c011 := HashFloat3D(x0, y0+1, z0+1, seed)
	c111 := HashFloat3D(x0+1, y0+1, z0+1, seed)

	x00 := c000 + (c100-c000)*fx
	x10 := c010 + (c110-c010)*fx
	x01 := c001 + (c101-c001)*fx
	x11 := c011 + (c111-c011)*fx
	y0v := x00 + (x10-x00)*fy
	y1v := x01 + (x11-x01)*fy
	return y0v + (y1v-y0v)*fz
}

// Value4D samples smooth 4D value noise in [0, 1].
func Value4D(x, y, z, t float64, seed uint64) float64 {
	x0 := int(math.Floor(x))
	y0 := int(math.Floor(y))
	z0 := int(math.Floor(z))
	t0 := int(math.Floor(t))
	fx := Fade(x - float64(x0))
	fy := Fade(y - float64(y0))
	fz := Fade(z - float64(z0))
	ft := Fade(t - float64(t0))

	var c [16]float64
	for mask := range 16 {
		dx := mask & 1
		dy := (mask >> 1) & 1
		dz := (mask >> 2) & 1
		dt := (mask >> 3) & 1
		c[mask] = HashFloat4D(x0+dx, y0+dy, z0+dz, t0+dt, seed)
	}

	var xLerp [8]float64
	for i := range 8 {
		xLerp[i] = c[i*2] + (c[i*2+1]-c[i*2])*fx
	}
	var yLerp [4]float64
	for i := range 4 {
		yLerp[i] = xLerp[i*2] + (xLerp[i*2+1]-xLerp[i*2])*fy
	}
	z0v := yLerp[0] + (yLerp[1]-yLerp[0])*fz
	z1v := yLerp[2] + (yLerp[3]-yLerp[2])*fz
	return z0v + (z1v-z0v)*ft
}

// FBM2D returns normalized 2D fractional Brownian motion in [0, 1].
// Non-positive octave counts default to 1.
func FBM2D(x, y float64, octaves int, seed uint64) float64 {
	if octaves < 1 {
		octaves = 1
	}
	var sum, norm float64
	amp := 1.0
	freq := 1.0
	for i := range octaves {
		sum += amp * Value2D(x*freq, y*freq, seed+uint64(i)*131)
		norm += amp
		amp *= 0.5
		freq *= 2.0
	}
	return sum / norm
}

// FBM3D returns normalized 3D fractional Brownian motion in [0, 1].
// Non-positive octave counts default to 1.
func FBM3D(x, y, z float64, octaves int, seed uint64) float64 {
	if octaves < 1 {
		octaves = 1
	}
	var sum, norm float64
	amp := 1.0
	freq := 1.0
	for i := range octaves {
		sum += amp * Value3D(x*freq, y*freq, z*freq, seed+uint64(i)*197)
		norm += amp
		amp *= 0.5
		freq *= 2.0
	}
	return sum / norm
}

// Point4D holds 4D floating-point coordinates for sampling 4D procedural noise.
type Point4D struct {
	X float64
	Y float64
	Z float64
	T float64
}

// FBM4D returns normalized 4D fractional Brownian motion in [0, 1].
// Non-positive octave counts default to 1.
func FBM4D(p Point4D, octaves int, seed uint64) float64 {
	if octaves < 1 {
		octaves = 1
	}
	var sum, norm float64
	amp := 1.0
	freq := 1.0
	for i := range octaves {
		sum += amp * Value4D(p.X*freq, p.Y*freq, p.Z*freq, p.T*freq, seed+uint64(i)*263)
		norm += amp
		amp *= 0.5
		freq *= 2.0
	}
	return sum / norm
}

// Ridged2D returns 2D ridged multifractal turbulence in [0, 1], suited for
// billowing gas lobes and flickering flame tongues.
func Ridged2D(x, y float64, octaves int, seed uint64) float64 {
	if octaves < 1 {
		octaves = 1
	}
	var sum, norm float64
	amp := 1.0
	freq := 1.0
	for i := range octaves {
		n := Value2D(x*freq, y*freq, seed+uint64(i)*251)
		ridge := 1.0 - math.Abs(2.0*n-1.0)
		sum += amp * ridge * ridge
		norm += amp
		amp *= 0.5
		freq *= 2.0
	}
	return sum / norm
}

func mix64(z uint64) uint64 {
	z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9
	z = (z ^ (z >> 27)) * 0x94D049BB133111EB
	return z ^ (z >> 31)
}

func hashToUnit(h uint64) float64 {
	const inv = 1.0 / float64(uint64(1)<<53)
	return float64(h>>11) * inv
}

func clamp01(v float64) float64 {
	if math.IsNaN(v) || v <= 0 {
		return 0
	}
	if v >= 1 {
		return 1
	}
	return v
}
