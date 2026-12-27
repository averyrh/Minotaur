// Command minotaur-desktop launches Minotaur as a standalone desktop
// application window with no terminal window or browser chrome.
package main

import (
	"flag"
	"fmt"
	"os"

	"minotaur/internal/desktop"
	"minotaur/internal/game"
	"minotaur/internal/maze"
	"minotaur/internal/web"
)

func main() {
	addr := flag.String("addr", "", "Preferred loopback listen address (defaults to 127.0.0.1:48273 with ephemeral fallback)")
	debug := flag.Bool("debug", false, "Enable WebView2 DevTools and default context menus")
	appMode := flag.Bool("app-mode", false, "Force Edge/Chrome --app= fallback instead of WebView2")
	smokeTest := flag.Bool("smoke-test", false, "Verify WebView2 loads the app and exit automatically")
	smokeLog := flag.String("smoke-log", "", "Optional log file path for diagnostic output")
	flag.Parse()

	opts := desktop.Options{
		PreferredAddr: *addr,
		Debug:         *debug,
		ForceAppMode:  *appMode,
		SmokeTest:     *smokeTest,
		SmokeLogPath:  *smokeLog,
		Handler:       web.NewServer(maze.DefaultRegistry, game.NewStore(64)),
	}

	if err := desktop.Run(opts); err != nil {
		fmt.Fprintf(os.Stderr, "minotaur-desktop: %v\n", err)
		os.Exit(1)
	}
}
