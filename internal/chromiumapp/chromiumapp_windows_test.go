//go:build windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/chromiumapp@1.0.0 (36720e4f)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package chromiumapp

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"syscall"
	"testing"
	"time"
)

type fakeFileInfo struct {
	name string
	dir  bool
}

func (f fakeFileInfo) Name() string       { return f.name }
func (f fakeFileInfo) Size() int64        { return 0 }
func (f fakeFileInfo) Mode() fs.FileMode  { return 0 }
func (f fakeFileInfo) ModTime() time.Time { return time.Time{} }
func (f fakeFileInfo) IsDir() bool        { return f.dir }
func (f fakeFileInfo) Sys() any           { return nil }

type fakeDirEntry struct {
	name string
	dir  bool
}

func (e fakeDirEntry) Name() string               { return e.name }
func (e fakeDirEntry) IsDir() bool                { return e.dir }
func (e fakeDirEntry) Type() fs.FileMode          { return 0 }
func (e fakeDirEntry) Info() (fs.FileInfo, error) { return fakeFileInfo{name: e.name, dir: e.dir}, nil }

func newFakeDeps(files map[string]bool) discoverDeps {
	return discoverDeps{
		queryReg: func(syscall.Handle, string, string) string { return "" },
		readDir:  func(string) ([]os.DirEntry, error) { return nil, os.ErrNotExist },
		stat: func(name string) (os.FileInfo, error) {
			isDir, ok := files[name]
			if !ok {
				return nil, os.ErrNotExist
			}
			return fakeFileInfo{name: filepath.Base(name), dir: isDir}, nil
		},
		getenv: func(string) string { return "" },
		goarch: "amd64",
	}
}

func TestFindWebView2DLL(t *testing.T) {
	dllPath, err := FindWebView2DLL()
	if errors.Is(err, ErrWebView2NotFound) {
		t.Skip("WebView2 Runtime not installed on this host")
	}
	if err != nil {
		t.Fatalf("FindWebView2DLL: %v", err)
	}
	if !strings.EqualFold(filepath.Base(dllPath), webView2DLLName) {
		t.Errorf("unexpected DLL name: %s", dllPath)
	}
	if info, err := os.Stat(dllPath); err != nil || info.IsDir() {
		t.Errorf("DLL does not exist or is dir: %s (%v)", dllPath, err)
	}
}

func TestFindChromiumBrowser(t *testing.T) {
	browser, err := FindChromiumBrowser()
	if errors.Is(err, ErrBrowserNotFound) {
		t.Skip("neither Edge nor Chrome installed on this host")
	}
	if err != nil {
		t.Fatalf("FindChromiumBrowser: %v", err)
	}
	if info, err := os.Stat(browser); err != nil || info.IsDir() {
		t.Errorf("browser does not exist or is dir: %s (%v)", browser, err)
	}
}

