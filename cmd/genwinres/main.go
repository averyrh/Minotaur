// Command genwinres generates a Windows COFF resource object (.syso)
// containing the Minotaur application icon (RT_ICON / RT_GROUP_ICON) and
// Per-Monitor V2 DPI / Common-Controls v6 manifest (RT_MANIFEST) using only
// the Go standard library.
package main

import (
	"bytes"
	"encoding/binary"
	"flag"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"runtime"
)

const (
	rtIcon      uint32 = 3
	rtGroupIcon uint32 = 14
	rtManifest  uint32 = 24
	langEnUS    uint32 = 0x0409

	imgRelAMD64Addr32NB uint16 = 3
	imgRelARM64Addr32NB uint16 = 2
	imgRelI386Dir32NB   uint16 = 7

	machineAMD64 uint16 = 0x8664
	machineARM64 uint16 = 0xAA64
	machineI386  uint16 = 0x014C

	// IMAGE_SCN_CNT_INITIALIZED_DATA | IMAGE_SCN_MEM_READ
	sectionCharacteristics uint32 = 0x40000040
)

var iconSizes = []int{16, 32, 48, 256}

var manifestXML = []byte(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <assemblyIdentity version="1.0.0.0" processorArchitecture="*" name="Minotaur.Desktop" type="win32"/>
  <description>Minotaur — Maze Generation Algorithm Showcase</description>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="asInvoker" uiAccess="false"/>
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/>
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness>
    </windowsSettings>
  </application>
  <dependency>
    <dependentAssembly>
      <assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0" processorArchitecture="*" publicKeyToken="6595b64144ccf1df" language="*"/>
    </dependentAssembly>
  </dependency>
</assembly>
`)

func main() {
	outPath := flag.String("out", "", "Output .syso file path (required)")
	arch := flag.String("arch", runtime.GOARCH, "Target COFF architecture (amd64, arm64, 386)")
	icoPath := flag.String("ico", "", "Optional standalone .ico output file path")
	flag.Parse()

	if *outPath == "" {
		fmt.Fprintln(os.Stderr, "genwinres: -out is required")
		os.Exit(2)
	}

	pngs := make([][]byte, len(iconSizes))
	for i, sz := range iconSizes {
		data, err := renderIconPNG(sz)
		if err != nil {
			fmt.Fprintf(os.Stderr, "genwinres: render %dx%d icon: %v\n", sz, sz, err)
			os.Exit(1)
		}
		pngs[i] = data
	}

	coff, err := buildResourceCOFF(*arch, pngs, iconSizes, manifestXML)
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
		ico := buildICO(pngs, iconSizes)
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

func buildGroupIconDir(pngs [][]byte, sizes []int) []byte {
	var buf bytes.Buffer
	_ = binary.Write(&buf, binary.LittleEndian, uint16(0))          // idReserved
	_ = binary.Write(&buf, binary.LittleEndian, uint16(1))          // idType (1 = icon)
	_ = binary.Write(&buf, binary.LittleEndian, uint16(len(sizes))) // idCount
	for i, sz := range sizes {
		var w, h uint8
		if sz < 256 {
			w = uint8(sz)
			h = uint8(sz)
		}
		// GRPICONDIRENTRY is 14 bytes (nID is uint16).
		_ = buf.WriteByte(w)                                              // bWidth (0 means 256)
		_ = buf.WriteByte(h)                                              // bHeight (0 means 256)
		_ = buf.WriteByte(0)                                              // bColorCount
		_ = buf.WriteByte(0)                                              // bReserved
		_ = binary.Write(&buf, binary.LittleEndian, uint16(1))            // wPlanes
		_ = binary.Write(&buf, binary.LittleEndian, uint16(32))           // wBitCount
		_ = binary.Write(&buf, binary.LittleEndian, uint32(len(pngs[i]))) // dwBytesInRes
		_ = binary.Write(&buf, binary.LittleEndian, uint16(i+1))          // nID (RT_ICON ID)
	}
	return buf.Bytes()
}

func buildICO(pngs [][]byte, sizes []int) []byte {
	const headerSize = 6
	const entrySize = 16
	var buf bytes.Buffer
	_ = binary.Write(&buf, binary.LittleEndian, uint16(0))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(1))
	_ = binary.Write(&buf, binary.LittleEndian, uint16(len(sizes)))

	offset := uint32(headerSize + entrySize*len(sizes))
	for i, sz := range sizes {
		var w, h uint8
		if sz < 256 {
			w = uint8(sz)
			h = uint8(sz)
		}
		_ = buf.WriteByte(w)
		_ = buf.WriteByte(h)
		_ = buf.WriteByte(0)
		_ = buf.WriteByte(0)
		_ = binary.Write(&buf, binary.LittleEndian, uint16(1))
		_ = binary.Write(&buf, binary.LittleEndian, uint16(32))
		_ = binary.Write(&buf, binary.LittleEndian, uint32(len(pngs[i])))
		_ = binary.Write(&buf, binary.LittleEndian, offset)
		offset += uint32(len(pngs[i]))
	}
	for _, data := range pngs {
		_, _ = buf.Write(data)
	}
	return buf.Bytes()
}

type resItem struct {
	id   uint32
	data []byte
}

type resTypeGroup struct {
	resType uint32
	items   []resItem
}

type reloc struct {
	virtualAddr uint32
	symbolIndex uint32
	relocType   uint16
}

func archCOFFParams(arch string) (machine uint16, relocType uint16, err error) {
	switch arch {
	case "amd64":
		return machineAMD64, imgRelAMD64Addr32NB, nil
	case "arm64":
		return machineARM64, imgRelARM64Addr32NB, nil
	case "386":
		return machineI386, imgRelI386Dir32NB, nil
	default:
		return 0, 0, fmt.Errorf("unsupported target architecture %q", arch)
	}
}

func buildResourceCOFF(arch string, iconPNGs [][]byte, sizes []int, manifest []byte) ([]byte, error) {
	if len(iconPNGs) != len(sizes) || len(iconPNGs) == 0 {
		return nil, fmt.Errorf("iconPNGs and sizes must be non-empty and equal length")
	}

	machine, relocType, err := archCOFFParams(arch)
	if err != nil {
		return nil, err
	}

	// Resource types must be sorted strictly ascending by numeric ID.
	iconItems := make([]resItem, len(iconPNGs))
	for i, p := range iconPNGs {
		iconItems[i] = resItem{id: uint32(i + 1), data: p}
	}
	groups := []resTypeGroup{
		{
			resType: rtIcon,
			items:   iconItems,
		},
		{
			resType: rtGroupIcon,
			items:   []resItem{{id: 1, data: buildGroupIconDir(iconPNGs, sizes)}},
		},
		{
			resType: rtManifest,
			items:   []resItem{{id: 1, data: manifest}},
		},
	}

	const (
		dirHeaderSize = 16
		dirEntrySize  = 8
		dataEntrySize = 16
		subdirFlag    = uint32(0x80000000)
	)

	// Calculate exact layout offsets inside .rsrc.
	rootDirOff := uint32(0)
	cursor := dirHeaderSize + uint32(len(groups))*dirEntrySize

	idDirOffs := make([]uint32, len(groups))
	for gi, g := range groups {
		idDirOffs[gi] = cursor
		cursor += dirHeaderSize + uint32(len(g.items))*dirEntrySize
	}

	langDirOffs := make([][]uint32, len(groups))
	for gi, g := range groups {
		langDirOffs[gi] = make([]uint32, len(g.items))
		for ii := range g.items {
			langDirOffs[gi][ii] = cursor
			cursor += dirHeaderSize + dirEntrySize
		}
	}

	dataEntryOffs := make([][]uint32, len(groups))
	for gi, g := range groups {
		dataEntryOffs[gi] = make([]uint32, len(g.items))
		for ii := range g.items {
			dataEntryOffs[gi][ii] = cursor
			cursor += dataEntrySize
		}
	}

	payloadOffs := make([][]uint32, len(groups))
	for gi, g := range groups {
		payloadOffs[gi] = make([]uint32, len(g.items))
		for ii, item := range g.items {
			cursor = align4(cursor)
			payloadOffs[gi][ii] = cursor
			cursor += uint32(len(item.data))
		}
	}
	rsrcSize := align4(cursor)

	rsrc := make([]byte, rsrcSize)
	writeDirHeader := func(off uint32, idEntries uint16) {
		// Characteristics, TimeDateStamp, MajorVersion, MinorVersion, NumberOfNamedEntries, NumberOfIdEntries
		binary.LittleEndian.PutUint16(rsrc[off+12:], 0)
		binary.LittleEndian.PutUint16(rsrc[off+14:], idEntries)
	}
	writeDirEntry := func(off uint32, id uint32, target uint32) {
		binary.LittleEndian.PutUint32(rsrc[off:], id)
		binary.LittleEndian.PutUint32(rsrc[off+4:], target)
	}

	// Root directory (Level 1: Type).
	writeDirHeader(rootDirOff, uint16(len(groups)))
	for gi, g := range groups {
		writeDirEntry(rootDirOff+dirHeaderSize+uint32(gi)*dirEntrySize, g.resType, subdirFlag|idDirOffs[gi])
	}

	var relocs []reloc
	for gi, g := range groups {
		// Level 2: ID directory.
		writeDirHeader(idDirOffs[gi], uint16(len(g.items)))
		for ii, item := range g.items {
			writeDirEntry(idDirOffs[gi]+dirHeaderSize+uint32(ii)*dirEntrySize, item.id, subdirFlag|langDirOffs[gi][ii])

			// Level 3: Language directory.
			writeDirHeader(langDirOffs[gi][ii], 1)
			writeDirEntry(langDirOffs[gi][ii]+dirHeaderSize, langEnUS, dataEntryOffs[gi][ii])

			// IMAGE_RESOURCE_DATA_ENTRY
			deOff := dataEntryOffs[gi][ii]
			binary.LittleEndian.PutUint32(rsrc[deOff:], payloadOffs[gi][ii])      // OffsetToData (relocated)
			binary.LittleEndian.PutUint32(rsrc[deOff+4:], uint32(len(item.data))) // Size
			binary.LittleEndian.PutUint32(rsrc[deOff+8:], 0)                      // CodePage
			binary.LittleEndian.PutUint32(rsrc[deOff+12:], 0)                     // Reserved

			relocs = append(relocs, reloc{
				virtualAddr: deOff,
				symbolIndex: 0,
				relocType:   relocType,
			})

			copy(rsrc[payloadOffs[gi][ii]:], item.data)
		}
	}

	const (
		coffHeaderSize    = 20
		sectionHeaderSize = 40
		relocSize         = 10
		symbolSize        = 18
	)

	ptrToRawData := uint32(coffHeaderSize + sectionHeaderSize)
	ptrToRelocs := ptrToRawData + uint32(len(rsrc))
	ptrToSymTab := ptrToRelocs + uint32(len(relocs))*relocSize

	var out bytes.Buffer
	// IMAGE_FILE_HEADER (20 bytes)
	_ = binary.Write(&out, binary.LittleEndian, machine)
	_ = binary.Write(&out, binary.LittleEndian, uint16(1))   // NumberOfSections
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))   // TimeDateStamp
	_ = binary.Write(&out, binary.LittleEndian, ptrToSymTab) // PointerToSymbolTable
	_ = binary.Write(&out, binary.LittleEndian, uint32(1))   // NumberOfSymbols
	_ = binary.Write(&out, binary.LittleEndian, uint16(0))   // SizeOfOptionalHeader
	_ = binary.Write(&out, binary.LittleEndian, uint16(0))   // Characteristics

	// IMAGE_SECTION_HEADER (40 bytes)
	var name [8]byte
	copy(name[:], ".rsrc")
	_, _ = out.Write(name[:])
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))              // VirtualSize (0 in object files)
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))              // VirtualAddress
	_ = binary.Write(&out, binary.LittleEndian, uint32(len(rsrc)))      // SizeOfRawData
	_ = binary.Write(&out, binary.LittleEndian, ptrToRawData)           // PointerToRawData
	_ = binary.Write(&out, binary.LittleEndian, ptrToRelocs)            // PointerToRelocations
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))              // PointerToLinenumbers
	_ = binary.Write(&out, binary.LittleEndian, uint16(len(relocs)))    // NumberOfRelocations
	_ = binary.Write(&out, binary.LittleEndian, uint16(0))              // NumberOfLinenumbers
	_ = binary.Write(&out, binary.LittleEndian, sectionCharacteristics) // Characteristics

	// Section raw data (.rsrc)
	_, _ = out.Write(rsrc)

	// Relocations (10 bytes each)
	for _, r := range relocs {
		_ = binary.Write(&out, binary.LittleEndian, r.virtualAddr)
		_ = binary.Write(&out, binary.LittleEndian, r.symbolIndex)
		_ = binary.Write(&out, binary.LittleEndian, r.relocType)
	}

	// Symbol table: 1 static section symbol for ".rsrc" (18 bytes)
	_, _ = out.Write(name[:])
	_ = binary.Write(&out, binary.LittleEndian, uint32(0)) // Value
	_ = binary.Write(&out, binary.LittleEndian, int16(1))  // SectionNumber (1-based)
	_ = binary.Write(&out, binary.LittleEndian, uint16(0)) // Type
	_ = out.WriteByte(3)                                   // StorageClass (IMAGE_SYM_CLASS_STATIC)
	_ = out.WriteByte(0)                                   // NumberOfAuxSymbols

	// Empty string table (4-byte size field = 4)
	_ = binary.Write(&out, binary.LittleEndian, uint32(4))

	return out.Bytes(), nil
}

func align4(n uint32) uint32 {
	if rem := n % 4; rem != 0 {
		return n + (4 - rem)
	}
	return n
}
