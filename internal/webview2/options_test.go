// Code vendored from Personal Code Library (pcl).
// Entry: windows/webview2@1.0.0 (869db3f6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package webview2

import (
	"errors"
	"fmt"
	"testing"
	"time"
)

func TestColorCOLORREF(t *testing.T) {
	c := Color{R: 0x11, G: 0x22, B: 0x33}
	if got, want := c.COLORREF(), uint32(0x00332211); got != want {
		t.Fatalf("COLORREF() = 0x%08x, want 0x%08x", got, want)
	}
}

func TestOptionsValidateAndDefaults(t *testing.T) {
	var nilOpts *Options
	if err := nilOpts.ValidateAndDefaults(); !errors.Is(err, ErrInvalidOptions) {
		t.Fatalf("nil ValidateAndDefaults err = %v, want ErrInvalidOptions", err)
	}

	missingCases := []struct {
		name string
		opts Options
	}{
		{"missing URL", Options{DLLPath: "a.dll", UserDataDir: "data"}},
		{"missing DLLPath", Options{URL: "http://127.0.0.1", UserDataDir: "data"}},
		{"missing UserDataDir", Options{URL: "http://127.0.0.1", DLLPath: "a.dll"}},
	}
	for _, tc := range missingCases {
		t.Run(tc.name, func(t *testing.T) {
			if err := tc.opts.ValidateAndDefaults(); !errors.Is(err, ErrInvalidOptions) {
				t.Fatalf("err = %v, want ErrInvalidOptions", err)
			}
		})
	}

	opts := Options{
		URL:         "http://127.0.0.1:8080",
		DLLPath:     `C:\fake\EmbeddedBrowserWebView.dll`,
		UserDataDir: `C:\fake\data`,
	}
	if err := opts.ValidateAndDefaults(); err != nil {
		t.Fatalf("ValidateAndDefaults: %v", err)
	}
	if opts.Title != "Desktop App" || opts.ClassName != "GoWebView2WindowClass" {
		t.Fatalf("unexpected string defaults: title=%q class=%q", opts.Title, opts.ClassName)
	}
	if opts.Width != 1440 || opts.Height != 920 || opts.MinWidth != 880 || opts.MinHeight != 580 {
		t.Fatalf("unexpected size defaults: %+v", opts)
	}
	if opts.BackgroundColor != (Color{0x11, 0x11, 0x13}) || opts.CaptionColor != (Color{0x18, 0x18, 0x1B}) {
		t.Fatalf("unexpected color defaults: bg=%+v cap=%+v", opts.BackgroundColor, opts.CaptionColor)
	}
	if opts.IconResourceID != 1 || opts.InitTimeout != 15*time.Second {
		t.Fatalf("unexpected misc defaults: icon=%d timeout=%v", opts.IconResourceID, opts.InitTimeout)
	}
}

func TestParseResizeHitTest(t *testing.T) {
	cases := []struct {
		edge string
		want uintptr
		ok   bool
	}{
		{"w", htLeft, true},
		{"e", htRight, true},
		{"n", htTop, true},
		{"nw", htTopLeft, true},
		{"ne", htTopRight, true},
		{"s", htBottom, true},
		{"sw", htBottomLeft, true},
		{"se", htBottomRight, true},
		{"", 0, false},
		{"center", 0, false},
		{"NW", 0, false},
	}
	for _, tc := range cases {
		got, ok := ParseResizeHitTest(tc.edge)
		if ok != tc.ok || got != tc.want {
			t.Errorf("ParseResizeHitTest(%q) = (%d, %v), want (%d, %v)", tc.edge, got, ok, tc.want, tc.ok)
		}
	}
}