func TestFindWebView2DLL_RegistryPrecedence(t *testing.T) {
	stateKey := `SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\ClientState\` + webView2RuntimeGUID
	stateDir := `D:\WV2\State`
	stateDLL := filepath.Join(stateDir, "EBWebView", "arm64", webView2DLLName)

	deps := newFakeDeps(map[string]bool{stateDLL: false})
	deps.goarch = "arm64"
	deps.queryReg = func(root syscall.Handle, subKey, valueName string) string {
		if root == syscall.HKEY_LOCAL_MACHINE && subKey == stateKey && valueName == "EBWebView" {
			return stateDir
		}
		return ""
	}

	got, err := findWebView2DLL(deps)
	if err != nil {
		t.Fatalf("findWebView2DLL: %v", err)
	}
	if got != stateDLL {
		t.Fatalf("got %q, want %q", got, stateDLL)
	}
}

func TestFindWebView2DLL_ClientsAndPlaceholderPV(t *testing.T) {
	clientsKey := `SOFTWARE\Microsoft\EdgeUpdate\Clients\` + edgeStableGUID
	loc := `D:\Edge`
	pv := "131.0.0.1"
	validDLL := filepath.Join(loc, pv, "x86", webView2DLLName)

	deps := newFakeDeps(map[string]bool{validDLL: false})
	deps.goarch = "386"
	deps.queryReg = func(root syscall.Handle, subKey, valueName string) string {
		if subKey == `SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\`+webView2RuntimeGUID {
			if valueName == "location" {
				return `D:\Ignored`
			}
			if valueName == "pv" {
				return "0.0.0.0"
			}
		}
		if root == syscall.HKEY_LOCAL_MACHINE && subKey == clientsKey {
			if valueName == "location" {
				return loc
			}
			if valueName == "pv" {
				return pv
			}
		}
		return ""
	}

	got, err := findWebView2DLL(deps)
	if err != nil {
		t.Fatalf("findWebView2DLL: %v", err)
	}
	if got != validDLL {
		t.Fatalf("got %q, want %q", got, validDLL)
	}
}

func TestFindWebView2DLL_DirFallbackDedupAndNotFound(t *testing.T) {
	pf86 := `X:\PF86`
	root := filepath.Join(pf86, `Microsoft\EdgeWebView\Application`)
	newerDLL := filepath.Join(root, "132.0.0.1", "EBWebView", "x64", webView2DLLName)
	olderDLL := filepath.Join(root, "131.0.0.1", "x64", webView2DLLName)

	deps := newFakeDeps(map[string]bool{
		newerDLL: false,
		olderDLL: false,
	})
	deps.getenv = func(key string) string {
		if key == "ProgramFiles(x86)" || key == "ProgramFiles" {
			return pf86
		}
		return ""
	}
	deps.queryReg = func(_ syscall.Handle, _, valueName string) string {
		if valueName == "EBWebView" {
			return filepath.Join(root, "131.0.0.1")
		}
		return ""
	}
	deps.readDir = func(name string) ([]os.DirEntry, error) {
		if name != root {
			return nil, os.ErrNotExist
		}
		return []os.DirEntry{
			fakeDirEntry{name: "SetupMetrics", dir: true},
			fakeDirEntry{name: "readme.txt", dir: false},
			fakeDirEntry{name: "131.0.0.1", dir: true},
			fakeDirEntry{name: "132.0.0.1", dir: true},
		}, nil
	}

	// Registry candidate appears first and matches olderDLL.
	got, err := findWebView2DLL(deps)
	if err != nil {
		t.Fatalf("findWebView2DLL: %v", err)
	}
	if got != olderDLL {
		t.Fatalf("got %q, want %q", got, olderDLL)
	}

	// Without registry hits, directory fallback picks reverse-sorted newer version.
	deps.queryReg = func(syscall.Handle, string, string) string { return "" }
	got, err = findWebView2DLL(deps)
	if err != nil {
		t.Fatalf("findWebView2DLL fallback: %v", err)
	}
	if got != newerDLL {
		t.Fatalf("got %q, want %q", got, newerDLL)
	}

	// Empty candidate set yields ErrWebView2NotFound.
	if _, err := findWebView2DLL(newFakeDeps(nil)); !errors.Is(err, ErrWebView2NotFound) {
		t.Fatalf("got error %v, want ErrWebView2NotFound", err)
	}
}

func TestFindWebView2DLL_EmptyAndDuplicateCandidates(t *testing.T) {
	deps := newFakeDeps(nil)
	got, err := firstExistingWebView2DLL(deps, []string{"", `C:\dup`, `C:\dup`}, "x64")
	if got != "" || !errors.Is(err, ErrWebView2NotFound) {
		t.Fatalf("got (%q, %v), want (\"\", ErrWebView2NotFound)", got, err)
	}
	if out := uniqueNonEmpty("", `C:\A`, `c:\a`, `C:\B`); !reflect.DeepEqual(out, []string{`C:\A`, `C:\B`}) {
		t.Fatalf("uniqueNonEmpty = %v", out)
	}
}

func TestFindChromiumBrowser_PrecedenceAndNotFound(t *testing.T) {
	edgeX86 := `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`
	edgeX64 := `C:\Program Files\Microsoft\Edge\Application\msedge.exe`
	edgeLocal := `C:\Users\demo\AppData\Local\Microsoft\Edge\Application\msedge.exe`
	chromeX64 := `C:\Program Files\Google\Chrome\Application\chrome.exe`
	chromeX86 := `C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`
	chromeLocal := `C:\Users\demo\AppData\Local\Google\Chrome\Application\chrome.exe`

	ordered := []string{edgeX86, edgeX64, edgeLocal, chromeX64, chromeX86, chromeLocal}
	for i, want := range ordered {
		files := make(map[string]bool)
		for _, candidate := range ordered[i:] {
			files[candidate] = false
		}
		// Mark earlier candidate as a directory to confirm dirs are skipped.
		if i > 0 {
			files[ordered[0]] = true
		}
		deps := newFakeDeps(files)
		deps.getenv = func(key string) string {
			if key == "LOCALAPPDATA" {
				return `C:\Users\demo\AppData\Local`
			}
			return ""
		}
		got, err := findChromiumBrowser(deps)
		if err != nil {
			t.Fatalf("case %d: findChromiumBrowser error: %v", i, err)
		}
		if got != want {
			t.Fatalf("case %d: got %q, want %q", i, got, want)
		}
	}

	if _, err := findChromiumBrowser(newFakeDeps(nil)); !errors.Is(err, ErrBrowserNotFound) {
		t.Fatalf("got error %v, want ErrBrowserNotFound", err)
	}
}

func TestLaunchWithDeps(t *testing.T) {
	t.Run("explicit browser, profile dir, and logf", func(t *testing.T) {
		profileDir := filepath.Join(t.TempDir(), "profile")
		var logged string
		var gotName string
		var gotArgs []string
		run := func(_ context.Context, name string, args ...string) error {
			gotName = name
			gotArgs = args
			return nil
		}
		opts := LaunchOptions{
			URL:         "http://127.0.0.1:9999",
			ProfileDir:  profileDir,
			BrowserPath: `D:\Custom\browser.exe`,
			Width:       800,
			Height:      600,
			ExtraArgs:   []string{"--kiosk"},
			Logf: func(format string, args ...any) {
				logged = format
			},
		}
		if err := launchWithDeps(context.Background(), opts, newFakeDeps(nil), run); err != nil {
			t.Fatalf("launchWithDeps: %v", err)
		}
		if gotName != opts.BrowserPath {
			t.Fatalf("got browser %q, want %q", gotName, opts.BrowserPath)
		}
		if _, err := os.Stat(profileDir); err != nil {
			t.Fatalf("expected profile dir to be created: %v", err)
		}
		if logged == "" {
			t.Fatalf("expected Logf to be called")
		}
		wantArgs := []string{
			"--app=http://127.0.0.1:9999",
			"--user-data-dir=" + profileDir,
			"--window-size=800,600",
			"--no-first-run",
			"--no-default-browser-check",
			"--disable-background-mode",
			"--disable-extensions",
			"--kiosk",
		}
		if !reflect.DeepEqual(gotArgs, wantArgs) {
			t.Fatalf("got args %v, want %v", gotArgs, wantArgs)
		}
	})

	t.Run("discovers browser without profile dir", func(t *testing.T) {
		edge := `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`
		deps := newFakeDeps(map[string]bool{edge: false})
		var gotName string
		run := func(_ context.Context, name string, _ ...string) error {
			gotName = name
			return nil
		}
		if err := launchWithDeps(context.Background(), LaunchOptions{URL: "http://localhost"}, deps, run); err != nil {
			t.Fatalf("launchWithDeps: %v", err)
		}
		if gotName != edge {
			t.Fatalf("got browser %q, want %q", gotName, edge)
		}
	})

	t.Run("errors", func(t *testing.T) {
		noop := func(context.Context, string, ...string) error { return nil }
		if err := launchWithDeps(context.Background(), LaunchOptions{}, newFakeDeps(nil), noop); !errors.Is(err, ErrInvalidOptions) {
			t.Fatalf("empty URL error = %v, want ErrInvalidOptions", err)
		}
		if err := launchWithDeps(context.Background(), LaunchOptions{URL: "http://localhost"}, newFakeDeps(nil), noop); !errors.Is(err, ErrBrowserNotFound) {
			t.Fatalf("missing browser error = %v, want ErrBrowserNotFound", err)
		}
		wantErr := errors.New("boom")
		failRun := func(context.Context, string, ...string) error { return wantErr }
		err := launchWithDeps(context.Background(), LaunchOptions{URL: "http://localhost", BrowserPath: "b.exe"}, newFakeDeps(nil), failRun)
		if !errors.Is(err, wantErr) {
			t.Fatalf("runner error = %v, want %v", err, wantErr)
		}
		// ProfileDir pointing to an existing regular file fails MkdirAll.
		badProfile := filepath.Join(t.TempDir(), "not-a-dir")
		if err := os.WriteFile(badProfile, []byte("x"), 0o644); err != nil {
			t.Fatalf("WriteFile: %v", err)
		}
		err = launchWithDeps(context.Background(), LaunchOptions{
			URL:         "http://localhost",
			BrowserPath: "b.exe",
			ProfileDir:  badProfile,
		}, newFakeDeps(nil), noop)
		if err == nil {
			t.Fatalf("expected error for invalid ProfileDir")
		}
	})
}

func TestDefaultCmdRunnerStartError(t *testing.T) {
	missing := filepath.Join(t.TempDir(), "does-not-exist.exe")
	if err := defaultCmdRunner(context.Background(), missing); err == nil {
		t.Fatalf("expected start error for missing executable")
	}
}

func TestQueryRegStringMissingAndBadKey(t *testing.T) {
	if got := queryRegString(syscall.HKEY_LOCAL_MACHINE, "bad\x00key", "val"); got != "" {
		t.Fatalf("expected empty string for invalid subkey, got %q", got)
	}
	if got := queryRegString(syscall.HKEY_LOCAL_MACHINE, `SOFTWARE\ChromiumApp_DoesNotExist_TestKey`, "val"); got != "" {
		t.Fatalf("expected empty string for missing key, got %q", got)
	}
	if got := queryRegString(syscall.HKEY_LOCAL_MACHINE, `SOFTWARE\Microsoft\Windows NT\CurrentVersion`, "bad\x00val"); got != "" {
		t.Fatalf("expected empty string for invalid value name, got %q", got)
	}
	if got := queryRegString(syscall.HKEY_LOCAL_MACHINE, `SOFTWARE\Microsoft\Windows NT\CurrentVersion`, "NoSuchValue_XYZ"); got != "" {
		t.Fatalf("expected empty string for missing value, got %q", got)
	}
}
