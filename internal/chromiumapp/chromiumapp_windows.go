//go:build windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/chromiumapp@1.0.0 (36720e4f)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package chromiumapp

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"syscall"
	"unsafe"
)

const (
	webView2RuntimeGUID = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
	edgeStableGUID      = "{56EB18F8-B008-4CBD-B6D2-8C97FE7E9062}"
	webView2DLLName     = "EmbeddedBrowserWebView.dll"
)

type regTarget struct {
	root syscall.Handle
	base string
}

type discoverDeps struct {
	queryReg func(root syscall.Handle, subKey, valueName string) string
	readDir  func(name string) ([]os.DirEntry, error)
	stat     func(name string) (os.FileInfo, error)
	getenv   func(key string) string
	goarch   string
}

type cmdRunner func(ctx context.Context, name string, args ...string) error

func defaultDiscoverDeps() discoverDeps {
	return discoverDeps{
		queryReg: queryRegString,
		readDir:  os.ReadDir,
		stat:     os.Stat,
		getenv:   os.Getenv,
		goarch:   runtime.GOARCH,
	}
}

func defaultCmdRunner(ctx context.Context, name string, args ...string) error {
	cmd := exec.CommandContext(ctx, name, args...)
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("chromiumapp: launch browser app mode: %w", err)
	}
	return cmd.Wait()
}

// FindWebView2DLL searches the Windows Registry and standard Program Files
// Evergreen installation directories for EmbeddedBrowserWebView.dll.
func FindWebView2DLL() (string, error) {
	return findWebView2DLL(defaultDiscoverDeps())
}

// FindChromiumBrowser locates Microsoft Edge (msedge.exe) or Google Chrome
// (chrome.exe) across standard Program Files and LOCALAPPDATA locations.
func FindChromiumBrowser() (string, error) {
	return findChromiumBrowser(defaultDiscoverDeps())
}

// Launch creates opts.ProfileDir when specified, locates a Chromium-based
// browser unless opts.BrowserPath is set, starts it in --app= mode via
// exec.CommandContext, and waits until exit or ctx cancellation.
func Launch(ctx context.Context, opts LaunchOptions) error {
	return launchWithDeps(ctx, opts, defaultDiscoverDeps(), defaultCmdRunner)
}

func findWebView2DLL(deps discoverDeps) (string, error) {
	archSubdir := WebView2ArchSubdir(deps.goarch)
	candidates := collectWebView2RegCandidates(deps)
	candidates = append(candidates, collectWebView2DirCandidates(deps)...)
	return firstExistingWebView2DLL(deps, candidates, archSubdir)
}