func TestFullscreenWindowStyles(t *testing.T) {
	normal := uintptr(wsOverlappedWindow | wsVisible)
	fs := FullscreenWindowStyle(normal)
	if fs&wsPopup == 0 || fs&wsVisible == 0 || fs&wsOverlappedWindow != 0 || fs&wsMaximize != 0 {
		t.Fatalf("FullscreenWindowStyle(normal) = 0x%x", fs)
	}
	if fsMax := FullscreenWindowStyle(normal | wsMaximize); fsMax != fs {
		t.Fatalf("FullscreenWindowStyle(max) = 0x%x, want 0x%x", fsMax, fs)
	}
	if got := RestoredWindowStyle(normal); got != normal {
		t.Fatalf("RestoredWindowStyle(normal) = 0x%x, want 0x%x", got, normal)
	}
	if got := RestoredWindowStyle(fs | wsMaximize); got != normal {
		t.Fatalf("RestoredWindowStyle(fs|max) = 0x%x, want 0x%x", got, normal)
	}
	ex := uintptr(0x00040000 | wsExFullscreenStrip)
	fsEx := FullscreenWindowExStyle(ex)
	if fsEx&wsExFullscreenStrip != 0 || fsEx&0x00040000 == 0 {
		t.Fatalf("FullscreenWindowExStyle(0x%x) = 0x%x", ex, fsEx)
	}
}

func TestIsFullscreenShortcutKey(t *testing.T) {
	const (
		repeatBit = int32(1 << 30)
		altBit    = int32(1 << 29)
	)
	cases := []struct {
		name                    string
		ev                      KeyEvent
		wantHandle, wantTrigger bool
	}{
		{"F11 down", KeyEvent{Kind: keyEventKindKeyDown, VirtualKey: vkF11}, true, true},
		{"F11 repeat", KeyEvent{Kind: keyEventKindKeyDown, VirtualKey: vkF11, LParam: repeatBit}, true, false},
		{"F11 up", KeyEvent{Kind: keyEventKindKeyUp, VirtualKey: vkF11}, true, false},
		{"Ctrl+F11 ignored", KeyEvent{Kind: keyEventKindKeyDown, VirtualKey: vkF11, Modifiers: Modifiers{Ctrl: true}}, false, false},
		{"Alt+Enter syskeydown", KeyEvent{Kind: keyEventKindSystemKeyDown, VirtualKey: vkReturn, LParam: altBit, Modifiers: Modifiers{Alt: true}}, true, true},
		{"Alt+Enter via lParam", KeyEvent{Kind: keyEventKindSystemKeyDown, VirtualKey: vkReturn, LParam: altBit}, true, true},
		{"Alt+Enter repeat", KeyEvent{Kind: keyEventKindSystemKeyDown, VirtualKey: vkReturn, LParam: altBit | repeatBit, Modifiers: Modifiers{Alt: true}}, true, false},
		{"Alt+Enter syskeyup", KeyEvent{Kind: keyEventKindSystemKeyUp, VirtualKey: vkReturn, LParam: altBit, Modifiers: Modifiers{Alt: true}}, true, false},
		{"Plain Enter ignored", KeyEvent{Kind: keyEventKindKeyDown, VirtualKey: vkReturn}, false, false},
		{"Unknown kind ignored", KeyEvent{Kind: 99, VirtualKey: vkF11}, false, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h, tr := IsFullscreenShortcutKey(tc.ev)
			if h != tc.wantHandle || tr != tc.wantTrigger {
				t.Fatalf("got (%v, %v), want (%v, %v)", h, tr, tc.wantHandle, tc.wantTrigger)
			}
		})
	}
}

func TestCenteredRect(t *testing.T) {
	x, y, w, h := CenteredRect(Rect{0, 0, 1920, 1080}, 1440, 920)
	if w != 1440 || h != 920 || x != 240 || y != 80 {
		t.Fatalf("got (%d,%d,%d,%d), want (240,80,1440,920)", x, y, w, h)
	}
	x, y, w, h = CenteredRect(Rect{0, 0, 1000, 800}, 1440, 920)
	if w != 920 || h != 736 || x != 40 || y != 32 {
		t.Fatalf("clamped got (%d,%d,%d,%d), want (40,32,920,736)", x, y, w, h)
	}
	x, y, w, h = CenteredRect(Rect{}, 800, 600)
	if x != 80 || y != 60 || w != 800 || h != 600 {
		t.Fatalf("empty workArea got (%d,%d,%d,%d), want (80,60,800,600)", x, y, w, h)
	}
}

func ExampleColor_COLORREF() {
	c := Color{R: 0x11, G: 0x22, B: 0x33}
	fmt.Printf("0x%08x\n", c.COLORREF())
	// Output:
	// 0x00332211
}

func ExampleCenteredRect() {
	x, y, w, h := CenteredRect(Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1080}, 1440, 920)
	fmt.Printf("%d,%d %dx%d\n", x, y, w, h)
	// Output:
	// 240,80 1440x920
}
