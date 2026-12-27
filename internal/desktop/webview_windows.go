//go:build windows

package desktop

import (
	"errors"
	"fmt"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"unsafe"
)

const (
	wsOverlappedWindow = 0x00CF0000
	wsVisible          = 0x10000000
	csHRedraw          = 0x0002
	csVRedraw          = 0x0001

	wmDestroy       = 0x0002
	wmMove          = 0x0003
	wmSize          = 0x0005
	wmActivate      = 0x0006
	wmSetFocus      = 0x0007
	wmClose         = 0x0010
	wmGetMinMaxInfo = 0x0024
	wmSetIcon       = 0x0080
	wmNCCalcSize    = 0x0083
	wmNCActivate    = 0x0086
	wmNCLButtonDown = 0x00A1
	wmMoving        = 0x0216
	wmTimer         = 0x0113
	wmApp           = 0x8000
	wmInitFailed    = wmApp + 1
	wmStartNCHit    = wmApp + 2

	sizeMinimized = 1

	iconSmall = 0
	iconBig   = 1

	imageIcon      = 1
	lrDefaultColor = 0
	idiApplication = 32512
	idcArrow       = 32512

	swShowNormal     = 1
	swMaximize       = 3
	swShowNoActivate = 4
	swMinimize       = 6
	swRestoreWV      = 9

	swpNoSize       = 0x0001
	swpNoMove       = 0x0002
	swpNoZOrder     = 0x0004
	swpNoActivate   = 0x0010
	swpFrameChanged = 0x0020

	monitorDefaultToNearest = 2
	vkLButton               = 0x01

	htCaption     = 2
	htLeft        = 10
	htRight       = 11
	htTop         = 12
	htTopLeft     = 13
	htTopRight    = 14
	htBottom      = 15
	htBottomLeft  = 16
	htBottomRight = 17

	smCxIcon   = 11
	smCyIcon   = 12
	smCxSmIcon = 49
	smCySmIcon = 50

	spiGetWorkArea = 0x0030

	dwmUseImmersiveDarkMode     = 20
	dwmUseImmersiveDarkModePrev = 19
	dwmWindowCornerPreference   = 33
	dwmCornerRound              = 2
	dwmCaptionColor             = 35

	coinitApartmentThreaded = 0x2
	initTimerID             = 1
	initTimeoutMs           = 15000
)

const desktopBootScript = `window.__MINOTAUR_DESKTOP__ = { frameless: true };
if (document.documentElement) { document.documentElement.classList.add('is-desktop'); }
else { document.addEventListener('DOMContentLoaded', function(){ document.documentElement.classList.add('is-desktop'); }, { once: true }); }`

type dwmMargins struct {
	Left   int32
	Right  int32
	Top    int32
	Bottom int32
}

type winMonitorInfo struct {
	CbSize    uint32
	RcMonitor winRect
	RcWork    winRect
	Flags     uint32
}

type winPoint struct {
	X int32
	Y int32
}

type winMinMaxInfo struct {
	Reserved     winPoint
	MaxSize      winPoint
	MaxPosition  winPoint
	MinTrackSize winPoint
	MaxTrackSize winPoint
}

type winMsg struct {
	Hwnd    uintptr
	Message uint32
	WParam  uintptr
	LParam  uintptr
	Time    uint32
	Pt      winPoint
}

type winWndClassEx struct {
	CbSize        uint32
	Style         uint32
	LpfnWndProc   uintptr
	CbClsExtra    int32
	CbWndExtra    int32
	HInstance     uintptr
	HIcon         uintptr
	HCursor       uintptr
	HbrBackground uintptr
	LpszMenuName  *uint16
	LpszClassName *uint16
	HIconSm       uintptr
}

