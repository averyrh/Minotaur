// Package web serves the embedded Minotaur single-page application and its
// JSON REST API for maze generation and interactive player navigation.
package web

import (
	"embed"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"math/rand/v2"
	"net/http"
	"strings"

	"minotaur/internal/game"
	"minotaur/internal/gzipmw"
	"minotaur/internal/maze"
)

//go:embed static/*
var staticFS embed.FS

// Server wires HTTP routes to the maze registry and session store.
type Server struct {
	registry *maze.Registry
	store    *game.Store
	mux      *http.ServeMux
	handler  http.Handler
}

// NewServer creates a Server configured with all API and static asset routes.
func NewServer(registry *maze.Registry, store *game.Store) *Server {
	if registry == nil {
		registry = maze.DefaultRegistry
	}
	if store == nil {
		store = game.NewStore(64)
	}

	s := &Server{
		registry: registry,
		store:    store,
		mux:      http.NewServeMux(),
	}
	s.routes()
	s.handler = gzipmw.Middleware(s.mux)
	return s
}

// ServeHTTP satisfies http.Handler with security, caching, and optional gzip middleware.
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	isAPI := strings.HasPrefix(r.URL.Path, "/api/")
	if isAPI {
		w.Header().Set("Cache-Control", "no-store")
	} else {
		w.Header().Set("Cache-Control", "no-cache")
	}

	s.handler.ServeHTTP(w, r)
}

func (s *Server) routes() {
	sub, err := fs.Sub(staticFS, "static")
	if err != nil {
		panic("embedded static directory missing: " + err.Error())
	}

	fileServer := http.FileServer(http.FS(sub))
	s.mux.Handle("GET /", fileServer)
	s.mux.HandleFunc("GET /favicon.ico", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})

	s.mux.HandleFunc("GET /api/topologies", s.handleListTopologies)
	s.mux.HandleFunc("GET /api/algorithms", s.handleListAlgorithms)
	s.mux.HandleFunc("GET /api/codex", s.handleGetCodex)
	s.mux.HandleFunc("GET /api/daily", s.handleGetDaily)
	s.mux.HandleFunc("GET /api/studies", s.handleGetStudies)
	s.mux.HandleFunc("POST /api/mazes", s.handleCreateMaze)
	s.mux.HandleFunc("POST /api/sessions/{id}/spawn", s.handleSpawnPlayer)
	s.mux.HandleFunc("DELETE /api/sessions/{id}/player", s.handleDespawnPlayer)
	s.mux.HandleFunc("POST /api/sessions/{id}/move", s.handleMovePlayer)
	s.mux.HandleFunc("POST /api/sessions/{id}/move-cell", s.handleMoveCell)
	s.mux.HandleFunc("POST /api/sessions/{id}/hint", s.handleHint)
	s.mux.HandleFunc("POST /api/sessions/{id}/undo", s.handleUndo)
	s.mux.HandleFunc("POST /api/sessions/{id}/timeout", s.handleTimeout)
}

func (s *Server) handleGetCodex(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, maze.ListCodex())
}

func (s *Server) handleGetDaily(w http.ResponseWriter, r *http.Request) {
	spec, err := game.DailyConfig(strings.TrimSpace(r.URL.Query().Get("date")))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, spec)
}

func (s *Server) handleGetStudies(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, game.GetStudiesCatalog())
}

func (s *Server) handleListTopologies(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, maze.ListTopologies())
}

func (s *Server) handleListAlgorithms(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, s.registry.List())
}

type createMazeRequest struct {
	Topology  string             `json:"topology"`
	Algorithm string             `json:"algorithm"`
	Width     int                `json:"width"`
	Height    int                `json:"height"`
	Depth     int                `json:"depth,omitempty"`
	SizeT     int                `json:"sizeT,omitempty"`
	Seed      uint64             `json:"seed"`
	Chaos     *maze.ChaosOptions `json:"chaos,omitempty"`
}

type createMazeResponse struct {
	SessionID string                 `json:"sessionId"`
	Maze      *maze.GenerationResult `json:"maze"`
	Player    game.PlayerState       `json:"player"`
}

