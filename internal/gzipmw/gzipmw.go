// Code vendored from Personal Code Library (pcl).
// Entry: httpx/gzipmw@1.0.0 (c79b8b4f)
// Policy: editable-local-copy (check updates with `pcl diff` / `pcl sync`)

package gzipmw

import (
	"compress/gzip"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"path"
	"strconv"
	"strings"
	"sync"
)

var (
	// ErrNilHandler is returned by New when the wrapped http.Handler is nil.
	ErrNilHandler = errors.New("gzipmw: nil handler")

	// ErrInvalidLevel is returned by New when Options.Level is outside the
	// supported range (0 for default, or gzip.HuffmanOnly..gzip.BestCompression).
	ErrInvalidLevel = errors.New("gzipmw: invalid compression level")
)

// Options configures a gzip compression middleware constructed by New.
type Options struct {
	// Level specifies the gzip compression level. Zero selects
	// gzip.DefaultCompression; otherwise it must be between gzip.HuffmanOnly
	// and gzip.BestCompression inclusive.
	Level int

	// ShouldCompress decides whether a request is eligible for gzip
	// compression. When nil, DefaultShouldCompress is used.
	ShouldCompress func(*http.Request) bool
}

type handler struct {
	next           http.Handler
	shouldCompress func(*http.Request) bool
	pool           sync.Pool
}

// Middleware wraps next with gzip compression using DefaultShouldCompress and
// gzip.DefaultCompression. If next is nil, Middleware returns nil.
func Middleware(next http.Handler) http.Handler {
	h, err := New(next, Options{})
	if err != nil {
		return nil
	}
	return h
}

// New wraps next with a gzip compression middleware configured by opts.
// Each middleware instance owns an isolated sync.Pool so different compression
// levels never cross-contaminate.
func New(next http.Handler, opts Options) (http.Handler, error) {
	if next == nil {
		return nil, ErrNilHandler
	}
	level := opts.Level
	if level == 0 {
		level = gzip.DefaultCompression
	}
	if level < gzip.HuffmanOnly || level > gzip.BestCompression {
		return nil, fmt.Errorf("%w: %d", ErrInvalidLevel, opts.Level)
	}
	shouldCompress := opts.ShouldCompress
	if shouldCompress == nil {
		shouldCompress = DefaultShouldCompress
	}
	h := &handler{
		next:           next,
		shouldCompress: shouldCompress,
	}
	h.pool = sync.Pool{
		New: func() any {
			gw, _ := gzip.NewWriterLevel(io.Discard, level)
			return gw
		},
	}
	return h, nil
}

// ServeHTTP compresses eligible HTTP responses when the client accepts gzip.
func (h *handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodHead || !h.shouldCompress(r) || !AcceptsGzip(r.Header.Get("Accept-Encoding")) {
		h.next.ServeHTTP(w, r)
		return
	}
	addVaryAcceptEncoding(w.Header())
	gw := h.pool.Get().(*gzip.Writer)
	gw.Reset(w)
	grw := &gzipResponseWriter{ResponseWriter: w, gw: gw}
	defer func() {
		if grw.compress {
			_ = gw.Close()
		}
		gw.Reset(io.Discard)
		h.pool.Put(gw)
	}()
	h.next.ServeHTTP(grw, r)
}

type gzipResponseWriter struct {
	http.ResponseWriter
	gw         *gzip.Writer
	headerSent bool
	compress   bool
	wroteBody  bool
}

func (g *gzipResponseWriter) initCompression(statusCode int) {
	if g.headerSent {
		return
	}
	g.headerSent = true
	h := g.ResponseWriter.Header()
	if statusCode == http.StatusNoContent || statusCode == http.StatusNotModified || h.Get("Content-Encoding") != "" {
		g.compress = false
		return
	}
	g.compress = true
	h.Del("Content-Length")
	h.Set("Content-Encoding", "gzip")
}

func (g *gzipResponseWriter) WriteHeader(statusCode int) {
	g.initCompression(statusCode)
	g.ResponseWriter.WriteHeader(statusCode)
}

func (g *gzipResponseWriter) Write(p []byte) (int, error) {
	if !g.headerSent {
		g.WriteHeader(http.StatusOK)
	}
	if !g.compress {
		return g.ResponseWriter.Write(p)
	}
	g.wroteBody = true
	return g.gw.Write(p)
}

func (g *gzipResponseWriter) Flush() {
	if g.compress && g.wroteBody {
		_ = g.gw.Flush()
	}
	if fl, ok := g.ResponseWriter.(http.Flusher); ok {
		fl.Flush()
	}
}

func (g *gzipResponseWriter) Unwrap() http.ResponseWriter {
	return g.ResponseWriter
}

// DefaultShouldCompress reports whether r targets a typical compressible text
// asset or /api/ endpoint. It returns false for nil requests, nil URLs, and
// HEAD requests.
func DefaultShouldCompress(r *http.Request) bool {
	if r == nil || r.URL == nil || r.Method == http.MethodHead {
		return false
	}
	if strings.HasPrefix(r.URL.Path, "/api/") {
		return true
	}
	switch strings.ToLower(path.Ext(r.URL.Path)) {
	case "", ".html", ".htm", ".js", ".mjs", ".css", ".svg", ".json", ".txt", ".xml":
		return true
	default:
		return false
	}
}

// AcceptsGzip reports whether an HTTP Accept-Encoding header permits gzip.
// An explicit gzip entry takes precedence over a wildcard "*" entry regardless
// of order, so "*, gzip;q=0" returns false.
func AcceptsGzip(header string) bool {
	if header == "" {
		return false
	}
	var hasGzip, hasWildcard bool
	var gzipQ, wildcardQ float64
	for _, raw := range strings.Split(header, ",") {
		enc, q, ok := parseEncodingItem(raw)
		if !ok {
			continue
		}
		if enc == "gzip" {
			hasGzip = true
			gzipQ = q
		} else if enc == "*" {
			hasWildcard = true
			wildcardQ = q
		}
	}
	if hasGzip {
		return gzipQ > 0
	}
	if hasWildcard {
		return wildcardQ > 0
	}
	return false
}

func parseEncodingItem(raw string) (string, float64, bool) {
	item := strings.TrimSpace(raw)
	if item == "" {
		return "", 0, false
	}
	segments := strings.Split(item, ";")
	enc := strings.ToLower(strings.TrimSpace(segments[0]))
	if enc != "gzip" && enc != "*" {
		return "", 0, false
	}
	q, ok := parseQuality(segments[1:])
	if !ok {
		return "", 0, false
	}
	return enc, q, true
}

func parseQuality(params []string) (float64, bool) {
	q := 1.0
	for _, param := range params {
		trimmed := strings.TrimSpace(param)
		if len(trimmed) < 2 || !strings.EqualFold(trimmed[:2], "q=") {
			continue
		}
		parsed, err := strconv.ParseFloat(strings.TrimSpace(trimmed[2:]), 64)
		if err != nil || math.IsNaN(parsed) || parsed < 0 || parsed > 1 {
			return 0, false
		}
		q = parsed
	}
	return q, true
}

func addVaryAcceptEncoding(h http.Header) {
	for _, existing := range h.Values("Vary") {
		if varyHeaderContains(existing, "Accept-Encoding") {
			return
		}
	}
	h.Add("Vary", "Accept-Encoding")
}

func varyHeaderContains(header, target string) bool {
	for _, token := range strings.Split(header, ",") {
		if strings.EqualFold(strings.TrimSpace(token), target) {
			return true
		}
	}
	return false
}