var (
	user32                  = syscall.NewLazyDLL("user32.dll")
	procRegisterClassExW    = user32.NewProc("RegisterClassExW")
	procUnregisterClassW    = user32.NewProc("UnregisterClassW")
	procCreateWindowExW     = user32.NewProc("CreateWindowExW")
	procDefWindowProcW      = user32.NewProc("DefWindowProcW")
	procDestroyWindow       = user32.NewProc("DestroyWindow")
	procShowWindowWV        = user32.NewProc("ShowWindow")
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
	procReleaseCapture      = user32.NewProc("ReleaseCapture")
	procGetCursorPos        = user32.NewProc("GetCursorPos")
	procGetAsyncKeyState    = user32.NewProc("GetAsyncKeyState")
	procSetWindowPos        = user32.NewProc("SetWindowPos")
	procMonitorFromWindow   = user32.NewProc("MonitorFromWindow")
	procGetMonitorInfoW     = user32.NewProc("GetMonitorInfoW")

	kernel32WV          = syscall.NewLazyDLL("kernel32.dll")
	procGetModuleHandle = kernel32WV.NewProc("GetModuleHandleW")

	gdi32                = syscall.NewLazyDLL("gdi32.dll")
	procCreateSolidBrush = gdi32.NewProc("CreateSolidBrush")
	procDeleteObject     = gdi32.NewProc("DeleteObject")

	ole32              = syscall.NewLazyDLL("ole32.dll")
	procCoInitializeEx = ole32.NewProc("CoInitializeEx")
	procCoUninitialize = ole32.NewProc("CoUninitialize")
	procCoTaskMemFree  = ole32.NewProc("CoTaskMemFree")

	dwmapi                           = syscall.NewLazyDLL("dwmapi.dll")
	procDwmSetWindowAttribute        = dwmapi.NewProc("DwmSetWindowAttribute")
	procDwmExtendFrameIntoClientArea = dwmapi.NewProc("DwmExtendFrameIntoClientArea")
)

type webViewHost struct {
	opts      Options
	targetURL string
	logf      func(string, ...any)

	hwnd       uintptr
	env        uintptr
	controller uintptr
	webview    uintptr

	initErr       error
	navCompleted  bool
	navSuccess    bool
	navErrStatus  int32
	bridgeReady   bool
	lastMaximized bool
	closed        bool
}

var activeHost *webViewHost

