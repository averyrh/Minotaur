//go:build windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/webview2@1.0.0 (869db3f6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package webview2

import (
	"runtime"
	"sync/atomic"
	"syscall"
	"testing"
	"unsafe"
)

type fakeCOMObj struct {
	vtbl *[40]uintptr
}

func newFakeCOMObj(pinner *runtime.Pinner, slots map[int]uintptr) (uintptr, *fakeCOMObj) {
	vtbl := &[40]uintptr{}
	for idx, fn := range slots {
		vtbl[idx] = fn
	}
	obj := &fakeCOMObj{vtbl: vtbl}
	pinner.Pin(vtbl)
	pinner.Pin(obj)
	return uintptr(unsafe.Pointer(obj)), obj
}

func TestCOMHandlerIUnknown(t *testing.T) {
	var pinner runtime.Pinner
	defer pinner.Unpin()

	invoke := syscall.NewCallback(func(_, _, _ uintptr) uintptr { return hresultOK })
	h := newCOMHandler(&pinner, iidEnvCompleted, invoke)
	ptr := uintptr(unsafe.Pointer(h))

	if got := comAddRef(0); got != 0 {
		t.Fatalf("comAddRef(0) = %d", got)
	}
	if got := comRelease(0); got != 0 {
		t.Fatalf("comRelease(0) = %d", got)
	}
	if _, hr := comQueryInterface(0, &iidIUnknown); hr != hresultPointer {
		t.Fatalf("comQueryInterface(0) hr = 0x%x", hr)
	}

	if refs := comAddRef(ptr); refs != 2 {
		t.Fatalf("AddRef = %d, want 2", refs)
	}
	out, hr := comQueryInterface(ptr, &iidEnvCompleted)
	if hr != hresultOK || out != ptr {
		t.Fatalf("QI(iidEnvCompleted) = (0x%x, 0x%x)", out, hr)
	}
	if out2, hr2 := comQueryInterface(ptr, &iidIUnknown); hr2 != hresultOK || out2 != ptr {
		t.Fatalf("QI(iidIUnknown) = (0x%x, 0x%x)", out2, hr2)
	}
	if out3, hr3 := comQueryInterface(ptr, &iidController2); hr3 != hresultNoInterface || out3 != 0 {
		t.Fatalf("QI(unknown) = (0x%x, 0x%x)", out3, hr3)
	}
	qiNullOut, _, _ := syscall.SyscallN(comVtbl(ptr, 0), ptr, uintptr(unsafe.Pointer(&iidIUnknown)), 0)
	if qiNullOut != hresultPointer {
		t.Fatalf("QI(null ppv) = 0x%x, want 0x%x", qiNullOut, hresultPointer)
	}
	var nullOut uintptr
	qiNullIID, _, _ := syscall.SyscallN(comVtbl(ptr, 0), ptr, 0, uintptr(unsafe.Pointer(&nullOut)))
	if qiNullIID != hresultNoInterface || nullOut != 0 {
		t.Fatalf("QI(null iid) = (0x%x, 0x%x)", nullOut, qiNullIID)
	}
	if refs := comRelease(ptr); refs != 3 {
		t.Fatalf("Release = %d, want 3", refs)
	}
}

