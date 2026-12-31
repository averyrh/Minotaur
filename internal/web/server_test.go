package web

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"io"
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
	if !strings.Contains(rec.Body.String(), `id="chaos-panel"`) || !strings.Contains(rec.Body.String(), `id="overlay-zones"`) || !strings.Contains(rec.Body.String(), `id="zone-legend"`) {
		t.Fatal("GET / did not include Chaos panel, Algorithm Zones toggle, and zone legend")
	}
	for _, marker := range []string{
		"gen-drawer", "nav-drawer", "stats-modal", "hotkeys-modal", "toast-stack",
		"stats.js", "sfx.js", "screensaver.js", "codex.js", "fx.js", "modal_manager.js",
		"screensaver-btn", "screensaver-caption", "screensaver-controls", "pref-screensaver-idle",
		"codex-modal", "cube3d-explode-slider", "hyper4d-explode-slider", "mutator-row", "ss-play-btn", "pref-sfx-volume",
		"win-fullscreen-btn", "win-icon-fs-enter", "win-icon-fs-exit", "F11",
	} {
		if !strings.Contains(rec.Body.String(), marker) {
			t.Fatalf("GET / missing UI marker %q", marker)
		}
	}
	for _, asset := range []string{"/stats.js", "/sfx.js", "/screensaver.js", "/codex.js", "/fx.js", "/modal_manager.js"} {
		reqAsset := httptest.NewRequest(http.MethodGet, asset, nil)
		recAsset := httptest.NewRecorder()
		srv.ServeHTTP(recAsset, reqAsset)
		if recAsset.Code != http.StatusOK {
			t.Fatalf("GET %s expected 200, got %d", asset, recAsset.Code)
		}
	}
	reqAppJS := httptest.NewRequest(http.MethodGet, "/app.js", nil)
	recAppJS := httptest.NewRecorder()
	srv.ServeHTTP(recAppJS, reqAppJS)
	if recAppJS.Code != http.StatusOK || !strings.Contains(recAppJS.Body.String(), "window:toggle-fullscreen") {
		t.Fatalf("GET /app.js expected 200 with window:toggle-fullscreen, got %d", recAppJS.Code)
	}
	reqCSS := httptest.NewRequest(http.MethodGet, "/style.css", nil)
	recCSS := httptest.NewRecorder()
	srv.ServeHTTP(recCSS, reqCSS)
	if recCSS.Code != http.StatusOK || !strings.Contains(recCSS.Body.String(), "is-fullscreen") {
		t.Fatalf("GET /style.css expected 200 with is-fullscreen, got %d", recCSS.Code)
	}

	// GET /api/codex returns all 24 algorithm codex entries.
	reqCodex := httptest.NewRequest(http.MethodGet, "/api/codex", nil)
	recCodex := httptest.NewRecorder()
	srv.ServeHTTP(recCodex, reqCodex)
	if recCodex.Code != http.StatusOK {
		t.Fatalf("GET /api/codex expected 200, got %d: %s", recCodex.Code, recCodex.Body.String())
	}
	var codexEntries []map[string]any
	if err := json.Unmarshal(recCodex.Body.Bytes(), &codexEntries); err != nil {
		t.Fatalf("failed to decode /api/codex: %v", err)
	}
	if len(codexEntries) != 24 {
		t.Fatalf("expected 24 codex entries, got %d", len(codexEntries))
	}

	// 2. GET /api/algorithms returns all 24 algorithms.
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
	if len(algos) != 24 {
		t.Fatalf("expected 24 algorithms, got %d", len(algos))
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
	if len(topos) != 15 {
		t.Fatalf("expected 15 topologies, got %d", len(topos))
	}
	for _, info := range topos {
		if info.Dimension != 2 && info.Dimension != 3 && info.Dimension != 4 {
			t.Fatalf("topology %q has invalid dimension %d", info.ID, info.Dimension)
		}
		if info.BaseShape == "" {
			t.Fatalf("topology %q missing baseShape", info.ID)
		}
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

	// 8. Chaos multi-algorithm endpoints (Patchwork on square, Voronoi on hex, and validation).
	chaosPatchBody := `{"topology":"square","algorithm":"chaos","width":15,"height":11,"seed":2026,"chaos":{"layout":"patchwork","zones":5,"algorithms":["dfs","recursive_division","binary_tree","sidewinder","prim"]}}`
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(chaosPatchBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes chaos patchwork expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var chaosCreated createMazeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &chaosCreated); err != nil {
		t.Fatal(err)
	}
	if chaosCreated.Maze.ChaosLayout != maze.ChaosLayoutPatchwork || len(chaosCreated.Maze.Zones) != 5 || len(chaosCreated.Maze.CellZones) != 15*11 {
		t.Fatalf("unexpected chaos patchwork response: layout=%q zones=%d cellZones=%d", chaosCreated.Maze.ChaosLayout, len(chaosCreated.Maze.Zones), len(chaosCreated.Maze.CellZones))
	}

	chaosHexBody := `{"topology":"hex","algorithm":"chaos","width":8,"height":6,"seed":2027,"chaos":{"layout":"voronoi","zones":4}}`
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(chaosHexBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes chaos hex expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var chaosHex createMazeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &chaosHex); err != nil {
		t.Fatal(err)
	}
	if chaosHex.Maze.Poly == nil || len(chaosHex.Maze.Zones) != 4 || len(chaosHex.Maze.CellZones) != len(chaosHex.Maze.Poly.Cells) {
		t.Fatalf("unexpected chaos hex response: zones=%d cellZones=%d", len(chaosHex.Maze.Zones), len(chaosHex.Maze.CellZones))
	}

	invalidChaosBody := `{"topology":"hex","algorithm":"chaos","width":8,"height":6,"seed":1,"chaos":{"layout":"patchwork"}}`
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(invalidChaosBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for patchwork on hex, got %d", rec.Code)
	}

	// 9. 3D Cubic Lattice (cube3d) endpoints, navigation, and static assets.
	req = httptest.NewRequest(http.MethodGet, "/", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	html := rec.Body.String()
	for _, marker := range []string{"cube3d.js", "cube3d-toolbar", "cube3d-panel", "maze-info-panel", "win-controls", "hud-play-strip", `data-view-mode="nowalls"`, `data-view-mode="walls"`, `data-view-mode="exploded"`, "cube3d-wire-opacity", "cube3d-wire-contrast"} {
		if !strings.Contains(html, marker) {
			t.Fatalf("GET / missing expected marker %q", marker)
		}
	}
	for _, removed := range []string{`data-view-mode="cutaway"`, `data-view-mode="xray"`, `data-view-mode="slice"`} {
		if strings.Contains(html, removed) {
			t.Fatalf("GET / should no longer contain removed marker %q", removed)
		}
	}
	if strings.Contains(html, "hud-center-pill") {
		t.Fatal("GET / should no longer contain removed hud-center-pill")
	}

	req = httptest.NewRequest(http.MethodGet, "/cube3d.js", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /cube3d.js expected 200, got %d", rec.Code)
	}

	cubeBody := `{"topology":"cube3d","algorithm":"dfs","width":4,"height":4,"seed":3030}`
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(cubeBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes cube3d dfs expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var cubeCreated createMazeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &cubeCreated); err != nil {
		t.Fatal(err)
	}
	if cubeCreated.Maze.Cube3D == nil || cubeCreated.Maze.Depth != 4 || cubeCreated.Maze.Cube3D.Depth != 4 {
		t.Fatalf("expected cube3d maze with default depth=4, got depth=%d cube3d=%v", cubeCreated.Maze.Depth, cubeCreated.Maze.Cube3D != nil)
	}

	cubeChaosBody := `{"topology":"cube3d","algorithm":"chaos","width":4,"height":4,"depth":3,"seed":3031,"chaos":{"layout":"voronoi","zones":3}}`
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(cubeChaosBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes cube3d chaos expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var cubeChaos createMazeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &cubeChaos); err != nil {
		t.Fatal(err)
	}
	if cubeChaos.Maze.Cube3D == nil || cubeChaos.Maze.Depth != 3 || len(cubeChaos.Maze.Zones) != 3 {
		t.Fatalf("unexpected cube3d chaos response: depth=%d zones=%d", cubeChaos.Maze.Depth, len(cubeChaos.Maze.Zones))
	}

	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+cubeCreated.SessionID+"/spawn", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("cube3d spawn expected 200, got %d", rec.Code)
	}

	for _, dir := range []string{"north", "up", "down"} {
		req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+cubeCreated.SessionID+"/move", bytes.NewBufferString(`{"direction":"`+dir+`"}`))
		rec = httptest.NewRecorder()
		srv.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("cube3d move %q expected 200, got %d: %s", dir, rec.Code, rec.Body.String())
		}
	}

	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+cubeCreated.SessionID+"/move", bytes.NewBufferString(`{"direction":"diagonal"}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("cube3d invalid direction expected 400, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "up") || !strings.Contains(rec.Body.String(), "down") {
		t.Fatalf("expected cube3d 400 error to mention up/down, got %s", rec.Body.String())
	}

	if len(cubeCreated.Maze.Cube3D.OptimalCells) >= 2 {
		nextCell := cubeCreated.Maze.Cube3D.OptimalCells[1]
		cellJSON, _ := json.Marshal(map[string]int{"cell": nextCell})
		req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+cubeCreated.SessionID+"/move-cell", bytes.NewBuffer(cellJSON))
		rec = httptest.NewRecorder()
		srv.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("cube3d move-cell expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	}

	// 10. 4D Spacetime Hypercube (hyper4d) endpoints, navigation, and static assets.
	req = httptest.NewRequest(http.MethodGet, "/", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	html4 := rec.Body.String()
	for _, marker := range []string{"hyper4d.js", "hyper4d-toolbar", "hyper4d-plane-bar", `data-h4-plane="tyz"`, "hyper4d-morph-bar", `data-h4-mode="morph"`, "hyper4d-panel", `data-h4-inner="nowalls"`, `data-h4-inner="walls"`, `data-h4-inner="exploded"`, "hyper4d-wire-opacity"} {
		if !strings.Contains(html4, marker) {
			t.Fatalf("GET / missing hyper4d marker %q", marker)
		}
	}

	req = httptest.NewRequest(http.MethodGet, "/hyper4d.js", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /hyper4d.js expected 200, got %d", rec.Code)
	}

	hyperBody := `{"topology":"hyper4d","algorithm":"dfs","width":4,"height":4,"seed":4040}`
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(hyperBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes hyper4d dfs expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var hyperCreated createMazeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &hyperCreated); err != nil {
		t.Fatal(err)
	}
	if hyperCreated.Maze.Hyper4D == nil || hyperCreated.Maze.Depth != 4 || hyperCreated.Maze.SizeT != 4 || hyperCreated.Maze.Hyper4D.Depth != 4 || hyperCreated.Maze.Hyper4D.SizeT != 4 {
		t.Fatalf("expected hyper4d maze with default depth=4 sizeT=4, got depth=%d sizeT=%d hyper4d=%v", hyperCreated.Maze.Depth, hyperCreated.Maze.SizeT, hyperCreated.Maze.Hyper4D != nil)
	}

	hyperChaosBody := `{"topology":"hyper4d","algorithm":"chaos","width":4,"height":4,"depth":3,"sizeT":3,"seed":4041,"chaos":{"layout":"voronoi","zones":3}}`
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(hyperChaosBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes hyper4d chaos expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var hyperChaos createMazeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &hyperChaos); err != nil {
		t.Fatal(err)
	}
	if hyperChaos.Maze.Hyper4D == nil || hyperChaos.Maze.Depth != 3 || hyperChaos.Maze.SizeT != 3 || len(hyperChaos.Maze.Zones) != 3 {
		t.Fatalf("unexpected hyper4d chaos response: depth=%d sizeT=%d zones=%d", hyperChaos.Maze.Depth, hyperChaos.Maze.SizeT, len(hyperChaos.Maze.Zones))
	}

	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+hyperCreated.SessionID+"/spawn", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("hyper4d spawn expected 200, got %d", rec.Code)
	}

	for _, dir := range []string{"north", "up", "future", "past"} {
		req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+hyperCreated.SessionID+"/move", bytes.NewBufferString(`{"direction":"`+dir+`"}`))
		rec = httptest.NewRecorder()
		srv.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("hyper4d move %q expected 200, got %d: %s", dir, rec.Code, rec.Body.String())
		}
	}

	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+hyperCreated.SessionID+"/move", bytes.NewBufferString(`{"direction":"diagonal"}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("hyper4d invalid direction expected 400, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "future") || !strings.Contains(rec.Body.String(), "past") {
		t.Fatalf("expected hyper4d 400 error to mention future/past, got %s", rec.Body.String())
	}

	if len(hyperCreated.Maze.Hyper4D.OptimalCells) >= 2 {
		nextCell := hyperCreated.Maze.Hyper4D.OptimalCells[1]
		cellJSON, _ := json.Marshal(map[string]int{"cell": nextCell})
		req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+hyperCreated.SessionID+"/move-cell", bytes.NewBuffer(cellJSON))
		rec = httptest.NewRecorder()
		srv.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("hyper4d move-cell expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
	}

	// 11. Polygonal prism 3D and hyperprism 4D REST API endpoints.
	for _, topo := range []string{maze.TopologyHex3D, maze.TopologyPentagon3D, maze.TopologyTriangle3D, maze.TopologyPolar3D} {
		t.Run("api_"+topo, func(t *testing.T) {
			info, _ := maze.GetTopology(topo)
			body := `{"topology":"` + topo + `","algorithm":"dfs","seed":7070}`
			req := httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(body))
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusCreated {
				t.Fatalf("POST /api/mazes %s expected 201, got %d: %s", topo, rec.Code, rec.Body.String())
			}
			var created createMazeResponse
			if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
				t.Fatal(err)
			}
			if created.Maze.Cube3D == nil || created.Maze.Cube3D.BasePoly == nil || len(created.Maze.Cube3D.BasePoly.Cells) == 0 || created.Maze.Cube3D.LayerCells <= 0 || len(created.Maze.Cube3D.PrismEdges) == 0 || created.Maze.Depth != info.DefaultDepth {
				t.Fatalf("unexpected %s maze response: depth=%d want=%d cube3d=%v basePoly=%v", topo, created.Maze.Depth, info.DefaultDepth, created.Maze.Cube3D != nil, created.Maze.Cube3D != nil && created.Maze.Cube3D.BasePoly != nil)
			}

			req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", nil)
			rec = httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("%s spawn expected 200, got %d: %s", topo, rec.Code, rec.Body.String())
			}

			for _, dir := range []string{"north", "east", "up", "down"} {
				req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move", bytes.NewBufferString(`{"direction":"`+dir+`"}`))
				rec = httptest.NewRecorder()
				srv.ServeHTTP(rec, req)
				if rec.Code != http.StatusOK {
					t.Fatalf("%s move %q expected 200, got %d: %s", topo, dir, rec.Code, rec.Body.String())
				}
			}

			// Re-spawn cleanly before testing move-cell along OptimalCells[1].
			req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", nil)
			rec = httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("%s respawn expected 200, got %d", topo, rec.Code)
			}
			if len(created.Maze.Cube3D.OptimalCells) >= 2 {
				cellJSON, _ := json.Marshal(map[string]int{"cell": created.Maze.Cube3D.OptimalCells[1]})
				req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move-cell", bytes.NewBuffer(cellJSON))
				rec = httptest.NewRecorder()
				srv.ServeHTTP(rec, req)
				if rec.Code != http.StatusOK {
					t.Fatalf("%s move-cell expected 200, got %d: %s", topo, rec.Code, rec.Body.String())
				}
			}
		})
	}

	for _, topo := range []string{maze.TopologyHex4D, maze.TopologyPentagon4D, maze.TopologyTriangle4D, maze.TopologyPolar4D} {
		t.Run("api_"+topo, func(t *testing.T) {
			info, _ := maze.GetTopology(topo)
			body := `{"topology":"` + topo + `","algorithm":"dfs","seed":8080}`
			req := httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(body))
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusCreated {
				t.Fatalf("POST /api/mazes %s expected 201, got %d: %s", topo, rec.Code, rec.Body.String())
			}
			var created createMazeResponse
			if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
				t.Fatal(err)
			}
			if created.Maze.Hyper4D == nil || created.Maze.Hyper4D.BasePoly == nil || len(created.Maze.Hyper4D.BasePoly.Cells) == 0 || created.Maze.Hyper4D.LayerCells <= 0 || len(created.Maze.Hyper4D.PrismEdges) == 0 || created.Maze.Depth != info.DefaultDepth || created.Maze.SizeT != info.DefaultSizeT {
				t.Fatalf("unexpected %s maze response: depth=%d/%d sizeT=%d/%d hyper4d=%v basePoly=%v", topo, created.Maze.Depth, info.DefaultDepth, created.Maze.SizeT, info.DefaultSizeT, created.Maze.Hyper4D != nil, created.Maze.Hyper4D != nil && created.Maze.Hyper4D.BasePoly != nil)
			}

			req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", nil)
			rec = httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("%s spawn expected 200, got %d: %s", topo, rec.Code, rec.Body.String())
			}

			for _, dir := range []string{"north", "east", "up", "future", "past"} {
				req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move", bytes.NewBufferString(`{"direction":"`+dir+`"}`))
				rec = httptest.NewRecorder()
				srv.ServeHTTP(rec, req)
				if rec.Code != http.StatusOK {
					t.Fatalf("%s move %q expected 200, got %d: %s", topo, dir, rec.Code, rec.Body.String())
				}
			}

			req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", nil)
			rec = httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("%s respawn expected 200, got %d", topo, rec.Code)
			}
			if len(created.Maze.Hyper4D.OptimalCells) >= 2 {
				cellJSON, _ := json.Marshal(map[string]int{"cell": created.Maze.Hyper4D.OptimalCells[1]})
				req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move-cell", bytes.NewBuffer(cellJSON))
				rec = httptest.NewRecorder()
				srv.ServeHTTP(rec, req)
				if rec.Code != http.StatusOK {
					t.Fatalf("%s move-cell expected 200, got %d: %s", topo, rec.Code, rec.Body.String())
				}
			}
		})
	}
}

