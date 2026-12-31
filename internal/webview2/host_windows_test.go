//go:build windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/webview2@1.0.0 (869db3f6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package webview2

import (
	"errors"
	"runtime"
	"sync"
	"syscall"
	"testing"
	"time"
	"unsafe"
)

type postedMsg struct {
	hwnd, msg, wParam, lParam uintptr
}

type fakeEnvState struct {
	ops            win32Ops
	mu             sync.Mutex
	posted         []postedMsg
	sent           []postedMsg
	showCmds       []uintptr
	closed         bool
	zoomed         bool
	iconic         bool
	hasPlacement   bool
	placement      winWindowPlacement
	hasMonitor     bool
	monitor        winMonitorInfo
	hasWorkArea    bool
	workArea       Rect
	clientRect     Rect
	keyDown        map[uintptr]bool
	asyncLeftDown  bool
	dwmCalls       int
	dwmFirstFail   bool
	taskbarCalls   []bool
	styles         map[uintptr]uintptr
	quitCalled     bool
	destroyCalled  int
	killTimerCalls int
	messages       []string
	navEvents      []uintptr
	webMsgEvents   []uintptr
	accelEvents    []uintptr
	ctrlClosed     int
	releaseCount   int
}

func newFakeState() *fakeEnvState {
	st := &fakeEnvState{
		hasPlacement: true,
		placement:    winWindowPlacement{Length: uint32(unsafe.Sizeof(winWindowPlacement{}))},
		hasMonitor:   true,
		monitor: winMonitorInfo{
			CbSize:    uint32(unsafe.Sizeof(winMonitorInfo{})),
			RcMonitor: Rect{0, 0, 1920, 1080},
			RcWork:    Rect{0, 0, 1920, 1040},
		},
		hasWorkArea: true,
		workArea:    Rect{0, 0, 1920, 1040},
		clientRect:  Rect{0, 0, 1440, 920},
		keyDown:     map[uintptr]bool{},
		styles:      map[uintptr]uintptr{gwlStyle: wsOverlappedWindow | wsVisible, gwlExStyle: wsExWindowEdge},
	}
	st.ops = win32Ops{
		coInit:          func() error { return nil },
		coUninit:        func() {},
		setDPIAware:     func() {},
		getModuleHandle: func() uintptr { return 0x10 },
		loadIcon:        func(uintptr, int, int, int) uintptr { return 0x20 },
		loadCursor:      func(uintptr) uintptr { return 0x30 },
		createSolidBrush: func(uint32) uintptr {
			return 0x40
		},
		deleteObject:    func(uintptr) {},
		registerClass:   func(*winWndClassEx) error { return nil },
		unregisterClass: func(*uint16, uintptr) {},
		createWindow:    func(*uint16, *uint16, [4]int, uintptr) (uintptr, error) { return 0x1234, nil },
		destroyWindow:   func(uintptr) { st.destroyCalled++ },
		defWindowProc:   func(_, _, _, _ uintptr) uintptr { return 99 },
		showWindow:      func(_, cmd uintptr) { st.showCmds = append(st.showCmds, cmd) },
		updateWindow:    func(uintptr) {},
		getMessage:      func(*winMsg) int32 { return 0 },
		translateMessage: func(*winMsg) {
		},
		dispatchMessage:  func(*winMsg) {},
		postQuitMessage:  func(int32) { st.quitCalled = true },
		postMessage:      func(h, m, w, l uintptr) { st.posted = append(st.posted, postedMsg{h, m, w, l}) },
		sendMessage:      func(h, m, w, l uintptr) uintptr { st.sent = append(st.sent, postedMsg{h, m, w, l}); return 1 },
		getClientRect:    func(uintptr) (Rect, bool) { return st.clientRect, true },
		getWorkArea:      func() (Rect, bool) { return st.workArea, st.hasWorkArea },
		getMonitorInfo:   func(uintptr) (winMonitorInfo, bool) { return st.monitor, st.hasMonitor },
		setWindowPos:     func(uintptr, uintptr, [4]int, uintptr) {},
		getWindowLongPtr: func(_, idx uintptr) uintptr { return st.styles[idx] },
		setWindowLongPtr: func(_, idx, val uintptr) uintptr { st.styles[idx] = val; return val },
		getWindowPlacement: func(uintptr) (winWindowPlacement, bool) {
			return st.placement, st.hasPlacement
		},
		setWindowPlacement: func(_ uintptr, wp *winWindowPlacement) { st.placement = *wp },
		isZoomed:           func(uintptr) bool { return st.zoomed },
		isIconic:           func(uintptr) bool { return st.iconic },
		getDPIScale:        func(uintptr) float64 { return 1.5 },
		setTimer:           func(uintptr, uintptr, uintptr) {},
		killTimer:          func(uintptr, uintptr) { st.killTimerCalls++ },
		getKeyState:        func(vk uintptr) bool { return st.keyDown[vk] },
		getAsyncKeyState:   func(uintptr) bool { return st.asyncLeftDown },
		getCursorPos:       func() winPoint { return winPoint{X: 100, Y: 200} },
		releaseCapture:     func() {},
		dwmSetAttr: func(_ uintptr, _ uintptr, _ unsafe.Pointer, _ uintptr) int32 {
			st.dwmCalls++
			if st.dwmFirstFail && st.dwmCalls == 1 {
				return -1
			}
			return 0
		},
		dwmExtendFrame: func(uintptr, *dwmMargins) {},
		markTaskbarFullscreen: func(_ uintptr, fs bool) uintptr {
			st.taskbarCalls = append(st.taskbarCalls, fs)
			return hresultOK
		},
		createEnv: func(_, _ string, _ uintptr) error { return nil },
	}
	return st
}

