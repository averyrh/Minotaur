//go:build windows

package desktop

import (
	"syscall"
	"unsafe"
)

const (
	windowClassName = "MinotaurDesktopWindowClass"
	mutexName       = `Local\MinotaurDesktopApp_SingleInstance`

	swRestore = 9
)

var (
	kernel32Single    = syscall.NewLazyDLL("kernel32.dll")
	procCreateMutexW  = kernel32Single.NewProc("CreateMutexW")
	user32Single      = syscall.NewLazyDLL("user32.dll")
	procFindWindowW   = user32Single.NewProc("FindWindowW")
	procIsIconic      = user32Single.NewProc("IsIconic")
	procShowWindow    = user32Single.NewProc("ShowWindow")
	procSetForeground = user32Single.NewProc("SetForegroundWindow")
)

func acquireSingleInstance() (syscall.Handle, bool, error) {
	namePtr, err := syscall.UTF16PtrFromString(mutexName)
	if err != nil {
		return 0, false, err
	}
	h, _, callErr := procCreateMutexW.Call(0, 0, uintptr(unsafe.Pointer(namePtr)))
	if h == 0 {
		return 0, false, callErr
	}
	if errno, ok := callErr.(syscall.Errno); ok && errno == syscall.ERROR_ALREADY_EXISTS {
		_ = syscall.CloseHandle(syscall.Handle(h))
		return 0, true, nil
	}
	return syscall.Handle(h), false, nil
}

func focusExistingWindow() bool {
	classPtr, err := syscall.UTF16PtrFromString(windowClassName)
	if err != nil {
		return false
	}
	hwnd, _, _ := procFindWindowW.Call(uintptr(unsafe.Pointer(classPtr)), 0)
	if hwnd == 0 {
		return false
	}
	iconic, _, _ := procIsIconic.Call(hwnd)
	if iconic != 0 {
		_, _, _ = procShowWindow.Call(hwnd, swRestore)
	}
	_, _, _ = procSetForeground.Call(hwnd)
	return true
}