func TestPuzzleDailyStudiesHintUndoTimeoutEndpoints(t *testing.T) {
	srv := NewServer(maze.DefaultRegistry, game.NewStore(16))

	// GET /api/daily with valid date.
	req := httptest.NewRequest(http.MethodGet, "/api/daily?date=2026-12-27", nil)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/daily expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var daily game.PuzzleSpec
	if err := json.Unmarshal(rec.Body.Bytes(), &daily); err != nil {
		t.Fatal(err)
	}
	if daily.Date != "2026-12-27" || daily.Seed == 0 {
		t.Fatalf("unexpected daily spec: %+v", daily)
	}

	// GET /api/daily with invalid date -> 400.
	req = httptest.NewRequest(http.MethodGet, "/api/daily?date=invalid", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("GET /api/daily bad date expected 400, got %d", rec.Code)
	}

	// GET /api/studies returns 4 chapters and 4 series.
	req = httptest.NewRequest(http.MethodGet, "/api/studies", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/studies expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var catalog game.StudiesCatalog
	if err := json.Unmarshal(rec.Body.Bytes(), &catalog); err != nil {
		t.Fatal(err)
	}
	if len(catalog.Chapters) != 4 || len(catalog.Series) != 4 {
		t.Fatalf("expected 4 chapters and 4 series, got %d/%d", len(catalog.Chapters), len(catalog.Series))
	}

	// Create a maze session and spawn in explore mode with waystones + fog + undo.
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(`{"topology":"square","algorithm":"binary_tree","width":9,"height":7,"seed":123}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes expected 201, got %d", rec.Code)
	}
	var created createMazeResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}

	spawnBody := `{"playMode":"explore","firstMoveClock":true,"waystoneCount":2,"fogRadius":3,"allowUndo":true}`
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", bytes.NewBufferString(spawnBody))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST spawn puzzle expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var spawned playerResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &spawned); err != nil {
		t.Fatal(err)
	}
	if spawned.Player.TimerStarted || len(spawned.Player.Waystones) != 2 || spawned.Player.FogRadius != 3 || !spawned.Player.AllowUndo {
		t.Fatalf("unexpected puzzle spawn state: %+v", spawned.Player)
	}

	// POST /hint returns a valid next step.
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/hint", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST /hint expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var hint game.HintResult
	if err := json.Unmarshal(rec.Body.Bytes(), &hint); err != nil {
		t.Fatal(err)
	}
	if hint.TargetKind != "waystone" || hint.Distance <= 0 || hint.Player.HintsUsed != 1 {
		t.Fatalf("unexpected hint result: %+v", hint)
	}

	// Move east then POST /undo.
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move", bytes.NewBufferString(`{"direction":"east"}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST /move east expected 200, got %d", rec.Code)
	}

	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/undo", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST /undo expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var undo game.UndoResult
	if err := json.Unmarshal(rec.Body.Bytes(), &undo); err != nil {
		t.Fatal(err)
	}
	if !undo.Undone || undo.Player.Moves != 0 || undo.Player.UndoCount != 1 {
		t.Fatalf("unexpected undo result: %+v", undo)
	}

	// POST /timeout returns 200 playerResponse.
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/timeout", nil)
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST /timeout expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var timeoutResp playerResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &timeoutResp); err != nil {
		t.Fatal(err)
	}
	if !timeoutResp.Player.Active {
		t.Fatalf("expected active player from timeout check, got %+v", timeoutResp.Player)
	}
}