func runWebView2(opts Options, targetURL string, logf func(string, ...any)) error {
	dllPath, err := findWebView2DLL()
	if err != nil {
		return err
	}
	logf("webview2 runtime found dll=%s", dllPath)

	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	// Initialize Single-Threaded Apartment for COM/WebView2.
	hrCo, _, _ := procCoInitializeEx.Call(0, coinitApartmentThreaded)
	if int32(hrCo) < 0 {
		return fmt.Errorf("CoInitializeEx failed: hr=0x%08x", uint32(hrCo))
	}
	defer procCoUninitialize.Call()

	// Best-effort Per-Monitor V2 DPI awareness (also declared in embedded manifest).
	if procSetDpiAwarenessCtx.Find() == nil {
		_, _, _ = procSetDpiAwarenessCtx.Call(^uintptr(3)) // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 (-4)
	}

	hInstance, _, _ := procGetModuleHandle.Call(0)
	classNamePtr, err := syscall.UTF16PtrFromString(windowClassName)
	if err != nil {
		return err
	}
	titlePtr, err := syscall.UTF16PtrFromString(opts.Title)
	if err != nil {
		return err
	}

	hIconBig := loadAppIcon(hInstance, smCxIcon, smCyIcon)
	hIconSmall := loadAppIcon(hInstance, smCxSmIcon, smCySmIcon)
	hCursor, _, _ := procLoadCursorW.Call(0, idcArrow)
	// COLORREF is 0x00BBGGRR: #111113 => 0x00131111.
	hBrush, _, _ := procCreateSolidBrush.Call(0x00131111)
	if hBrush != 0 {
		defer procDeleteObject.Call(hBrush)
	}

	host := &webViewHost{
		opts:      opts,
		targetURL: targetURL,
		logf:      logf,
	}
	activeHost = host
	defer func() {
		activeHost = nil
	}()

	wndProc := syscall.NewCallback(host.wndProc)
	wc := winWndClassEx{
		CbSize:        uint32(unsafe.Sizeof(winWndClassEx{})),
		Style:         csHRedraw | csVRedraw,
		LpfnWndProc:   wndProc,
		HInstance:     hInstance,
		HIcon:         hIconBig,
		HCursor:       hCursor,
		HbrBackground: hBrush,
		LpszClassName: classNamePtr,
		HIconSm:       hIconSmall,
	}
	atom, _, regErr := procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))
	if atom == 0 {
		return fmt.Errorf("RegisterClassExW failed: %w", regErr)
	}
	defer procUnregisterClassW.Call(uintptr(unsafe.Pointer(classNamePtr)), hInstance)

	x, y, w, h := centeredWindowRect(opts.Width, opts.Height)
	hwnd, _, createErr := procCreateWindowExW.Call(
		0,
		uintptr(unsafe.Pointer(classNamePtr)),
		uintptr(unsafe.Pointer(titlePtr)),
		wsOverlappedWindow,
		uintptr(x),
		uintptr(y),
		uintptr(w),
		uintptr(h),
		0,
		0,
		hInstance,
		0,
	)
	if hwnd == 0 {
		return fmt.Errorf("CreateWindowExW failed: %w", createErr)
	}
	host.hwnd = hwnd

	applyFramelessChrome(hwnd)
	if hIconBig != 0 {
		_, _, _ = procSendMessageW.Call(hwnd, wmSetIcon, iconBig, hIconBig)
	}
	if hIconSmall != 0 {
		_, _, _ = procSendMessageW.Call(hwnd, wmSetIcon, iconSmall, hIconSmall)
	}

	showCmd := uintptr(swShowNormal)
	if opts.SmokeTest {
		showCmd = swShowNoActivate
	}
	_, _, _ = procShowWindowWV.Call(hwnd, showCmd)
	_, _, _ = procUpdateWindow.Call(hwnd)

	var pinner runtime.Pinner
	defer pinner.Unpin()

	navHandler := newCOMHandler(&pinner, iidNavigationCompleted, syscall.NewCallback(func(_, sender, args uintptr) uintptr {
		ok, hr := navArgsGetIsSuccess(args)
		status, _ := navArgsGetWebErrorStatus(args)
		host.navCompleted = true
		host.navSuccess = ok && int32(hr) >= 0
		host.navErrStatus = status
		host.logf("NavigationCompleted isSuccess=%v webErrorStatus=%d hr=0x%08x", host.navSuccess, status, uint32(hr))
		if host.opts.SmokeTest && (!host.navSuccess || host.bridgeReady) {
			_, _, _ = procPostMessageW.Call(host.hwnd, wmClose, 0, 0)
		}
		return hresultOK
	}))

	webMsgHandler := newCOMHandler(&pinner, iidWebMessageReceived, syscall.NewCallback(func(_, sender, args uintptr) uintptr {
		msg, hr := webMsgArgsTryGetString(args)
		if int32(hr) < 0 {
			host.logf("warning: TryGetWebMessageAsString hr=0x%08x", uint32(hr))
			return hresultOK
		}
		host.handleWebMessage(msg)
		return hresultOK
	}))

	ctrlHandler := newCOMHandler(&pinner, iidControllerCompleted, syscall.NewCallback(func(_, result, createdCtrl uintptr) uintptr {
		if int32(result) < 0 || createdCtrl == 0 {
			host.initErr = fmt.Errorf("CreateCoreWebView2Controller failed: hr=0x%08x", uint32(result))
			host.logf("error: %v", host.initErr)
			_, _, _ = procPostMessageW.Call(host.hwnd, wmInitFailed, 0, 0)
			return hresultOK
		}
		host.logf("ICoreWebView2Controller created hr=0x%08x", uint32(result))
		if !host.opts.SmokeTest {
			_, _, _ = procKillTimer.Call(host.hwnd, initTimerID)
		}

		// Borrowed COM argument: AddRef before storing.
		comAddRef(createdCtrl)
		host.controller = createdCtrl

		// Match default background to #111113 so startup never flashes white.
		if ctrl2, hrQ := comQueryInterface(createdCtrl, &iidController2); int32(hrQ) >= 0 && ctrl2 != 0 {
			hrBg := ctrl2PutDefaultBackgroundColor(ctrl2, 0xFF, 0x11, 0x11, 0x13)
			host.logf("ICoreWebView2Controller2 put_DefaultBackgroundColor hr=0x%08x", uint32(hrBg))
			comRelease(ctrl2)
		}

		wv, hrWV := ctrlGetCoreWebView2(createdCtrl)
		if int32(hrWV) < 0 || wv == 0 {
			host.initErr = fmt.Errorf("get_CoreWebView2 failed: hr=0x%08x", uint32(hrWV))
			host.logf("error: %v", host.initErr)
			_, _, _ = procPostMessageW.Call(host.hwnd, wmInitFailed, 0, 0)
			return hresultOK
		}
		host.webview = wv

		if settings, hrS := wvGetSettings(wv); int32(hrS) >= 0 && settings != 0 {
			settingsPutBool(settings, settingsSlotPutIsWebMessageEnabled, true)
			settingsPutBool(settings, settingsSlotPutIsStatusBarEnabled, false)
			settingsPutBool(settings, settingsSlotPutAreDevToolsEnabled, host.opts.Debug)
			settingsPutBool(settings, settingsSlotPutAreDefaultContextMenusEnable, host.opts.Debug)
			settingsPutBool(settings, settingsSlotPutIsZoomControlEnabled, false)
			comRelease(settings)
		}

		hrScript := wvAddScriptToExecuteOnDocumentCreated(wv, desktopBootScript)
		host.logf("AddScriptToExecuteOnDocumentCreated hr=0x%08x", uint32(hrScript))
		if int32(hrScript) < 0 {
			host.logf("warning: AddScriptToExecuteOnDocumentCreated failed hr=0x%08x", uint32(hrScript))
		}

		_, hrMsgEvt := wvAddWebMessageReceived(wv, uintptr(unsafe.Pointer(webMsgHandler)))
		host.logf("add_WebMessageReceived hr=0x%08x", uint32(hrMsgEvt))
		if int32(hrMsgEvt) < 0 {
			host.logf("warning: add_WebMessageReceived failed hr=0x%08x", uint32(hrMsgEvt))
		}

		if _, hrNavEvt := wvAddNavigationCompleted(wv, uintptr(unsafe.Pointer(navHandler))); int32(hrNavEvt) < 0 {
			host.logf("warning: add_NavigationCompleted hr=0x%08x", uint32(hrNavEvt))
		}

		host.resizeWebView()
		_ = ctrlPutIsVisible(createdCtrl, true)
		_ = ctrlMoveFocus(createdCtrl, 0)

		hrNav := wvNavigate(wv, host.targetURL)
		host.logf("Navigate url=%s hr=0x%08x", host.targetURL, uint32(hrNav))
		if int32(hrNav) < 0 {
			host.initErr = fmt.Errorf("Navigate failed: hr=0x%08x", uint32(hrNav))
			_, _, _ = procPostMessageW.Call(host.hwnd, wmInitFailed, 0, 0)
		}
		return hresultOK
	}))

	envHandler := newCOMHandler(&pinner, iidEnvCompleted, syscall.NewCallback(func(_, result, createdEnv uintptr) uintptr {
		if int32(result) < 0 || createdEnv == 0 {
			host.initErr = fmt.Errorf("CreateCoreWebView2Environment failed: hr=0x%08x", uint32(result))
			host.logf("error: %v", host.initErr)
			_, _, _ = procPostMessageW.Call(host.hwnd, wmInitFailed, 0, 0)
			return hresultOK
		}
		host.logf("ICoreWebView2Environment created hr=0x%08x", uint32(result))

		// Borrowed COM argument: AddRef before storing.
		comAddRef(createdEnv)
		host.env = createdEnv

		hrCtrl := envCreateController(createdEnv, host.hwnd, uintptr(unsafe.Pointer(ctrlHandler)))
		if int32(hrCtrl) < 0 {
			host.initErr = fmt.Errorf("CreateCoreWebView2Controller call failed: hr=0x%08x", uint32(hrCtrl))
			host.logf("error: %v", host.initErr)
			_, _, _ = procPostMessageW.Call(host.hwnd, wmInitFailed, 0, 0)
		}
		return hresultOK
	}))

	_, _, _ = procSetTimer.Call(hwnd, initTimerID, initTimeoutMs, 0)

	userDataDir := filepath.Join(opts.DataDir, "WebView2")
	if err := createWebViewEnvironment(dllPath, userDataDir, uintptr(unsafe.Pointer(envHandler))); err != nil {
		_, _, _ = procKillTimer.Call(hwnd, initTimerID)
		_, _, _ = procDestroyWindow.Call(hwnd)
		return err
	}

	var msg winMsg
	for {
		ret, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
		if int32(ret) <= 0 {
			break
		}
		_, _, _ = procTranslateMessage.Call(uintptr(unsafe.Pointer(&msg)))
		_, _, _ = procDispatchMessageW.Call(uintptr(unsafe.Pointer(&msg)))
	}

	// Safety release if WM_DESTROY did not run.
	host.releaseCOM()

	if host.initErr != nil {
		return host.initErr
	}
	if opts.SmokeTest && (!host.navCompleted || !host.navSuccess || !host.bridgeReady) {
		return fmt.Errorf("smoke test failed: navCompleted=%v navSuccess=%v bridgeReady=%v webErrorStatus=%d", host.navCompleted, host.navSuccess, host.bridgeReady, host.navErrStatus)
	}
	return nil
}

