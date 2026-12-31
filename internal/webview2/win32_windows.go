//go:build windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/webview2@1.0.0 (869db3f6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package webview2

import (
	"fmt"
	"os"
	"syscall"
	"unsafe"
)

const (
	mbOK        = 0x00000000
	mbIconError = 0x00000010
)

var (
	user32                  = syscall.NewLazyDLL("user32.dll")
	procRegisterClassExW    = user32.NewProc("RegisterClassExW")
	procUnregisterClassW    = user32.NewProc("UnregisterClassW")
	procCreateWindowExW     = user32.NewProc("CreateWindowExW")
	procDefWindowProcW      = user32.NewProc("DefWindowProcW")
	procDestroyWindow       = user32.NewProc("DestroyWindow")
	procShowWindow          = user32.NewProc("ShowWindow")
	procUpdateWindow        = user32.NewProc("UpdateWindow")
	procGetMessageW         = user32.NewProc("GetMessageW")
	procTranslateMessage    = user32.NewProc("TranslateMessage")
	procDispatchMessageW    = user32.NewProc("DispatchMessageW")
	procPostQuitMessage     = user32.NewProc("PostQuitMessage")
	procPostMessageW        = user32.NewProc("PostMessageW")
	procSendMessageW        = user32.NewProc("SendMessageW")
	procGetClientRect       = user32.NewProc("GetClientRect")
	procLoadCursorW         = user32.NewProc("LoadCursorW")
	procLoadIconW           = user32.NewProc("LoadIconW")
	procLoadImageW          = user32.NewProc("LoadImageW")
	procGetSystemMetrics    = user32.NewProc("GetSystemMetrics")
	procSystemParametersInf = user32.NewProc("SystemParametersInfoW")
	procSetDpiAwarenessCtx  = user32.NewProc("SetProcessDpiAwarenessContext")
	procGetDpiForWindow     = user32.NewProc("GetDpiForWindow")
	procSetTimer            = user32.NewProc("SetTimer")
	procKillTimer           = user32.NewProc("KillTimer")
	procIsZoomed            = user32.NewProc("IsZoomed")
	procIsIconic            = user32.NewProc("IsIconic")
	procReleaseCapture      = user32.NewProc("ReleaseCapture")
	procGetCursorPos        = user32.NewProc("GetCursorPos")
	procGetAsyncKeyState    = user32.NewProc("GetAsyncKeyState")
	procSetWindowPos        = user32.NewProc("SetWindowPos")
	procMonitorFromWindow   = user32.NewProc("MonitorFromWindow")
	procGetMonitorInfoW     = user32.NewProc("GetMonitorInfoW")
	procGetWindowLongPtrW   = user32.NewProc("GetWindowLongPtrW")
	procSetWindowLongPtrW   = user32.NewProc("SetWindowLongPtrW")
	procGetWindowLongW      = user32.NewProc("GetWindowLongW")
	procSetWindowLongW      = user32.NewProc("SetWindowLongW")
	procGetWindowPlacement  = user32.NewProc("GetWindowPlacement")
	procSetWindowPlacement  = user32.NewProc("SetWindowPlacement")
	procGetKeyState         = user32.NewProc("GetKeyState")
	procMessageBoxW         = user32.NewProc("MessageBoxW")

	kernel32            = syscall.NewLazyDLL("kernel32.dll")
	procGetModuleHandle = kernel32.NewProc("GetModuleHandleW")

	gdi32                = syscall.NewLazyDLL("gdi32.dll")
	procCreateSolidBrush = gdi32.NewProc("CreateSolidBrush")
	procDeleteObject     = gdi32.NewProc("DeleteObject")

	ole32                = syscall.NewLazyDLL("ole32.dll")
	procCoInitializeEx   = ole32.NewProc("CoInitializeEx")
	procCoUninitialize   = ole32.NewProc("CoUninitialize")
	procCoTaskMemFree    = ole32.NewProc("CoTaskMemFree")
	procCoCreateInstance = ole32.NewProc("CoCreateInstance")

	dwmapi                           = syscall.NewLazyDLL("dwmapi.dll")
	procDwmSetWindowAttribute        = dwmapi.NewProc("DwmSetWindowAttribute")
	procDwmExtendFrameIntoClientArea = dwmapi.NewProc("DwmExtendFrameIntoClientArea")
)

