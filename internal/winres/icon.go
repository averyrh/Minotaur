// Code vendored from Personal Code Library (pcl).
// Entry: windows/winres@1.0.0 (a8e131a2)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package winres

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"math"
)

// IconImage holds a single square PNG-encoded icon image and its edge size in
// pixels (1 through 256). Per the ICO and GRPICONDIR specifications, a size of
// 256 is encoded as 0x00 in width and height header bytes.
type IconImage struct {
	// Size is the icon width and height in pixels (1..256).
	Size int
	// PNG contains the raw PNG-encoded image bytes.
	PNG []byte
}

// BuildGroupIconDir builds a Windows RT_GROUP_ICON (GRPICONDIR) binary payload
// referencing RT_ICON resources numbered sequentially starting at ID 1.
func BuildGroupIconDir(icons []IconImage) ([]byte, error) {
	if err := validateIcons(icons); err != nil {
		return nil, err
	}

	var buf bytes.Buffer
	writeIconDirHeader(&buf, len(icons))
	for i, icon := range icons {
		writeGroupIconEntry(&buf, icon, uint16(i+1))
	}
	return buf.Bytes(), nil
}

// BuildICO builds a standalone Windows .ico file containing the provided PNG
// icon images.
func BuildICO(icons []IconImage) ([]byte, error) {
	if err := validateIcons(icons); err != nil {
		return nil, err
	}

	const (
		headerSize = 6
		entrySize  = 16
	)

	var buf bytes.Buffer
	writeIconDirHeader(&buf, len(icons))

	offset := uint32(headerSize + entrySize*len(icons))
	for _, icon := range icons {
		writeICOEntry(&buf, icon, offset)
		offset += uint32(len(icon.PNG))
	}
	for _, icon := range icons {
		_, _ = buf.Write(icon.PNG)
	}
	return buf.Bytes(), nil
}

func validateIcons(icons []IconImage) error {
	if len(icons) == 0 {
		return fmt.Errorf("%w: at least one icon image is required", ErrInvalidIcon)
	}
	if len(icons) > math.MaxUint16 {
		return fmt.Errorf("%w: icon count %d exceeds uint16 limit", ErrInvalidIcon, len(icons))
	}
	for i, icon := range icons {
		if icon.Size < 1 || icon.Size > 256 {
			return fmt.Errorf("%w: icon %d has invalid size %d (want 1..256)", ErrInvalidIcon, i, icon.Size)
		}
		if len(icon.PNG) == 0 {
			return fmt.Errorf("%w: icon %d has empty PNG data", ErrInvalidIcon, i)
		}
	}
	return nil
}

func iconDimByte(size int) uint8 {
	if size == 256 {
		return 0
	}
	return uint8(size)
}

func writeIconDirHeader(buf *bytes.Buffer, count int) {
	_ = binary.Write(buf, binary.LittleEndian, uint16(0))     // idReserved
	_ = binary.Write(buf, binary.LittleEndian, uint16(1))     // idType (1 = icon)
	_ = binary.Write(buf, binary.LittleEndian, uint16(count)) // idCount
}

func writeGroupIconEntry(buf *bytes.Buffer, icon IconImage, id uint16) {
	dim := iconDimByte(icon.Size)
	_ = buf.WriteByte(dim)                                            // bWidth (0 means 256)
	_ = buf.WriteByte(dim)                                            // bHeight (0 means 256)
	_ = buf.WriteByte(0)                                              // bColorCount
	_ = buf.WriteByte(0)                                              // bReserved
	_ = binary.Write(buf, binary.LittleEndian, uint16(1))             // wPlanes
	_ = binary.Write(buf, binary.LittleEndian, uint16(32))            // wBitCount
	_ = binary.Write(buf, binary.LittleEndian, uint32(len(icon.PNG))) // dwBytesInRes
	_ = binary.Write(buf, binary.LittleEndian, id)                    // nID (RT_ICON ID)
}

func writeICOEntry(buf *bytes.Buffer, icon IconImage, offset uint32) {
	dim := iconDimByte(icon.Size)
	_ = buf.WriteByte(dim)                                            // bWidth (0 means 256)
	_ = buf.WriteByte(dim)                                            // bHeight (0 means 256)
	_ = buf.WriteByte(0)                                              // bColorCount
	_ = buf.WriteByte(0)                                              // bReserved
	_ = binary.Write(buf, binary.LittleEndian, uint16(1))             // wPlanes
	_ = binary.Write(buf, binary.LittleEndian, uint16(32))            // wBitCount
	_ = binary.Write(buf, binary.LittleEndian, uint32(len(icon.PNG))) // dwBytesInRes
	_ = binary.Write(buf, binary.LittleEndian, offset)                // dwImageOffset
}