func (h *webViewHost) handleWebMessage(msg string) {
	switch msg {
	case "window:ready":
		h.bridgeReady = true
		h.logf("WebMessageReceived msg=window:ready")
		h.syncMaximizedState(true)
		if h.opts.SmokeTest && h.navCompleted {
			_, _, _ = procPostMessageW.Call(h.hwnd, wmClose, 0, 0)
		}
	case "window:minimize":
		_, _, _ = procShowWindowWV.Call(h.hwnd, swMinimize)
	case "window:toggle-maximize":
		zoomed, _, _ := procIsZoomed.Call(h.hwnd)
		if zoomed != 0 {
			_, _, _ = procShowWindowWV.Call(h.hwnd, swRestoreWV)
		} else {
			_, _, _ = procShowWindowWV.Call(h.hwnd, swMaximize)
		}
	case "window:close":
		_, _, _ = procPostMessageW.Call(h.hwnd, wmClose, 0, 0)
	case "window:drag":
		_, _, _ = procPostMessageW.Call(h.hwnd, wmStartNCHit, htCaption, 0)
	default:
		if edge, ok := strings.CutPrefix(msg, "window:resize:"); ok {
			if ht, valid := parseResizeHitTest(edge); valid {
				_, _, _ = procPostMessageW.Call(h.hwnd, wmStartNCHit, ht, 0)
			}
		}
	}
}

