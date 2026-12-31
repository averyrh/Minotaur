// Code vendored from Personal Code Library (pcl).
// Entry: windows/winres@1.0.0 (a8e131a2)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package winres

import (
	"bytes"
	"encoding/binary"
	"encoding/xml"
	"errors"
	"fmt"
	"testing"
)

func sampleIcons() []IconImage {
	return []IconImage{
		{Size: 16, PNG: []byte("png16")},
		{Size: 32, PNG: []byte("png32-data")},
		{Size: 256, PNG: []byte("png256-large")},
	}
}

func sampleManifest(t *testing.T) []byte {
	t.Helper()
	m, err := BuildManifest(ManifestOptions{
		Name:             "Example.App",
		Version:          "2.1.0.0",
		Description:      "Example desktop app",
		PerMonitorV2:     true,
		CommonControlsV6: true,
	})
	if err != nil {
		t.Fatalf("BuildManifest: %v", err)
	}
	return m
}

func TestBuildICO(t *testing.T) {
	icons := sampleIcons()
	ico, err := BuildICO(icons)
	if err != nil {
		t.Fatalf("BuildICO: %v", err)
	}

	wantLen := 6 + 16*len(icons) + len("png16") + len("png32-data") + len("png256-large")
	if len(ico) != wantLen {
		t.Fatalf("ICO length: got %d, want %d", len(ico), wantLen)
	}
	if got := binary.LittleEndian.Uint16(ico[0:2]); got != 0 {
		t.Errorf("reserved: got %d, want 0", got)
	}
	if got := binary.LittleEndian.Uint16(ico[2:4]); got != 1 {
		t.Errorf("type: got %d, want 1", got)
	}
	if got := binary.LittleEndian.Uint16(ico[4:6]); got != uint16(len(icons)) {
		t.Errorf("count: got %d, want %d", got, len(icons))
	}

	// Verify 256x256 encodes width/height as 0x00 and offsets point to payloads.
	last := ico[6+16*(len(icons)-1) : 6+16*len(icons)]
	if last[0] != 0 || last[1] != 0 {
		t.Errorf("256x256 entry dims: got %dx%d, want 0x0", last[0], last[1])
	}
	off := binary.LittleEndian.Uint32(last[12:16])
	size := binary.LittleEndian.Uint32(last[8:12])
	if got := string(ico[off : off+size]); got != "png256-large" {
		t.Errorf("last payload: got %q, want %q", got, "png256-large")
	}
}

func TestBuildGroupIconDir(t *testing.T) {
	icons := sampleIcons()
	grp, err := BuildGroupIconDir(icons)
	if err != nil {
		t.Fatalf("BuildGroupIconDir: %v", err)
	}
	if len(grp) != 6+14*len(icons) {
		t.Fatalf("GRPICONDIR length: got %d, want %d", len(grp), 6+14*len(icons))
	}

	cases := []struct {
		idx     int
		wantDim uint8
		wantID  uint16
		wantSz  uint32
	}{
		{0, 16, 1, uint32(len("png16"))},
		{1, 32, 2, uint32(len("png32-data"))},
		{2, 0, 3, uint32(len("png256-large"))},
	}
	for _, tc := range cases {
		entry := grp[6+14*tc.idx : 6+14*(tc.idx+1)]
		if entry[0] != tc.wantDim || entry[1] != tc.wantDim {
			t.Errorf("entry %d dims: got %dx%d, want %dx%d", tc.idx, entry[0], entry[1], tc.wantDim, tc.wantDim)
		}
		if gotSz := binary.LittleEndian.Uint32(entry[8:12]); gotSz != tc.wantSz {
			t.Errorf("entry %d size: got %d, want %d", tc.idx, gotSz, tc.wantSz)
		}
		if gotID := binary.LittleEndian.Uint16(entry[12:14]); gotID != tc.wantID {
			t.Errorf("entry %d nID: got %d, want %d", tc.idx, gotID, tc.wantID)
		}
	}
}

func TestInvalidIcons(t *testing.T) {
	tooMany := make([]IconImage, 65536)
	cases := []struct {
		name  string
		icons []IconImage
	}{
		{"nil slice", nil},
		{"empty slice", []IconImage{}},
		{"size zero", []IconImage{{Size: 0, PNG: []byte("x")}}},
		{"size negative", []IconImage{{Size: -16, PNG: []byte("x")}}},
		{"size over 256", []IconImage{{Size: 257, PNG: []byte("x")}}},
		{"empty PNG", []IconImage{{Size: 16, PNG: nil}}},
		{"too many icons", tooMany},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := BuildICO(tc.icons); !errors.Is(err, ErrInvalidIcon) {
				t.Errorf("BuildICO err: got %v, want ErrInvalidIcon", err)
			}
			if _, err := BuildGroupIconDir(tc.icons); !errors.Is(err, ErrInvalidIcon) {
				t.Errorf("BuildGroupIconDir err: got %v, want ErrInvalidIcon", err)
			}
		})
	}
}