func TestSecurityCacheHeadersAndGzipMiddleware(t *testing.T) {
	srv := NewServer(maze.DefaultRegistry, game.NewStore(16))

	// Static HTML with Accept-Encoding: gzip.
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET / gzip expected 200, got %d", rec.Code)
	}
	if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("expected X-Content-Type-Options: nosniff, got %q", rec.Header().Get("X-Content-Type-Options"))
	}
	if rec.Header().Get("Cache-Control") != "no-cache" {
		t.Fatalf("expected Cache-Control: no-cache for static file, got %q", rec.Header().Get("Cache-Control"))
	}
	if rec.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("expected Content-Encoding: gzip, got %q", rec.Header().Get("Content-Encoding"))
	}
	gr, err := gzip.NewReader(rec.Body)
	if err != nil {
		t.Fatalf("failed to open gzip body: %v", err)
	}
	bodyBytes, err := io.ReadAll(gr)
	_ = gr.Close()
	if err != nil {
		t.Fatalf("failed to read gzip body: %v", err)
	}
	if !strings.Contains(string(bodyBytes), "Minotaur") {
		t.Fatal("decompressed GET / missing Minotaur content")
	}

	// API POST /api/mazes with gzip.
	req = httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(`{"topology":"square","algorithm":"dfs","width":9,"height":7,"seed":555}`))
	req.Header.Set("Accept-Encoding", "gzip")
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/mazes gzip expected 201, got %d", rec.Code)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("expected Cache-Control: no-store for API, got %q", rec.Header().Get("Cache-Control"))
	}
	if rec.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("expected gzip Content-Encoding on API response, got %q", rec.Header().Get("Content-Encoding"))
	}
	gr, err = gzip.NewReader(rec.Body)
	if err != nil {
		t.Fatalf("failed to open API gzip body: %v", err)
	}
	var created createMazeResponse
	if err := json.NewDecoder(gr).Decode(&created); err != nil {
		_ = gr.Close()
		t.Fatalf("failed to decode gzipped API JSON: %v", err)
	}
	_ = gr.Close()
	if created.SessionID == "" {
		t.Fatal("expected non-empty sessionId from gzipped API response")
	}

	// Accept-Encoding: gzip;q=0 must NOT compress.
	req = httptest.NewRequest(http.MethodGet, "/api/algorithms", nil)
	req.Header.Set("Accept-Encoding", "gzip;q=0")
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/algorithms expected 200, got %d", rec.Code)
	}
	if rec.Header().Get("Content-Encoding") == "gzip" {
		t.Fatal("expected uncompressed response when Accept-Encoding: gzip;q=0")
	}

	// Negative cell index on move-cell returns 400.
	req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move-cell", bytes.NewBufferString(`{"cell":-1}`))
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for negative cell index, got %d", rec.Code)
	}

	// GET /favicon.ico returns 204 No Content even with Accept-Encoding: gzip (no gzip body!).
	req = httptest.NewRequest(http.MethodGet, "/favicon.ico", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("GET /favicon.ico expected 204, got %d", rec.Code)
	}
	if rec.Header().Get("Content-Encoding") == "gzip" || rec.Body.Len() != 0 {
		t.Fatalf("expected empty uncompressed 204 for /favicon.ico, got encoding=%q len=%d", rec.Header().Get("Content-Encoding"), rec.Body.Len())
	}
}