func collectWebView2RegCandidates(deps discoverDeps) []string {
	guids := []string{webView2RuntimeGUID, edgeStableGUID}
	stateTargets := []regTarget{
		{syscall.HKEY_LOCAL_MACHINE, `SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\ClientState\`},
		{syscall.HKEY_CURRENT_USER, `Software\Microsoft\EdgeUpdate\ClientState\`},
		{syscall.HKEY_LOCAL_MACHINE, `SOFTWARE\Microsoft\EdgeUpdate\ClientState\`},
	}
	clientTargets := []regTarget{
		{syscall.HKEY_LOCAL_MACHINE, `SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\`},
		{syscall.HKEY_CURRENT_USER, `Software\Microsoft\EdgeUpdate\Clients\`},
		{syscall.HKEY_LOCAL_MACHINE, `SOFTWARE\Microsoft\EdgeUpdate\Clients\`},
	}

	var candidates []string
	for _, guid := range guids {
		candidates = append(candidates, queryClientState(deps, stateTargets, guid)...)
		candidates = append(candidates, queryClients(deps, clientTargets, guid)...)
	}
	return candidates
}

func queryClientState(deps discoverDeps, targets []regTarget, guid string) []string {
	var out []string
	for _, t := range targets {
		if dir := deps.queryReg(t.root, t.base+guid, "EBWebView"); dir != "" {
			out = append(out, dir)
		}
	}
	return out
}

func queryClients(deps discoverDeps, targets []regTarget, guid string) []string {
	var out []string
	for _, t := range targets {
		loc := deps.queryReg(t.root, t.base+guid, "location")
		pv := deps.queryReg(t.root, t.base+guid, "pv")
		if loc != "" && pv != "" && pv != "0.0.0.0" {
			out = append(out, filepath.Join(loc, pv))
		}
	}
	return out
}

func collectWebView2DirCandidates(deps discoverDeps) []string {
	pf86, pf := programFilesDirs(deps.getenv)
	roots := uniqueNonEmpty(
		filepath.Join(pf86, `Microsoft\EdgeWebView\Application`),
		filepath.Join(pf, `Microsoft\EdgeWebView\Application`),
	)

	var candidates []string
	for _, root := range roots {
		entries, err := deps.readDir(root)
		if err != nil {
			continue
		}
		var dirs []string
		for _, e := range entries {
			if e.IsDir() && e.Name() != "SetupMetrics" {
				dirs = append(dirs, filepath.Join(root, e.Name()))
			}
		}
		sort.Sort(sort.Reverse(sort.StringSlice(dirs)))
		candidates = append(candidates, dirs...)
	}
	return candidates
}

func firstExistingWebView2DLL(deps discoverDeps, candidates []string, archSubdir string) (string, error) {
	seen := make(map[string]struct{}, len(candidates))
	for _, versionDir := range candidates {
		if versionDir == "" {
			continue
		}
		if _, dup := seen[versionDir]; dup {
			continue
		}
		seen[versionDir] = struct{}{}

		paths := []string{
			filepath.Join(versionDir, "EBWebView", archSubdir, webView2DLLName),
			filepath.Join(versionDir, archSubdir, webView2DLLName),
		}
		if found := firstExistingFile(deps.stat, paths); found != "" {
			return found, nil
		}
	}
	return "", ErrWebView2NotFound
}

func findChromiumBrowser(deps discoverDeps) (string, error) {
	pf86, pf := programFilesDirs(deps.getenv)
	localAppData := deps.getenv("LOCALAPPDATA")

	candidates := []string{
		filepath.Join(pf86, `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(pf, `Microsoft\Edge\Application\msedge.exe`),
	}
	if localAppData != "" {
		candidates = append(candidates, filepath.Join(localAppData, `Microsoft\Edge\Application\msedge.exe`))
	}
	candidates = append(candidates,
		filepath.Join(pf, `Google\Chrome\Application\chrome.exe`),
		filepath.Join(pf86, `Google\Chrome\Application\chrome.exe`),
	)
	if localAppData != "" {
		candidates = append(candidates, filepath.Join(localAppData, `Google\Chrome\Application\chrome.exe`))
	}

	if found := firstExistingFile(deps.stat, candidates); found != "" {
		return found, nil
	}
	return "", ErrBrowserNotFound
}

func launchWithDeps(ctx context.Context, opts LaunchOptions, deps discoverDeps, run cmdRunner) error {
	args, err := BuildAppArgs(opts)
	if err != nil {
		return err
	}
	browser := opts.BrowserPath
	if browser == "" {
		browser, err = findChromiumBrowser(deps)
		if err != nil {
			return err
		}
	}
	if opts.ProfileDir != "" {
		if err := os.MkdirAll(opts.ProfileDir, 0o755); err != nil {
			return fmt.Errorf("chromiumapp: create browser profile dir: %w", err)
		}
	}
	if opts.Logf != nil {
		opts.Logf("launching chromium app mode browser=%s url=%s", browser, opts.URL)
	}
	return run(ctx, browser, args...)
}

func programFilesDirs(getenv func(string) string) (string, string) {
	pf86 := getenv("ProgramFiles(x86)")
	if pf86 == "" {
		pf86 = `C:\Program Files (x86)`
	}
	pf := getenv("ProgramFiles")
	if pf == "" {
		pf = `C:\Program Files`
	}
	return pf86, pf
}

func uniqueNonEmpty(values ...string) []string {
	seen := make(map[string]struct{}, len(values))
	out := make([]string, 0, len(values))
	for _, v := range values {
		key := strings.ToLower(v)
		if v == "" {
			continue
		}
		if _, dup := seen[key]; dup {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, v)
	}
	return out
}

func firstExistingFile(stat func(string) (os.FileInfo, error), paths []string) string {
	for _, p := range paths {
		if info, err := stat(p); err == nil && !info.IsDir() {
			return p
		}
	}
	return ""
}

func queryRegString(root syscall.Handle, subKey, valueName string) string {
	subPtr, err := syscall.UTF16PtrFromString(subKey)
	if err != nil {
		return ""
	}
	var hKey syscall.Handle
	if err := syscall.RegOpenKeyEx(root, subPtr, 0, syscall.KEY_READ, &hKey); err != nil {
		return ""
	}
	defer syscall.RegCloseKey(hKey)

	valPtr, err := syscall.UTF16PtrFromString(valueName)
	if err != nil {
		return ""
	}
	var typ uint32
	var size uint32
	if err := syscall.RegQueryValueEx(hKey, valPtr, nil, &typ, nil, &size); err != nil || size == 0 {
		return ""
	}
	if typ != syscall.REG_SZ && typ != syscall.REG_EXPAND_SZ {
		return ""
	}
	buf := make([]uint16, size/2+1)
	if err := syscall.RegQueryValueEx(hKey, valPtr, nil, &typ, (*byte)(unsafe.Pointer(&buf[0])), &size); err != nil {
		return ""
	}
	return syscall.UTF16ToString(buf)
}
