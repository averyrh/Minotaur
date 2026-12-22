# Minotaur

**Minotaur** is a zero-dependency, pure-Go (`CGO_ENABLED=0`) maze generation showcase and interactive navigator with an embedded HTML5 Canvas web interface. It lets you explore **11 distinct maze generation algorithms** step by step or over a chosen duration, inspect each algorithm's bias and optimal BFS solution, and then spawn a player square to walk through the completed maze using your keyboard arrow keys.

## Quick Start

From PowerShell in the repository root:

```powershell
# Run formatting, go vet, all tests, and build bin\minotaur.exe
.\dev.ps1 check

# Launch Minotaur and open it in your default browser
.\dev.ps1 run
```

Or directly with `go`:

```powershell
go run ./cmd/minotaur -addr 127.0.0.1:8080 -open
```

## Features

- **11 Maze Generation Algorithms** — thoroughly documented in Go so you can read each file to learn the intuition, mechanics, complexity, and bias.
- **Viewing Modes**:
  - **Duration**: Smoothly animates generation across a chosen duration (`0.5s`–`30s`, quick presets `1s`, `3s`, `5s`, `10s`) with Pause/Resume/Replay.
  - **Stepwise**: Start (`⏮`), Previous (`◀`), Next (`▶`), Finish (`⏭`), configurable step size (`1 / 5 / 25`), interactive step scrubber, and live per-step narration.
  - **Instant**: Immediately renders the completed maze.
- **Completed Maze Overlays**: Optional BFS shortest-path solution and BFS distance heatmap from Start to Goal.
- **Interactive Player Navigation**: Click **Spawn Player** (or press `P`) to spawn the orange square character at Start (`(0, 0)`) and guide it to the gold Goal diamond using the **Arrow Keys** (or `WASD`). Wall collision, move counting, timer, and victory detection run authoritatively in Go.
- **Optional Wide Corridors, Enemies & Lightweight RPG Mode**:
  - **Wide Corridors (2×)**: Expands every maze cell into a `2×2` open room during play mode so corridors are two lanes wide—letting you sidestep, juke, and run past enemies without changing the maze layout.
  - **Include Enemies**: Spawns 3 tiers of square enemies that switch from patrol to bounded-BFS pursuit when you enter their sight range (marked by a gold alert ring): **Scout** (crimson, agile), **Brute** (larger purple, hits hard), and **Stalker** (rose/gold, long vision & relentless).
  - **Health & Leveling**: Enables bump-to-attack combat with HP, Attack, XP, level-ups (`+3 MaxHP`, `+5` heal, `+1 ATK` per level), randomly spawning **Health Potions** (emerald square `+` pickups that restore `+4 HP`, left untouched if already at full HP), a prominent **top vitals bar** above the canvas, and an **overhead HP bar + level digit** right on the player square. Unchecking **Health & Leveling** gives dodge-only mode; unchecking **Include Enemies** keeps classic maze navigation.
- **Deterministic Seeds**: Every maze displays its PCG seed (`math/rand/v2`) so you can reproduce and compare exact runs.

## Tile Geometries (Topologies)

| Topology | ID | Cell Shape | Max Neighbors | Supported Algorithms |
|---|---|---|---|---|
| Square Grid | `square` | Square | 4 | All 11 algorithms + 2× wide play corridors |
| Hexagonal Honeycomb | `hex` | Regular Hexagon | 6 | 7 graph algorithms (`dfs`, `kruskal`, `prim`, `wilson`, `aldous_broder`, `hunt_and_kill`, `growing_tree`) |
| Cairo Pentagonal | `pentagon` | Equilateral Cairo Pentagon | 5 | 7 graph algorithms |
| Triangular Delta | `triangle` | Equilateral Triangle | 3 | 7 graph algorithms |
| Polar Circular Rings | `polar` | Concentric Ring Sector | 5 | 7 graph algorithms |

