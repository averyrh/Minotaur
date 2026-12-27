//go:build windows

package desktop

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestFindWebView2DLL(t *testing.T) {
	dllPath, err := findWebView2DLL()
	if err != nil {
		t.Fatalf("findWebView2DLL: %v", err)
	}
	if !strings.EqualFold(filepath.Base(dllPath), "EmbeddedBrowserWebView.dll") {
		t.Errorf("unexpected DLL name: %s", dllPath)
	}
	if info, err := os.Stat(dllPath); err != nil || info.IsDir() {
		t.Errorf("DLL does not exist or is dir: %s (%v)", dllPath, err)
	}
}

func TestFindChromiumBrowser(t *testing.T) {
	browser, err := findChromiumBrowser()
	if err != nil {
		t.Fatalf("findChromiumBrowser: %v", err)
	}
	if info, err := os.Stat(browser); err != nil || info.IsDir() {
		t.Errorf("browser does not exist: %s (%v)", browser, err)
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
		got, ok := parseResizeHitTest(tc.edge)
		if ok != tc.ok || got != tc.want {
			t.Errorf("parseResizeHitTest(%q) = (%d, %v), want (%d, %v)", tc.edge, got, ok, tc.want, tc.ok)
		}
	}
}