func makeFakeCOMGraph(t *testing.T, pinner *runtime.Pinner, st *fakeEnvState) (envPtr, ctrlPtr, wvPtr uintptr) {
	t.Helper()
	addRef := syscall.NewCallback(func(_ uintptr) uintptr { return 2 })
	release := syscall.NewCallback(func(_ uintptr) uintptr { st.releaseCount++; return 0 })

	wvPtr, _ = newFakeCOMObj(pinner, map[int]uintptr{
		1: addRef,
		2: release,
		wvSlotGetSettings: syscall.NewCallback(func(_, out uintptr) uintptr {
			sPtr, _ := newFakeCOMObj(pinner, map[int]uintptr{
				1:                                  addRef,
				2:                                  release,
				settingsSlotPutIsWebMessageEnabled: syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
				settingsSlotPutIsStatusBarEnabled:  syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
				settingsSlotPutAreDevToolsEnabled:  syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
				settingsSlotPutAreDefaultContextMenusEnable: syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
				settingsSlotPutIsZoomControlEnabled:         syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
			})
			*(*uintptr)(nativePtr(out)) = sPtr
			return hresultOK
		}),
		wvSlotNavigate: syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
		wvSlotAddNavigationCompleted: syscall.NewCallback(func(_, h, tok uintptr) uintptr {
			st.navEvents = append(st.navEvents, h)
			*(*int64)(nativePtr(tok)) = 1
			return hresultOK
		}),
		wvSlotAddScriptOnDocCreated: syscall.NewCallback(func(_, _, _ uintptr) uintptr { return hresultOK }),
		wvSlotPostWebMessageAsString: syscall.NewCallback(func(_, p uintptr) uintptr {
			st.mu.Lock()
			st.messages = append(st.messages, utf16PtrToString(p))
			st.mu.Unlock()
			return hresultOK
		}),
		wvSlotAddWebMessageReceived: syscall.NewCallback(func(_, h, tok uintptr) uintptr {
			st.webMsgEvents = append(st.webMsgEvents, h)
			*(*int64)(nativePtr(tok)) = 2
			return hresultOK
		}),
	})

	ctrlPtr, _ = newFakeCOMObj(pinner, map[int]uintptr{
		0: syscall.NewCallback(func(this, riidPtr, outPtr uintptr) uintptr {
			riid := *(*winGUID)(nativePtr(riidPtr))
			if riid == iidController2 {
				*(*uintptr)(nativePtr(outPtr)) = this
				return hresultOK
			}
			return hresultNoInterface
		}),
		1:                    addRef,
		2:                    release,
		ctrlSlotPutIsVisible: syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
		ctrlSlotPutBounds:    syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
		ctrlSlotMoveFocus:    syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
		ctrlSlotAddAcceleratorKeyPressed: syscall.NewCallback(func(_, h, tok uintptr) uintptr {
			st.accelEvents = append(st.accelEvents, h)
			*(*int64)(nativePtr(tok)) = 3
			return hresultOK
		}),
		ctrlSlotNotifyParentPosChange: syscall.NewCallback(func(_ uintptr) uintptr { return hresultOK }),
		ctrlSlotClose:                 syscall.NewCallback(func(_ uintptr) uintptr { st.ctrlClosed++; return hresultOK }),
		ctrlSlotGetCoreWebView2:       syscall.NewCallback(func(_, out uintptr) uintptr { *(*uintptr)(nativePtr(out)) = wvPtr; return hresultOK }),
		ctrl2SlotPutDefaultBackgroundColor: syscall.NewCallback(func(_, _ uintptr) uintptr {
			return hresultOK
		}),
	})

	envPtr, _ = newFakeCOMObj(pinner, map[int]uintptr{
		1: addRef,
		2: release,
		envSlotCreateController: syscall.NewCallback(func(_, _, handler uintptr) uintptr {
			_, _, _ = syscall.SyscallN(comVtbl(handler, 3), handler, hresultOK, ctrlPtr)
			return hresultOK
		}),
	})
	return envPtr, ctrlPtr, wvPtr
}

