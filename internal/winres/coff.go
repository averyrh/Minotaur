// Code vendored from Personal Code Library (pcl).
// Entry: windows/winres@1.0.0 (a8e131a2)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package winres

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
)

// Arch identifies the target Windows COFF machine architecture.
type Arch string

const (
	// ArchAMD64 targets x86-64 Windows binaries.
	ArchAMD64 Arch = "amd64"
	// ArchARM64 targets ARM64 Windows binaries.
	ArchARM64 Arch = "arm64"
	// Arch386 targets 32-bit x86 Windows binaries.
	Arch386 Arch = "386"
)

var (
	// ErrUnsupportedArch is returned when Options.Arch is not a supported target.
	ErrUnsupportedArch = errors.New("winres: unsupported target architecture")
	// ErrEmptyResources is returned when BuildCOFF receives neither icons nor a manifest.
	ErrEmptyResources = errors.New("winres: at least one resource is required")
	// ErrInvalidIcon is returned when an icon slice is empty or contains invalid entries.
	ErrInvalidIcon = errors.New("winres: invalid icon")
	// ErrInvalidManifest is returned when manifest options are invalid.
	ErrInvalidManifest = errors.New("winres: invalid manifest")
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

	dirHeaderSize = 16
	dirEntrySize  = 8
	dataEntrySize = 16
	subdirFlag    = uint32(0x80000000)

	coffHeaderSize    = 20
	sectionHeaderSize = 40
	relocSize         = 10
)