func TestExpandedMaxDimensions(t *testing.T) {
	srv := NewServer(maze.DefaultRegistry, game.NewStore(16))

	cases := []struct {
		name     string
		body     string
		wantCode int
	}{
		{"square_max_ok", `{"topology":"square","algorithm":"dfs","width":65,"height":50,"seed":1}`, http.StatusCreated},
		{"square_over_max", `{"topology":"square","algorithm":"dfs","width":66,"height":50,"seed":1}`, http.StatusBadRequest},
		{"polar_max_ok", `{"topology":"polar","algorithm":"dfs","width":16,"height":16,"seed":1}`, http.StatusCreated},
		{"polar_over_max", `{"topology":"polar","algorithm":"dfs","width":17,"height":17,"seed":1}`, http.StatusBadRequest},
		{"cube3d_max_ok", `{"topology":"cube3d","algorithm":"dfs","width":11,"height":11,"depth":11,"seed":1}`, http.StatusCreated},
		{"cube3d_over_max", `{"topology":"cube3d","algorithm":"dfs","width":12,"height":12,"depth":12,"seed":1}`, http.StatusBadRequest},
		{"cube3d_negative_depth", `{"topology":"cube3d","algorithm":"dfs","width":4,"height":4,"depth":-1,"seed":1}`, http.StatusBadRequest},
		{"hyper4d_max_ok", `{"topology":"hyper4d","algorithm":"dfs","width":6,"height":6,"depth":6,"sizeT":6,"seed":1}`, http.StatusCreated},
		{"hyper4d_over_max", `{"topology":"hyper4d","algorithm":"dfs","width":7,"height":7,"depth":7,"sizeT":7,"seed":1}`, http.StatusBadRequest},
		{"hyper4d_negative_sizet", `{"topology":"hyper4d","algorithm":"dfs","width":3,"height":3,"depth":3,"sizeT":-2,"seed":1}`, http.StatusBadRequest},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(tc.body))
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != tc.wantCode {
				t.Fatalf("POST /api/mazes (%s) expected %d, got %d: %s", tc.name, tc.wantCode, rec.Code, rec.Body.String())
			}
		})
	}
}