On non-grid mazes, a **Dynamic Directional Compass** appears beside the canvas showing rotated clickable arrows aligned to the exact open exits of your current tile (gold for Goal, red for adjacent Enemy, with hover tile preview and on-canvas doorway chevrons). You can click a compass arrow, press number keys **`1`–`6`**, click an adjacent open tile directly on the canvas, or use **Arrow Keys**.

## Included Algorithms (19 Total)

| Algorithm | ID | Category | Topologies | Visual Character |
|---|---|---|---|---|
| Recursive Backtracker (DFS) | `dfs` | Graph Traversal | All 5 | Long winding corridors, few dead ends |
| Randomized Kruskal's | `kruskal` | MST | All 5 | Unbiased clusters merging everywhere |
| Randomized Prim's | `prim` | MST | All 5 | Bushy expansion radiating from seed |
| Wilson's (Loop-Erased Walk) | `wilson` | Uniform Spanning Tree | All 5 | True unbiased UST with visible loop erasure |
| Aldous-Broder | `aldous_broder` | Uniform Spanning Tree | All 5 | True unbiased UST via pure random walk |
| Hunt-and-Kill | `hunt_and_kill` | Graph Traversal | All 5 | Winding DFS-like paths + Hunt scans |
| Recursive Division | `recursive_division` | Wall Adder (Fractal) | Square | Starts open; long straight walls & doorways |
| Eller's Algorithm | `eller` | Row-by-Row Streaming | Square | Streaming row-by-row set merges |
| Growing Tree (50/50 Hybrid) | `growing_tree` | Hybrid Configurable | All 5 | 50% DFS (newest) / 50% Prim's (random) |
| Sidewinder | `sidewinder` | Row-by-Row Biased | Square | Unbroken top corridor; horizontal runs |
| Binary Tree (NW Bias) | `binary_tree` | Baseline Biased | Square | Strong NW diagonal bias; straight edges |
| **Origin Shift** | `origin_shift` | Markov Chain Rewiring | All 5 | Morphs a live spanning tree in place |
| **Noise-Weighted MST** | `noise_mst` | Weighted MST | All 5 | 2D gradient noise valleys & contour bends |
| **Voronoi Crystal Growth** | `voronoi_crystal` | Regional Growth | All 5 | Competing crystal districts + K−1 bridges |
| **Houston's Algorithm** | `houston` | UST Phase-Switch | All 5 | Aldous-Broder (0–33%) → Wilson's (33–100%) |
| **Backbite (Unicursal Path)** | `backbite` | Hamiltonian Markov | Square | Zero-branching snake (`2 dead ends`) |
| **Wave Function Collapse** | `wfc` | Constraint Propagation | Square | Braided motifs with entropy propagation |
| **Cellular Automata (Mazectric)** | `cellular_automata` | Emergent Braided | Square | Organic `B3/S1234` brain-coral stripes |
| **Weave Maze (2.5D Bridges)** | `weave` | Non-Planar Over/Under | Square | Tunnels under perpendicular corridors |

## Project Structure

```text
cmd/minotaur/          CLI entrypoint (`-addr`, `-open`, graceful shutdown)
internal/maze/         Core Grid, bitmask walls, StepRecorder, DisjointSet, BFS solver, and 11 algorithms
internal/game/         Thread-safe Session, bounded Store, and authoritative wall-collision movement
internal/web/          Embedded HTTP server (`//go:embed`) + HTML5 Canvas SPA (`static/`)
dev.ps1                PowerShell task runner (fmt, vet, test, build, check, run, clean)
```

## Keyboard Shortcuts

- **Player Active**: `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight` (or `W`/`A`/`S`/`D`) move the character; `R` respawns at Start.
- **Stepwise Mode**: `ArrowRight` / `.` / `Space` steps forward; `ArrowLeft` / `,` steps backward.
- **Duration Mode**: `Space` toggles Play/Pause.
- **Anytime (outside inputs)**: `P` spawns the player character.