func (s *Server) handleCreateMaze(w http.ResponseWriter, r *http.Request) {
	var req createMazeRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body: "+err.Error())
		return
	}

	req.Topology = strings.TrimSpace(req.Topology)
	if req.Topology == "" {
		req.Topology = maze.TopologySquare
	}
	topoInfo, ok := maze.GetTopology(req.Topology)
	if !ok {
		writeError(w, http.StatusBadRequest, "unknown topology "+req.Topology)
		return
	}

	req.Algorithm = strings.TrimSpace(req.Algorithm)
	if req.Algorithm == "" {
		req.Algorithm = "dfs"
	}
	if req.Width == 0 {
		req.Width = topoInfo.DefaultWidth
	}
	if req.Height == 0 {
		req.Height = topoInfo.DefaultHeight
	}
	if req.Topology == maze.TopologyCube3D {
		if req.Depth == 0 {
			req.Depth = req.Width
		}
	} else if maze.Is3DTopology(req.Topology) {
		if req.Depth == 0 {
			req.Depth = topoInfo.DefaultDepth
		}
	}
	if req.Topology == maze.TopologyHyper4D {
		if req.Depth == 0 {
			req.Depth = req.Width
		}
		if req.SizeT == 0 {
			req.SizeT = req.Width
		}
	} else if maze.Is4DTopology(req.Topology) {
		if req.Depth == 0 {
			req.Depth = topoInfo.DefaultDepth
		}
		if req.SizeT == 0 {
			req.SizeT = topoInfo.DefaultSizeT
		}
	}
	if req.Seed == 0 {
		// Pick a non-zero random seed so every generated maze is reproducible.
		req.Seed = rand.Uint64()
		if req.Seed == 0 {
			req.Seed = 1
		}
	}

	var genOpts *maze.GenerateOptions
	if req.Chaos != nil || req.Depth != 0 || req.SizeT != 0 {
		genOpts = &maze.GenerateOptions{Depth: req.Depth, SizeT: req.SizeT, Chaos: req.Chaos}
	}

	res, err := s.registry.GenerateWithOptions(req.Topology, req.Algorithm, req.Width, req.Height, req.Seed, genOpts)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	sess, err := s.store.Create(res)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create maze session")
		return
	}

	writeJSON(w, http.StatusCreated, createMazeResponse{
		SessionID: sess.ID,
		Maze:      res,
		Player:    sess.Player(),
	})
}

type playerResponse struct {
	Player game.PlayerState `json:"player"`
}

func (s *Server) handleSpawnPlayer(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.store.Get(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "session not found")
		return
	}

	var opts game.SpawnOptions
	if r.Body != nil {
		if err := decodeJSON(w, r, &opts); err != nil && !errors.Is(err, io.EOF) {
			writeError(w, http.StatusBadRequest, "invalid JSON request body: "+err.Error())
			return
		}
	}

	writeJSON(w, http.StatusOK, playerResponse{Player: sess.SpawnWithOptions(opts)})
}

func (s *Server) handleDespawnPlayer(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.store.Get(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "session not found")
		return
	}
	writeJSON(w, http.StatusOK, playerResponse{Player: sess.Despawn()})
}

type movePlayerRequest struct {
	Direction string `json:"direction"`
}

func (s *Server) handleMovePlayer(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.store.Get(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "session not found")
		return
	}

	var req movePlayerRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body: "+err.Error())
		return
	}

	if sess.Result.Hyper4D != nil {
		dir4, valid := maze.ParseDirection4D(req.Direction)
		if !valid {
			writeError(w, http.StatusBadRequest, "invalid direction; expected north, east, south, west, up, down, future, or past")
			return
		}
		res, err := sess.Move4D(dir4)
		if err != nil {
			if errors.Is(err, game.ErrPlayerInactive) {
				writeError(w, http.StatusBadRequest, err.Error())
				return
			}
			writeError(w, http.StatusInternalServerError, "failed to move player")
			return
		}
		writeJSON(w, http.StatusOK, res)
		return
	}

	if sess.Result.Cube3D != nil {
		dir3, valid := maze.ParseDirection3D(req.Direction)
		if !valid {
			writeError(w, http.StatusBadRequest, "invalid direction; expected north, east, south, west, up, or down")
			return
		}
		res, err := sess.Move3D(dir3)
		if err != nil {
			if errors.Is(err, game.ErrPlayerInactive) {
				writeError(w, http.StatusBadRequest, err.Error())
				return
			}
			writeError(w, http.StatusInternalServerError, "failed to move player")
			return
		}
		writeJSON(w, http.StatusOK, res)
		return
	}

	dir, valid := maze.ParseDirection(req.Direction)
	if !valid {
		writeError(w, http.StatusBadRequest, "invalid direction; expected north, east, south, or west")
		return
	}

	res, err := sess.Move(dir)
	if err != nil {
		if errors.Is(err, game.ErrPlayerInactive) {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to move player")
		return
	}

	writeJSON(w, http.StatusOK, res)
}

type moveCellRequest struct {
	Cell int `json:"cell"`
}

func (s *Server) handleMoveCell(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.store.Get(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "session not found")
		return
	}

	var req moveCellRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON request body: "+err.Error())
		return
	}

	if req.Cell < 0 {
		writeError(w, http.StatusBadRequest, "cell index must be non-negative")
		return
	}

	res, err := sess.MoveToCell(req.Cell)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleHint(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.store.Get(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "session not found")
		return
	}
	res, err := sess.UseHint()
	if err != nil {
		if errors.Is(err, game.ErrPlayerInactive) {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to compute hint")
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleUndo(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.store.Get(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "session not found")
		return
	}
	res, err := sess.Undo()
	if err != nil {
		if errors.Is(err, game.ErrPlayerInactive) {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to undo move")
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleTimeout(w http.ResponseWriter, r *http.Request) {
	sess, ok := s.store.Get(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "session not found")
		return
	}
	writeJSON(w, http.StatusOK, playerResponse{Player: sess.CheckTimeout()})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	return dec.Decode(dst)
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}
