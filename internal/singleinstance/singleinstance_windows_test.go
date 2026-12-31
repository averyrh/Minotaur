//go:build windows

// Code vendored from Personal Code Library (pcl).
// Entry: windows/singleinstance@1.0.0 (ea358355)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package singleinstance

import (
	"errors"
	"fmt"
	"os"
	"sync/atomic"
	"syscall"
	"testing"
)

var testMutexSeq atomic.Uint64

func uniqueMutexName(prefix string) string {
	n := testMutexSeq.Add(1)
	return fmt.Sprintf(`Local\pcl_singleinstance_test_%s_%d_%d`, prefix, os.Getpid(), n)
}

func TestAcquireDuplicateCloseReacquire(t *testing.T) {
	name := uniqueMutexName("lifecycle")

	g1, exists, err := Acquire(name)
	if err != nil {
		t.Fatalf("first Acquire failed: %v", err)
	}
	if exists {
		t.Fatal("first Acquire unexpectedly reported already exists")
	}
	if g1 == nil {
		t.Fatal("first Acquire returned nil Guard")
	}

	g2, exists, err := Acquire(name)
	if err != nil {
		t.Fatalf("second Acquire failed: %v", err)
	}
	if !exists {
		t.Fatal("second Acquire expected already exists = true")
	}
	if g2 != nil {
		t.Fatal("second Acquire expected nil Guard")
	}

	if err := g1.Close(); err != nil {
		t.Fatalf("first Close failed: %v", err)
	}
	if err := g1.Close(); err != nil {
		t.Fatalf("second Close failed: %v", err)
	}

	g3, exists, err := Acquire(name)
	if err != nil {
		t.Fatalf("re-Acquire failed: %v", err)
	}
	if exists || g3 == nil {
		t.Fatalf("re-Acquire got (guard=%v, exists=%v), want (non-nil, false)", g3, exists)
	}
	if err := g3.Close(); err != nil {
		t.Fatalf("g3.Close failed: %v", err)
	}
}

func TestAcquireInvalidNames(t *testing.T) {
	if _, _, err := Acquire(""); !errors.Is(err, ErrEmptyName) {
		t.Fatalf("Acquire empty got %v, want %v", err, ErrEmptyName)
	}
	if _, _, err := Acquire("Local\\bad\x00name"); err == nil {
		t.Fatal("Acquire with embedded NUL succeeded, want error")
	}
}

func TestGuardCloseNilAndNilCloseFn(t *testing.T) {
	var g *Guard
	if err := g.Close(); err != nil {
		t.Fatalf("nil Guard.Close failed: %v", err)
	}
	g2 := &Guard{handle: 1}
	if err := g2.Close(); err != nil {
		t.Fatalf("Guard with nil closeFn failed: %v", err)
	}
}

func TestAcquireWithOpsBranches(t *testing.T) {
	sentinel := errors.New("create mutex failed")
	opsErr := winOps{
		createMutex: func(*uint16) (syscall.Handle, error) {
			return 0, sentinel
		},
	}
	if _, _, err := acquireWithOps("Local\\err", opsErr); !errors.Is(err, sentinel) {
		t.Fatalf("got err %v, want %v", err, sentinel)
	}

	var closedHandle syscall.Handle
	opsDup := winOps{
		createMutex: func(*uint16) (syscall.Handle, error) {
			return 42, syscall.ERROR_ALREADY_EXISTS
		},
		closeHandle: func(h syscall.Handle) error {
			closedHandle = h
			return nil
		},
	}
	g, exists, err := acquireWithOps("Local\\dup", opsDup)
	if err != nil || !exists || g != nil {
		t.Fatalf("got (%v, %v, %v), want (nil, true, nil)", g, exists, err)
	}
	if closedHandle != 42 {
		t.Fatalf("closed handle = %d, want 42", closedHandle)
	}
}

func TestFocusWindowEmptyAndInvalid(t *testing.T) {
	if FocusWindow("", "") {
		t.Fatal("FocusWindow empty args returned true")
	}
	if FocusWindow("bad\x00class", "") {
		t.Fatal("FocusWindow invalid className returned true")
	}
	if FocusWindow("", "bad\x00title") {
		t.Fatal("FocusWindow invalid windowTitle returned true")
	}
	missingClass := fmt.Sprintf("PCL_SingleInstance_Missing_%d", os.Getpid())
	if FocusWindow(missingClass, "") {
		t.Fatal("FocusWindow for missing class returned true")
	}
}

func TestFocusWindowWithOps(t *testing.T) {
	t.Run("missing", func(t *testing.T) {
		var iconicCalled, showCalled, fgCalled bool
		ops := winOps{
			findWindow:          func(_, _ *uint16) uintptr { return 0 },
			isIconic:            func(uintptr) bool { iconicCalled = true; return false },
			showWindow:          func(_, _ uintptr) { showCalled = true },
			setForegroundWindow: func(uintptr) { fgCalled = true },
		}
		if focusWindowWithOps("cls", "title", ops) {
			t.Fatal("expected false for missing window")
		}
		if iconicCalled || showCalled || fgCalled {
			t.Fatal("unexpected calls for missing window")
		}
	})

	t.Run("iconic", func(t *testing.T) {
		var gotCmd uintptr
		var gotClass, gotTitle *uint16
		var fgHWND uintptr
		ops := winOps{
			findWindow: func(cls, title *uint16) uintptr {
				gotClass, gotTitle = cls, title
				return 101
			},
			isIconic:            func(hwnd uintptr) bool { return hwnd == 101 },
			showWindow:          func(hwnd, cmd uintptr) { gotCmd = cmd },
			setForegroundWindow: func(hwnd uintptr) { fgHWND = hwnd },
		}
		if !focusWindowWithOps("cls", "title", ops) {
			t.Fatal("expected true for iconic window")
		}
		if gotClass == nil || gotTitle == nil {
			t.Fatal("expected non-nil class and title pointers")
		}
		if gotCmd != swRestore {
			t.Fatalf("showWindow cmd = %d, want %d", gotCmd, swRestore)
		}
		if fgHWND != 101 {
			t.Fatalf("setForegroundWindow hwnd = %d, want 101", fgHWND)
		}
	})

	t.Run("non-iconic title only", func(t *testing.T) {
		var showCalled bool
		var gotClass, gotTitle *uint16
		var fgHWND uintptr
		ops := winOps{
			findWindow: func(cls, title *uint16) uintptr {
				gotClass, gotTitle = cls, title
				return 202
			},
			isIconic:            func(uintptr) bool { return false },
			showWindow:          func(_, _ uintptr) { showCalled = true },
			setForegroundWindow: func(hwnd uintptr) { fgHWND = hwnd },
		}
		if !focusWindowWithOps("", "OnlyTitle", ops) {
			t.Fatal("expected true for non-iconic window")
		}
		if gotClass != nil || gotTitle == nil {
			t.Fatal("expected nil class and non-nil title pointer")
		}
		if showCalled {
			t.Fatal("showWindow must not be called for non-iconic window")
		}
		if fgHWND != 202 {
			t.Fatalf("setForegroundWindow hwnd = %d, want 202", fgHWND)
		}
	})
}

func ExampleAcquire() {
	name := fmt.Sprintf(`Local\pcl_singleinstance_example_%d`, os.Getpid())
	guard, alreadyRunning, err := Acquire(name)
	if err != nil {
		fmt.Println("error:", err)
		return
	}
	if alreadyRunning {
		fmt.Println("already running")
		return
	}
	defer func() { _ = guard.Close() }()
	fmt.Println("acquired:", guard != nil)
	// Output:
	// acquired: true
}