func TestRunHostEndToEndAndSmoke(t *testing.T) {
	var pinner runtime.Pinner
	defer pinner.Unpin()

	st := newFakeState()
	st.dwmFirstFail = true
	envPtr, _, _ := makeFakeCOMGraph(t, &pinner, st)

	st.ops.createEnv = func(_, _ string, handler uintptr) error {
		_, _, _ = syscall.SyscallN(comVtbl(handler, 3), handler, hresultOK, envPtr)
		return nil
	}

	opts := Options{
		URL:         "http://127.0.0.1:1234",
		DLLPath:     "fake.dll",
		UserDataDir: "fake-dir",
		BootScript:  "window.__APP__ = true;",
		SmokeTest:   true,
	}
	if err := opts.ValidateAndDefaults(); err != nil {
		t.Fatal(err)
	}
	err := runHost(opts, st.ops)
	if err == nil {
		t.Fatalf("expected smoke test failure when nav/bridge incomplete")
	}
	if st.ctrlClosed != 1 || st.releaseCount == 0 {
		t.Fatalf("expected COM cleanup, ctrlClosed=%d releaseCount=%d", st.ctrlClosed, st.releaseCount)
	}

	// Now simulate successful smoke run inside messageLoop.
	st2 := newFakeState()
	envPtr2, _, _ := makeFakeCOMGraph(t, &pinner, st2)
	navArgs, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		navArgsSlotGetIsSuccess:      syscall.NewCallback(func(_, out uintptr) uintptr { *(*int32)(nativePtr(out)) = 1; return hresultOK }),
		navArgsSlotGetWebErrorStatus: syscall.NewCallback(func(_, out uintptr) uintptr { *(*int32)(nativePtr(out)) = 0; return hresultOK }),
	})
	st2.ops.createEnv = func(_, _ string, handler uintptr) error {
		_, _, _ = syscall.SyscallN(comVtbl(handler, 3), handler, hresultOK, envPtr2)
		if len(st2.navEvents) == 1 {
			_, _, _ = syscall.SyscallN(comVtbl(st2.navEvents[0], 3), st2.navEvents[0], 0, navArgs)
		}
		return nil
	}
	ranOnce := false
	st2.ops.getMessage = func(*winMsg) int32 {
		if !ranOnce {
			ranOnce = true
			return 1
		}
		return 0
	}
	st2.ops.dispatchMessage = func(*winMsg) {
		// Trigger OnNavigationCompleted already ran; test error-free runHost exit path.
	}
	opts.SmokeTest = false
	opts.InitTimeout = 0
	if err := runHost(opts, st2.ops); err != nil {
		t.Fatalf("runHost failed: %v", err)
	}
}