// ShowErrorDialog displays a native Windows modal error message box.
func ShowErrorDialog(title, message string) {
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

func createWebViewEnvironment(dllPath, userDataDir string, handler uintptr) error {
	if err := os.MkdirAll(userDataDir, 0o755); err != nil {
		return fmt.Errorf("create WebView2 user data dir: %w", err)
	}
	userDataUTF16, err := syscall.UTF16PtrFromString(userDataDir)
	if err != nil {
		return fmt.Errorf("encode WebView2 user data dir: %w", err)
	}
	proc := syscall.NewLazyDLL(dllPath).NewProc("CreateWebViewEnvironmentWithOptionsInternal")
	if err := proc.Find(); err != nil {
		return fmt.Errorf("locate CreateWebViewEnvironmentWithOptionsInternal: %w", err)
	}
	hr, _, _ := proc.Call(1, 0, uintptr(unsafe.Pointer(userDataUTF16)), 0, handler)
	if int32(hr) < 0 {
		return fmt.Errorf("CreateWebViewEnvironmentWithOptionsInternal failed: hr=0x%08x", uint32(hr))
	}
	return nil
}

func defaultWin32Ops() win32Ops {
	return win32Ops{
		coInit:           win32CoInit,
		coUninit:         func() { _, _, _ = procCoUninitialize.Call() },
		setDPIAware:      win32SetDPIAware,
		getModuleHandle:  func() uintptr { h, _, _ := procGetModuleHandle.Call(0); return h },
		loadIcon:         win32LoadIcon,
		loadCursor:       func(id uintptr) uintptr { h, _, _ := procLoadCursorW.Call(0, id); return h },
		createSolidBrush: func(c uint32) uintptr { h, _, _ := procCreateSolidBrush.Call(uintptr(c)); return h },
		deleteObject:     func(o uintptr) { _, _, _ = procDeleteObject.Call(o) },
		registerClass:    win32RegisterClass,
		unregisterClass:  func(c *uint16, h uintptr) { _, _, _ = procUnregisterClassW.Call(uintptr(unsafe.Pointer(c)), h) },
		createWindow:     win32CreateWindow,
		destroyWindow:    func(h uintptr) { _, _, _ = procDestroyWindow.Call(h) },
		defWindowProc:    func(h, m, w, l uintptr) uintptr { r, _, _ := procDefWindowProcW.Call(h, m, w, l); return r },
		showWindow:       func(h, c uintptr) { _, _, _ = procShowWindow.Call(h, c) },
		updateWindow:     func(h uintptr) { _, _, _ = procUpdateWindow.Call(h) },
		getMessage: func(m *winMsg) int32 {
			r, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(m)), 0, 0, 0)
			return int32(r)
		},
		translateMessage:   func(m *winMsg) { _, _, _ = procTranslateMessage.Call(uintptr(unsafe.Pointer(m))) },
		dispatchMessage:    func(m *winMsg) { _, _, _ = procDispatchMessageW.Call(uintptr(unsafe.Pointer(m))) },
		postQuitMessage:    func(c int32) { _, _, _ = procPostQuitMessage.Call(uintptr(c)) },
		postMessage:        func(h, m, w, l uintptr) { _, _, _ = procPostMessageW.Call(h, m, w, l) },
		sendMessage:        func(h, m, w, l uintptr) uintptr { r, _, _ := procSendMessageW.Call(h, m, w, l); return r },
		getClientRect:      win32GetClientRect,
		getWorkArea:        win32GetWorkArea,
		getMonitorInfo:     win32GetMonitorInfo,
		setWindowPos:       win32SetWindowPos,
		getWindowLongPtr:   win32GetWindowLongPtr,
		setWindowLongPtr:   win32SetWindowLongPtr,
		getWindowPlacement: win32GetWindowPlacement,
		setWindowPlacement: func(h uintptr, wp *winWindowPlacement) {
			_, _, _ = procSetWindowPlacement.Call(h, uintptr(unsafe.Pointer(wp)))
		},
		isZoomed:              func(h uintptr) bool { r, _, _ := procIsZoomed.Call(h); return r != 0 },
		isIconic:              func(h uintptr) bool { r, _, _ := procIsIconic.Call(h); return r != 0 },
		getDPIScale:           win32DPIScale,
		setTimer:              func(h, id, ms uintptr) { _, _, _ = procSetTimer.Call(h, id, ms, 0) },
		killTimer:             func(h, id uintptr) { _, _, _ = procKillTimer.Call(h, id) },
		getKeyState:           func(vk uintptr) bool { s, _, _ := procGetKeyState.Call(vk); return (uint16(s) & 0x8000) != 0 },
		getAsyncKeyState:      func(vk uintptr) bool { s, _, _ := procGetAsyncKeyState.Call(vk); return (uint16(s) & 0x8000) != 0 },
		getCursorPos:          win32GetCursorPos,
		releaseCapture:        func() { _, _, _ = procReleaseCapture.Call() },
		dwmSetAttr:            win32DwmSetAttr,
		dwmExtendFrame:        win32DwmExtendFrame,
		markTaskbarFullscreen: markTaskbarFullscreen,
		createEnv:             createWebViewEnvironment,
	}
}

func win32CoInit() error {
	hr, _, _ := procCoInitializeEx.Call(0, coinitApartmentThreaded)
	if int32(hr) < 0 {
		return fmt.Errorf("CoInitializeEx failed: hr=0x%08x", uint32(hr))
	}
	return nil
}