func TestFakeCOMVtableWrappers(t *testing.T) {
	var pinner runtime.Pinner
	defer pinner.Unpin()

	var (
		envCreated   atomic.Int32
		visibleVal   atomic.Int32
		boundsCalled atomic.Int32
		focusCalled  atomic.Int32
		accelCalled  atomic.Int32
		posCalled    atomic.Int32
		closeCalled  atomic.Int32
		bgPacked     atomic.Uintptr
		settingsBits atomic.Int32
		navCalled    atomic.Int32
		scriptCalled atomic.Int32
		msgPosted    atomic.Int32
		msgEvtAdded  atomic.Int32
		navEvtAdded  atomic.Int32
		handledVal   atomic.Int32
	)

	noop := syscall.NewCallback(func(_ uintptr) uintptr { return 1 })
	fakeWVPtr, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		1: noop,
		2: noop,
		wvSlotGetSettings: syscall.NewCallback(func(_, outPtr uintptr) uintptr {
			sPtr, _ := newFakeCOMObj(&pinner, map[int]uintptr{
				1:                                  noop,
				2:                                  noop,
				settingsSlotPutIsWebMessageEnabled: syscall.NewCallback(func(_, v uintptr) uintptr { settingsBits.Add(int32(v)); return hresultOK }),
				settingsSlotPutIsStatusBarEnabled:  syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
				settingsSlotPutAreDevToolsEnabled:  syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
				settingsSlotPutAreDefaultContextMenusEnable: syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
				settingsSlotPutIsZoomControlEnabled:         syscall.NewCallback(func(_, _ uintptr) uintptr { return hresultOK }),
			})
			*(*uintptr)(nativePtr(outPtr)) = sPtr
			return hresultOK
		}),
		wvSlotNavigate: syscall.NewCallback(func(_, _ uintptr) uintptr { navCalled.Add(1); return hresultOK }),
		wvSlotAddNavigationCompleted: syscall.NewCallback(func(_, _, tokenPtr uintptr) uintptr {
			navEvtAdded.Add(1)
			*(*int64)(nativePtr(tokenPtr)) = 7
			return hresultOK
		}),
		wvSlotAddScriptOnDocCreated:  syscall.NewCallback(func(_, _, _ uintptr) uintptr { scriptCalled.Add(1); return hresultOK }),
		wvSlotPostWebMessageAsString: syscall.NewCallback(func(_, _ uintptr) uintptr { msgPosted.Add(1); return hresultOK }),
		wvSlotAddWebMessageReceived: syscall.NewCallback(func(_, _, tokenPtr uintptr) uintptr {
			msgEvtAdded.Add(1)
			*(*int64)(nativePtr(tokenPtr)) = 9
			return hresultOK
		}),
	})

	ctrlPtr, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		1:                                  noop,
		2:                                  noop,
		ctrlSlotPutIsVisible:               syscall.NewCallback(func(_, v uintptr) uintptr { visibleVal.Store(int32(v)); return hresultOK }),
		ctrlSlotPutBounds:                  syscall.NewCallback(func(_, _ uintptr) uintptr { boundsCalled.Add(1); return hresultOK }),
		ctrlSlotMoveFocus:                  syscall.NewCallback(func(_, _ uintptr) uintptr { focusCalled.Add(1); return hresultOK }),
		ctrlSlotAddAcceleratorKeyPressed:   syscall.NewCallback(func(_, _, tok uintptr) uintptr { accelCalled.Add(1); *(*int64)(nativePtr(tok)) = 5; return hresultOK }),
		ctrlSlotNotifyParentPosChange:      syscall.NewCallback(func(_ uintptr) uintptr { posCalled.Add(1); return hresultOK }),
		ctrlSlotClose:                      syscall.NewCallback(func(_ uintptr) uintptr { closeCalled.Add(1); return hresultOK }),
		ctrlSlotGetCoreWebView2:            syscall.NewCallback(func(_, out uintptr) uintptr { *(*uintptr)(nativePtr(out)) = fakeWVPtr; return hresultOK }),
		ctrl2SlotPutDefaultBackgroundColor: syscall.NewCallback(func(_, packed uintptr) uintptr { bgPacked.Store(packed); return hresultOK }),
	})

	envPtr, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		envSlotCreateController: syscall.NewCallback(func(_, _, _ uintptr) uintptr { envCreated.Add(1); return hresultOK }),
	})

	if hr := envCreateController(envPtr, 1, 2); hr != hresultOK || envCreated.Load() != 1 {
		t.Fatalf("envCreateController failed: hr=0x%x", hr)
	}
	if hr := ctrlPutIsVisible(ctrlPtr, true); hr != hresultOK || visibleVal.Load() != 1 {
		t.Fatalf("ctrlPutIsVisible failed: hr=0x%x", hr)
	}
	if hr := ctrlPutBounds(ctrlPtr, Rect{0, 0, 800, 600}); hr != hresultOK || boundsCalled.Load() != 1 {
		t.Fatalf("ctrlPutBounds failed: hr=0x%x", hr)
	}
	if hr := ctrlMoveFocus(ctrlPtr, 0); hr != hresultOK || focusCalled.Load() != 1 {
		t.Fatalf("ctrlMoveFocus failed: hr=0x%x", hr)
	}
	if tok, hr := ctrlAddAcceleratorKeyPressed(ctrlPtr, 0); hr != hresultOK || tok != 5 || accelCalled.Load() != 1 {
		t.Fatalf("ctrlAddAcceleratorKeyPressed failed: tok=%d hr=0x%x", tok, hr)
	}
	if hr := ctrlNotifyParentPositionChanged(ctrlPtr); hr != hresultOK || posCalled.Load() != 1 {
		t.Fatalf("ctrlNotifyParentPositionChanged failed")
	}
	if hr := ctrlClose(ctrlPtr); hr != hresultOK || closeCalled.Load() != 1 {
		t.Fatalf("ctrlClose failed")
	}
	wv, hr := ctrlGetCoreWebView2(ctrlPtr)
	if hr != hresultOK || wv != fakeWVPtr {
		t.Fatalf("ctrlGetCoreWebView2 failed: hr=0x%x", hr)
	}
	if hr := ctrl2PutDefaultBackgroundColor(ctrlPtr, Color{R: 0x11, G: 0x22, B: 0x33}); hr != hresultOK || bgPacked.Load() != 0x00332211FF {
		t.Fatalf("ctrl2PutDefaultBackgroundColor = 0x%x, hr=0x%x", bgPacked.Load(), hr)
	}
	settings, hr := wvGetSettings(wv)
	if hr != hresultOK || settings == 0 {
		t.Fatalf("wvGetSettings failed")
	}
	settingsPutBool(settings, settingsSlotPutIsWebMessageEnabled, true)
	settingsPutBool(settings, settingsSlotPutIsStatusBarEnabled, false)
	if settingsBits.Load() != 1 {
		t.Fatalf("settingsPutBool did not record true")
	}
	if hr := wvNavigate(wv, "http://127.0.0.1"); hr != hresultOK || navCalled.Load() != 1 {
		t.Fatalf("wvNavigate failed")
	}
	if hr := wvNavigate(wv, "bad\x00url"); hr != hresultPointer {
		t.Fatalf("wvNavigate(nul) = 0x%x", hr)
	}
	if tok, hr := wvAddNavigationCompleted(wv, 0); hr != hresultOK || tok != 7 || navEvtAdded.Load() != 1 {
		t.Fatalf("wvAddNavigationCompleted failed")
	}
	if hr := wvAddScriptToExecuteOnDocumentCreated(wv, "1"); hr != hresultOK || scriptCalled.Load() != 1 {
		t.Fatalf("wvAddScriptToExecuteOnDocumentCreated failed")
	}
	if hr := wvAddScriptToExecuteOnDocumentCreated(wv, "bad\x00js"); hr != hresultPointer {
		t.Fatalf("wvAddScriptToExecuteOnDocumentCreated(nul) = 0x%x", hr)
	}
	if hr := wvPostWebMessageAsString(wv, "hi"); hr != hresultOK || msgPosted.Load() != 1 {
		t.Fatalf("wvPostWebMessageAsString failed")
	}
	if hr := wvPostWebMessageAsString(wv, "bad\x00msg"); hr != hresultPointer {
		t.Fatalf("wvPostWebMessageAsString(nul) = 0x%x", hr)
	}
	if tok, hr := wvAddWebMessageReceived(wv, 0); hr != hresultOK || tok != 9 || msgEvtAdded.Load() != 1 {
		t.Fatalf("wvAddWebMessageReceived failed")
	}

	accelArgsPtr, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		accelArgsSlotGetKeyEventKind:   syscall.NewCallback(func(_, out uintptr) uintptr { *(*uint32)(nativePtr(out)) = keyEventKindKeyDown; return hresultOK }),
		accelArgsSlotGetVirtualKey:     syscall.NewCallback(func(_, out uintptr) uintptr { *(*uint32)(nativePtr(out)) = vkF11; return hresultOK }),
		accelArgsSlotGetKeyEventLParam: syscall.NewCallback(func(_, out uintptr) uintptr { *(*int32)(nativePtr(out)) = 42; return hresultOK }),
		accelArgsSlotPutHandled:        syscall.NewCallback(func(_, v uintptr) uintptr { handledVal.Store(int32(v)); return hresultOK }),
	})
	if kind, hr := accelArgsGetKeyEventKind(accelArgsPtr); hr != hresultOK || kind != keyEventKindKeyDown {
		t.Fatalf("accelArgsGetKeyEventKind = (%d, 0x%x)", kind, hr)
	}
	if vk, hr := accelArgsGetVirtualKey(accelArgsPtr); hr != hresultOK || vk != vkF11 {
		t.Fatalf("accelArgsGetVirtualKey = (%d, 0x%x)", vk, hr)
	}
	if lp, hr := accelArgsGetKeyEventLParam(accelArgsPtr); hr != hresultOK || lp != 42 {
		t.Fatalf("accelArgsGetKeyEventLParam = (%d, 0x%x)", lp, hr)
	}
	if hr := accelArgsPutHandled(accelArgsPtr, true); hr != hresultOK || handledVal.Load() != 1 {
		t.Fatalf("accelArgsPutHandled failed")
	}

	navArgsPtr, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		navArgsSlotGetIsSuccess:      syscall.NewCallback(func(_, out uintptr) uintptr { *(*int32)(nativePtr(out)) = 1; return hresultOK }),
		navArgsSlotGetWebErrorStatus: syscall.NewCallback(func(_, out uintptr) uintptr { *(*int32)(nativePtr(out)) = 3; return hresultOK }),
	})
	if ok, hr := navArgsGetIsSuccess(navArgsPtr); hr != hresultOK || !ok {
		t.Fatalf("navArgsGetIsSuccess = (%v, 0x%x)", ok, hr)
	}
	if status, hr := navArgsGetWebErrorStatus(navArgsPtr); hr != hresultOK || status != 3 {
		t.Fatalf("navArgsGetWebErrorStatus = (%d, 0x%x)", status, hr)
	}

	emptyMsgArgs, _ := newFakeCOMObj(&pinner, map[int]uintptr{
		webMsgArgsSlotTryGetString: syscall.NewCallback(func(_, out uintptr) uintptr { *(*uintptr)(nativePtr(out)) = 0; return hresultPointer }),
	})
	if s, hr := webMsgArgsTryGetString(emptyMsgArgs); s != "" || hr != hresultPointer {
		t.Fatalf("webMsgArgsTryGetString(err) = (%q, 0x%x)", s, hr)
	}

	if got := utf16PtrToString(0); got != "" {
		t.Fatalf("utf16PtrToString(0) = %q", got)
	}
	u16, err := syscall.UTF16FromString("webview2-ok")
	if err != nil {
		t.Fatal(err)
	}
	if got := utf16PtrToString(uintptr(unsafe.Pointer(&u16[0]))); got != "webview2-ok" {
		t.Fatalf("utf16PtrToString = %q", got)
	}

	if hr := markTaskbarFullscreen(0, false); hr != hresultPointer {
		t.Fatalf("markTaskbarFullscreen(0, false) = 0x%x, want 0x%x", hr, hresultPointer)
	}
}
