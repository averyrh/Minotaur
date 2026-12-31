// Code vendored from Personal Code Library (pcl).
// Entry: windows/chromiumapp@1.0.0 (36720e4f)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package chromiumapp

import (
	"errors"
	"fmt"
	"reflect"
	"testing"
)

func TestWebView2ArchSubdir(t *testing.T) {
	cases := []struct {
		goarch string
		want   string
	}{
		{"arm64", "arm64"},
		{"386", "x86"},
		{"amd64", "x64"},
		{"unknown", "x64"},
		{"", "x64"},
	}
	for _, tc := range cases {
		if got := WebView2ArchSubdir(tc.goarch); got != tc.want {
			t.Errorf("WebView2ArchSubdir(%q) = %q, want %q", tc.goarch, got, tc.want)
		}
	}
}

func TestBuildAppArgs(t *testing.T) {
	t.Run("defaults", func(t *testing.T) {
		got, err := BuildAppArgs(LaunchOptions{URL: "http://127.0.0.1:8080"})
		if err != nil {
			t.Fatalf("BuildAppArgs returned error: %v", err)
		}
		want := []string{
			"--app=http://127.0.0.1:8080",
			"--window-size=1280,800",
			"--no-first-run",
			"--no-default-browser-check",
			"--disable-background-mode",
			"--disable-extensions",
		}
		if !reflect.DeepEqual(got, want) {
			t.Fatalf("BuildAppArgs = %v, want %v", got, want)
		}
	})

	t.Run("all options", func(t *testing.T) {
		got, err := BuildAppArgs(LaunchOptions{
			URL:        "https://example.com",
			ProfileDir: `C:\tmp\profile`,
			Width:      1024,
			Height:     768,
			ExtraArgs:  []string{"--disable-gpu", "--kiosk"},
		})
		if err != nil {
			t.Fatalf("BuildAppArgs returned error: %v", err)
		}
		want := []string{
			"--app=https://example.com",
			`--user-data-dir=C:\tmp\profile`,
			"--window-size=1024,768",
			"--no-first-run",
			"--no-default-browser-check",
			"--disable-background-mode",
			"--disable-extensions",
			"--disable-gpu",
			"--kiosk",
		}
		if !reflect.DeepEqual(got, want) {
			t.Fatalf("BuildAppArgs = %v, want %v", got, want)
		}
	})

	t.Run("invalid options", func(t *testing.T) {
		badCases := []struct {
			name string
			opts LaunchOptions
		}{
			{"empty URL", LaunchOptions{}},
			{"whitespace URL", LaunchOptions{URL: "   "}},
			{"negative width", LaunchOptions{URL: "http://localhost", Width: -1}},
			{"negative height", LaunchOptions{URL: "http://localhost", Height: -1}},
		}
		for _, tc := range badCases {
			t.Run(tc.name, func(t *testing.T) {
				if _, err := BuildAppArgs(tc.opts); !errors.Is(err, ErrInvalidOptions) {
					t.Fatalf("BuildAppArgs(%+v) error = %v, want ErrInvalidOptions", tc.opts, err)
				}
			})
		}
	})
}

func ExampleBuildAppArgs() {
	args, err := BuildAppArgs(LaunchOptions{
		URL:    "http://127.0.0.1:8080",
		Width:  1024,
		Height: 768,
	})
	if err != nil {
		fmt.Println("error:", err)
		return
	}
	for _, arg := range args {
		fmt.Println(arg)
	}
	// Output:
	// --app=http://127.0.0.1:8080
	// --window-size=1024,768
	// --no-first-run
	// --no-default-browser-check
	// --disable-background-mode
	// --disable-extensions
}
