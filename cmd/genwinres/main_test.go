package main

import (
	"bytes"
	"encoding/binary"
	"encoding/xml"
	"image/png"
	"testing"

	"minotaur/internal/winres"
)

func TestRenderIconPNG(t *testing.T) {
	for _, sz := range iconSizes {
		data, err := renderIconPNG(sz)
		if err != nil {
			t.Fatalf("renderIconPNG(%d): %v", sz, err)
		}
		img, err := png.Decode(bytes.NewReader(data))
		if err != nil {
			t.Fatalf("png.Decode(%d): %v", sz, err)
		}
		if img.Bounds().Dx() != sz || img.Bounds().Dy() != sz {
			t.Fatalf("size mismatch: got %dx%d, want %dx%d", img.Bounds().Dx(), img.Bounds().Dy(), sz, sz)
		}

		// Corner pixel outside rounded rect should be transparent.
		_, _, _, aCorner := img.At(0, 0).RGBA()
		if aCorner != 0 {
			t.Errorf("size %d: expected transparent corner pixel (0,0), got alpha=%d", sz, aCorner)
		}

		// Center pixel sits on the vertical amber labyrinth bar.
		r, g, b, a := img.At(sz/2, sz/2).RGBA()
		if a == 0 {
			t.Errorf("size %d: expected opaque center pixel", sz)
		}
		if r <= b || g <= b {
			t.Errorf("size %d: expected amber center pixel, got r=%d g=%d b=%d", sz, r>>8, g>>8, b>>8)
		}
	}
}

func TestManifestXMLValid(t *testing.T) {
	manifest, err := buildMinotaurManifest()
	if err != nil {
		t.Fatalf("buildMinotaurManifest: %v", err)
	}
	var parsed any
	if err := xml.Unmarshal(manifest, &parsed); err != nil {
		t.Fatalf("manifest failed XML parse: %v", err)
	}
	if !bytes.Contains(manifest, []byte("PerMonitorV2")) {
		t.Error("manifest missing PerMonitorV2 dpiAwareness")
	}
	if !bytes.Contains(manifest, []byte("Microsoft.Windows.Common-Controls")) {
		t.Error("manifest missing Common-Controls v6 dependency")
	}
}

func TestBuildResourceCOFF(t *testing.T) {
	const machineAMD64 uint16 = 0x8664

	icons, err := buildMinotaurIcons()
	if err != nil {
		t.Fatalf("buildMinotaurIcons: %v", err)
	}
	manifest, err := buildMinotaurManifest()
	if err != nil {
		t.Fatalf("buildMinotaurManifest: %v", err)
	}

	coff, err := winres.BuildCOFF(winres.Options{
		Arch:     winres.ArchAMD64,
		Icons:    icons,
		Manifest: manifest,
	})
	if err != nil {
		t.Fatalf("winres.BuildCOFF: %v", err)
	}

	if len(coff) < 60 {
		t.Fatalf("COFF too small: %d bytes", len(coff))
	}

	machine := binary.LittleEndian.Uint16(coff[0:2])
	if machine != machineAMD64 {
		t.Errorf("machine: got 0x%x, want 0x%x", machine, machineAMD64)
	}
	numSections := binary.LittleEndian.Uint16(coff[2:4])
	if numSections != 1 {
		t.Errorf("numSections: got %d, want 1", numSections)
	}
	numSyms := binary.LittleEndian.Uint32(coff[12:16])
	if numSyms != 1 {
		t.Errorf("numSyms: got %d, want 1", numSyms)
	}

	secName := string(bytes.TrimRight(coff[20:28], "\x00"))
	if secName != ".rsrc" {
		t.Errorf("section name: got %q, want .rsrc", secName)
	}
	numRelocs := binary.LittleEndian.Uint16(coff[52:54])
	wantRelocs := uint16(len(iconSizes) + 2) // 4 RT_ICON + 1 RT_GROUP_ICON + 1 RT_MANIFEST
	if numRelocs != wantRelocs {
		t.Errorf("numRelocs: got %d, want %d", numRelocs, wantRelocs)
	}

	grp, err := winres.BuildGroupIconDir(icons)
	if err != nil {
		t.Fatalf("winres.BuildGroupIconDir: %v", err)
	}
	if len(grp) != 6+14*len(iconSizes) {
		t.Fatalf("GRPICONDIR length: got %d, want %d", len(grp), 6+14*len(iconSizes))
	}
	if count := binary.LittleEndian.Uint16(grp[4:6]); count != uint16(len(iconSizes)) {
		t.Errorf("GRPICONDIR count: got %d, want %d", count, len(iconSizes))
	}
	// Last entry is 256x256, which MUST be encoded as Width=0, Height=0.
	lastEntry := grp[6+14*(len(iconSizes)-1):]
	if lastEntry[0] != 0 || lastEntry[1] != 0 {
		t.Errorf("256x256 entry dimensions: got %dx%d, want 0x0", lastEntry[0], lastEntry[1])
	}
}
