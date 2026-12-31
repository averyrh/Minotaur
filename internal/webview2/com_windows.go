//go:build windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/webview2@1.0.0 (869db3f6)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package webview2

import (
	"runtime"
	"sync/atomic"
	"syscall"
	"unsafe"
)

// winGUID matches Windows GUID layout.
type winGUID struct {
	Data1 uint32
	Data2 uint16
	Data3 uint16
	Data4 [8]byte
}

const (
	hresultOK          uintptr = 0x00000000
	hresultNoInterface uintptr = 0x80004002
	hresultPointer     uintptr = 0x80004003
)

var (
	iidIUnknown = winGUID{
		0x00000000, 0x0000, 0x0000,
		[8]byte{0xC0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46},
	}
	iidEnvCompleted = winGUID{
		0x4E8A3389, 0xC9D8, 0x4BD2,
		[8]byte{0xB6, 0xB5, 0x12, 0x4F, 0xEE, 0x6C, 0xC1, 0x4D},
	}
	iidControllerCompleted = winGUID{
		0x6C4819F3, 0xC9B7, 0x4260,
		[8]byte{0x81, 0x27, 0xC9, 0xF5, 0xBD, 0xE7, 0xF6, 0x8C},
	}
	iidNavigationCompleted = winGUID{
		0xD33A35BF, 0x1C49, 0x4F98,
		[8]byte{0x93, 0xAB, 0x00, 0x6E, 0x05, 0x33, 0xFE, 0x1C},
	}
	iidController2 = winGUID{
		0xC979903E, 0xD4CA, 0x4228,
		[8]byte{0x92, 0xEB, 0x47, 0xEE, 0x3F, 0xA9, 0x6E, 0xAB},
	}
	iidWebMessageReceived = winGUID{
		0x57213F19, 0x00E6, 0x49FA,
		[8]byte{0x8E, 0x07, 0x89, 0x8E, 0xA0, 0x1E, 0xCB, 0xD2},
	}
	iidAcceleratorKeyPressed = winGUID{
		0xB29C7E28, 0xFA79, 0x41A8,
		[8]byte{0x8E, 0x44, 0x65, 0x81, 0x1C, 0x76, 0xDC, 0xB2},
	}
	clsidTaskbarList = winGUID{
		0x56FDF344, 0xFD6D, 0x11D0,
		[8]byte{0x95, 0x8A, 0x00, 0x60, 0x97, 0xC9, 0xA0, 0x90},
	}
	iidTaskbarList2 = winGUID{
		0x602D4995, 0xB13A, 0x429B,
		[8]byte{0xA6, 0x6E, 0x19, 0x35, 0xE4, 0x4F, 0x43, 0x17},
	}
)

// ICoreWebView2Environment vtable slots (after IUnknown 0..2).
const envSlotCreateController = 3

// ICoreWebView2Controller vtable slots (after IUnknown 0..2).
const (
	ctrlSlotPutIsVisible             = 4
	ctrlSlotPutBounds                = 6
	ctrlSlotMoveFocus                = 12
	ctrlSlotAddAcceleratorKeyPressed = 19
	ctrlSlotNotifyParentPosChange    = 23
	ctrlSlotClose                    = 24
	ctrlSlotGetCoreWebView2          = 25
)

// ICoreWebView2AcceleratorKeyPressedEventArgs vtable slots.
const (
	accelArgsSlotGetKeyEventKind   = 3
	accelArgsSlotGetVirtualKey     = 4
	accelArgsSlotGetKeyEventLParam = 5
	accelArgsSlotPutHandled        = 8
)

// ITaskbarList / ITaskbarList2 constants & vtable slots.
const (
	clsctxInprocServer                   = 0x1
	taskbarListSlotHrInit                = 3
	taskbarList2SlotMarkFullscreenWindow = 8
)

// ICoreWebView2Controller2 vtable slots.
const ctrl2SlotPutDefaultBackgroundColor = 27

// ICoreWebView2 vtable slots.
const (
	wvSlotGetSettings            = 3
	wvSlotNavigate               = 5
	wvSlotAddNavigationCompleted = 15
	wvSlotAddScriptOnDocCreated  = 27
	wvSlotPostWebMessageAsString = 33
	wvSlotAddWebMessageReceived  = 34
)

