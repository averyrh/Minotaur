//go:build !windows

package desktop

import (
	"context"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"syscall"
)

// Run starts the embedded loopback server and opens the default browser on
// non-Windows platforms until interrupted.
func Run(opts Options) error {
	if err := opts.applyDefaults(); err != nil {
		return err
	}
	logf := newDesktopLogger(opts.SmokeLogPath)
	defer logf.Close()

	srv, err := startServer(opts.PreferredAddr, opts.Handler)
	if err != nil {
		return err
	}
	defer shutdownServer(srv)
	logf.Printf("server started url=%s", srv.URL())

	if opts.SmokeTest {
		return nil
	}

	var cmd *exec.Cmd
	if runtime.GOOS == "darwin" {
		cmd = exec.Command("open", srv.URL())
	} else {
		cmd = exec.Command("xdg-open", srv.URL())
	}
	_ = cmd.Start()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	<-ctx.Done()
	return nil
}