func TestRunHostInitErrorsAndCallbacks(t *testing.T) {
	var pinner runtime.Pinner
	defer pinner.Unpin()

	st := newFakeState()
	st.ops.coInit = func() error { return errors.New("coinit boom") }
	if err := runHost(Options{URL: "u", DLLPath: "d", UserDataDir: "dir"}, st.ops); err == nil {
		t.Fatalf("expected coinit error")
	}

	st = newFakeState()
	st.ops.registerClass = func(*winWndClassEx) error { return errors.New("reg boom") }
	if err := runHost(Options{URL: "u", DLLPath: "d", UserDataDir: "dir", ClassName: "C", Title: "T"}, st.ops); err == nil {
		t.Fatalf("expected registerClass error")
	}

	st = newFakeState()
	st.ops.createWindow = func(*uint16, *uint16, [4]int, uintptr) (uintptr, error) { return 0, errors.New("cw boom") }
	if err := runHost(Options{URL: "u", DLLPath: "d", UserDataDir: "dir", ClassName: "C", Title: "T"}, st.ops); err == nil {
		t.Fatalf("expected createWindow error")
	}

	st = newFakeState()
	st.ops.createEnv = func(_, _ string, _ uintptr) error { return errors.New("env boom") }
	if err := runHost(Options{URL: "u", DLLPath: "d", UserDataDir: "dir", ClassName: "C", Title: "T"}, st.ops); err == nil {
		t.Fatalf("expected createEnv error")
	}

	// Test callback error HRESULT paths directly on webViewHost.
	h := &webViewHost{opts: Options{URL: "http://127.0.0.1"}, ops: st.ops, hwnd: 1, logf: func(string, ...any) {}}
	h.onEnvCreated(0, hresultPointer, 0)
	if h.initErr == nil {
		t.Fatalf("expected env initErr")
	}
	h.initErr = nil
	h.onControllerCreated(0, hresultPointer, 0)
	if h.initErr == nil {
		t.Fatalf("expected ctrl initErr")
	}

	// Accelerator callback with F11 down.
	handled := false
	accelArgs, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		accelArgsSlotGetKeyEventKind:   syscall.NewCallback(func(_, out uintptr) uintptr { *(*uint32)(nativePtr(out)) = keyEventKindKeyDown; return hresultOK }),
		accelArgsSlotGetVirtualKey:     syscall.NewCallback(func(_, out uintptr) uintptr { *(*uint32)(nativePtr(out)) = vkF11; return hresultOK }),
		accelArgsSlotGetKeyEventLParam: syscall.NewCallback(func(_, out uintptr) uintptr { *(*int32)(nativePtr(out)) = 0; return hresultOK }),
		accelArgsSlotPutHandled:        syscall.NewCallback(func(_, v uintptr) uintptr { handled = v != 0; return hresultOK }),
	})
	h.onAcceleratorKey(0, 0, accelArgs)
	if !handled {
		t.Fatalf("expected F11 accelerator to be handled")
	}

	// WebMessageReceived error HRESULT branch.
	errMsgArgs, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		webMsgArgsSlotTryGetString: syscall.NewCallback(func(_, out uintptr) uintptr { *(*uintptr)(nativePtr(out)) = 0; return hresultPointer }),
	})
	h.onWebMessageReceived(0, 0, errMsgArgs)

	// NavigationCompleted smoke-test close branch.
	h.opts.SmokeTest = true
	h.bridgeReady = true
	navArgs, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		navArgsSlotGetIsSuccess:      syscall.NewCallback(func(_, out uintptr) uintptr { *(*int32)(nativePtr(out)) = 1; return hresultOK }),
		navArgsSlotGetWebErrorStatus: syscall.NewCallback(func(_, out uintptr) uintptr { *(*int32)(nativePtr(out)) = 0; return hresultOK }),
	})
	h.onNavigationCompleted(0, 0, navArgs)
	if !h.navCompleted || !h.navSuccess {
		t.Fatalf("expected navCompleted && navSuccess")
	}
}