// ICoreWebView2Settings vtable slots.
const (
	settingsSlotPutIsWebMessageEnabled          = 6
	settingsSlotPutIsStatusBarEnabled           = 10
	settingsSlotPutAreDevToolsEnabled           = 12
	settingsSlotPutAreDefaultContextMenusEnable = 14
	settingsSlotPutIsZoomControlEnabled         = 18
)

// ICoreWebView2WebMessageReceivedEventArgs vtable slots.
const webMsgArgsSlotTryGetString = 5

// ICoreWebView2NavigationCompletedEventArgs vtable slots.
const (
	navArgsSlotGetIsSuccess      = 3
	navArgsSlotGetWebErrorStatus = 4
)

// nativePtr converts a native COM pointer passed as uintptr from a Win32/COM
// callback into an unsafe.Pointer without triggering go vet's unsafeptr check.
func nativePtr(p uintptr) unsafe.Pointer {
	return *(*unsafe.Pointer)(unsafe.Pointer(&p))
}

func comVtbl(obj uintptr, idx uintptr) uintptr {
	vtbl := *(*uintptr)(nativePtr(obj))
	return *(*uintptr)(nativePtr(vtbl + idx*unsafe.Sizeof(uintptr(0))))
}

func comAddRef(obj uintptr) uintptr {
	if obj == 0 {
		return 0
	}
	ret, _, _ := syscall.SyscallN(comVtbl(obj, 1), obj)
	return ret
}

func comRelease(obj uintptr) uintptr {
	if obj == 0 {
		return 0
	}
	ret, _, _ := syscall.SyscallN(comVtbl(obj, 2), obj)
	return ret
}

func comQueryInterface(obj uintptr, iid *winGUID) (uintptr, uintptr) {
	if obj == 0 {
		return 0, hresultPointer
	}
	var out uintptr
	hr, _, _ := syscall.SyscallN(comVtbl(obj, 0), obj, uintptr(unsafe.Pointer(iid)), uintptr(unsafe.Pointer(&out)))
	return out, hr
}

func envCreateController(env, hwnd, handler uintptr) uintptr {
	hr, _, _ := syscall.SyscallN(comVtbl(env, envSlotCreateController), env, hwnd, handler)
	return hr
}

func ctrlPutIsVisible(ctrl uintptr, visible bool) uintptr {
	var v uintptr
	if visible {
		v = 1
	}
	hr, _, _ := syscall.SyscallN(comVtbl(ctrl, ctrlSlotPutIsVisible), ctrl, v)
	return hr
}

func ctrlPutBounds(ctrl uintptr, rect Rect) uintptr {
	fn := comVtbl(ctrl, ctrlSlotPutBounds)
	switch runtime.GOARCH {
	case "amd64":
		hr, _, _ := syscall.SyscallN(fn, ctrl, uintptr(unsafe.Pointer(&rect)))
		return hr
	case "arm64":
		lo := uintptr(uint32(rect.Left)) | (uintptr(uint32(rect.Top)) << 32)
		hi := uintptr(uint32(rect.Right)) | (uintptr(uint32(rect.Bottom)) << 32)
		hr, _, _ := syscall.SyscallN(fn, ctrl, lo, hi)
		return hr
	default:
		hr, _, _ := syscall.SyscallN(fn, ctrl, uintptr(rect.Left), uintptr(rect.Top), uintptr(rect.Right), uintptr(rect.Bottom))
		return hr
	}
}

func ctrlMoveFocus(ctrl uintptr, reason uintptr) uintptr {
	hr, _, _ := syscall.SyscallN(comVtbl(ctrl, ctrlSlotMoveFocus), ctrl, reason)
	return hr
}

func ctrlAddAcceleratorKeyPressed(ctrl, handler uintptr) (int64, uintptr) {
	var token int64
	hr, _, _ := syscall.SyscallN(comVtbl(ctrl, ctrlSlotAddAcceleratorKeyPressed), ctrl, handler, uintptr(unsafe.Pointer(&token)))
	return token, hr
}

func accelArgsGetKeyEventKind(args uintptr) (uint32, uintptr) {
	var kind uint32
	hr, _, _ := syscall.SyscallN(comVtbl(args, accelArgsSlotGetKeyEventKind), args, uintptr(unsafe.Pointer(&kind)))
	return kind, hr
}