func (h *webViewHost) syncMaximizedState(force bool) {
	if h.webview == 0 || h.hwnd == 0 {
		return
	}
	zoomed, _, _ := procIsZoomed.Call(h.hwnd)
	isMax := zoomed != 0
	if !force && isMax == h.lastMaximized {
		return
	}
	h.lastMaximized = isMax
	if isMax {
		_ = wvPostWebMessageAsString(h.webview, "maximized:true")
	} else {
		_ = wvPostWebMessageAsString(h.webview, "maximized:false")
	}
}

func parseResizeHitTest(edge string) (uintptr, bool) {
	switch edge {
	case "w":
		return htLeft, true
	case "e":
		return htRight, true
	case "n":
		return htTop, true
	case "nw":
		return htTopLeft, true
	case "ne":
		return htTopRight, true
	case "s":
		return htBottom, true
	case "sw":
		return htBottomLeft, true
	case "se":
		return htBottomRight, true
	default:
		return 0, false
	}
}

func (h *webViewHost) wndProc(hwnd, msg, wParam, lParam uintptr) uintptr {
	switch msg {
	case wmNCCalcSize:
		if wParam != 0 && lParam != 0 {
			zoomed, _, _ := procIsZoomed.Call(hwnd)
			if zoomed != 0 {
				mon, _, _ := procMonitorFromWindow.Call(hwnd, monitorDefaultToNearest)
				if mon != 0 {
					mi := winMonitorInfo{CbSize: uint32(unsafe.Sizeof(winMonitorInfo{}))}
					ok, _, _ := procGetMonitorInfoW.Call(mon, uintptr(unsafe.Pointer(&mi)))
					if ok != 0 {
						work := mi.RcWork
						// Leave a 1px strip when auto-hide taskbar matches full monitor rect.
						if work == mi.RcMonitor {
							work.Bottom--
						}
						*(*winRect)(nativePtr(lParam)) = work
					}
				}
			}
			return 0
		}

	case wmNCActivate:
		iconic, _, _ := procIsIconic.Call(hwnd)
		if iconic == 0 {
			ret, _, _ := procDefWindowProcW.Call(hwnd, wmNCActivate, wParam, ^uintptr(0))
			return ret
		}

	case wmSize:
		if h.controller != 0 {
			if wParam == sizeMinimized {
				_ = ctrlPutIsVisible(h.controller, false)
			} else {
				_ = ctrlPutIsVisible(h.controller, true)
				h.resizeWebView()
			}
		}
		h.syncMaximizedState(false)
		return 0

	case wmStartNCHit:
		keyState, _, _ := procGetAsyncKeyState.Call(vkLButton)
		if (keyState & 0x8000) != 0 {
			var pt winPoint
			_, _, _ = procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
			_, _, _ = procReleaseCapture.Call()
			lParamPt := uintptr(uint16(pt.X)) | (uintptr(uint16(pt.Y)) << 16)
			_, _, _ = procSendMessageW.Call(hwnd, wmNCLButtonDown, wParam, lParamPt)
		}
		return 0

	case wmMove, wmMoving:
		if h.controller != 0 {
			_ = ctrlNotifyParentPositionChanged(h.controller)
		}
		return 0

	case wmSetFocus:
		if h.controller != 0 {
			_ = ctrlMoveFocus(h.controller, 0)
		}
		return 0

	case wmActivate:
		if h.controller != 0 && (wParam&0xFFFF) != 0 {
			_ = ctrlMoveFocus(h.controller, 0)
		}
		return 0

	case wmGetMinMaxInfo:
		if lParam != 0 {
			mmi := (*winMinMaxInfo)(nativePtr(lParam))
			scale := windowDPIScale(hwnd)
			mmi.MinTrackSize.X = int32(float64(h.opts.MinWidth) * scale)
			mmi.MinTrackSize.Y = int32(float64(h.opts.MinHeight) * scale)
		}
		return 0

	case wmTimer:
		if wParam == initTimerID && (h.controller == 0 || (h.opts.SmokeTest && (!h.navCompleted || !h.bridgeReady))) {
			_, _, _ = procKillTimer.Call(hwnd, initTimerID)
			h.initErr = errors.New("WebView2 initialization timed out")
			h.logf("error: %v", h.initErr)
			_, _, _ = procDestroyWindow.Call(hwnd)
		}
		return 0

	case wmInitFailed, wmClose:
		_, _, _ = procDestroyWindow.Call(hwnd)
		return 0

	case wmDestroy:
		_, _, _ = procKillTimer.Call(hwnd, initTimerID)
		h.releaseCOM()
		_, _, _ = procPostQuitMessage.Call(0)
		return 0
	}

	ret, _, _ := procDefWindowProcW.Call(hwnd, msg, wParam, lParam)
	return ret
}

