//go:build windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/webview2@1.0.0 (869db3f6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package webview2

import (
	"fmt"
	"runtime"
	"strings"
	"syscall"
	"unsafe"
)

const (
	csHRedraw = 0x0002
	csVRedraw = 0x0001

	gwlStyle   = ^uintptr(15)
	gwlExStyle = ^uintptr(19)

	wmDestroy          = 0x0002
	wmMove             = 0x0003
	wmSize             = 0x0005
	wmActivate         = 0x0006
	wmSetFocus         = 0x0007
	wmClose            = 0x0010
	wmGetMinMaxInfo    = 0x0024
	wmDisplayChange    = 0x007E
	wmSetIcon          = 0x0080
	wmNCCalcSize       = 0x0083
	wmNCActivate       = 0x0086
	wmNCLButtonDown    = 0x00A1
	wmKeyDown          = 0x0100
	wmSysKeyDown       = 0x0104
	wmTimer            = 0x0113
	wmMenuChar         = 0x0120
	wmMoving           = 0x0216
	wmApp              = 0x8000
	wmInitFailed       = wmApp + 1
	wmStartNCHit       = wmApp + 2
	wmToggleFullscreen = wmApp + 3
	wmSetFullscreen    = wmApp + 4

	mncClose      = 1
	sizeMinimized = 1

	iconSmall      = 0
	iconBig        = 1
	imageIcon      = 1
	lrDefaultColor = 0
	idiApplication = 32512
	idcArrow       = 32512

	swShowNormal     = 1
	swMaximize       = 3
	swShowNoActivate = 4
	swMinimize       = 6
	swRestore        = 9

	hwndTop          = 0
	swpNoSize        = 0x0001
	swpNoMove        = 0x0002
	swpNoZOrder      = 0x0004
	swpNoActivate    = 0x0010
	swpFrameChanged  = 0x0020
	swpShowWindow    = 0x0040
	swpNoOwnerZOrder = 0x0200

	monitorDefaultToNearest = 2
	vkLButton               = 0x01
	vkShift                 = 0x10
	vkControl               = 0x11
	vkMenu                  = 0x12
	vkLWin                  = 0x5B
	vkRWin                  = 0x5C
	htCaption               = 2

	smCxIcon       = 11
	smCyIcon       = 12
	smCxSmIcon     = 49
	smCySmIcon     = 50
	spiGetWorkArea = 0x0030

	dwmUseImmersiveDarkMode     = 20
	dwmUseImmersiveDarkModePrev = 19
	dwmWindowCornerPreference   = 33
	dwmCornerDoNotRound         = 1
	dwmCornerRound              = 2
	dwmCaptionColor             = 35

	coinitApartmentThreaded = 0x2
	initTimerID             = 1
)

type dwmMargins struct {
	Left   int32
	Right  int32
	Top    int32
	Bottom int32
}

type winMonitorInfo struct {
	CbSize    uint32
	RcMonitor Rect
	RcWork    Rect
	Flags     uint32
}

type winPoint struct {
	X int32
	Y int32
}

