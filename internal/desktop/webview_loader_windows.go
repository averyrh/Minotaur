//go:build windows

package desktop

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"syscall"
	"unsafe"
)

const (
	webView2RuntimeGUID = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
	edgeStableGUID      = "{56EB18F8-B008-4CBD-B6D2-8C97FE7E9062}"
)

func webView2ArchSubdir() string {
	switch runtime.GOARCH {
	case "arm64":
		return "arm64"
	case "386":
		return "x86"
	default:
		return "x64"
	}
}

func findWebView2DLL() (string, error) {
	archSubdir := webView2ArchSubdir()
	guids := []string{webView2RuntimeGUID, edgeStableGUID}

	type regTarget struct {
		root syscall.Handle
		base string
	}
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
		for _, t := range stateTargets {
			if dir := queryRegString(t.root, t.base+guid, "EBWebView"); dir != "" {
				candidates = append(candidates, dir)
			}
		}
		for _, t := range clientTargets {
			loc := queryRegString(t.root, t.base+guid, "location")
			pv := queryRegString(t.root, t.base+guid, "pv")
			if loc != "" && pv != "" && pv != "0.0.0.0" {
				candidates = append(candidates, filepath.Join(loc, pv))
			}
		}
	}

	// Fallback: scan standard Evergreen install directories if registry reads are unavailable.
	for _, root := range []string{
		`C:\Program Files (x86)\Microsoft\EdgeWebView\Application`,
		`C:\Program Files\Microsoft\EdgeWebView\Application`,
	} {
		entries, err := os.ReadDir(root)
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

	seen := make(map[string]struct{}, len(candidates))
	for _, versionDir := range candidates {
		if versionDir == "" {
			continue
		}
		if _, dup := seen[versionDir]; dup {
			continue
		}
		seen[versionDir] = struct{}{}

		for _, dllPath := range []string{
			filepath.Join(versionDir, "EBWebView", archSubdir, "EmbeddedBrowserWebView.dll"),
			filepath.Join(versionDir, archSubdir, "EmbeddedBrowserWebView.dll"),
		} {
			if info, err := os.Stat(dllPath); err == nil && !info.IsDir() {
				return dllPath, nil
			}
		}
	}

	return "", errors.New("Microsoft Edge WebView2 Runtime (EmbeddedBrowserWebView.dll) not found")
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

func createWebViewEnvironment(dllPath, userDataDir string, handler uintptr) error {
	if err := os.MkdirAll(userDataDir, 0o755); err != nil {
		return fmt.Errorf("create WebView2 user data dir: %w", err)
	}

	userDataUTF16, err := syscall.UTF16PtrFromString(userDataDir)
	if err != nil {
		return fmt.Errorf("encode WebView2 user data dir: %w", err)
	}

	dll := syscall.NewLazyDLL(dllPath)
	proc := dll.NewProc("CreateWebViewEnvironmentWithOptionsInternal")
	if err := proc.Find(); err != nil {
		return fmt.Errorf("locate CreateWebViewEnvironmentWithOptionsInternal: %w", err)
	}

	// HRESULT CreateWebViewEnvironmentWithOptionsInternal(
	//     bool checkRunningInstance,
	//     int runtimeType, // 0 = kInstalled
	//     PCWSTR userDataFolder,
	//     IUnknown* environmentOptions,
	//     IUnknown* environmentCreatedHandler)
	hr, _, _ := proc.Call(
		1,
		0,
		uintptr(unsafe.Pointer(userDataUTF16)),
		0,
		handler,
	)
	if int32(hr) < 0 {
		return fmt.Errorf("CreateWebViewEnvironmentWithOptionsInternal failed: hr=0x%08x", uint32(hr))
	}
	return nil
}