func (h *webViewHost) resizeWebView() {
	if h.controller == 0 || h.hwnd == 0 {
		return
	}
	var rc winRect
	ok, _, _ := procGetClientRect.Call(h.hwnd, uintptr(unsafe.Pointer(&rc)))
	if ok != 0 && rc.Right > rc.Left && rc.Bottom > rc.Top {
		_ = ctrlPutBounds(h.controller, rc)
	}
}

func (h *webViewHost) releaseCOM() {
	if h.closed {
		return
	}
	h.closed = true
	if h.controller != 0 {
		_ = ctrlClose(h.controller)
		comRelease(h.controller)
		h.controller = 0
	}
	if h.webview != 0 {
		comRelease(h.webview)
		h.webview = 0
	}
	if h.env != 0 {
		comRelease(h.env)
		h.env = 0
	}
}

func loadAppIcon(hInstance uintptr, cxMetric, cyMetric int) uintptr {
	cx, _, _ := procGetSystemMetrics.Call(uintptr(cxMetric))
	cy, _, _ := procGetSystemMetrics.Call(uintptr(cyMetric))
	// Resource ID 1 is embedded by cmd/genwinres as RT_GROUP_ICON.
	h, _, _ := procLoadImageW.Call(hInstance, 1, imageIcon, cx, cy, lrDefaultColor)
	if h != 0 {
		return h
	}
	h, _, _ = procLoadIconW.Call(0, idiApplication)
	return h
}