func accelArgsGetVirtualKey(args uintptr) (uint32, uintptr) {
	var vk uint32
	hr, _, _ := syscall.SyscallN(comVtbl(args, accelArgsSlotGetVirtualKey), args, uintptr(unsafe.Pointer(&vk)))
	return vk, hr
}

func accelArgsGetKeyEventLParam(args uintptr) (int32, uintptr) {
	var lParam int32
	hr, _, _ := syscall.SyscallN(comVtbl(args, accelArgsSlotGetKeyEventLParam), args, uintptr(unsafe.Pointer(&lParam)))
	return lParam, hr
}

func accelArgsPutHandled(args uintptr, handled bool) uintptr {
	var v uintptr
	if handled {
		v = 1
	}
	hr, _, _ := syscall.SyscallN(comVtbl(args, accelArgsSlotPutHandled), args, v)
	return hr
}

func markTaskbarFullscreen(hwnd uintptr, fullscreen bool) uintptr {
	if hwnd == 0 || procCoCreateInstance.Find() != nil {
		return hresultPointer
	}
	var tbl uintptr
	hr, _, _ := procCoCreateInstance.Call(
		uintptr(unsafe.Pointer(&clsidTaskbarList)),
		0,
		clsctxInprocServer,
		uintptr(unsafe.Pointer(&iidTaskbarList2)),
		uintptr(unsafe.Pointer(&tbl)),
	)
	if int32(hr) < 0 || tbl == 0 {
		return hr
	}
	defer comRelease(tbl)

	hrInit, _, _ := syscall.SyscallN(comVtbl(tbl, taskbarListSlotHrInit), tbl)
	if int32(hrInit) < 0 {
		return hrInit
	}
	var flag uintptr
	if fullscreen {
		flag = 1
	}
	hrMark, _, _ := syscall.SyscallN(comVtbl(tbl, taskbarList2SlotMarkFullscreenWindow), tbl, hwnd, flag)
	return hrMark
}

func ctrlNotifyParentPositionChanged(ctrl uintptr) uintptr {
	hr, _, _ := syscall.SyscallN(comVtbl(ctrl, ctrlSlotNotifyParentPosChange), ctrl)
	return hr
}

func ctrlClose(ctrl uintptr) uintptr {
	hr, _, _ := syscall.SyscallN(comVtbl(ctrl, ctrlSlotClose), ctrl)
	return hr
}

func ctrlGetCoreWebView2(ctrl uintptr) (uintptr, uintptr) {
	var wv uintptr
	hr, _, _ := syscall.SyscallN(comVtbl(ctrl, ctrlSlotGetCoreWebView2), ctrl, uintptr(unsafe.Pointer(&wv)))
	return wv, hr
}

func ctrl2PutDefaultBackgroundColor(ctrl2 uintptr, c Color) uintptr {
	// COREWEBVIEW2_COLOR is a 4-byte struct {A, R, G, B} passed by value.
	packed := uintptr(0xFF) | (uintptr(c.R) << 8) | (uintptr(c.G) << 16) | (uintptr(c.B) << 24)
	hr, _, _ := syscall.SyscallN(comVtbl(ctrl2, ctrl2SlotPutDefaultBackgroundColor), ctrl2, packed)
	return hr
}

func wvGetSettings(wv uintptr) (uintptr, uintptr) {
	var settings uintptr
	hr, _, _ := syscall.SyscallN(comVtbl(wv, wvSlotGetSettings), wv, uintptr(unsafe.Pointer(&settings)))
	return settings, hr
}

func wvNavigate(wv uintptr, url string) uintptr {
	u, err := syscall.UTF16PtrFromString(url)
	if err != nil {
		return hresultPointer
	}
	hr, _, _ := syscall.SyscallN(comVtbl(wv, wvSlotNavigate), wv, uintptr(unsafe.Pointer(u)))
	return hr
}

func wvAddNavigationCompleted(wv, handler uintptr) (int64, uintptr) {
	var token int64
	hr, _, _ := syscall.SyscallN(comVtbl(wv, wvSlotAddNavigationCompleted), wv, handler, uintptr(unsafe.Pointer(&token)))
	return token, hr
}

