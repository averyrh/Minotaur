package web

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"minotaur/internal/game"
	"minotaur/internal/maze"
)

func TestServerEndpoints(t *testing.T) {
	srv := NewServer(maze.DefaultRegistry, game.NewStore(16))

	// 1. GET / serves embedded HTML.
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET / expected 200, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "Minotaur") {
		t.Fatal("GET / did not return expected index.html content")
	}
	if !strings.Contains(rec.Body.String(), `id="settings-modal"`) || !strings.Contains(rec.Body.String(), `id="theme-list"`) {
		t.Fatal("GET / did not include settings modal and theme selector")
	}

	// 2. GET /api/algorithms returns all 19 algorithms.
	req = httptest.NewRequest(http.MethodGet, "/api/algorithms", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/algorithms expected 200, got %d", rec.Code)
	}
	var algos []maze.AlgorithmInfo
	if err := json.Unmarshal(rec.Body.Bytes(), &algos); err != nil {
		t.Fatal(err)
	}
	if len(algos) != 19 {
		t.Fatalf("expected 19 algorithms, got %d", len(algos))
	}

	// 3. POST /api/mazes creates a reproducible maze session.
	body := `{"algorithm":"kruskal","width":9,"height":7,"seed":101}`
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(body))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var created createMazeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.SessionID == "" || created.Maze == nil || created.Maze.Algorithm.ID != "kruskal" {
		t.Fatalf("unexpected createMazeResponse: %+v", created)
	}

	// 4. POST /api/sessions/{id}/spawn activates player (default empty body).
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("spawn expected 200, got %d", rec.Code)
	}

	// 4b. POST /api/sessions/{id}/spawn accepts optional enemies, rpg & wideCorridors flags.
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", bytes.NewBufferString(`{"enemies":true,"rpg":true,"wideCorridors":true}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("spawn with options expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var spawned playerResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &spawned); err != nil {
		t.Fatal(err)
	}
	if !spawned.Player.EnemiesEnabled || !spawned.Player.RPGEnabled || !spawned.Player.WideCorridors || spawned.Player.PlayScale != 2 || spawned.Player.PlayWidth != 18 || spawned.Player.PlayHeight != 14 || len(spawned.Player.Enemies) < 3 {
		t.Fatalf("expected enemies, RPG, and 2x wide corridors on spawn, got %+v", spawned.Player)
	}

	// 4c. Dodge-only enemies (rpg: false).
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", bytes.NewBufferString(`{"enemies":true,"rpg":false}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("spawn dodge-only expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	spawned = playerResponse{}
	if err := json.Unmarshal(rec.Body.Bytes(), &spawned); err != nil {
		t.Fatal(err)
	}
	if !spawned.Player.EnemiesEnabled || spawned.Player.RPGEnabled {
		t.Fatalf("expected enemies enabled and RPG disabled, got %+v", spawned.Player)
	}

	// 5. POST /api/sessions/{id}/move handles blocked north border move.
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move", bytes.NewBufferString(`{"direction":"north"}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("move expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var mv game.MoveResult
	if err := json.Unmarshal(rec.Body.Bytes(), &mv); err != nil {
		t.Fatal(err)
	}
	if mv.Moved || !mv.Blocked {
		t.Fatalf("expected blocked north move, got %+v", mv)
	}

	// 6. Error handling checks.
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/does-not-exist/spawn", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("missing session expected 404, got %d", rec.Code)
	}

	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move", bytes.NewBufferString(`{"direction":"diagonal"}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid direction expected 400, got %d", rec.Code)
	}

	// 7. Non-grid topology endpoints.
	req = httptest.NewRequest(http.MethodGet, "/api/topologies", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/topologies expected 200, got %d", rec.Code)
	}
	var topos []maze.TopologyInfo
	if err := json.Unmarshal(rec.Body.Bytes(), &topos); err != nil {
		t.Fatal(err)
	}
	if len(topos) != 5 {
		t.Fatalf("expected 5 topologies, got %d", len(topos))
	}

	polyBody := `{"topology":"pentagon","algorithm":"wilson","width":4,"height":4,"seed":77}`
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(polyBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes pentagon expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var polyCreated createMazeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &polyCreated); err != nil {
		t.Fatal(err)
	}
	if polyCreated.Maze.Poly == nil || polyCreated.Maze.Topology != maze.TopologyPentagon {
		t.Fatalf("expected pentagon poly maze response, got topology=%q poly=%v", polyCreated.Maze.Topology, polyCreated.Maze.Poly != nil)
	}
}
