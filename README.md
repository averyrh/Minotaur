# Minotaur

**Minotaur** is a zero-dependency, pure-Go (`CGO_ENABLED=0`) **2D, 3D, and 4D** maze generation showcase and interactive navigator with an embedded HTML5 Canvas web interface and a **frameless native Windows desktop app**. It lets you explore **20 maze generation algorithms** across **15 tile geometries**, customize the interface with **12 live-preview themes**, inspect each algorithm's bias and optimal BFS solution, and play through completed mazes in Explore, Time Trial, or Action RPG modes.

## Showcase

### 2D Maze Generation

Explore classic and novel 2D mazes across Square, Hexagonal, Cairo Pentagonal, Triangular Delta, and Polar Circular topologies—including 2.5D Weave bridges and multi-algorithm Chaos collages.

<!-- Add your 2D screenshot below (e.g. place it at docs/screenshots/2d-maze.png and uncomment the line) -->
<!-- ![2D Maze Generation](docs/screenshots/2d-maze.png) -->
<img width="3840" height="2062" alt="Screenshot 2026-12-27 122113" src="https://github.com/user-attachments/assets/bc10222a-ca49-48a5-82b3-319fc4ed9f64" />


### 3D Maze Generation

Navigate extruded 3D cubic lattices and polygonal prisms with interactive orbit camera controls, **Cutaway**, **Slice**, **Exploded**, and **X-Ray** views, and a live 2D cross-section slice minimap.

<!-- Add your 3D screenshot below (e.g. place it at docs/screenshots/3d-maze.png and uncomment the line) -->
<!-- ![3D Maze Generation](docs/screenshots/3d-maze.png) -->
<img width="3840" height="2058" alt="Screenshot 2026-12-27 122139" src="https://github.com/user-attachments/assets/7fa85bfc-ebe9-4083-9ecf-72e31261e304" />


### 4D Maze Generation

Traverse 4D hypercubes (tesseracts) and spacetime hyperprisms with **Time Morph** (continuous Past/Future slider and auto-sweep), **Time Gallery**, **Tesseract** projection, and 4D hyperplane rotations (`XYZ`, `TYZ`, `XTZ`, `XYT`).

<!-- Add your 4D screenshot below (e.g. place it at docs/screenshots/4d-maze.png and uncomment the line) -->
<!-- ![4D Maze Generation](docs/screenshots/4d-maze.png) -->
<img width="3840" height="2066" alt="4D_" src="https://github.com/user-attachments/assets/93c529e9-8a7b-432d-875e-e61ff77c9b99" />


## Quick Start

### Desktop App (No Terminal Window)

Minotaur packages as a standalone Windows executable (`dist\Minotaur.exe`) that launches directly into a frameless native window powered by Microsoft Edge WebView2 (with automatic Edge/Chrome `--app=` fallback), custom Minotaur icon, floating glass-pill window controls (`Minimize`, `Maximize/Restore`, `Close`), single-instance focus, and zero browser chrome:

```powershell
# Build standalone dist\Minotaur.exe with embedded icon and manifest
.\dev.ps1 package

# Package, install to %LOCALAPPDATA%\Programs\Minotaur, and add Start Menu & Desktop shortcuts
.\dev.ps1 install

# Launch the packaged desktop executable directly
.\dev.ps1 launch

# Remove the installed app and shortcuts (preserves user profile/theme data)
.\dev.ps1 uninstall
```

User themes, profile progress, stats, journal records, and WebView2 state are persisted under `%LOCALAPPDATA%\Minotaur`.

### Browser / Developer Mode

From PowerShell in the repository root:

```powershell
# Run formatting, go vet, all tests, build bin\minotaur.exe, and package dist\Minotaur.exe
.\dev.ps1 check

# Launch Minotaur and open it in your default browser
.\dev.ps1 run
```

Or run the web server directly with `go`:

```powershell
go run ./cmd/minotaur -addr 127.0.0.1:8080 -open
```

## Features

- **20 Maze Generation Algorithms** across **15 Topologies (2D, 3D, and 4D)** — documented in Go so each file explains intuition, mechanics, complexity, and bias.
- **Viewing Modes & Overlays**:
  - **Duration**: Smoothly animates generation across `0.5s`–`30s` (quick presets `1s`, `3s`, `5s`, `10s`) with Play/Pause/Replay.
  - **Stepwise**: Start (`⏮`), Previous (`◀`), Next (`▶`), Finish (`⏭`), configurable step size (`1 / 5 / 25`), interactive step scrubber, and live narration in the **Current Maze** card at the top of the **Generate** drawer.
  - **Instant**: Immediately renders the completed maze.
  - **Completed Maze Overlays**: BFS shortest-path solution, BFS distance heatmap from Start to Goal, and toggleable **Algorithm Zones** with interactive legend spotlighting for Chaos mazes.