func TestBuildManifest(t *testing.T) {
	cases := []struct {
		name      string
		opts      ManifestOptions
		wantErr   error
		contains  []string
		forbidden []string
	}{
		{
			name: "defaults and escaping",
			opts: ManifestOptions{
				Name:        `My<App>&"Test"`,
				Description: `Fish & Chips <v1>`,
			},
			contains: []string{
				`version="1.0.0.0"`,
				`name="My&lt;App&gt;&amp;&#34;Test&#34;"`,
				`<description>Fish &amp; Chips &lt;v1&gt;</description>`,
				`level="asInvoker"`,
			},
			forbidden: []string{"PerMonitorV2", "Microsoft.Windows.Common-Controls"},
		},
		{
			name: "full options requireAdministrator",
			opts: ManifestOptions{
				Name:             "Admin.Tool",
				Version:          "3.0.1.2",
				ExecutionLevel:   "requireAdministrator",
				PerMonitorV2:     true,
				CommonControlsV6: true,
			},
			contains: []string{
				`version="3.0.1.2"`,
				`level="requireAdministrator"`,
				`PerMonitorV2`,
				`Microsoft.Windows.Common-Controls`,
			},
			forbidden: []string{"<description>"},
		},
		{
			name: "highestAvailable",
			opts: ManifestOptions{
				Name:           "Elev.Tool",
				ExecutionLevel: "highestAvailable",
			},
			contains: []string{`level="highestAvailable"`},
		},
		{
			name:    "missing name",
			opts:    ManifestOptions{Name: "   "},
			wantErr: ErrInvalidManifest,
		},
		{
			name: "bad execution level",
			opts: ManifestOptions{
				Name:           "Bad.Tool",
				ExecutionLevel: "superUser",
			},
			wantErr: ErrInvalidManifest,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := BuildManifest(tc.opts)
			if tc.wantErr != nil {
				if !errors.Is(err, tc.wantErr) {
					t.Fatalf("err: got %v, want %v", err, tc.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatalf("BuildManifest: %v", err)
			}
			var parsed any
			if err := xml.Unmarshal(got, &parsed); err != nil {
				t.Fatalf("invalid XML: %v\n%s", err, got)
			}
			for _, sub := range tc.contains {
				if !bytes.Contains(got, []byte(sub)) {
					t.Errorf("manifest missing %q\n%s", sub, got)
				}
			}
			for _, sub := range tc.forbidden {
				if bytes.Contains(got, []byte(sub)) {
					t.Errorf("manifest unexpectedly contains %q\n%s", sub, got)
				}
			}
		})
	}
}

func TestBuildCOFFArchitectures(t *testing.T) {
	icons := sampleIcons()
	manifest := sampleManifest(t)

	cases := []struct {
		arch        Arch
		wantMachine uint16
		wantReloc   uint16
	}{
		{ArchAMD64, 0x8664, 3},
		{ArchARM64, 0xAA64, 2},
		{Arch386, 0x014C, 7},
	}

	for _, tc := range cases {
		t.Run(string(tc.arch), func(t *testing.T) {
			coff, err := BuildCOFF(Options{
				Arch:     tc.arch,
				Icons:    icons,
				Manifest: manifest,
			})
			if err != nil {
				t.Fatalf("BuildCOFF(%s): %v", tc.arch, err)
			}
			if got := binary.LittleEndian.Uint16(coff[0:2]); got != tc.wantMachine {
				t.Errorf("machine: got 0x%x, want 0x%x", got, tc.wantMachine)
			}
			if got := binary.LittleEndian.Uint16(coff[2:4]); got != 1 {
				t.Errorf("numSections: got %d, want 1", got)
			}
			if sec := string(bytes.TrimRight(coff[20:28], "\x00")); sec != ".rsrc" {
				t.Errorf("section: got %q, want .rsrc", sec)
			}
			numRelocs := binary.LittleEndian.Uint16(coff[52:54])
			wantRelocs := uint16(len(icons) + 2)
			if numRelocs != wantRelocs {
				t.Errorf("numRelocs: got %d, want %d", numRelocs, wantRelocs)
			}
			ptrToRelocs := binary.LittleEndian.Uint32(coff[44:48])
			for i := 0; i < int(numRelocs); i++ {
				relOff := int(ptrToRelocs) + i*10
				if got := binary.LittleEndian.Uint16(coff[relOff+8 : relOff+10]); got != tc.wantReloc {
					t.Errorf("reloc %d type: got %d, want %d", i, got, tc.wantReloc)
				}
			}

			// Root directory resource types must be strictly ascending: 3, 14, 24.
			rsrc := coff[60 : 60+binary.LittleEndian.Uint32(coff[36:40])]
			ids := readRootTypeIDs(rsrc)
			wantIDs := []uint32{3, 14, 24}
			if !equalUint32s(ids, wantIDs) {
				t.Errorf("resource type IDs: got %v, want %v", ids, wantIDs)
			}
		})
	}
}

func TestBuildCOFFVariantsAndErrors(t *testing.T) {
	manifest := sampleManifest(t)
	icons := sampleIcons()

	t.Run("icons only", func(t *testing.T) {
		coff, err := BuildCOFF(Options{
			Arch:  ArchAMD64,
			Icons: icons,
		})
		if err != nil {
			t.Fatalf("BuildCOFF: %v", err)
		}
		rsrc := coff[60 : 60+binary.LittleEndian.Uint32(coff[36:40])]
		if got := readRootTypeIDs(rsrc); !equalUint32s(got, []uint32{3, 14}) {
			t.Errorf("type IDs: got %v, want [3 14]", got)
		}
	})

	t.Run("manifest only with custom LangID", func(t *testing.T) {
		const wantLang = uint32(0x040C)
		coff, err := BuildCOFF(Options{
			Arch:     ArchARM64,
			Manifest: manifest,
			LangID:   wantLang,
		})
		if err != nil {
			t.Fatalf("BuildCOFF: %v", err)
		}
		rsrc := coff[60 : 60+binary.LittleEndian.Uint32(coff[36:40])]
		if got := readRootTypeIDs(rsrc); !equalUint32s(got, []uint32{24}) {
			t.Errorf("type IDs: got %v, want [24]", got)
		}
		// Walk root -> ID dir -> lang dir.
		idDirOff := binary.LittleEndian.Uint32(rsrc[16+4:20+4]) & 0x7FFFFFFF
		langDirOff := binary.LittleEndian.Uint32(rsrc[idDirOff+16+4:idDirOff+20+4]) & 0x7FFFFFFF
		gotLang := binary.LittleEndian.Uint32(rsrc[langDirOff+16 : langDirOff+20])
		if gotLang != wantLang {
			t.Errorf("langID: got 0x%x, want 0x%x", gotLang, wantLang)
		}
	})

	errCases := []struct {
		name    string
		opts    Options
		wantErr error
	}{
		{
			name:    "unsupported arch",
			opts:    Options{Arch: "riscv64", Manifest: manifest},
			wantErr: ErrUnsupportedArch,
		},
		{
			name:    "empty resources",
			opts:    Options{Arch: ArchAMD64},
			wantErr: ErrEmptyResources,
		},
		{
			name:    "invalid icon in COFF",
			opts:    Options{Arch: ArchAMD64, Icons: []IconImage{{Size: 512, PNG: []byte("x")}}},
			wantErr: ErrInvalidIcon,
		},
	}
	for _, tc := range errCases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := BuildCOFF(tc.opts); !errors.Is(err, tc.wantErr) {
				t.Errorf("err: got %v, want %v", err, tc.wantErr)
			}
		})
	}
}

