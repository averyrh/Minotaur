//go:build windows

package desktop

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

const (
	mbOK        = 0x00000000
	mbIconError = 0x00000010
)

var procMessageBoxW = user32.NewProc("MessageBoxW")

func findChromiumBrowser() (string, error) {
	localAppData := os.Getenv("LOCALAPPDATA")
	candidates := []string{
		`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`,
		`C:\Program Files\Microsoft\Edge\Application\msedge.exe`,
	}
	if localAppData != "" {
		candidates = append(candidates, filepath.Join(localAppData, `Microsoft\Edge\Application\msedge.exe`))
	}
	candidates = append(candidates,
		`C:\Program Files\Google\Chrome\Application\chrome.exe`,
		`C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`,
	)
	if localAppData != "" {
		candidates = append(candidates, filepath.Join(localAppData, `Google\Chrome\Application\chrome.exe`))
	}

	for _, p := range candidates {
		if info, err := os.Stat(p); err == nil && !info.IsDir() {
			return p, nil
		}
	}
	return "", errors.New("neither Microsoft Edge nor Google Chrome was found for app-mode fallback")
}

func runAppModeFallback(opts Options, targetURL string, logf func(string, ...any)) error {
	browser, err := findChromiumBrowser()
	if err != nil {
		return err
	}
	profileDir := filepath.Join(opts.DataDir, "BrowserProfile")
	if err := os.MkdirAll(profileDir, 0o755); err != nil {
		return fmt.Errorf("create browser profile dir: %w", err)
	}

	args := []string{
		"--app=" + targetURL,
		"--user-data-dir=" + profileDir,
		fmt.Sprintf("--window-size=%d,%d", opts.Width, opts.Height),
		"--no-first-run",
		"--no-default-browser-check",
		"--disable-background-mode",
		"--disable-extensions",
	}
	logf("launching app-mode fallback browser=%s url=%s", browser, targetURL)

	cmd := exec.Command(browser, args...)
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("launch browser app mode: %w", err)
	}
	return cmd.Wait()
}

func showErrorDialog(title, message string) {
	titlePtr, err := syscall.UTF16PtrFromString(title)
	if err != nil {
		return
	}
	msgPtr, err := syscall.UTF16PtrFromString(message)
	if err != nil {
		return
	}
	_, _, _ = procMessageBoxW.Call(0, uintptr(unsafe.Pointer(msgPtr)), uintptr(unsafe.Pointer(titlePtr)), mbOK|mbIconError)
}