func TestExclusive3D4DAlgorithmsAPI(t *testing.T) {
	srv := NewServer(maze.DefaultRegistry, game.NewStore(32))

	// 1. Verify GET /api/algorithms metadata for all 4 new 3D/4D-exclusive algorithms.
	req := httptest.NewRequest(http.MethodGet, "/api/algorithms", nil)
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/algorithms expected 200, got %d", rec.Code)
	}
	var rawAlgos []struct {
		ID                string   `json:"id"`
		Name              string   `json:"name"`
		MinDimension      int      `json:"minDimension"`
		AllowedTopologies []string `json:"allowedTopologies"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &rawAlgos); err != nil {
		t.Fatal(err)
	}
	byID := make(map[string]struct {
		Name              string
		MinDimension      int
		AllowedTopologies []string
	}, len(rawAlgos))
	for _, a := range rawAlgos {
		byID[a.ID] = struct {
			Name              string
			MinDimension      int
			AllowedTopologies []string
		}{
			Name:              a.Name,
			MinDimension:      a.MinDimension,
			AllowedTopologies: a.AllowedTopologies,
		}
	}

	expectedMeta := []struct {
		id      string
		minDim  int
		allowed []string
	}{
		{"knotted_corridor", 3, nil},
		{"honeycomb_24cell", 4, []string{maze.TopologyHyper4D}},
		{"hopf_fibration", 3, nil},
		{"klein_bottle", 4, nil},
	}
	for _, exp := range expectedMeta {
		got, ok := byID[exp.id]
		if !ok {
			t.Fatalf("GET /api/algorithms missing %q", exp.id)
		}
		if got.MinDimension != exp.minDim {
			t.Fatalf("algorithm %q expected minDimension=%d, got %d", exp.id, exp.minDim, got.MinDimension)
		}
		if len(got.AllowedTopologies) != len(exp.allowed) {
			t.Fatalf("algorithm %q expected allowedTopologies=%v, got %v", exp.id, exp.allowed, got.AllowedTopologies)
		}
		for i := range exp.allowed {
			if got.AllowedTopologies[i] != exp.allowed[i] {
				t.Fatalf("algorithm %q expected allowedTopologies=%v, got %v", exp.id, exp.allowed, got.AllowedTopologies)
			}
		}
	}

	// 2. Supported pairs return 201, non-empty zones & cellZones, and support spawn + move + move-cell.
	supportedCases := []struct {
		name string
		algo string
		topo string
		body string
	}{
		{"knotted_corridor_cube3d", "knotted_corridor", maze.TopologyCube3D, `{"topology":"cube3d","algorithm":"knotted_corridor","width":5,"height":5,"depth":5,"seed":9006}`},
		{"knotted_corridor_hex3d", "knotted_corridor", maze.TopologyHex3D, `{"topology":"hex3d","algorithm":"knotted_corridor","seed":9007}`},
		{"knotted_corridor_hyper4d", "knotted_corridor", maze.TopologyHyper4D, `{"topology":"hyper4d","algorithm":"knotted_corridor","width":3,"height":3,"depth":3,"sizeT":3,"seed":9008}`},
		{"honeycomb_24cell_hyper4d", "honeycomb_24cell", maze.TopologyHyper4D, `{"topology":"hyper4d","algorithm":"honeycomb_24cell","width":3,"height":3,"depth":3,"sizeT":3,"seed":9009}`},
		{"hopf_fibration_cube3d", "hopf_fibration", maze.TopologyCube3D, `{"topology":"cube3d","algorithm":"hopf_fibration","width":4,"height":4,"depth":4,"seed":9010}`},
		{"hopf_fibration_hex3d", "hopf_fibration", maze.TopologyHex3D, `{"topology":"hex3d","algorithm":"hopf_fibration","seed":9011}`},
		{"hopf_fibration_hyper4d", "hopf_fibration", maze.TopologyHyper4D, `{"topology":"hyper4d","algorithm":"hopf_fibration","width":3,"height":3,"depth":3,"sizeT":3,"seed":9012}`},
		{"hopf_fibration_polar4d", "hopf_fibration", maze.TopologyPolar4D, `{"topology":"polar4d","algorithm":"hopf_fibration","seed":9013}`},
		{"klein_bottle_hyper4d", "klein_bottle", maze.TopologyHyper4D, `{"topology":"hyper4d","algorithm":"klein_bottle","width":3,"height":3,"depth":3,"sizeT":3,"seed":9014}`},
		{"klein_bottle_polar4d", "klein_bottle", maze.TopologyPolar4D, `{"topology":"polar4d","algorithm":"klein_bottle","seed":9015}`},
	}

	for _, tc := range supportedCases {
		t.Run("ok_"+tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(tc.body))
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusCreated {
				t.Fatalf("POST /api/mazes (%s) expected 201, got %d: %s", tc.name, rec.Code, rec.Body.String())
			}
			var created createMazeResponse
			if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
				t.Fatal(err)
			}
			if created.SessionID == "" || created.Maze == nil || created.Maze.Algorithm.ID != tc.algo {
				t.Fatalf("unexpected createMazeResponse for %s: %+v", tc.name, created)
			}
			if len(created.Maze.Zones) == 0 || len(created.Maze.CellZones) == 0 {
				t.Fatalf("%s expected non-empty zones and cellZones, got zones=%d cellZones=%d", tc.name, len(created.Maze.Zones), len(created.Maze.CellZones))
			}

			// Spawn player.
			req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", nil)
			rec = httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("%s spawn expected 200, got %d: %s", tc.name, rec.Code, rec.Body.String())
			}

			// Move by direction.
			req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move", bytes.NewBufferString(`{"direction":"north"}`))
			rec = httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("%s move expected 200, got %d: %s", tc.name, rec.Code, rec.Body.String())
			}

			// Re-spawn and test move-cell along OptimalCells[1].
			var optCells []int
			if created.Maze.Cube3D != nil {
				optCells = created.Maze.Cube3D.OptimalCells
			} else if created.Maze.Hyper4D != nil {
				optCells = created.Maze.Hyper4D.OptimalCells
			}
			if len(optCells) >= 2 {
				req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/spawn", nil)
				rec = httptest.NewRecorder()
				srv.ServeHTTP(rec, req)
				if rec.Code != http.StatusOK {
					t.Fatalf("%s respawn expected 200, got %d: %s", tc.name, rec.Code, rec.Body.String())
				}
				cellJSON, _ := json.Marshal(map[string]int{"cell": optCells[1]})
				req = httptest.NewRequest(http.MethodPost, "/api/sessions/"+created.SessionID+"/move-cell", bytes.NewBuffer(cellJSON))
				rec = httptest.NewRecorder()
				srv.ServeHTTP(rec, req)
				if rec.Code != http.StatusOK {
					t.Fatalf("%s move-cell expected 200, got %d: %s", tc.name, rec.Code, rec.Body.String())
				}
			}
		})
	}

	// 3. Incompatible pairs return 400 Bad Request.
	rejectedCases := []struct {
		name string
		body string
	}{
		{"knotted_corridor_square", `{"topology":"square","algorithm":"knotted_corridor","width":9,"height":7,"seed":1}`},
		{"honeycomb_24cell_square", `{"topology":"square","algorithm":"honeycomb_24cell","width":9,"height":7,"seed":1}`},
		{"hopf_fibration_square", `{"topology":"square","algorithm":"hopf_fibration","width":9,"height":7,"seed":1}`},
		{"klein_bottle_square", `{"topology":"square","algorithm":"klein_bottle","width":9,"height":7,"seed":1}`},
		{"honeycomb_24cell_cube3d", `{"topology":"cube3d","algorithm":"honeycomb_24cell","width":4,"height":4,"depth":4,"seed":1}`},
		{"klein_bottle_cube3d", `{"topology":"cube3d","algorithm":"klein_bottle","width":4,"height":4,"depth":4,"seed":1}`},
		{"honeycomb_24cell_hex4d", `{"topology":"hex4d","algorithm":"honeycomb_24cell","seed":1}`},
	}

	for _, tc := range rejectedCases {
		t.Run("reject_"+tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/mazes", bytes.NewBufferString(tc.body))
			rec := httptest.NewRecorder()
			srv.ServeHTTP(rec, req)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("POST /api/mazes (%s) expected 400, got %d: %s", tc.name, rec.Code, rec.Body.String())
			}
		})
	}
}