func TestHandleWebMessagesAndFullscreen(t *testing.T) {
	var pinner runtime.Pinner
	defer pinner.Unpin()

	st := newFakeState()
	_, ctrlPtr, wvPtr := makeFakeCOMGraph(t, &pinner, st)

	var customSeen string
	h := &webViewHost{
		opts: Options{
			Width: 1440, Height: 920, MinWidth: 800, MinHeight: 600,
			InitTimeout: 10 * time.Second,
			SmokeTest:   true,
			OnMessage: func(msg string) bool {
				if msg == "custom:ping" {
					customSeen = msg
					return true
				}
				return false
			},
		},
		ops:        st.ops,
		hwnd:       0x1234,
		controller: ctrlPtr,
		webview:    wvPtr,
		logf:       func(string, ...any) {},
	}
	h.navCompleted = true

	msgs := []string{
		"custom:ping",
		"window:ready",
		"window:minimize",
		"window:toggle-maximize",
		"window:toggle-fullscreen",
		"window:enter-fullscreen",
		"window:exit-fullscreen",
		"window:close",
		"window:drag",
		"window:resize:se",
		"window:resize:invalid",
	}
	for _, m := range msgs {
		h.handleWebMessage(m)
	}
	if customSeen != "custom:ping" || !h.bridgeReady {
		t.Fatalf("unexpected custom/bridge state: %q %v", customSeen, h.bridgeReady)
	}

	// toggle-maximize when zoomed -> swRestore.
	st.zoomed = true
	h.handleWebMessage("window:toggle-maximize")

	// Enter fullscreen from iconic state.
	st.iconic = true
	h.setFullscreen(true)
	if !h.fullscreen {
		t.Fatalf("expected fullscreen=true")
	}
	// Idempotent enter.
	h.setFullscreen(true)
	// Drag/resize/toggle-maximize while fullscreen.
	h.handleWebMessage("window:drag")
	h.handleWebMessage("window:resize:e")
	h.handleWebMessage("window:toggle-maximize")

	// Exit fullscreen restoring maximized state.
	h.setFullscreen(false)
	if h.fullscreen {
		t.Fatalf("expected fullscreen=false")
	}

	// Enter fullscreen without placement, then exit.
	st.hasPlacement = false
	st.hasWorkArea = false
	h.setFullscreen(true)
	h.setFullscreen(false)

	// Zero hwnd guard.
	zeroHost := &webViewHost{}
	zeroHost.setFullscreen(true)
	zeroHost.syncWindowState(true)
	zeroHost.resizeWebView()

	// Idempotent releaseCOM.
	h.releaseCOM()
	h.releaseCOM()
	if st.ctrlClosed != 1 {
		t.Fatalf("releaseCOM closed controller %d times, want 1", st.ctrlClosed)
	}
}