- **Three Play Styles** (authoritative collision, timers, and combat in Go):
  - **Explore**: Classic maze navigation with optional **Waystones** (`2`–`4` pickups), **Lantern Fog** (`2`–`4` cell visibility radius), BFS **Hint** (`H`), and **Undo** (`U`).
  - **Time Trial**: **Zen Pace** or **Countdown** rules with an optional **Ghost Pacer** orb and curated **Flow Series** runs.
  - **Action**: Optional **Wide Corridors (2×)**, three pursuing enemy tiers (**Scout**, **Brute**, **Stalker**) with alert-ring sight ranges and bounded-BFS pursuit, and **Health & Leveling** RPG combat with HP, ATK, XP, level-ups, and **Health Potions**.
- **Progression, Stats & Customization**:
  - **Daily Labyrinth** with date-seeded challenges and solve badges.
  - **Cartographer's Journal** (`J`): Daily, Curated Studies, Atlas coverage matrix, and personal Records.
  - **Stats Dashboard** (`I`): Overview, Combat logs, Breakdown charts, Run History, and JSON profile export/import.
  - **12 Live-Preview Themes** (`O`): Dark, Arcade, and Light palettes (*Obsidian Amber*, *Forest Canopy*, *Warm Parchment*, *Crimson Forge*, *Midnight Slate*, *Stone Crypt*, *Astral Amethyst*, *Abyssal Trench*, *Neon Grid*, *Phosphor CRT*, *Architect Blueprint*, *Nordic Frost*).
  - **Minimalistic Floating-Pill HUD**: Clean floating glass capsules over the full-bleed canvas, optional **Synthesized SFX**, **Focus Mode** (`F`), and deterministic PCG seeds (`math/rand/v2`) with one-click copy.

## Tile Geometries (15 Topologies across 2D, 3D & 4D)

| Dim | Topology | ID | Cell Shape | Max Neighbors | Supported Algorithms |
|---|---|---|---|---|---|
| 2D | Square Grid | `square` | Square | 4 | All 20 algorithms + 2× wide play corridors |
| 2D | Hexagonal Honeycomb | `hex` | Regular Hexagon | 6 | 12 graph algorithms\* |
| 2D | Cairo Pentagonal | `pentagon` | Equilateral Cairo Pentagon | 5 | 12 graph algorithms\* |
| 2D | Triangular Delta | `triangle` | Equilateral Triangle | 3 | 12 graph algorithms\* |
| 2D | Polar Circular Rings | `polar` | Concentric Ring Sector | 5 | 12 graph algorithms\* |
| 3D | 3D Cube | `cube3d` | Cube | 6 | 12 graph algorithms\* |
| 3D | 3D Hexagonal Prism | `hex3d` | Hex Prism | 8 | 12 graph algorithms\* |
| 3D | 3D Cairo Pentagonal Prism | `pentagon3d` | Pentagonal Prism | 7 | 12 graph algorithms\* |
| 3D | 3D Triangular Prism | `triangle3d` | Triangular Prism | 5 | 12 graph algorithms\* |
| 3D | 3D Cylindrical Polar Rings | `polar3d` | Ring Prism | 7 | 12 graph algorithms\* |
| 4D | 4D Hypercube | `hyper4d` | Tesseract | 8 | 12 graph algorithms\* |
| 4D | 4D Hexagonal Hyperprism | `hex4d` | Hex Hyperprism | 10 | 12 graph algorithms\* |
| 4D | 4D Cairo Pentagonal Hyperprism | `pentagon4d` | Pentagonal Hyperprism | 9 | 12 graph algorithms\* |
| 4D | 4D Triangular Hyperprism | `triangle4d` | Triangular Hyperprism | 7 | 12 graph algorithms\* |
| 4D | 4D Cylindrical Polar Spacetime | `polar4d` | Ring Hyperprism | 9 | 12 graph algorithms\* |

_\*12 graph algorithms: `dfs`, `kruskal`, `prim`, `wilson`, `aldous_broder`, `hunt_and_kill`, `growing_tree`, `origin_shift`, `noise_mst`, `voronoi_crystal`, `houston`, and `chaos`._

On polygonal 2D mazes, a **Dynamic Directional Compass** appears in the **Navigate** drawer with clickable exit arrows (number keys `1`–`6` or clicking adjacent tiles directly). On 3D and 4D mazes, contextual toolbars and 2D cross-section slice minimaps appear for slicing, layer/era jumps, and hyperplane swaps.

## Included Algorithms (20 Total)