type winWindowPlacement struct {
	Length           uint32
	Flags            uint32
	ShowCmd          uint32
	PtMinPosition    winPoint
	PtMaxPosition    winPoint
	RcNormalPosition Rect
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

type win32Ops struct {
	coInit                func() error
	coUninit              func()
	setDPIAware           func()
	getModuleHandle       func() uintptr
	loadIcon              func(hInst uintptr, resID, cxMetric, cyMetric int) uintptr
	loadCursor            func(id uintptr) uintptr
	createSolidBrush      func(colorRef uint32) uintptr
	deleteObject          func(obj uintptr)
	registerClass         func(wc *winWndClassEx) error
	unregisterClass       func(className *uint16, hInst uintptr)
	createWindow          func(className, title *uint16, rect [4]int, hInst uintptr) (uintptr, error)
	destroyWindow         func(hwnd uintptr)
	defWindowProc         func(hwnd, msg, wParam, lParam uintptr) uintptr
	showWindow            func(hwnd, cmd uintptr)
	updateWindow          func(hwnd uintptr)
	getMessage            func(msg *winMsg) int32
	translateMessage      func(msg *winMsg)
	dispatchMessage       func(msg *winMsg)
	postQuitMessage       func(code int32)
	postMessage           func(hwnd, msg, wParam, lParam uintptr)
	sendMessage           func(hwnd, msg, wParam, lParam uintptr) uintptr
	getClientRect         func(hwnd uintptr) (Rect, bool)
	getWorkArea           func() (Rect, bool)
	getMonitorInfo        func(hwnd uintptr) (winMonitorInfo, bool)
	setWindowPos          func(hwnd, insertAfter uintptr, rect [4]int, flags uintptr)
	getWindowLongPtr      func(hwnd, idx uintptr) uintptr
	setWindowLongPtr      func(hwnd, idx, val uintptr) uintptr
	getWindowPlacement    func(hwnd uintptr) (winWindowPlacement, bool)
	setWindowPlacement    func(hwnd uintptr, wp *winWindowPlacement)
	isZoomed              func(hwnd uintptr) bool
	isIconic              func(hwnd uintptr) bool
	getDPIScale           func(hwnd uintptr) float64
	setTimer              func(hwnd, id, ms uintptr)
	killTimer             func(hwnd, id uintptr)
	getKeyState           func(vk uintptr) bool
	getAsyncKeyState      func(vk uintptr) bool
	getCursorPos          func() winPoint
	releaseCapture        func()
	dwmSetAttr            func(hwnd, attr uintptr, data unsafe.Pointer, size uintptr) int32
	dwmExtendFrame        func(hwnd uintptr, margins *dwmMargins)
	markTaskbarFullscreen func(hwnd uintptr, fullscreen bool) uintptr
	createEnv             func(dllPath, userDataDir string, handler uintptr) error
}

type webViewHost struct {
	opts Options
	ops  win32Ops
	logf func(string, ...any)

	hwnd       uintptr
	env        uintptr
	controller uintptr
	webview    uintptr

	navHandler    *comHandler
	webMsgHandler *comHandler
	accelHandler  *comHandler
	ctrlHandler   *comHandler
	envHandler    *comHandler

	initErr           error
	navCompleted      bool
	navSuccess        bool
	navErrStatus      int32
	bridgeReady       bool
	lastMaximized     bool
	fullscreen        bool
	lastFullscreen    bool
	savedStyle        uintptr
	savedExStyle      uintptr
	savedPlacement    winWindowPlacement
	savedWasMaximized bool
	closed            bool
}

// Run validates opts, creates a frameless native desktop window backed by
// Microsoft Edge WebView2, and runs the Win32 message loop until closed.
func Run(opts Options) error {
	if err := opts.ValidateAndDefaults(); err != nil {
		return err
	}
	return runHost(opts, defaultWin32Ops())
}

func runHost(opts Options, ops win32Ops) error {
	logf := opts.Logf
	if logf == nil {
		logf = func(string, ...any) {}
	}
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	if err := ops.coInit(); err != nil {
		return err
	}
	defer ops.coUninit()
	ops.setDPIAware()

	host := &webViewHost{opts: opts, ops: ops, logf: logf}
	cleanup, err := host.initWindow()
	if err != nil {
		return err
	}
	defer cleanup()

	var pinner runtime.Pinner
	defer pinner.Unpin()
	host.registerHandlers(&pinner)

	if err := host.startEnvironment(); err != nil {
		ops.killTimer(host.hwnd, initTimerID)
		ops.destroyWindow(host.hwnd)
		return err
	}
	return host.messageLoop()
}

func (h *webViewHost) initWindow() (func(), error) {
	hInst := h.ops.getModuleHandle()
	classPtr, err := syscall.UTF16PtrFromString(h.opts.ClassName)
	if err != nil {
		return nil, err
	}
	titlePtr, err := syscall.UTF16PtrFromString(h.opts.Title)
	if err != nil {
		return nil, err
	}
	hIconBig := h.ops.loadIcon(hInst, h.opts.IconResourceID, smCxIcon, smCyIcon)
	hIconSm := h.ops.loadIcon(hInst, h.opts.IconResourceID, smCxSmIcon, smCySmIcon)
	hBrush := h.ops.createSolidBrush(h.opts.BackgroundColor.COLORREF())

	wc := winWndClassEx{
		CbSize:        uint32(unsafe.Sizeof(winWndClassEx{})),
		Style:         csHRedraw | csVRedraw,
		LpfnWndProc:   syscall.NewCallback(h.wndProc),
		HInstance:     hInst,
		HIcon:         hIconBig,
		HCursor:       h.ops.loadCursor(idcArrow),
		HbrBackground: hBrush,
		LpszClassName: classPtr,
		HIconSm:       hIconSm,
	}
	if err := h.ops.registerClass(&wc); err != nil {
		if hBrush != 0 {
			h.ops.deleteObject(hBrush)
		}
		return nil, err
	}

	x, y, w, hh := h.centeredRect()
	hwnd, err := h.ops.createWindow(classPtr, titlePtr, [4]int{x, y, w, hh}, hInst)
	if err != nil {
		h.ops.unregisterClass(classPtr, hInst)
		if hBrush != 0 {
			h.ops.deleteObject(hBrush)
		}
		return nil, err
	}
	h.hwnd = hwnd
	h.applyFramelessChrome()
	h.setIcons(hIconBig, hIconSm)
	h.showInitialWindow()

	return func() {
		h.ops.unregisterClass(classPtr, hInst)
		if hBrush != 0 {
			h.ops.deleteObject(hBrush)
		}
	}, nil
}

func (h *webViewHost) setIcons(big, small uintptr) {
	if big != 0 {
		h.ops.sendMessage(h.hwnd, wmSetIcon, iconBig, big)
	}
	if small != 0 {
		h.ops.sendMessage(h.hwnd, wmSetIcon, iconSmall, small)
	}
}

func (h *webViewHost) showInitialWindow() {
	cmd := uintptr(swShowNormal)
	if h.opts.SmokeTest {
		cmd = swShowNoActivate
	}
	h.ops.showWindow(h.hwnd, cmd)
	h.ops.updateWindow(h.hwnd)
}

func (h *webViewHost) registerHandlers(pinner *runtime.Pinner) {
	h.navHandler = newCOMHandler(pinner, iidNavigationCompleted, syscall.NewCallback(h.onNavigationCompleted))
	h.webMsgHandler = newCOMHandler(pinner, iidWebMessageReceived, syscall.NewCallback(h.onWebMessageReceived))
	h.accelHandler = newCOMHandler(pinner, iidAcceleratorKeyPressed, syscall.NewCallback(h.onAcceleratorKey))
	h.ctrlHandler = newCOMHandler(pinner, iidControllerCompleted, syscall.NewCallback(h.onControllerCreated))
	h.envHandler = newCOMHandler(pinner, iidEnvCompleted, syscall.NewCallback(h.onEnvCreated))
}

func (h *webViewHost) startEnvironment() error {
	timeoutMs := uintptr(h.opts.InitTimeout.Milliseconds())
	if timeoutMs == 0 {
		timeoutMs = 1
	}
	h.ops.setTimer(h.hwnd, initTimerID, timeoutMs)
	return h.ops.createEnv(h.opts.DLLPath, h.opts.UserDataDir, uintptr(unsafe.Pointer(h.envHandler)))
}

func (h *webViewHost) messageLoop() error {
	var msg winMsg
	for h.ops.getMessage(&msg) > 0 {
		h.ops.translateMessage(&msg)
		h.ops.dispatchMessage(&msg)
	}
	h.releaseCOM()
	if h.initErr != nil {
		return h.initErr
	}
	if h.opts.SmokeTest && (!h.navCompleted || !h.navSuccess || !h.bridgeReady) {
		return fmt.Errorf("smoke test failed: navCompleted=%v navSuccess=%v bridgeReady=%v webErrorStatus=%d",
			h.navCompleted, h.navSuccess, h.bridgeReady, h.navErrStatus)
	}
	return nil
}

func (h *webViewHost) onNavigationCompleted(_, _, args uintptr) uintptr {
	ok, hr := navArgsGetIsSuccess(args)
	status, _ := navArgsGetWebErrorStatus(args)
	h.navCompleted = true
	h.navSuccess = ok && int32(hr) >= 0
	h.navErrStatus = status
	h.logf("NavigationCompleted isSuccess=%v webErrorStatus=%d hr=0x%08x", h.navSuccess, status, uint32(hr))
	if h.opts.SmokeTest && (!h.navSuccess || h.bridgeReady) {
		h.ops.postMessage(h.hwnd, wmClose, 0, 0)
	}
	return hresultOK
}

func (h *webViewHost) onWebMessageReceived(_, _, args uintptr) uintptr {
	msg, hr := webMsgArgsTryGetString(args)
	if int32(hr) < 0 {
		h.logf("warning: TryGetWebMessageAsString hr=0x%08x", uint32(hr))
		return hresultOK
	}
	h.handleWebMessage(msg)
	return hresultOK
}

func (h *webViewHost) onAcceleratorKey(_, _, args uintptr) uintptr {
	kind, hrKind := accelArgsGetKeyEventKind(args)
	vk, hrVK := accelArgsGetVirtualKey(args)
	lParam, _ := accelArgsGetKeyEventLParam(args)
	if int32(hrKind) < 0 || int32(hrVK) < 0 {
		return hresultOK
	}
	ev := KeyEvent{Kind: kind, VirtualKey: vk, LParam: lParam, Modifiers: h.currentModifiers()}
	handle, trigger := IsFullscreenShortcutKey(ev)
	if handle {
		_ = accelArgsPutHandled(args, true)
		if trigger {
			h.ops.postMessage(h.hwnd, wmToggleFullscreen, 0, 0)
		}
	}
	return hresultOK
}

func (h *webViewHost) currentModifiers() Modifiers {
	return Modifiers{
		Ctrl:  h.ops.getKeyState(vkControl),
		Alt:   h.ops.getKeyState(vkMenu),
		Shift: h.ops.getKeyState(vkShift),
		Win:   h.ops.getKeyState(vkLWin) || h.ops.getKeyState(vkRWin),
	}
}

func (h *webViewHost) onEnvCreated(_, result, createdEnv uintptr) uintptr {
	if int32(result) < 0 || createdEnv == 0 {
		h.failInit(fmt.Errorf("CreateCoreWebView2Environment failed: hr=0x%08x", uint32(result)))
		return hresultOK
	}
	h.logf("ICoreWebView2Environment created hr=0x%08x", uint32(result))
	comAddRef(createdEnv)
	h.env = createdEnv
	if hr := envCreateController(createdEnv, h.hwnd, uintptr(unsafe.Pointer(h.ctrlHandler))); int32(hr) < 0 {
		h.failInit(fmt.Errorf("CreateCoreWebView2Controller call failed: hr=0x%08x", uint32(hr)))
	}
	return hresultOK
}

func (h *webViewHost) onControllerCreated(_, result, createdCtrl uintptr) uintptr {
	if int32(result) < 0 || createdCtrl == 0 {
		h.failInit(fmt.Errorf("CreateCoreWebView2Controller failed: hr=0x%08x", uint32(result)))
		return hresultOK
	}
	h.logf("ICoreWebView2Controller created hr=0x%08x", uint32(result))
	if !h.opts.SmokeTest {
		h.ops.killTimer(h.hwnd, initTimerID)
	}
	wv, err := h.configureController(createdCtrl)
	if err != nil {
		h.failInit(err)
		return hresultOK
	}
	if err := h.configureWebView(wv); err != nil {
		h.failInit(err)
	}
	return hresultOK
}

func (h *webViewHost) configureController(ctrl uintptr) (uintptr, error) {
	comAddRef(ctrl)
	h.controller = ctrl
	if _, hr := ctrlAddAcceleratorKeyPressed(ctrl, uintptr(unsafe.Pointer(h.accelHandler))); int32(hr) < 0 {
		h.logf("warning: add_AcceleratorKeyPressed failed hr=0x%08x", uint32(hr))
	}
	if ctrl2, hrQ := comQueryInterface(ctrl, &iidController2); int32(hrQ) >= 0 && ctrl2 != 0 {
		hrBg := ctrl2PutDefaultBackgroundColor(ctrl2, h.opts.BackgroundColor)
		h.logf("put_DefaultBackgroundColor hr=0x%08x", uint32(hrBg))
		comRelease(ctrl2)
	}
	wv, hrWV := ctrlGetCoreWebView2(ctrl)
	if int32(hrWV) < 0 || wv == 0 {
		return 0, fmt.Errorf("get_CoreWebView2 failed: hr=0x%08x", uint32(hrWV))
	}
	h.webview = wv
	return wv, nil
}

func (h *webViewHost) configureWebView(wv uintptr) error {
	if settings, hrS := wvGetSettings(wv); int32(hrS) >= 0 && settings != 0 {
		settingsPutBool(settings, settingsSlotPutIsWebMessageEnabled, true)
		settingsPutBool(settings, settingsSlotPutIsStatusBarEnabled, false)
		settingsPutBool(settings, settingsSlotPutAreDevToolsEnabled, h.opts.Debug)
		settingsPutBool(settings, settingsSlotPutAreDefaultContextMenusEnable, h.opts.Debug)
		settingsPutBool(settings, settingsSlotPutIsZoomControlEnabled, false)
		comRelease(settings)
	}
	if h.opts.BootScript != "" {
		if hr := wvAddScriptToExecuteOnDocumentCreated(wv, h.opts.BootScript); int32(hr) < 0 {
			h.logf("warning: AddScriptToExecuteOnDocumentCreated failed hr=0x%08x", uint32(hr))
		}
	}
	if _, hr := wvAddWebMessageReceived(wv, uintptr(unsafe.Pointer(h.webMsgHandler))); int32(hr) < 0 {
		h.logf("warning: add_WebMessageReceived failed hr=0x%08x", uint32(hr))
	}
	if _, hr := wvAddNavigationCompleted(wv, uintptr(unsafe.Pointer(h.navHandler))); int32(hr) < 0 {
		h.logf("warning: add_NavigationCompleted failed hr=0x%08x", uint32(hr))
	}
	h.resizeWebView()
	_ = ctrlPutIsVisible(h.controller, true)
	_ = ctrlMoveFocus(h.controller, 0)
	if hr := wvNavigate(wv, h.opts.URL); int32(hr) < 0 {
		return fmt.Errorf("Navigate failed: hr=0x%08x", uint32(hr))
	}
	return nil
}

func (h *webViewHost) failInit(err error) {
	h.initErr = err
	h.logf("error: %v", err)
	h.ops.postMessage(h.hwnd, wmInitFailed, 0, 0)
}

func (h *webViewHost) handleWebMessage(msg string) {
	if h.opts.OnMessage != nil && h.opts.OnMessage(msg) {
		return
	}
	if h.handleFullscreenWebCommand(msg) {
		return
	}
	switch msg {
	case "window:ready":
		h.bridgeReady = true
		h.logf("WebMessageReceived msg=window:ready")
		h.syncWindowState(true)
		if h.opts.SmokeTest && h.navCompleted {
			h.ops.postMessage(h.hwnd, wmClose, 0, 0)
		}
	case "window:minimize":
		h.ops.showWindow(h.hwnd, swMinimize)
	case "window:toggle-maximize":
		h.toggleMaximize()
	case "window:close":
		h.ops.postMessage(h.hwnd, wmClose, 0, 0)
	default:
		h.handleDragOrResizeMessage(msg)
	}
}

func (h *webViewHost) handleFullscreenWebCommand(msg string) bool {
	switch msg {
	case "window:toggle-fullscreen":
		h.ops.postMessage(h.hwnd, wmToggleFullscreen, 0, 0)
		return true
	case "window:enter-fullscreen":
		h.ops.postMessage(h.hwnd, wmSetFullscreen, 1, 0)
		return true
	case "window:exit-fullscreen":
		h.ops.postMessage(h.hwnd, wmSetFullscreen, 0, 0)
		return true
	default:
		return false
	}
}

func (h *webViewHost) toggleMaximize() {
	if h.fullscreen {
		h.savedWasMaximized = true
		h.savedPlacement.ShowCmd = swMaximize
		h.ops.postMessage(h.hwnd, wmSetFullscreen, 0, 0)
		return
	}
	if h.ops.isZoomed(h.hwnd) {
		h.ops.showWindow(h.hwnd, swRestore)
	} else {
		h.ops.showWindow(h.hwnd, swMaximize)
	}
}

func (h *webViewHost) handleDragOrResizeMessage(msg string) {
	if h.fullscreen {
		return
	}
	if msg == "window:drag" {
		h.ops.postMessage(h.hwnd, wmStartNCHit, htCaption, 0)
		return
	}
	if edge, ok := strings.CutPrefix(msg, "window:resize:"); ok {
		if ht, valid := ParseResizeHitTest(edge); valid {
			h.ops.postMessage(h.hwnd, wmStartNCHit, ht, 0)
		}
	}
}

func (h *webViewHost) setFullscreen(enter bool) {
	if h.hwnd == 0 {
		return
	}
	if enter == h.fullscreen {
		h.syncWindowState(true)
		return
	}
	if enter {
		h.enterFullscreen()
	} else {
		h.exitFullscreen()
	}
}

func (h *webViewHost) enterFullscreen() {
	if h.ops.isIconic(h.hwnd) {
		h.ops.showWindow(h.hwnd, swRestore)
	}
	if wp, ok := h.ops.getWindowPlacement(h.hwnd); ok {
		h.savedPlacement = wp
	} else {
		h.savedPlacement = winWindowPlacement{}
	}
	h.savedStyle = h.ops.getWindowLongPtr(h.hwnd, gwlStyle)
	h.savedExStyle = h.ops.getWindowLongPtr(h.hwnd, gwlExStyle)
	h.savedWasMaximized = h.ops.isZoomed(h.hwnd)
	h.fullscreen = true

	h.ops.setWindowLongPtr(h.hwnd, gwlStyle, FullscreenWindowStyle(h.savedStyle))
	h.ops.setWindowLongPtr(h.hwnd, gwlExStyle, FullscreenWindowExStyle(h.savedExStyle))
	h.applyFullscreenDWM()
	h.applyFullscreenMonitorBounds(true)
	_ = h.ops.markTaskbarFullscreen(h.hwnd, true)
	h.finishFullscreenTransition("fullscreen entered")
}

func (h *webViewHost) exitFullscreen() {
	_ = h.ops.markTaskbarFullscreen(h.hwnd, false)
	h.fullscreen = false

	h.ops.setWindowLongPtr(h.hwnd, gwlStyle, RestoredWindowStyle(h.savedStyle))
	h.ops.setWindowLongPtr(h.hwnd, gwlExStyle, h.savedExStyle)
	h.applyFramelessChrome()

	if h.savedPlacement.Length != 0 {
		wp := h.savedPlacement
		h.ops.setWindowPlacement(h.hwnd, &wp)
		if h.savedWasMaximized && !h.ops.isZoomed(h.hwnd) {
			h.ops.showWindow(h.hwnd, swMaximize)
		}
	} else {
		x, y, w, hh := h.centeredRect()
		h.ops.setWindowPos(h.hwnd, 0, [4]int{x, y, w, hh}, swpNoZOrder|swpNoOwnerZOrder|swpShowWindow)
	}
	h.ops.setWindowPos(h.hwnd, 0, [4]int{}, swpNoMove|swpNoSize|swpNoZOrder|swpNoOwnerZOrder|swpFrameChanged)
	h.finishFullscreenTransition("fullscreen exited")
}

func (h *webViewHost) finishFullscreenTransition(logMsg string) {
	h.resizeWebView()
	if h.controller != 0 {
		_ = ctrlMoveFocus(h.controller, 0)
	}
	h.syncWindowState(true)
	h.logf("%s", logMsg)
}

func (h *webViewHost) applyFullscreenMonitorBounds(show bool) {
	mi, ok := h.ops.getMonitorInfo(h.hwnd)
	if !ok {
		return
	}
	rc := mi.RcMonitor
	flags := uintptr(swpNoOwnerZOrder | swpFrameChanged | swpNoActivate)
	if show {
		flags = swpNoOwnerZOrder | swpFrameChanged | swpShowWindow
	}
	h.ops.setWindowPos(h.hwnd, hwndTop, [4]int{int(rc.Left), int(rc.Top), int(rc.Right - rc.Left), int(rc.Bottom - rc.Top)}, flags)
}

func (h *webViewHost) syncWindowState(force bool) {
	if h.webview == 0 || h.hwnd == 0 {
		return
	}
	isMax := !h.fullscreen && h.ops.isZoomed(h.hwnd)
	if force || isMax != h.lastMaximized {
		h.lastMaximized = isMax
		_ = wvPostWebMessageAsString(h.webview, boolStateMessage("maximized", isMax))
	}
	if force || h.fullscreen != h.lastFullscreen {
		h.lastFullscreen = h.fullscreen
		_ = wvPostWebMessageAsString(h.webview, boolStateMessage("fullscreen", h.fullscreen))
	}
}

func boolStateMessage(prefix string, val bool) string {
	if val {
		return prefix + ":true"
	}
	return prefix + ":false"
}

func (h *webViewHost) wndProc(hwnd, msg, wParam, lParam uintptr) uintptr {
	if ret, handled := h.handleFrameMsg(hwnd, msg, wParam, lParam); handled {
		return ret
	}
	if ret, handled := h.handleFullscreenMsg(msg, wParam, lParam); handled {
		return ret
	}
	if ret, handled := h.handleSizeAndFocusMsg(hwnd, msg, wParam, lParam); handled {
		return ret
	}
	if ret, handled := h.handleLifecycleMsg(hwnd, msg, wParam); handled {
		return ret
	}
	return h.ops.defWindowProc(hwnd, msg, wParam, lParam)
}

func (h *webViewHost) handleFrameMsg(hwnd, msg, wParam, lParam uintptr) (uintptr, bool) {
	switch msg {
	case wmNCCalcSize:
		if wParam == 0 || lParam == 0 {
			return 0, false
		}
		h.applyNCCalcSize(hwnd, lParam)
		return 0, true
	case wmNCActivate:
		if !h.ops.isIconic(hwnd) {
			return h.ops.defWindowProc(hwnd, wmNCActivate, wParam, ^uintptr(0)), true
		}
	case wmStartNCHit:
		if h.ops.getAsyncKeyState(vkLButton) {
			pt := h.ops.getCursorPos()
			h.ops.releaseCapture()
			lParamPt := uintptr(uint16(pt.X)) | (uintptr(uint16(pt.Y)) << 16)
			h.ops.sendMessage(hwnd, wmNCLButtonDown, wParam, lParamPt)
		}
		return 0, true
	}
	return 0, false
}

func (h *webViewHost) applyNCCalcSize(hwnd, lParam uintptr) {
	if h.fullscreen || !h.ops.isZoomed(hwnd) {
		return
	}
	if mi, ok := h.ops.getMonitorInfo(hwnd); ok {
		work := mi.RcWork
		if work == mi.RcMonitor {
			work.Bottom--
		}
		*(*Rect)(nativePtr(lParam)) = work
	}
}

func (h *webViewHost) handleFullscreenMsg(msg, wParam, lParam uintptr) (uintptr, bool) {
	switch msg {
	case wmToggleFullscreen:
		h.setFullscreen(!h.fullscreen)
		return 0, true
	case wmSetFullscreen:
		h.setFullscreen(wParam != 0)
		return 0, true
	case wmDisplayChange:
		if h.fullscreen {
			h.applyFullscreenMonitorBounds(false)
			h.resizeWebView()
		}
	case wmKeyDown, wmSysKeyDown:
		return h.handleKeyShortcutMsg(msg, wParam, lParam)
	case wmMenuChar:
		if (wParam & 0xFFFF) == vkReturn {
			return uintptr(mncClose) << 16, true
		}
	}
	return 0, false
}

func (h *webViewHost) handleKeyShortcutMsg(msg, wParam, lParam uintptr) (uintptr, bool) {
	kind := keyEventKindKeyDown
	if msg == wmSysKeyDown {
		kind = keyEventKindSystemKeyDown
	}
	ev := KeyEvent{Kind: kind, VirtualKey: uint32(wParam), LParam: int32(lParam), Modifiers: h.currentModifiers()}
	if handle, trigger := IsFullscreenShortcutKey(ev); handle {
		if trigger {
			h.setFullscreen(!h.fullscreen)
		}
		return 0, true
	}
	return 0, false
}

func (h *webViewHost) handleSizeAndFocusMsg(hwnd, msg, wParam, lParam uintptr) (uintptr, bool) {
	switch msg {
	case wmSize:
		h.handleSizeMsg(wParam)
		return 0, true
	case wmMove, wmMoving:
		if h.controller != 0 {
			_ = ctrlNotifyParentPositionChanged(h.controller)
		}
		return 0, true
	case wmSetFocus:
		h.focusController()
		return 0, true
	case wmActivate:
		if (wParam & 0xFFFF) != 0 {
			h.focusController()
		}
		return 0, true
	case wmGetMinMaxInfo:
		h.handleMinMaxInfo(hwnd, lParam)
		return 0, true
	}
	return 0, false
}

func (h *webViewHost) handleSizeMsg(wParam uintptr) {
	if h.controller != 0 {
		minimized := wParam == sizeMinimized
		_ = ctrlPutIsVisible(h.controller, !minimized)
		if !minimized {
			h.resizeWebView()
		}
	}
	h.syncWindowState(false)
}

func (h *webViewHost) focusController() {
	if h.controller != 0 {
		_ = ctrlMoveFocus(h.controller, 0)
	}
}

func (h *webViewHost) handleMinMaxInfo(hwnd, lParam uintptr) {
	if lParam == 0 {
		return
	}
	mmi := (*winMinMaxInfo)(nativePtr(lParam))
	scale := h.ops.getDPIScale(hwnd)
	mmi.MinTrackSize.X = int32(float64(h.opts.MinWidth) * scale)
	mmi.MinTrackSize.Y = int32(float64(h.opts.MinHeight) * scale)
}

func (h *webViewHost) handleLifecycleMsg(hwnd, msg, wParam uintptr) (uintptr, bool) {
	switch msg {
	case wmTimer:
		if wParam == initTimerID && (h.controller == 0 || (h.opts.SmokeTest && (!h.navCompleted || !h.bridgeReady))) {
			h.ops.killTimer(hwnd, initTimerID)
			h.initErr = ErrInitTimeout
			h.logf("error: %v", h.initErr)
			h.ops.destroyWindow(hwnd)
		}
		return 0, true
	case wmInitFailed, wmClose:
		h.ops.destroyWindow(hwnd)
		return 0, true
	case wmDestroy:
		if h.fullscreen {
			_ = h.ops.markTaskbarFullscreen(hwnd, false)
			h.fullscreen = false
		}
		h.ops.killTimer(hwnd, initTimerID)
		h.releaseCOM()
		h.ops.postQuitMessage(0)
		return 0, true
	}
	return 0, false
}

func (h *webViewHost) resizeWebView() {
	if h.controller == 0 || h.hwnd == 0 {
		return
	}
	if rc, ok := h.ops.getClientRect(h.hwnd); ok && rc.Right > rc.Left && rc.Bottom > rc.Top {
		_ = ctrlPutBounds(h.controller, rc)
	}
}

func (h *webViewHost) centeredRect() (x, y, w, hh int) {
	wa, ok := h.ops.getWorkArea()
	if !ok {
		return 80, 60, h.opts.Width, h.opts.Height
	}
	return CenteredRect(wa, h.opts.Width, h.opts.Height)
}

func (h *webViewHost) applyFramelessChrome() {
	dark := int32(1)
	if h.ops.dwmSetAttr(h.hwnd, dwmUseImmersiveDarkMode, unsafe.Pointer(&dark), unsafe.Sizeof(dark)) < 0 {
		h.ops.dwmSetAttr(h.hwnd, dwmUseImmersiveDarkModePrev, unsafe.Pointer(&dark), unsafe.Sizeof(dark))
	}
	corner := uint32(dwmCornerRound)
	h.ops.dwmSetAttr(h.hwnd, dwmWindowCornerPreference, unsafe.Pointer(&corner), unsafe.Sizeof(corner))
	caption := h.opts.CaptionColor.COLORREF()
	h.ops.dwmSetAttr(h.hwnd, dwmCaptionColor, unsafe.Pointer(&caption), unsafe.Sizeof(caption))
	margins := dwmMargins{Top: 1}
	h.ops.dwmExtendFrame(h.hwnd, &margins)
	h.ops.setWindowPos(h.hwnd, 0, [4]int{}, swpFrameChanged|swpNoMove|swpNoSize|swpNoZOrder|swpNoActivate)
}

func (h *webViewHost) applyFullscreenDWM() {
	corner := uint32(dwmCornerDoNotRound)
	h.ops.dwmSetAttr(h.hwnd, dwmWindowCornerPreference, unsafe.Pointer(&corner), unsafe.Sizeof(corner))
	margins := dwmMargins{}
	h.ops.dwmExtendFrame(h.hwnd, &margins)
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