func TestWndProcBranches(t *testing.T) {
	var pinner runtime.Pinner
	defer pinner.Unpin()

	st := newFakeState()
	_, ctrlPtr, wvPtr := makeFakeCOMGraph(t, &pinner, st)
	h := &webViewHost{
		opts:       Options{MinWidth: 800, MinHeight: 600, Width: 1200, Height: 800},
		ops:        st.ops,
		hwnd:       0x1234,
		controller: ctrlPtr,
		webview:    wvPtr,
		logf:       func(string, ...any) {},
	}

	// wmNCCalcSize maximized with work == monitor triggers 1px bottom strip.
	st.zoomed = true
	st.monitor.RcWork = st.monitor.RcMonitor
	var rc Rect
	if ret := h.wndProc(h.hwnd, wmNCCalcSize, 1, uintptr(unsafe.Pointer(&rc))); ret != 0 || rc.Bottom != st.monitor.RcMonitor.Bottom-1 {
		t.Fatalf("wmNCCalcSize ret=%d rc=%+v", ret, rc)
	}
	// wmNCCalcSize with wParam==0 falls through to DefWindowProc (99).
	if ret := h.wndProc(h.hwnd, wmNCCalcSize, 0, 0); ret != 99 {
		t.Fatalf("wmNCCalcSize(0) ret=%d, want 99", ret)
	}

	if ret := h.wndProc(h.hwnd, wmNCActivate, 1, 0); ret != 99 {
		t.Fatalf("wmNCActivate ret=%d", ret)
	}
	st.asyncLeftDown = true
	h.wndProc(h.hwnd, wmStartNCHit, htCaption, 0)
	h.wndProc(h.hwnd, wmToggleFullscreen, 0, 0)
	h.wndProc(h.hwnd, wmDisplayChange, 0, 0)
	h.wndProc(h.hwnd, wmSetFullscreen, 0, 0)
	h.wndProc(h.hwnd, wmKeyDown, vkF11, 0)
	h.wndProc(h.hwnd, wmSysKeyDown, vkReturn, int32ToUintptr(1<<29))
	if ret := h.wndProc(h.hwnd, wmMenuChar, vkReturn, 0); ret != uintptr(mncClose)<<16 {
		t.Fatalf("wmMenuChar ret=0x%x", ret)
	}
	h.wndProc(h.hwnd, wmSize, sizeMinimized, 0)
	h.wndProc(h.hwnd, wmSize, 0, 0)
	h.wndProc(h.hwnd, wmMove, 0, 0)
	h.wndProc(h.hwnd, wmMoving, 0, 0)
	h.wndProc(h.hwnd, wmSetFocus, 0, 0)
	h.wndProc(h.hwnd, wmActivate, 1, 0)

	var mmi winMinMaxInfo
	h.wndProc(h.hwnd, wmGetMinMaxInfo, 0, uintptr(unsafe.Pointer(&mmi)))
	if mmi.MinTrackSize.X != 1200 || mmi.MinTrackSize.Y != 900 {
		t.Fatalf("MinTrackSize = %+v, want (1200, 900)", mmi.MinTrackSize)
	}

	// Timer timeout branch.
	h.opts.SmokeTest = true
	h.wndProc(h.hwnd, wmTimer, initTimerID, 0)
	if !errors.Is(h.initErr, ErrInitTimeout) {
		t.Fatalf("wmTimer initErr = %v, want ErrInitTimeout", h.initErr)
	}

	h.wndProc(h.hwnd, wmClose, 0, 0)
	h.fullscreen = true
	h.wndProc(h.hwnd, wmDestroy, 0, 0)
	if !st.quitCalled || h.fullscreen {
		t.Fatalf("wmDestroy quitCalled=%v fullscreen=%v", st.quitCalled, h.fullscreen)
	}
}

func int32ToUintptr(v int32) uintptr {
	return uintptr(uint32(v))
}