| Algorithm | ID | Category | Topologies | Visual Character |
|---|---|---|---|---|
| Recursive Backtracker (DFS) | `dfs` | Graph Traversal | All 15 (2D/3D/4D) | Long winding corridors, few dead ends |
| Randomized Kruskal's | `kruskal` | MST | All 15 (2D/3D/4D) | Unbiased clusters merging everywhere |
| Randomized Prim's | `prim` | MST | All 15 (2D/3D/4D) | Bushy expansion radiating from seed |
| Wilson's (Loop-Erased Walk) | `wilson` | Uniform Spanning Tree | All 15 (2D/3D/4D) | True unbiased UST with visible loop erasure |
| Aldous-Broder | `aldous_broder` | Uniform Spanning Tree | All 15 (2D/3D/4D) | True unbiased UST via pure random walk |
| Hunt-and-Kill | `hunt_and_kill` | Graph Traversal | All 15 (2D/3D/4D) | Winding DFS-like paths + Hunt scans |
| Recursive Division | `recursive_division` | Wall Adder (Fractal) | Square (2D) | Starts open; long straight walls & doorways |
| Eller's Algorithm | `eller` | Row-by-Row Streaming | Square (2D) | Streaming row-by-row set merges |
| Growing Tree (50/50 Hybrid) | `growing_tree` | Hybrid Configurable | All 15 (2D/3D/4D) | 50% DFS (newest) / 50% Prim's (random) |
| Sidewinder | `sidewinder` | Row-by-Row Biased | Square (2D) | Unbroken top corridor; horizontal runs |
| Binary Tree (NW Bias) | `binary_tree` | Baseline Biased | Square (2D) | Strong NW diagonal bias; straight edges |
| **Origin Shift** | `origin_shift` | Markov Chain Rewiring | All 15 (2D/3D/4D) | Morphs a live spanning tree in place |
| **Noise-Weighted MST** | `noise_mst` | Weighted MST | All 15 (2D/3D/4D) | 2D gradient noise valleys & contour bends |
| **Voronoi Crystal Growth** | `voronoi_crystal` | Regional Growth | All 15 (2D/3D/4D) | Competing crystal districts + K−1 bridges |
| **Houston's Algorithm** | `houston` | UST Phase-Switch | All 15 (2D/3D/4D) | Aldous-Broder (0–33%) → Wilson's (33–100%) |
| **Backbite (Unicursal Path)** | `backbite` | Hamiltonian Markov | Square (2D) | Zero-branching snake (`2 dead ends`) |
| **Wave Function Collapse** | `wfc` | Constraint Propagation | Square (2D) | Braided motifs with entropy propagation |
| **Cellular Automata (Mazectric)** | `cellular_automata` | Emergent Braided | Square (2D) | Organic `B3/S1234` brain-coral stripes |
| **Weave Maze (2.5D Bridges)** | `weave` | Non-Planar Over/Under | Square (2D) | Tunnels under perpendicular corridors |
| **Chaos (Multi-Algorithm)** | `chaos` | Multi-Algorithm Collage | All 15 (2D/3D/4D) | Partitions into Organic Voronoi or Rectangular BSP zones, each carved by a different algorithm + K−1 bridges |

## Project Structure

```text
cmd/minotaur/          CLI / browser web server entrypoint (`-addr`, `-open`, graceful shutdown)
cmd/minotaur-desktop/  Frameless native Windows desktop entrypoint (`-addr`, `-debug`, `-app-mode`, `-smoke-test`)
cmd/genwinres/         Pure-Go Windows COFF resource generator (multi-size icon + PerMonitorV2 manifest)
internal/desktop/      Pure-Go WebView2 host, COM bindings, frameless chrome, single-instance, app-mode fallback
internal/maze/         2D/3D/4D grids, polygonal tilings, bitmask walls, StepRecorder, BFS solver, and 20 algorithms
internal/game/         Thread-safe Session, bounded Store, Daily Labyrinth, Studies, Puzzles, combat & potions
internal/web/          Embedded HTTP server (`//go:embed`) + HTML5 Canvas SPA (`static/`)
dev.ps1                PowerShell task runner (fmt, vet, test, build, package, install, uninstall, launch, check, run, clean)
```

## Keyboard Shortcuts

- **Movement**: `W`/`A`/`S`/`D` or `↑`/`↓`/`←`/`→` move along corridors; `1`–`6` follow radial exits on polygonal tiles; `E`/`Q` climb Up/Down (3D & 4D); `X`/`Z` step through Future/Past portals (4D); `R` respawns at Start.
- **3D / 4D Camera & Slicing**: `Drag` orbits, `Scroll` zooms, `[` / `]` steps slice layers, `Shift+[` / `Shift+]` steps 4D time eras, `Tab` cycles 4D hyperplane orientation, `V` cycles view mode, `C` resets camera.
- **Generation & Assist**: `Space` plays/pauses animation, `H` toggles BFS hint (while playing), `U` undoes last move (Explore mode).
- **Menus & Overlays**: `G` toggles Generate drawer, `K` toggles Navigate drawer, `F` toggles Focus Mode, `L` toggles color legend, `I` Stats Dashboard, `J` Cartographer's Journal, `O` Settings & Themes, `?` Keyboard Shortcuts, `Esc` closes active overlay.
