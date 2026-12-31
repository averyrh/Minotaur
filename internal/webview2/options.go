// Code vendored from Personal Code Library (pcl).
// Entry: windows/webview2@1.0.0 (869db3f6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package webview2

import (
	"errors"
	"fmt"
	"time"
)

// ErrUnsupported is returned by Run on non-Windows platforms.
var ErrUnsupported = errors.New("webview2: unsupported platform")

// ErrInvalidOptions is returned by Options.ValidateAndDefaults when required
// configuration fields are missing or invalid.
var ErrInvalidOptions = errors.New("webview2: invalid options")

// ErrInitTimeout is returned by Run when WebView2 initialization exceeds
// Options.InitTimeout.
var ErrInitTimeout = errors.New("webview2: initialization timed out")

const (
	defaultTitle       = "Desktop App"
	defaultClassName   = "GoWebView2WindowClass"
	defaultWidth       = 1440
	defaultHeight      = 920
	defaultMinWidth    = 880
	defaultMinHeight   = 580
	defaultIconResID   = 1
	defaultInitTimeout = 15 * time.Second

	wsOverlappedWindow = 0x00CF0000
	wsMaximize         = 0x01000000
	wsVisible          = 0x10000000
	wsPopup            = 0x80000000

	wsExDlgModalFrame   = 0x00000001
	wsExWindowEdge      = 0x00000100
	wsExClientEdge      = 0x00000200
	wsExStaticEdge      = 0x00020000
	wsExFullscreenStrip = wsExDlgModalFrame | wsExWindowEdge | wsExClientEdge | wsExStaticEdge

	keyEventKindKeyDown       uint32 = 0
	keyEventKindKeyUp         uint32 = 1
	keyEventKindSystemKeyDown uint32 = 2
	keyEventKindSystemKeyUp   uint32 = 3

	vkReturn = 0x0D
	vkF11    = 0x7A

	htLeft        = 10
	htRight       = 11
	htTop         = 12
	htTopLeft     = 13
	htTopRight    = 14
	htBottom      = 15
	htBottomLeft  = 16
	htBottomRight = 17
)

var (
	defaultBackgroundColor = Color{R: 0x11, G: 0x11, B: 0x13}
	defaultCaptionColor    = Color{R: 0x18, G: 0x18, B: 0x1B}
)

// Color represents an RGB color value for native window brushes and chrome.
type Color struct {
	R uint8
	G uint8
	B uint8
}

// COLORREF converts the Color to a Win32 COLORREF value (0x00BBGGRR).
func (c Color) COLORREF() uint32 {
	return uint32(c.R) | (uint32(c.G) << 8) | (uint32(c.B) << 16)
}

// Rect matches the Win32 RECT layout in device pixels.
type Rect struct {
	Left   int32
	Top    int32
	Right  int32
	Bottom int32
}

// Modifiers captures keyboard modifier states for shortcut checks.
type Modifiers struct {
	Ctrl  bool
	Alt   bool
	Shift bool
	Win   bool
}

// KeyEvent describes a keyboard event checked by IsFullscreenShortcutKey.
type KeyEvent struct {
	Kind       uint32
	VirtualKey uint32
	LParam     int32
	Modifiers  Modifiers
}

// Options configures a native WebView2 desktop window hosted by Run.
type Options struct {
	Title           string
	ClassName       string
	URL             string
	DLLPath         string
	UserDataDir     string
	Width           int
	Height          int
	MinWidth        int
	MinHeight       int
	BackgroundColor Color
	CaptionColor    Color
	IconResourceID  int
	BootScript      string
	InitTimeout     time.Duration
	Debug           bool
	SmokeTest       bool
	OnMessage       func(msg string) bool
	Logf            func(format string, args ...any)
}

// ValidateAndDefaults validates required fields and fills default values for
// omitted optional fields.
func (o *Options) ValidateAndDefaults() error {
	if o == nil {
		return fmt.Errorf("%w: options must not be nil", ErrInvalidOptions)
	}
	if o.URL == "" {
		return fmt.Errorf("%w: URL is required", ErrInvalidOptions)
	}
	if o.DLLPath == "" {
		return fmt.Errorf("%w: DLLPath is required", ErrInvalidOptions)
	}
	if o.UserDataDir == "" {
		return fmt.Errorf("%w: UserDataDir is required", ErrInvalidOptions)
	}
	o.applyDefaults()
	return nil
}