func centeredWindowRect(reqW, reqH int) (x, y, w, h int) {
	var wa winRect
	ok, _, _ := procSystemParametersInf.Call(spiGetWorkArea, 0, uintptr(unsafe.Pointer(&wa)), 0)
	if ok == 0 {
		return 80, 60, reqW, reqH
	}
	waW := int(wa.Right - wa.Left)
	waH := int(wa.Bottom - wa.Top)
	maxW := int(float64(waW) * 0.92)
	maxH := int(float64(waH) * 0.92)
	w = reqW
	h = reqH
	if w > maxW && maxW > 0 {
		w = maxW
	}
	if h > maxH && maxH > 0 {
		h = maxH
	}
	x = int(wa.Left) + (waW-w)/2
	y = int(wa.Top) + (waH-h)/2
	return x, y, w, h
}

func applyFramelessChrome(hwnd uintptr) {
	if procDwmSetWindowAttribute.Find() == nil {
		var dark int32 = 1
		hr, _, _ := procDwmSetWindowAttribute.Call(hwnd, dwmUseImmersiveDarkMode, uintptr(unsafe.Pointer(&dark)), unsafe.Sizeof(dark))
		if int32(hr) < 0 {
			_, _, _ = procDwmSetWindowAttribute.Call(hwnd, dwmUseImmersiveDarkModePrev, uintptr(unsafe.Pointer(&dark)), unsafe.Sizeof(dark))
		}
		// Request native Windows 11 rounded corners on the frameless window.
		var corner uint32 = dwmCornerRound
		_, _, _ = procDwmSetWindowAttribute.Call(hwnd, dwmWindowCornerPreference, uintptr(unsafe.Pointer(&corner)), unsafe.Sizeof(corner))
		// Keep caption color aligned with --surface in case fallback border flashes.
		var captionColor uint32 = 0x001B1818
		_, _, _ = procDwmSetWindowAttribute.Call(hwnd, dwmCaptionColor, uintptr(unsafe.Pointer(&captionColor)), unsafe.Sizeof(captionColor))
	}
	if procDwmExtendFrameIntoClientArea.Find() == nil {
		margins := dwmMargins{Left: 0, Right: 0, Top: 1, Bottom: 0}
		_, _, _ = procDwmExtendFrameIntoClientArea.Call(hwnd, uintptr(unsafe.Pointer(&margins)))
	}
	_, _, _ = procSetWindowPos.Call(hwnd, 0, 0, 0, 0, 0, swpFrameChanged|swpNoMove|swpNoSize|swpNoZOrder|swpNoActivate)
}

func windowDPIScale(hwnd uintptr) float64 {
	if procGetDpiForWindow.Find() != nil {
		return 1.0
	}
	dpi, _, _ := procGetDpiForWindow.Call(hwnd)
	if dpi == 0 {
		return 1.0
	}
	return float64(dpi) / 96.0
}
