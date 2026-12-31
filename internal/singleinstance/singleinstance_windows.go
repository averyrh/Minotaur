//go:build windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/singleinstance@1.0.0 (ea358355)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package singleinstance

import (
	"errors"
	"sync"
	"syscall"
	"unsafe"
)

const swRestore = 9

// ErrEmptyName is returned by [Acquire] when mutexName is empty.
var ErrEmptyName = errors.New("singleinstance: mutex name must not be empty")

// ErrUnsupported is returned by [Acquire] on non-Windows platforms.
var ErrUnsupported = errors.New("singleinstance: supported only on Windows")

var (
	kernel32Single    = syscall.NewLazyDLL("kernel32.dll")
	procCreateMutexW  = kernel32Single.NewProc("CreateMutexW")
	user32Single      = syscall.NewLazyDLL("user32.dll")
	procFindWindowW   = user32Single.NewProc("FindWindowW")
	procIsIconic      = user32Single.NewProc("IsIconic")
	procShowWindow    = user32Single.NewProc("ShowWindow")
	procSetForeground = user32Single.NewProc("SetForegroundWindow")
)

type winOps struct {
	createMutex         func(name *uint16) (syscall.Handle, error)
	closeHandle         func(h syscall.Handle) error
	findWindow          func(className, windowTitle *uint16) uintptr
	isIconic            func(hwnd uintptr) bool
	showWindow          func(hwnd, cmdShow uintptr)
	setForegroundWindow func(hwnd uintptr)
}

var defaultOps = winOps{
	createMutex: func(name *uint16) (syscall.Handle, error) {
		h, _, callErr := procCreateMutexW.Call(0, 0, uintptr(unsafe.Pointer(name)))
		return syscall.Handle(h), callErr
	},
	closeHandle: syscall.CloseHandle,
	findWindow: func(className, windowTitle *uint16) uintptr {
		hwnd, _, _ := procFindWindowW.Call(
			uintptr(unsafe.Pointer(className)),
			uintptr(unsafe.Pointer(windowTitle)),
		)
		return hwnd
	},
	isIconic: func(hwnd uintptr) bool {
		iconic, _, _ := procIsIconic.Call(hwnd)
		return iconic != 0
	},
	showWindow: func(hwnd, cmdShow uintptr) {
		_, _, _ = procShowWindow.Call(hwnd, cmdShow)
	},
	setForegroundWindow: func(hwnd uintptr) {
		_, _, _ = procSetForeground.Call(hwnd)
	},
}

// Guard holds an acquired Win32 named mutex handle until [Guard.Close] is called.
type Guard struct {
	mu      sync.Mutex
	handle  syscall.Handle
	closeFn func(syscall.Handle) error
	closed  bool
}

// Close releases the underlying named mutex handle. It is safe to call on a nil
// Guard and idempotent across repeated calls.
func (g *Guard) Close() error {
	if g == nil {
		return nil
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.closed {
		return nil
	}
	g.closed = true
	h := g.handle
	g.handle = 0
	if g.closeFn == nil {
		return nil
	}
	return g.closeFn(h)
}

// Acquire creates or opens a Win32 named mutex with the given name.
//
// It returns (guard, false, nil) when the caller is the first instance,
// (nil, true, nil) when another instance already owns the mutex (closing the
// duplicate handle), or (nil, false, err) when mutexName is invalid or the
// underlying Win32 call fails.
func Acquire(mutexName string) (*Guard, bool, error) {
	return acquireWithOps(mutexName, defaultOps)
}

func acquireWithOps(mutexName string, ops winOps) (*Guard, bool, error) {
	if mutexName == "" {
		return nil, false, ErrEmptyName
	}
	namePtr, err := syscall.UTF16PtrFromString(mutexName)
	if err != nil {
		return nil, false, err
	}
	h, callErr := ops.createMutex(namePtr)
	if h == 0 {
		return nil, false, callErr
	}
	if errors.Is(callErr, syscall.ERROR_ALREADY_EXISTS) {
		_ = ops.closeHandle(h)
		return nil, true, nil
	}
	return &Guard{
		handle:  h,
		closeFn: ops.closeHandle,
	}, false, nil
}

// FocusWindow locates an existing top-level window matching className,
// windowTitle, or both. If found, it restores the window when minimized and
// brings it to the foreground. It returns false when both arguments are empty,
// either contains a NUL byte, or no matching window exists.
func FocusWindow(className, windowTitle string) bool {
	return focusWindowWithOps(className, windowTitle, defaultOps)
}

func focusWindowWithOps(className, windowTitle string, ops winOps) bool {
	if className == "" && windowTitle == "" {
		return false
	}
	classPtr, err := utf16PtrOptional(className)
	if err != nil {
		return false
	}
	titlePtr, err := utf16PtrOptional(windowTitle)
	if err != nil {
		return false
	}
	hwnd := ops.findWindow(classPtr, titlePtr)
	if hwnd == 0 {
		return false
	}
	if ops.isIconic(hwnd) {
		ops.showWindow(hwnd, swRestore)
	}
	ops.setForegroundWindow(hwnd)
	return true
}

func utf16PtrOptional(s string) (*uint16, error) {
	if s == "" {
		return nil, nil
	}
	return syscall.UTF16PtrFromString(s)
}