// Options configures a Windows COFF resource object (.syso) built by BuildCOFF.
// Callers may supply icons only, a manifest only, or both.
type Options struct {
	// Arch is the target Windows architecture (ArchAMD64, ArchARM64, or Arch386).
	Arch Arch
	// Icons contains PNG icon images to embed as RT_ICON and RT_GROUP_ICON.
	Icons []IconImage
	// Manifest contains raw XML bytes to embed as RT_MANIFEST.
	Manifest []byte
	// LangID is the Windows resource language identifier. Defaults to 0x0409 (en-US) when 0.
	LangID uint32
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

type rsrcLayout struct {
	idDirOffs     []uint32
	langDirOffs   [][]uint32
	dataEntryOffs [][]uint32
	payloadOffs   [][]uint32
	totalSize     uint32
}

// BuildCOFF builds a Windows COFF object file containing a .rsrc section for
// the requested architecture. Resource types are emitted in strictly ascending
// numeric ID order (RT_ICON=3, RT_GROUP_ICON=14, RT_MANIFEST=24).
func BuildCOFF(opts Options) ([]byte, error) {
	machine, relocType, err := archCOFFParams(opts.Arch)
	if err != nil {
		return nil, err
	}

	groups, err := buildResourceGroups(opts)
	if err != nil {
		return nil, err
	}

	langID := opts.LangID
	if langID == 0 {
		langID = langEnUS
	}

	layout := computeRsrcLayout(groups)
	rsrc, relocs := writeRsrcSection(groups, layout, langID, relocType)
	return encodeCOFF(machine, rsrc, relocs), nil
}

func archCOFFParams(arch Arch) (machine uint16, relocType uint16, err error) {
	switch arch {
	case ArchAMD64:
		return machineAMD64, imgRelAMD64Addr32NB, nil
	case ArchARM64:
		return machineARM64, imgRelARM64Addr32NB, nil
	case Arch386:
		return machineI386, imgRelI386Dir32NB, nil
	default:
		return 0, 0, fmt.Errorf("%w: %q", ErrUnsupportedArch, arch)
	}
}

func buildResourceGroups(opts Options) ([]resTypeGroup, error) {
	hasIcons := len(opts.Icons) > 0
	hasManifest := len(opts.Manifest) > 0
	if !hasIcons && !hasManifest {
		return nil, ErrEmptyResources
	}

	var groups []resTypeGroup
	if hasIcons {
		grpDir, err := BuildGroupIconDir(opts.Icons)
		if err != nil {
			return nil, err
		}
		iconItems := make([]resItem, len(opts.Icons))
		for i, icon := range opts.Icons {
			iconItems[i] = resItem{id: uint32(i + 1), data: icon.PNG}
		}
		groups = append(groups,
			resTypeGroup{resType: rtIcon, items: iconItems},
			resTypeGroup{resType: rtGroupIcon, items: []resItem{{id: 1, data: grpDir}}},
		)
	}
	if hasManifest {
		groups = append(groups, resTypeGroup{
			resType: rtManifest,
			items:   []resItem{{id: 1, data: opts.Manifest}},
		})
	}
	return groups, nil
}

func computeRsrcLayout(groups []resTypeGroup) rsrcLayout {
	cursor := uint32(dirHeaderSize + len(groups)*dirEntrySize)

	layout := rsrcLayout{
		idDirOffs:     make([]uint32, len(groups)),
		langDirOffs:   make([][]uint32, len(groups)),
		dataEntryOffs: make([][]uint32, len(groups)),
		payloadOffs:   make([][]uint32, len(groups)),
	}

	for gi, g := range groups {
		layout.idDirOffs[gi] = cursor
		cursor += uint32(dirHeaderSize + len(g.items)*dirEntrySize)
	}
	for gi, g := range groups {
		layout.langDirOffs[gi] = make([]uint32, len(g.items))
		for ii := range g.items {
			layout.langDirOffs[gi][ii] = cursor
			cursor += dirHeaderSize + dirEntrySize
		}
	}
	for gi, g := range groups {
		layout.dataEntryOffs[gi] = make([]uint32, len(g.items))
		for ii := range g.items {
			layout.dataEntryOffs[gi][ii] = cursor
			cursor += dataEntrySize
		}
	}
	for gi, g := range groups {
		layout.payloadOffs[gi] = make([]uint32, len(g.items))
		for ii, item := range g.items {
			cursor = align4(cursor)
			layout.payloadOffs[gi][ii] = cursor
			cursor += uint32(len(item.data))
		}
	}
	layout.totalSize = align4(cursor)
	return layout
}

func writeRsrcSection(groups []resTypeGroup, layout rsrcLayout, langID uint32, relocType uint16) ([]byte, []reloc) {
	rsrc := make([]byte, layout.totalSize)
	writeDirHeader(rsrc, 0, uint16(len(groups)))

	var relocs []reloc
	for gi, g := range groups {
		writeDirEntry(rsrc, dirHeaderSize+uint32(gi)*dirEntrySize, g.resType, subdirFlag|layout.idDirOffs[gi])
		writeDirHeader(rsrc, layout.idDirOffs[gi], uint16(len(g.items)))

		for ii, item := range g.items {
			idEntryOff := layout.idDirOffs[gi] + dirHeaderSize + uint32(ii)*dirEntrySize
			writeDirEntry(rsrc, idEntryOff, item.id, subdirFlag|layout.langDirOffs[gi][ii])

			langOff := layout.langDirOffs[gi][ii]
			writeDirHeader(rsrc, langOff, 1)
			writeDirEntry(rsrc, langOff+dirHeaderSize, langID, layout.dataEntryOffs[gi][ii])

			deOff := layout.dataEntryOffs[gi][ii]
			binary.LittleEndian.PutUint32(rsrc[deOff:], layout.payloadOffs[gi][ii])
			binary.LittleEndian.PutUint32(rsrc[deOff+4:], uint32(len(item.data)))
			copy(rsrc[layout.payloadOffs[gi][ii]:], item.data)

			relocs = append(relocs, reloc{
				virtualAddr: deOff,
				symbolIndex: 0,
				relocType:   relocType,
			})
		}
	}
	return rsrc, relocs
}

func encodeCOFF(machine uint16, rsrc []byte, relocs []reloc) []byte {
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
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))              // VirtualSize
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))              // VirtualAddress
	_ = binary.Write(&out, binary.LittleEndian, uint32(len(rsrc)))      // SizeOfRawData
	_ = binary.Write(&out, binary.LittleEndian, ptrToRawData)           // PointerToRawData
	_ = binary.Write(&out, binary.LittleEndian, ptrToRelocs)            // PointerToRelocations
	_ = binary.Write(&out, binary.LittleEndian, uint32(0))              // PointerToLinenumbers
	_ = binary.Write(&out, binary.LittleEndian, uint16(len(relocs)))    // NumberOfRelocations
	_ = binary.Write(&out, binary.LittleEndian, uint16(0))              // NumberOfLinenumbers
	_ = binary.Write(&out, binary.LittleEndian, sectionCharacteristics) // Characteristics

	_, _ = out.Write(rsrc)
	for _, r := range relocs {
		_ = binary.Write(&out, binary.LittleEndian, r.virtualAddr)
		_ = binary.Write(&out, binary.LittleEndian, r.symbolIndex)
		_ = binary.Write(&out, binary.LittleEndian, r.relocType)
	}

	// Symbol table: 1 static section symbol for ".rsrc" (18 bytes).
	_, _ = out.Write(name[:])
	_ = binary.Write(&out, binary.LittleEndian, uint32(0)) // Value
	_ = binary.Write(&out, binary.LittleEndian, int16(1))  // SectionNumber (1-based)
	_ = binary.Write(&out, binary.LittleEndian, uint16(0)) // Type
	_ = out.WriteByte(3)                                   // IMAGE_SYM_CLASS_STATIC
	_ = out.WriteByte(0)                                   // NumberOfAuxSymbols

	// Empty string table (4-byte size field = 4).
	_ = binary.Write(&out, binary.LittleEndian, uint32(4))
	return out.Bytes()
}

func writeDirHeader(rsrc []byte, off uint32, idEntries uint16) {
	binary.LittleEndian.PutUint16(rsrc[off+12:], 0)
	binary.LittleEndian.PutUint16(rsrc[off+14:], idEntries)
}

func writeDirEntry(rsrc []byte, off uint32, id uint32, target uint32) {
	binary.LittleEndian.PutUint32(rsrc[off:], id)
	binary.LittleEndian.PutUint32(rsrc[off+4:], target)
}

func align4(n uint32) uint32 {
	if rem := n % 4; rem != 0 {
		return n + (4 - rem)
	}
	return n
}