func win32SetDPIAware() {
	if procSetDpiAwarenessCtx.Find() == nil {
		_, _, _ = procSetDpiAwarenessCtx.Call(^uintptr(3))
	}
}

func win32LoadIcon(hInst uintptr, resID, cxMetric, cyMetric int) uintptr {
	cx, _, _ := procGetSystemMetrics.Call(uintptr(cxMetric))
	cy, _, _ := procGetSystemMetrics.Call(uintptr(cyMetric))
	if h, _, _ := procLoadImageW.Call(hInst, uintptr(resID), imageIcon, cx, cy, lrDefaultColor); h != 0 {
		return h
	}
	h, _, _ := procLoadIconW.Call(0, idiApplication)
	return h
}

func win32GetCursorPos() winPoint {
	var pt winPoint
	_, _, _ = procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	return pt
}

func win32RegisterClass(wc *winWndClassEx) error {
	atom, _, err := procRegisterClassExW.Call(uintptr(unsafe.Pointer(wc)))
	if atom == 0 {
		return fmt.Errorf("RegisterClassExW failed: %w", err)
	}
	return nil
}

func win32CreateWindow(className, title *uint16, r [4]int, hInst uintptr) (uintptr, error) {
	hwnd, _, err := procCreateWindowExW.Call(0, uintptr(unsafe.Pointer(className)), uintptr(unsafe.Pointer(title)), wsOverlappedWindow, uintptr(r[0]), uintptr(r[1]), uintptr(r[2]), uintptr(r[3]), 0, 0, hInst, 0)
	if hwnd == 0 {
		return 0, fmt.Errorf("CreateWindowExW failed: %w", err)
	}
	return hwnd, nil
}

func win32GetClientRect(hwnd uintptr) (Rect, bool) {
	var rc Rect
	ok, _, _ := procGetClientRect.Call(hwnd, uintptr(unsafe.Pointer(&rc)))
	return rc, ok != 0
}

func win32GetWorkArea() (Rect, bool) {
	var wa Rect
	ok, _, _ := procSystemParametersInf.Call(spiGetWorkArea, 0, uintptr(unsafe.Pointer(&wa)), 0)
	return wa, ok != 0
}

func win32GetMonitorInfo(hwnd uintptr) (winMonitorInfo, bool) {
	mon, _, _ := procMonitorFromWindow.Call(hwnd, monitorDefaultToNearest)
	if mon == 0 {
		return winMonitorInfo{}, false
	}
	mi := winMonitorInfo{CbSize: uint32(unsafe.Sizeof(winMonitorInfo{}))}
	ok, _, _ := procGetMonitorInfoW.Call(mon, uintptr(unsafe.Pointer(&mi)))
	return mi, ok != 0
}

func win32SetWindowPos(hwnd, insertAfter uintptr, r [4]int, flags uintptr) {
	_, _, _ = procSetWindowPos.Call(hwnd, insertAfter, uintptr(r[0]), uintptr(r[1]), uintptr(r[2]), uintptr(r[3]), flags)
}

func win32GetWindowLongPtr(hwnd, idx uintptr) uintptr {
	if procGetWindowLongPtrW.Find() == nil {
		v, _, _ := procGetWindowLongPtrW.Call(hwnd, idx)
		return v
	}
	v, _, _ := procGetWindowLongW.Call(hwnd, idx)
	return v
}

func win32SetWindowLongPtr(hwnd, idx, val uintptr) uintptr {
	if procSetWindowLongPtrW.Find() == nil {
		v, _, _ := procSetWindowLongPtrW.Call(hwnd, idx, val)
		return v
	}
	v, _, _ := procSetWindowLongW.Call(hwnd, idx, val)
	return v
}

func win32GetWindowPlacement(hwnd uintptr) (winWindowPlacement, bool) {
	wp := winWindowPlacement{Length: uint32(unsafe.Sizeof(winWindowPlacement{}))}
	ok, _, _ := procGetWindowPlacement.Call(hwnd, uintptr(unsafe.Pointer(&wp)))
	return wp, ok != 0
}

func win32DPIScale(hwnd uintptr) float64 {
	if procGetDpiForWindow.Find() != nil {
		return 1.0
	}
	dpi, _, _ := procGetDpiForWindow.Call(hwnd)
	if dpi == 0 {
		return 1.0
	}
	return float64(dpi) / 96.0
}

func win32DwmSetAttr(hwnd, attr uintptr, data unsafe.Pointer, size uintptr) int32 {
	if procDwmSetWindowAttribute.Find() != nil {
		return -1
	}
	hr, _, _ := procDwmSetWindowAttribute.Call(hwnd, attr, uintptr(data), size)
	return int32(hr)
}

func win32DwmExtendFrame(hwnd uintptr, margins *dwmMargins) {
	if procDwmExtendFrameIntoClientArea.Find() == nil {
		_, _, _ = procDwmExtendFrameIntoClientArea.Call(hwnd, uintptr(unsafe.Pointer(margins)))
	}
}
