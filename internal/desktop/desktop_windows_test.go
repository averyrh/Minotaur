//go:build windows

package desktop

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"minotaur/internal/chromiumapp"
	"minotaur/internal/webview2"
)

func TestFindWebView2DLL(t *testing.T) {
	dllPath, err := chromiumapp.FindWebView2DLL()
	if err != nil {
		t.Fatalf("FindWebView2DLL: %v", err)
	}
	if !strings.EqualFold(filepath.Base(dllPath), "EmbeddedBrowserWebView.dll") {
		t.Errorf("unexpected DLL name: %s", dllPath)
	}
	if info, err := os.Stat(dllPath); err != nil || info.IsDir() {
		t.Errorf("DLL does not exist or is dir: %s (%v)", dllPath, err)
	}
}

func TestFindChromiumBrowser(t *testing.T) {
	browser, err := chromiumapp.FindChromiumBrowser()
	if err != nil {
		t.Fatalf("FindChromiumBrowser: %v", err)
	}
	if info, err := os.Stat(browser); err != nil || info.IsDir() {
		t.Errorf("browser does not exist: %s (%v)", browser, err)
	}
}

func TestBuildWebView2Options(t *testing.T) {
	opts := Options{
		Title:     "Minotaur Test",
		DataDir:   `C:\temp\minotaur`,
		Width:     1280,
		Height:    800,
		MinWidth:  800,
		MinHeight: 600,
		Debug:     true,
		SmokeTest: true,
	}
	wvOpts := buildWebView2Options(opts, "http://127.0.0.1:1234", `C:\fake\EmbeddedBrowserWebView.dll`, nil)
	if wvOpts.ClassName != windowClassName {
		t.Fatalf("ClassName = %q, want %q", wvOpts.ClassName, windowClassName)
	}
	if !strings.Contains(wvOpts.BootScript, "__MINOTAUR_DESKTOP__") {
		t.Fatalf("BootScript missing __MINOTAUR_DESKTOP__: %q", wvOpts.BootScript)
	}
	if wvOpts.BackgroundColor != (webview2.Color{R: 0x11, G: 0x11, B: 0x13}) {
		t.Fatalf("BackgroundColor = %+v", wvOpts.BackgroundColor)
	}
	if wvOpts.CaptionColor != (webview2.Color{R: 0x18, G: 0x18, B: 0x1B}) {
		t.Fatalf("CaptionColor = %+v", wvOpts.CaptionColor)
	}
	if wvOpts.IconResourceID != 1 {
		t.Fatalf("IconResourceID = %d, want 1", wvOpts.IconResourceID)
	}
	if wantDir := filepath.Join(opts.DataDir, "WebView2"); wvOpts.UserDataDir != wantDir {
		t.Fatalf("UserDataDir = %q, want %q", wvOpts.UserDataDir, wantDir)
	}
}