func readRootTypeIDs(rsrc []byte) []uint32 {
	count := int(binary.LittleEndian.Uint16(rsrc[14:16]))
	ids := make([]uint32, count)
	for i := 0; i < count; i++ {
		off := 16 + i*8
		ids[i] = binary.LittleEndian.Uint32(rsrc[off : off+4])
	}
	return ids
}

func equalUint32s(a, b []uint32) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func ExampleBuildICO() {
	ico, err := BuildICO([]IconImage{
		{Size: 16, PNG: []byte("png16")},
		{Size: 256, PNG: []byte("png256")},
	})
	if err != nil {
		fmt.Println("error:", err)
		return
	}
	fmt.Println(binary.LittleEndian.Uint16(ico[4:6]), ico[6], ico[22])
	// Output:
	// 2 16 0
}

func ExampleBuildCOFF() {
	manifest, err := BuildManifest(ManifestOptions{
		Name:             "Example.App",
		PerMonitorV2:     true,
		CommonControlsV6: true,
	})
	if err != nil {
		fmt.Println("error:", err)
		return
	}
	coff, err := BuildCOFF(Options{
		Arch:     ArchAMD64,
		Manifest: manifest,
	})
	if err != nil {
		fmt.Println("error:", err)
		return
	}
	fmt.Printf("machine=0x%x section=%s\n",
		binary.LittleEndian.Uint16(coff[0:2]),
		string(bytes.TrimRight(coff[20:28], "\x00")),
	)
	// Output:
	// machine=0x8664 section=.rsrc
}
