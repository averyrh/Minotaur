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
	"minotaur/internal/maze"
)

//go:embed static/*
var staticFS embed.FS

// Server wires HTTP routes to the maze registry and session store.
type Server struct {
	registry *maze.Registry
	store    *game.Store
	mux      *http.ServeMux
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
	return s
}

// ServeHTTP satisfies http.Handler.
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.mux.ServeHTTP(w, r)
}

func (s *Server) routes() {
	sub, err := fs.Sub(staticFS, "static")
	if err != nil {
		panic("embedded static directory missing: " + err.Error())
	}

	fileServer := http.FileServer(http.FS(sub))
	s.mux.Handle("GET /", fileServer)

	s.mux.HandleFunc("GET /api/topologies", s.handleListTopologies)
	s.mux.HandleFunc("GET /api/algorithms", s.handleListAlgorithms)
	s.mux.HandleFunc("POST /api/mazes", s.handleCreateMaze)
	s.mux.HandleFunc("POST /api/sessions/{id}/spawn", s.handleSpawnPlayer)
	s.mux.HandleFunc("DELETE /api/sessions/{id}/player", s.handleDespawnPlayer)
	s.mux.HandleFunc("POST /api/sessions/{id}/move", s.handleMovePlayer)
	s.mux.HandleFunc("POST /api/sessions/{id}/move-cell", s.handleMoveCell)
}

func (s *Server) handleListTopologies(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, maze.ListTopologies())
}

func (s *Server) handleListAlgorithms(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, s.registry.List())
}

type createMazeRequest struct {
	Topology  string `json:"topology"`
	Algorithm string `json:"algorithm"`
	Width     int    `json:"width"`
	Height    int    `json:"height"`
	Seed      uint64 `json:"seed"`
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
	if req.Seed == 0 {
		// Pick a non-zero random seed so every generated maze is reproducible.
		req.Seed = rand.Uint64()
		if req.Seed == 0 {
			req.Seed = 1
		}
	}

	res, err := s.registry.GenerateWithTopology(req.Topology, req.Algorithm, req.Width, req.Height, req.Seed)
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

	res, err := sess.MoveToCell(req.Cell)
	if err != nil {
		if errors.Is(err, game.ErrPlayerInactive) {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, res)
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