func TestRunInvalidAndWin32Helpers(t *testing.T) {
	if err := Run(Options{}); !errors.Is(err, ErrInvalidOptions) {
		t.Fatalf("Run(empty) err = %v, want ErrInvalidOptions", err)
	}
	ops := defaultWin32Ops()
	if ops.coInit == nil || ops.createWindow == nil || ops.defWindowProc == nil || ops.createEnv == nil {
		t.Fatalf("defaultWin32Ops returned nil callbacks")
	}
	if err := createWebViewEnvironment(`C:\nonexistent\missing.dll`, t.TempDir(), 0); err == nil {
		t.Fatalf("expected error loading nonexistent WebView2 DLL")
	}
}

func TestConfigureControllerAndWebViewWarnings(t *testing.T) {
	var pinner runtime.Pinner
	defer pinner.Unpin()

	st := newFakeState()
	noop := syscall.NewCallback(func(_ uintptr) uintptr { return 1 })
	failHR := syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultPointer })
	failHR3 := syscall.NewCallback(func(_, _, _ uintptr) uintptr { return hresultPointer })
	failHR4 := syscall.NewCallback(func(_, _, _, _ uintptr) uintptr { return hresultPointer })

	badWV, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		1:                            noop,
		2:                            noop,
		wvSlotGetSettings:            failHR,
		wvSlotNavigate:               failHR,
		wvSlotAddNavigationCompleted: failHR3,
		wvSlotAddScriptOnDocCreated:  failHR3,
		wvSlotAddWebMessageReceived:  failHR3,
	})
	badCtrl, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		0:                                syscall.NewCallback(func(_, _, out uintptr) uintptr { *(*uintptr)(nativePtr(out)) = 0; return hresultNoInterface }),
		1:                                noop,
		2:                                noop,
		ctrlSlotPutIsVisible:             failHR,
		ctrlSlotPutBounds:                failHR,
		ctrlSlotMoveFocus:                failHR,
		ctrlSlotAddAcceleratorKeyPressed: failHR3,
		ctrlSlotGetCoreWebView2:          syscall.NewCallback(func(_, out uintptr) uintptr { *(*uintptr)(nativePtr(out)) = badWV; return hresultOK }),
	})
	badEnv, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		1:                       noop,
		2:                       noop,
		envSlotCreateController: failHR4,
	})

	h := &webViewHost{
		opts:       Options{URL: "http://127.0.0.1", BootScript: "void 0;", Width: 800, Height: 600},
		ops:        st.ops,
		hwnd:       0x1234,
		logf:       func(string, ...any) {},
		navHandler: newCOMHandler(&pinner, iidNavigationCompleted, noop),
	}
	h.onEnvCreated(0, hresultOK, badEnv)
	if h.initErr == nil {
		t.Fatalf("expected envCreateController error")
	}
	h.initErr = nil
	h.onControllerCreated(0, hresultOK, badCtrl)
	if h.initErr == nil {
		t.Fatalf("expected Navigate error")
	}

	// getCoreWebView2 failure path.
	noWVCtrl, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		0:                                syscall.NewCallback(func(_, _, out uintptr) uintptr { *(*uintptr)(nativePtr(out)) = 0; return hresultNoInterface }),
		1:                                noop,
		2:                                noop,
		ctrlSlotAddAcceleratorKeyPressed: failHR3,
		ctrlSlotGetCoreWebView2:          failHR,
	})
	h.initErr = nil
	h.onControllerCreated(0, hresultOK, noWVCtrl)
	if h.initErr == nil {
		t.Fatalf("expected get_CoreWebView2 error")
	}

	// Accelerator error HRESULT branch.
	badAccelArgs, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		accelArgsSlotGetKeyEventKind:   failHR,
		accelArgsSlotGetVirtualKey:     failHR,
		accelArgsSlotGetKeyEventLParam: failHR,
	})
	if hr := h.onAcceleratorKey(0, 0, badAccelArgs); hr != hresultOK {
		t.Fatalf("onAcceleratorKey hr = 0x%x", hr)
	}

	// applyFullscreenMonitorBounds when getMonitorInfo fails.
	st.hasMonitor = false
	h.ops = st.ops
	h.applyFullscreenMonitorBounds(false)
}
