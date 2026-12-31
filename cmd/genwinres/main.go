// Command genwinres generates a Windows COFF resource object (.syso)
// containing the Minotaur application icon (RT_ICON / RT_GROUP_ICON) and
// Per-Monitor V2 DPI / Common-Controls v6 manifest (RT_MANIFEST) using only
// the Go standard library.
package main

import (
	"bytes"
	"flag"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"runtime"

	"minotaur/internal/winres"
)

var iconSizes = []int{16, 32, 48, 256}

func main() {
	outPath := flag.String("out", "", "Output .syso file path (required)")
	arch := flag.String("arch", runtime.GOARCH, "Target COFF architecture (amd64, arm64, 386)")
	icoPath := flag.String("ico", "", "Optional standalone .ico output file path")
	flag.Parse()

	if *outPath == "" {
		fmt.Fprintln(os.Stderr, "genwinres: -out is required")
		os.Exit(2)
	}

	icons, err := buildMinotaurIcons()
	if err != nil {
		fmt.Fprintf(os.Stderr, "genwinres: %v\n", err)
		os.Exit(1)
	}

	manifest, err := buildMinotaurManifest()
	if err != nil {
		fmt.Fprintf(os.Stderr, "genwinres: build manifest: %v\n", err)
		os.Exit(1)
	}

	coff, err := winres.BuildCOFF(winres.Options{
		Arch:     winres.Arch(*arch),
		Icons:    icons,
		Manifest: manifest,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "genwinres: build COFF: %v\n", err)
		os.Exit(1)
	}

	if err := os.MkdirAll(filepath.Dir(*outPath), 0o755); err != nil {
		fmt.Fprintf(os.Stderr, "genwinres: mkdir %s: %v\n", filepath.Dir(*outPath), err)
		os.Exit(1)
	}
	if err := os.WriteFile(*outPath, coff, 0o644); err != nil {
		fmt.Fprintf(os.Stderr, "genwinres: write %s: %v\n", *outPath, err)
		os.Exit(1)
	}

	if *icoPath != "" {
		ico, err := winres.BuildICO(icons)
		if err != nil {
			fmt.Fprintf(os.Stderr, "genwinres: build ICO: %v\n", err)
			os.Exit(1)
		}
		if err := os.MkdirAll(filepath.Dir(*icoPath), 0o755); err != nil {
			fmt.Fprintf(os.Stderr, "genwinres: mkdir %s: %v\n", filepath.Dir(*icoPath), err)
			os.Exit(1)
		}
		if err := os.WriteFile(*icoPath, ico, 0o644); err != nil {
			fmt.Fprintf(os.Stderr, "genwinres: write %s: %v\n", *icoPath, err)
			os.Exit(1)
		}
	}
}

func buildMinotaurIcons() ([]winres.IconImage, error) {
	icons := make([]winres.IconImage, len(iconSizes))
	for i, sz := range iconSizes {
		data, err := renderIconPNG(sz)
		if err != nil {
			return nil, fmt.Errorf("render %dx%d icon: %w", sz, sz, err)
		}
		icons[i] = winres.IconImage{Size: sz, PNG: data}
	}
	return icons, nil
}

func buildMinotaurManifest() ([]byte, error) {
	return winres.BuildManifest(winres.ManifestOptions{
		Name:             "Minotaur.Desktop",
		Version:          "1.0.0.0",
		Description:      "Minotaur — Maze Generation Algorithm Showcase",
		ExecutionLevel:   "asInvoker",
		PerMonitorV2:     true,
		CommonControlsV6: true,
	})
}

// renderIconPNG renders the Minotaur labyrinth badge matching the web favicon
// in a 32x32 design coordinate space with 4x4 supersampled anti-aliasing.
func renderIconPNG(size int) ([]byte, error) {
	if size <= 0 {
		return nil, fmt.Errorf("invalid icon size %d", size)
	}

	const samples = 4
	bgColor := color.RGBA{R: 0x22, G: 0x22, B: 0x27, A: 0xFF}     // #222227
	accentColor := color.RGBA{R: 0xF5, G: 0x9E, B: 0x0B, A: 0xFF} // #f59e0b

	img := image.NewNRGBA(image.Rect(0, 0, size, size))
	inv := 32.0 / float64(size*samples)

	for py := 0; py < size; py++ {
		for px := 0; px < size; px++ {
			var rSum, gSum, bSum, aSum float64
			for sy := 0; sy < samples; sy++ {
				y := (float64(py*samples+sy) + 0.5) * inv
				for sx := 0; sx < samples; sx++ {
					x := (float64(px*samples+sx) + 0.5) * inv
					c, ok := sampleIcon(x, y, bgColor, accentColor)
					if !ok {
						continue
					}
					a := float64(c.A) / 255.0
					rSum += float64(c.R) * a
					gSum += float64(c.G) * a
					bSum += float64(c.B) * a
					aSum += a
				}
			}

			if aSum <= 0 {
				continue
			}
			total := float64(samples * samples)
			img.SetNRGBA(px, py, color.NRGBA{
				R: clampByte(rSum / aSum),
				G: clampByte(gSum / aSum),
				B: clampByte(bSum / aSum),
				A: clampByte((aSum / total) * 255.0),
			})
		}
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// sampleIcon evaluates the Minotaur emblem at design coordinate (x, y) in [0, 32].
// Matches <rect x="2" y="2" width="28" height="28" rx="7" fill="#222227" stroke="#f59e0b" stroke-width="3"/>
// and inner labyrinth bars <path d="M16 4v24M4 11h24" stroke="#f59e0b" stroke-width="4"/>.
func sampleIcon(x, y float64, bg, accent color.RGBA) (color.RGBA, bool) {
	// Outer silhouette: rounded rect centered at (16,16), half-size 15.5 (14 + half stroke 1.5), radius 8.5.
	d := roundedRectSDF(x-16.0, y-16.0, 14.0, 14.0, 7.0)
	if d > 1.5 {
		return color.RGBA{}, false
	}
	if d >= -1.5 {
		return accent, true
	}

	// Inner labyrinth bars matching favicon geometry with crisp gaps on alternating sides.
	inVertBar := math.Abs(x-16.0) <= 2.0 && y >= 3.5 && y <= 28.5
	inHorzBar := math.Abs(y-11.0) <= 2.0 && x >= 3.5 && x <= 28.5
	if inVertBar || inHorzBar {
		return accent, true
	}

	return bg, true
}

func roundedRectSDF(px, py, hx, hy, r float64) float64 {
	qx := math.Abs(px) - (hx - r)
	qy := math.Abs(py) - (hy - r)
	ox := math.Max(qx, 0)
	oy := math.Max(qy, 0)
	outside := math.Hypot(ox, oy)
	inside := math.Min(math.Max(qx, qy), 0)
	return outside + inside - r
}

func clampByte(v float64) uint8 {
	if v <= 0 {
		return 0
	}
	if v >= 255 {
		return 255
	}
	return uint8(math.Round(v))
}