func wvAddScriptToExecuteOnDocumentCreated(wv uintptr, script string) uintptr {
	s, err := syscall.UTF16PtrFromString(script)
	if err != nil {
		return hresultPointer
	}
	hr, _, _ := syscall.SyscallN(comVtbl(wv, wvSlotAddScriptOnDocCreated), wv, uintptr(unsafe.Pointer(s)), 0)
	return hr
}

func wvPostWebMessageAsString(wv uintptr, msg string) uintptr {
	m, err := syscall.UTF16PtrFromString(msg)
	if err != nil {
		return hresultPointer
	}
	hr, _, _ := syscall.SyscallN(comVtbl(wv, wvSlotPostWebMessageAsString), wv, uintptr(unsafe.Pointer(m)))
	return hr
}

func wvAddWebMessageReceived(wv, handler uintptr) (int64, uintptr) {
	var token int64
	hr, _, _ := syscall.SyscallN(comVtbl(wv, wvSlotAddWebMessageReceived), wv, handler, uintptr(unsafe.Pointer(&token)))
	return token, hr
}

func webMsgArgsTryGetString(args uintptr) (string, uintptr) {
	var pwstr uintptr
	hr, _, _ := syscall.SyscallN(comVtbl(args, webMsgArgsSlotTryGetString), args, uintptr(unsafe.Pointer(&pwstr)))
	if int32(hr) < 0 || pwstr == 0 {
		return "", hr
	}
	defer procCoTaskMemFree.Call(pwstr)
	return utf16PtrToString(pwstr), hr
}

func utf16PtrToString(p uintptr) string {
	if p == 0 {
		return ""
	}
	const maxLen = 65536
	slice := unsafe.Slice((*uint16)(nativePtr(p)), maxLen)
	for i, v := range slice {
		if v == 0 {
			return syscall.UTF16ToString(slice[:i])
		}
	}
	return syscall.UTF16ToString(slice)
}

func settingsPutBool(settings, slot uintptr, val bool) uintptr {
	var v uintptr
	if val {
		v = 1
	}
	hr, _, _ := syscall.SyscallN(comVtbl(settings, slot), settings, v)
	return hr
}

func navArgsGetIsSuccess(args uintptr) (bool, uintptr) {
	var ok int32
	hr, _, _ := syscall.SyscallN(comVtbl(args, navArgsSlotGetIsSuccess), args, uintptr(unsafe.Pointer(&ok)))
	return ok != 0, hr
}

func navArgsGetWebErrorStatus(args uintptr) (int32, uintptr) {
	var status int32
	hr, _, _ := syscall.SyscallN(comVtbl(args, navArgsSlotGetWebErrorStatus), args, uintptr(unsafe.Pointer(&status)))
	return status, hr
}

type comHandler struct {
	vtbl     *[4]uintptr
	iid      winGUID
	refCount int32
}

func newCOMHandler(pinner *runtime.Pinner, iid winGUID, invokeFn uintptr) *comHandler {
	h := &comHandler{iid: iid, refCount: 1}
	vtbl := &[4]uintptr{}
	vtbl[0] = syscall.NewCallback(func(this, riidPtr, ppvPtr uintptr) uintptr {
		if ppvPtr == 0 {
			return hresultPointer
		}
		ppv := (*uintptr)(nativePtr(ppvPtr))
		if riidPtr == 0 {
			*ppv = 0
			return hresultNoInterface
		}
		riid := *(*winGUID)(nativePtr(riidPtr))
		if riid == iidIUnknown || riid == h.iid {
			*ppv = this
			atomic.AddInt32(&h.refCount, 1)
			return hresultOK
		}
		*ppv = 0
		return hresultNoInterface
	})
	vtbl[1] = syscall.NewCallback(func(_ uintptr) uintptr {
		return uintptr(atomic.AddInt32(&h.refCount, 1))
	})
	vtbl[2] = syscall.NewCallback(func(_ uintptr) uintptr {
		return uintptr(atomic.AddInt32(&h.refCount, -1))
	})
	vtbl[3] = invokeFn

	pinner.Pin(vtbl)
	h.vtbl = vtbl
	pinner.Pin(h)
	return h
}