func (o *Options) applyDefaults() {
	if o.Title == "" {
		o.Title = defaultTitle
	}
	if o.ClassName == "" {
		o.ClassName = defaultClassName
	}
	if o.Width <= 0 {
		o.Width = defaultWidth
	}
	if o.Height <= 0 {
		o.Height = defaultHeight
	}
	if o.MinWidth <= 0 {
		o.MinWidth = defaultMinWidth
	}
	if o.MinHeight <= 0 {
		o.MinHeight = defaultMinHeight
	}
	o.applyAppearanceAndTimeoutDefaults()
}

func (o *Options) applyAppearanceAndTimeoutDefaults() {
	if o.BackgroundColor == (Color{}) {
		o.BackgroundColor = defaultBackgroundColor
	}
	if o.CaptionColor == (Color{}) {
		o.CaptionColor = defaultCaptionColor
	}
	if o.IconResourceID <= 0 {
		o.IconResourceID = defaultIconResID
	}
	if o.InitTimeout <= 0 {
		o.InitTimeout = defaultInitTimeout
	}
}

// ParseResizeHitTest maps a cardinal or diagonal edge name ("w", "e", "n",
// "nw", "ne", "s", "sw", "se") to its Win32 WM_NCHITTEST border constant.
func ParseResizeHitTest(edge string) (uintptr, bool) {
	switch edge {
	case "w":
		return htLeft, true
	case "e":
		return htRight, true
	case "n":
		return htTop, true
	case "nw":
		return htTopLeft, true
	case "ne":
		return htTopRight, true
	case "s":
		return htBottom, true
	case "sw":
		return htBottomLeft, true
	case "se":
		return htBottomRight, true
	default:
		return 0, false
	}
}

// FullscreenWindowStyle transforms a window style into a visible popup style
// suitable for borderless fullscreen mode.
func FullscreenWindowStyle(currentStyle uintptr) uintptr {
	return (currentStyle &^ (wsOverlappedWindow | wsMaximize)) | wsPopup | wsVisible
}

// RestoredWindowStyle restores standard overlapped window style bits when
// exiting fullscreen mode.
func RestoredWindowStyle(savedStyle uintptr) uintptr {
	return (savedStyle &^ (wsPopup | wsMaximize)) | wsOverlappedWindow | wsVisible
}

// FullscreenWindowExStyle strips frame edge extended style bits for
// borderless fullscreen display.
func FullscreenWindowExStyle(currentExStyle uintptr) uintptr {
	return currentExStyle &^ wsExFullscreenStrip
}

// IsFullscreenShortcutKey reports whether ev matches F11 or Alt+Enter.
// handle is true for matching key down and up events so the host can suppress
// default handling; trigger is true only on the initial non-repeat key press.
func IsFullscreenShortcutKey(ev KeyEvent) (handle, trigger bool) {
	isDown, isUp := classifyKeyKind(ev.Kind)
	if !isDown && !isUp {
		return false, false
	}
	isRepeat := (uint32(ev.LParam) & (1 << 30)) != 0
	lParamAlt := (uint32(ev.LParam) & (1 << 29)) != 0
	if !matchesFullscreenKey(ev.VirtualKey, ev.Modifiers, lParamAlt) {
		return false, false
	}
	return true, isDown && !isRepeat
}

func classifyKeyKind(kind uint32) (isDown, isUp bool) {
	isDown = kind == keyEventKindKeyDown || kind == keyEventKindSystemKeyDown
	isUp = kind == keyEventKindKeyUp || kind == keyEventKindSystemKeyUp
	return isDown, isUp
}

func matchesFullscreenKey(vk uint32, m Modifiers, lParamAlt bool) bool {
	if m.Ctrl || m.Shift || m.Win {
		return false
	}
	if vk == vkF11 {
		return !m.Alt
	}
	return vk == vkReturn && (m.Alt || lParamAlt)
}

// CenteredRect computes a window rectangle centered within workArea, clamping
// the requested dimensions to 92% of the work area when larger.
func CenteredRect(workArea Rect, reqW, reqH int) (x, y, w, h int) {
	waW := int(workArea.Right - workArea.Left)
	waH := int(workArea.Bottom - workArea.Top)
	if waW <= 0 || waH <= 0 {
		return 80, 60, reqW, reqH
	}
	maxW := int(float64(waW) * 0.92)
	maxH := int(float64(waH) * 0.92)
	w, h = reqW, reqH
	if w > maxW && maxW > 0 {
		w = maxW
	}
	if h > maxH && maxH > 0 {
		h = maxH
	}
	x = int(workArea.Left) + (waW-w)/2
	y = int(workArea.Top) + (waH-h)/2
	return x, y, w, h
}
