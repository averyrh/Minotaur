(function (global) {
  'use strict';

  const DEFAULT_IDLE_MINUTES = 0;
  const VALID_IDLE_MINUTES = [0, 1, 2, 5, 10];
  const EXIT_GRACE_MS = 900;
  const IDLE_MOVE_EXIT_PX = 24;
  const CONTROLS_AWAKE_MS = 2400;
  const CROSSFADE_MS = 380;
  const MAX_DT_MS = 50;

  const PHASE1_GEN_SEC = 6.5;
  const PHASE2_SHIFT_SEC = 5.5;
  const PHASE3_HOLD_SEC = 3.5;
  const DEFAULT_SCENE_SEC = PHASE1_GEN_SEC + PHASE2_SHIFT_SEC + PHASE3_HOLD_SEC; // 15.5s

  const SPATIAL_EXCLUSIVE_ALGOS = new Set([
    'knotted_corridor',
    'hopf_fibration',
    'honeycomb_24cell',
    'klein_bottle',
  ]);

  const POLY_4D_TOPOLOGIES = new Set([
    'hex4d',
    'pentagon4d',
    'triangle4d',
    'polar4d',
  ]);

  const TOPO_LABELS = {
    cube3d: 'Cubic Lattice',
    hex3d: 'Hexagonal Prism',
    pentagon3d: 'Pentagonal Prism',
    triangle3d: 'Triangular Prism',
    polar3d: 'Polar Cylinder',
    hyper4d: 'Tesseract 4D',
    hex4d: 'Hex Hyperprism',
    pentagon4d: 'Pentagon Hyperprism',
    triangle4d: 'Triangle Hyperprism',
    polar4d: 'Polar Hypercylinder',
  };

  const VIEW_LABELS = {
    nowalls: 'Glass Frame',
    walls: 'Solid Walls',
    exploded: 'Exploded Layers',
    tesseract: 'Tesseract Projection',
    morph: 'Hyperplane Morph',
    gallery: 'Timeline Gallery',
  };

  // Curated showcase specs covering all 10 3D/4D topologies and all 16 3D/4D-compatible algorithms.
  // Every entry is strictly validated against live /api/topologies + /api/algorithms metadata before use.
  const SHOWCASE_SPECS = [
    // ── Exclusive spatial algorithms ─────────────────────────────────────────
    {
      topology: 'cube3d',
      algorithm: 'knotted_corridor',
      width: 6, height: 6, depth: 5,
      initialView: { viewMode: 'nowalls', wireOpacity: 0.72, wireContrast: 1.25 },
      shiftView: { viewMode: 'exploded' },
      overlay: { showZones: true, showSolution: false, showHeatmap: false },
      durationSec: 16.5,
    },
    {
      topology: 'hyper4d',
      algorithm: 'honeycomb_24cell',
      width: 4, height: 4, depth: 3, sizeT: 3,
      initialView: { viewMode: 'tesseract', innerMode: 'nowalls', plane: 'xyz', wireOpacity: 0.74 },
      shiftView: { viewMode: 'morph', innerMode: 'nowalls', plane: 'xyz', ghostTemporal: true, morphSweeping: true },
      overlay: { showZones: true, showSolution: false, showHeatmap: false },
      durationSec: 17.5,
    },
    {
      topology: 'cube3d',
      algorithm: 'hopf_fibration',
      width: 5, height: 5, depth: 5,
      initialView: { viewMode: 'nowalls', wireOpacity: 0.76, wireContrast: 1.2 },
      shiftView: { viewMode: 'walls', sliceAxis: 'z' },
      overlay: { showZones: true, showSolution: false, showHeatmap: false },
      durationSec: 16.0,
    },
    {
      topology: 'hyper4d',
      algorithm: 'klein_bottle',
      width: 3, height: 3, depth: 3, sizeT: 4,
      initialView: { viewMode: 'gallery', innerMode: 'nowalls', plane: 'xyz', showAllRifts: true },
      shiftView: { viewMode: 'tesseract', innerMode: 'nowalls', plane: 'xyz', showAllRifts: false },
      overlay: { showZones: true, showSolution: false, showHeatmap: false },
      durationSec: 17.0,
    },
    {
      topology: 'polar4d',
      algorithm: 'klein_bottle',
      initialView: { viewMode: 'tesseract', innerMode: 'nowalls', plane: 'xyz', wireOpacity: 0.78 },
      shiftView: { viewMode: 'morph', innerMode: 'nowalls', plane: 'xyt', ghostTemporal: true, morphSweeping: true },
      overlay: { showZones: true, showSolution: false, showHeatmap: false },
      durationSec: 16.5,
    },
    {
      topology: 'hex3d',
      algorithm: 'hopf_fibration',
      initialView: { viewMode: 'nowalls', wireOpacity: 0.76, wireContrast: 1.2 },
      shiftView: { viewMode: 'exploded' },
      overlay: { showZones: true, showSolution: false, showHeatmap: false },
      durationSec: 16.0,
    },
    {
      topology: 'pentagon4d',
      algorithm: 'knotted_corridor',
      initialView: { viewMode: 'morph', innerMode: 'nowalls', plane: 'xyz', ghostTemporal: false },
      shiftView: { viewMode: 'morph', innerMode: 'exploded', plane: 'xyt', ghostTemporal: true, morphSweeping: true },
      overlay: { showZones: true, showSolution: false, showHeatmap: false },
      durationSec: 16.5,
    },

    // ── Chaos (Voronoi multi-algorithm regions) ──────────────────────────────
    {
      topology: 'cube3d',
      algorithm: 'chaos',
      width: 6, height: 6, depth: 5,
      chaos: { layout: 'voronoi', zones: 4 },
      initialView: { viewMode: 'nowalls', wireOpacity: 0.70, wireContrast: 1.2 },
      shiftView: { viewMode: 'exploded' },
      overlay: { showZones: true, showSolution: false, showHeatmap: false },
      durationSec: 16.5,
    },
    {
      topology: 'hyper4d',
      algorithm: 'chaos',
      width: 3, height: 3, depth: 3, sizeT: 3,
      chaos: { layout: 'voronoi', zones: 4 },
      initialView: { viewMode: 'tesseract', innerMode: 'nowalls', plane: 'xyz', wireOpacity: 0.74 },
      shiftView: { viewMode: 'gallery', innerMode: 'nowalls', plane: 'xyz', showAllRifts: true },
      overlay: { showZones: true, showSolution: false, showHeatmap: false },
      durationSec: 17.0,
    },

    // ── Universal algorithms across all 10 topologies ────────────────────────
    {
      topology: 'hex3d',
      algorithm: 'voronoi_crystal',
      initialView: { viewMode: 'nowalls', wireOpacity: 0.74, wireContrast: 1.15 },
      shiftView: { viewMode: 'walls', sliceAxis: 'z' },
      overlay: { showZones: false, showSolution: false, showHeatmap: true },
      durationSec: 15.5,
    },
    {
      topology: 'hex4d',
      algorithm: 'wilson',
      initialView: { viewMode: 'morph', innerMode: 'nowalls', plane: 'xyz', morphSweeping: true },
      shiftView: { viewMode: 'gallery', innerMode: 'nowalls', plane: 'xyz', showAllRifts: true },
      overlay: { showZones: false, showSolution: true, showHeatmap: false },
      durationSec: 16.0,
    },
    {
      topology: 'pentagon3d',
      algorithm: 'origin_shift',
      initialView: { viewMode: 'exploded', wireOpacity: 0.78, wireContrast: 1.15 },
      shiftView: { viewMode: 'nowalls' },
      overlay: { showZones: false, showSolution: true, showHeatmap: false },
      durationSec: 15.5,
    },
    {
      topology: 'triangle4d',
      algorithm: 'noise_mst',
      initialView: { viewMode: 'tesseract', innerMode: 'nowalls', plane: 'xyz', wireOpacity: 0.76 },
      shiftView: { viewMode: 'gallery', innerMode: 'nowalls', plane: 'xyz', showAllRifts: true },
      overlay: { showZones: false, showSolution: false, showHeatmap: true },
      durationSec: 16.0,
    },
    {
      topology: 'triangle3d',
      algorithm: 'houston',
      initialView: { viewMode: 'nowalls', wireOpacity: 0.76, wireContrast: 1.2 },
      shiftView: { viewMode: 'exploded' },
      overlay: { showZones: false, showSolution: false, showHeatmap: true },
      durationSec: 15.5,
    },
    {
      topology: 'hyper4d',
      algorithm: 'dfs',
      width: 3, height: 3, depth: 3, sizeT: 3,
      initialView: { viewMode: 'morph', innerMode: 'nowalls', plane: 'xyz', morphSweeping: true },
      shiftView: { viewMode: 'morph', innerMode: 'nowalls', plane: 'tyz', ghostTemporal: true, morphSweeping: true },
      overlay: { showZones: false, showSolution: true, showHeatmap: false },
      durationSec: 16.0,
    },
    {
      topology: 'polar3d',
      algorithm: 'prim',
      initialView: { viewMode: 'nowalls', wireOpacity: 0.78, wireContrast: 1.2 },
      shiftView: { viewMode: 'walls', sliceAxis: 'z' },
      overlay: { showZones: false, showSolution: false, showHeatmap: true },
      durationSec: 15.5,
    },
    {
      topology: 'polar4d',
      algorithm: 'kruskal',
      initialView: { viewMode: 'gallery', innerMode: 'nowalls', plane: 'xyz', showAllRifts: true },
      shiftView: { viewMode: 'tesseract', innerMode: 'nowalls', plane: 'xyz', showAllRifts: false },
      overlay: { showZones: false, showSolution: true, showHeatmap: false },
      durationSec: 16.0,
    },
    {
      topology: 'cube3d',
      algorithm: 'growing_tree',
      width: 5, height: 5, depth: 5,
      initialView: { viewMode: 'exploded', wireOpacity: 0.76, wireContrast: 1.2 },
      shiftView: { viewMode: 'nowalls' },
      overlay: { showZones: false, showSolution: true, showHeatmap: false },
      durationSec: 15.5,
    },
    {
      topology: 'pentagon4d',
      algorithm: 'hunt_and_kill',
      initialView: { viewMode: 'gallery', innerMode: 'nowalls', plane: 'xyz', showAllRifts: true },
      shiftView: { viewMode: 'tesseract', innerMode: 'nowalls', plane: 'xyz', showAllRifts: false },
      overlay: { showZones: false, showSolution: false, showHeatmap: true },
      durationSec: 16.0,
    },
    {
      topology: 'hex3d',
      algorithm: 'aldous_broder',
      initialView: { viewMode: 'nowalls', wireOpacity: 0.76, wireContrast: 1.15 },
      shiftView: { viewMode: 'exploded' },
      overlay: { showZones: false, showSolution: true, showHeatmap: false },
      durationSec: 15.5,
    },
    {
      topology: 'hex4d',
      algorithm: 'voronoi_crystal',
      initialView: { viewMode: 'tesseract', innerMode: 'nowalls', plane: 'xyz', wireOpacity: 0.76 },
      shiftView: { viewMode: 'morph', innerMode: 'exploded', plane: 'xyt', ghostTemporal: true, morphSweeping: true },
      overlay: { showZones: false, showSolution: false, showHeatmap: true },
      durationSec: 16.0,
    },
    {
      topology: 'triangle3d',
      algorithm: 'origin_shift',
      initialView: { viewMode: 'nowalls', wireOpacity: 0.78, wireContrast: 1.2 },
      shiftView: { viewMode: 'walls', sliceAxis: 'z' },
      overlay: { showZones: false, showSolution: true, showHeatmap: false },
      durationSec: 15.5,
    },
    {
      topology: 'polar3d',
      algorithm: 'noise_mst',
      initialView: { viewMode: 'exploded', wireOpacity: 0.76, wireContrast: 1.18 },
      shiftView: { viewMode: 'nowalls' },
      overlay: { showZones: false, showSolution: false, showHeatmap: true },
      durationSec: 15.5,
    },
    {
      topology: 'triangle4d',
      algorithm: 'wilson',
      initialView: { viewMode: 'morph', innerMode: 'nowalls', plane: 'xyz', morphSweeping: true },
      shiftView: { viewMode: 'morph', innerMode: 'nowalls', plane: 'xyt', ghostTemporal: true, morphSweeping: true },
      overlay: { showZones: false, showSolution: true, showHeatmap: false },
      durationSec: 16.0,
    },
  ];

  // ── Pure helpers (exported under _internals for Node.js testing) ──────────

  function clampNum(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function clampAxis(requested, defVal, minVal, maxVal) {
    const base = (typeof requested === 'number' && Number.isFinite(requested))
      ? Math.round(requested)
      : (typeof defVal === 'number' && Number.isFinite(defVal) ? Math.round(defVal) : 1);
    const hasMin = typeof minVal === 'number' && Number.isFinite(minVal) && minVal > 0;
    const hasMax = typeof maxVal === 'number' && Number.isFinite(maxVal) && maxVal > 0;
    let out = base;
    if (hasMin && out < minVal) out = minVal;
    if (hasMax && out > maxVal) out = maxVal;
    if (out < 1) out = 1;
    return out;
  }

  function isPoly4DTopology(topoId) {
    return POLY_4D_TOPOLOGIES.has(String(topoId || ''));
  }

  function sanitizePlane(plane, topoId) {
    const id = String(plane || 'xyz');
    if (isPoly4DTopology(topoId)) {
      return id === 'xyt' ? 'xyt' : 'xyz';
    }
    if (id === 'xyz' || id === 'xyt' || id === 'xzt' || id === 'yzt' || id === 'tyz') {
      return id;
    }
    return 'xyz';
  }

  function clampSceneDims(spec, topoInfo) {
    const src = spec || {};
    const t = topoInfo || {};
    const dim = Number(t.dimension) || (isPoly4DTopology(src.topology) || src.topology === 'hyper4d' ? 4 : 3);
    const width = clampAxis(src.width, t.defaultWidth, t.minWidth, t.maxWidth);
    const height = t.singleDim
      ? width
      : clampAxis(src.height, t.defaultHeight, t.minHeight, t.maxHeight);
    const out = { width, height };
    if (dim >= 3) {
      out.depth = clampAxis(src.depth, t.defaultDepth || 3, t.minDepth || 2, t.maxDepth || 12);
    }
    if (dim >= 4) {
      out.sizeT = clampAxis(src.sizeT, t.defaultSizeT || 3, t.minSizeT || 2, t.maxSizeT || 8);
    }
    return out;
  }

  function algoSupportsTopology(algoInfo, topoInfo) {
    if (!algoInfo || !topoInfo) return false;
    if (algoInfo.gridOnly && topoInfo.id !== 'square') {
      return false;
    }
    if (typeof algoInfo.minDimension === 'number' && algoInfo.minDimension > 0) {
      if ((Number(topoInfo.dimension) || 2) < algoInfo.minDimension) return false;
    }
    if (algoInfo.exclusiveTopology && algoInfo.exclusiveTopology !== topoInfo.id) {
      return false;
    }
    if (Array.isArray(algoInfo.allowedTopologies) && algoInfo.allowedTopologies.length > 0) {
      if (!algoInfo.allowedTopologies.includes(topoInfo.id)) return false;
    }
    if (Array.isArray(algoInfo.supportedTopologies) && algoInfo.supportedTopologies.length > 0) {
      if (!algoInfo.supportedTopologies.includes(topoInfo.id)) return false;
    }
    return true;
  }

  function cloneViewSpec(view, topoId, dim) {
    const v = view ? Object.assign({}, view) : {};
    if (dim >= 4) {
      v.viewMode = v.viewMode || 'tesseract';
      v.innerMode = v.innerMode || 'nowalls';
      v.plane = sanitizePlane(v.plane, topoId);
      if (v.plane === 'tyz') {
        // Hyperplane swap supported only for Cartesian hyper4d; normalize safely otherwise.
        v.plane = isPoly4DTopology(topoId) ? 'xyz' : 'tyz';
      }
    } else {
      v.viewMode = v.viewMode || 'nowalls';
      if (v.sliceAxis && v.sliceAxis !== 'x' && v.sliceAxis !== 'y' && v.sliceAxis !== 'z') {
        v.sliceAxis = 'z';
      }
    }
    return v;
  }

  function buildShowcaseCatalog(topologies, algorithms) {
    const topoList = Array.isArray(topologies) ? topologies : [];
    const algoList = Array.isArray(algorithms) ? algorithms : [];
    const topoMap = Object.create(null);
    const algoMap = Object.create(null);

    for (let i = 0; i < topoList.length; i++) {
      const t = topoList[i];
      if (t && t.id && (Number(t.dimension) === 3 || Number(t.dimension) === 4)) {
        topoMap[t.id] = t;
      }
    }
    for (let i = 0; i < algoList.length; i++) {
      const a = algoList[i];
      if (a && a.id) {
        algoMap[a.id] = a;
      }
    }

    const catalog = [];
    for (let i = 0; i < SHOWCASE_SPECS.length; i++) {
      const spec = SHOWCASE_SPECS[i];
      const topoInfo = topoMap[spec.topology];
      const algoInfo = algoMap[spec.algorithm];
      if (!topoInfo || !algoInfo) continue;
      if (!algoSupportsTopology(algoInfo, topoInfo)) continue;

      const dim = Number(topoInfo.dimension);
      const dims = clampSceneDims(spec, topoInfo);
      const overlay = spec.overlay
        ? Object.assign({}, spec.overlay)
        : (spec.algorithm === 'chaos' || SPATIAL_EXCLUSIVE_ALGOS.has(spec.algorithm)
          ? { showZones: true, showSolution: false, showHeatmap: false }
          : { showZones: false, showSolution: true, showHeatmap: false });

      const entry = {
        id: `${spec.topology}:${spec.algorithm}:${i}`,
        topology: spec.topology,
        topologyName: topoInfo.name || TOPO_LABELS[spec.topology] || spec.topology,
        algorithm: spec.algorithm,
        algorithmName: algoInfo.name || spec.algorithm,
        dimension: dim,
        width: dims.width,
        height: dims.height,
        initialView: cloneViewSpec(spec.initialView, spec.topology, dim),
        shiftView: spec.shiftView ? cloneViewSpec(spec.shiftView, spec.topology, dim) : null,
        overlay,
        durationSec: spec.durationSec || DEFAULT_SCENE_SEC,
        isPoly4D: isPoly4DTopology(spec.topology),
      };
      if (dims.depth != null) entry.depth = dims.depth;
      if (dims.sizeT != null) entry.sizeT = dims.sizeT;
      if (spec.chaos) entry.chaos = Object.assign({}, spec.chaos);
      catalog.push(entry);
    }

    return catalog;
  }

  function buildShuffledPlaylist(catalog, rngFn) {
    const items = Array.isArray(catalog) ? catalog.slice() : [];
    if (items.length <= 1) return items;
    const rng = typeof rngFn === 'function' ? rngFn : Math.random;

    function shuffleInPlace(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    }

    const pool3 = shuffleInPlace(items.filter((it) => it.dimension === 3));
    const pool4 = shuffleInPlace(items.filter((it) => it.dimension === 4));
    const other = shuffleInPlace(items.filter((it) => it.dimension !== 3 && it.dimension !== 4));

    const result = [];
    let preferDim = (pool3.length >= pool4.length) ? 3 : 4;

    function pickBest(pool, last) {
      if (pool.length === 0) return null;
      if (!last) return pool.shift();
      // Prefer neither same algo nor same topology.
      for (let i = 0; i < pool.length; i++) {
        if (pool[i].algorithm !== last.algorithm && pool[i].topology !== last.topology) {
          return pool.splice(i, 1)[0];
        }
      }
      // Next prefer different algorithm.
      for (let i = 0; i < pool.length; i++) {
        if (pool[i].algorithm !== last.algorithm) {
          return pool.splice(i, 1)[0];
        }
      }
      // Next prefer different topology.
      for (let i = 0; i < pool.length; i++) {
        if (pool[i].topology !== last.topology) {
          return pool.splice(i, 1)[0];
        }
      }
      return pool.shift();
    }

    while (pool3.length > 0 || pool4.length > 0 || other.length > 0) {
      const last = result.length > 0 ? result[result.length - 1] : null;
      const primary = preferDim === 3 ? pool3 : pool4;
      const secondary = preferDim === 3 ? pool4 : pool3;
      let next = pickBest(primary, last);
      if (!next) next = pickBest(secondary, last);
      if (!next) next = pickBest(other, last);
      if (!next) break;
      result.push(next);
      preferDim = next.dimension === 3 ? 4 : 3;
    }

    return result;
  }

  function computeOrbitPose(dim, elapsedSec, viewState, opts) {
    const t = Math.max(0, Number(elapsedSec) || 0);
    const vs = viewState || {};
    const o = opts || {};
    const reduced = Boolean(o.reducedMotion);
    const speedScale = reduced ? 0.2 : 1.0;
    const ampScale = reduced ? 0.25 : 1.0;
    const dtSec = clampNum(Number(o.dtSec != null ? o.dtSec : 1 / 60), 0, MAX_DT_MS / 1000);
    const is4D = Number(dim) >= 4;

    const baseYaw = Number.isFinite(vs.yaw) ? vs.yaw : -0.62;
    const yawRate = (is4D ? 0.28 : 0.34) * speedScale;
    const yaw = baseYaw + yawRate * dtSec;

    const pitchCenter = is4D ? 0.40 : 0.42;
    const pitchAmp = (is4D ? 0.18 : 0.24) * ampScale;
    const pitchFreq = (is4D ? 0.33 : 0.41) * speedScale;
    const pitch = pitchCenter + pitchAmp * Math.sin(t * pitchFreq);

    const zoomFreq = 0.29 * speedScale;
    const zoomCenter = 0.96;
    const zoomAmp = 0.03 * ampScale;
    const zoom = clampNum(zoomCenter + zoomAmp * Math.sin(t * zoomFreq), 0.92, 0.99);

    const pose = { yaw, pitch, zoom };

    if (!is4D) {
      if (vs.viewMode === 'walls' && Number.isFinite(o.maxSlice) && o.maxSlice >= 0) {
        const maxSlice = Math.max(0, Math.floor(o.maxSlice));
        const interval = reduced ? 3.2 : (Number(o.sliceStepIntervalSec) || 1.45);
        if (maxSlice === 0) {
          pose.sliceIndex = 0;
        } else {
          const cycle = maxSlice * 2;
          const step = Math.floor(t / Math.max(0.25, interval)) % cycle;
          pose.sliceIndex = step <= maxSlice ? step : cycle - step;
        }
      }
      return pose;
    }

    // 4D orbit
    const curRotXW = Number.isFinite(vs.rotXW) ? vs.rotXW : 0.35;
    const curRotYW = Number.isFinite(vs.rotYW) ? vs.rotYW : 0.22;
    const maxH = Number.isFinite(o.maxH) ? Math.max(0, o.maxH) : 2;

    if (vs.viewMode === 'tesseract' || !vs.viewMode) {
      pose.rotXW = curRotXW + 0.28 * speedScale * dtSec;
      pose.rotYW = curRotYW + 0.19 * speedScale * dtSec;
    } else {
      pose.rotXW = curRotXW;
      pose.rotYW = curRotYW;
    }

    if (vs.viewMode === 'morph') {
      if (maxH <= 0) {
        pose.morphH = 0;
      } else {
        const morphFreq = (reduced ? 0.14 : 0.52);
        const phase = 0.5 - 0.5 * Math.cos(t * morphFreq);
        pose.morphH = clampNum(phase * maxH, 0, maxH);
      }
    }

    return pose;
  }

  // ── Runtime state ─────────────────────────────────────────────────────────

  let deps = null;
  let initialized = false;
  let listenersAttached = false;

  let active = false;
  let trigger = 'manual'; // 'manual' | 'idle'
  let paused = false;
  let captionEnabled = true;
  let idleMinutes = DEFAULT_IDLE_MINUTES;

  let snapshot = null;
  let playlist = [];
  let playlistIndex = -1;
  let currentScene = null;
  let currentSceneSeed = 0;
  let currentTotalSteps = 0;
  let lastAppliedStep = -1;
  let midShiftApplied = false;
  let overlayApplied = false;
  let sceneLoading = false;
  let sceneTransitioning = false;
  let pendingFadeDelta = 1;
  let sceneElapsedSec = 0;
  let lastFrameTs = 0;
  let rafId = null;
  let abortController = null;
  let fadeTimer = null;

  let startedAtMs = 0;
  let idleExitAnchor = null; // { x, y }
  let idleTimer = null;
  let controlsAwakeTimer = null;
  let seedCounter = 0;

  let dom = {
    canvasContainer: null,
    caption: null,
    captionDim: null,
    captionTopo: null,
    captionView: null,
    captionAlgo: null,
    progressFill: null,
    controls: null,
    prevBtn: null,
    pauseBtn: null,
    nextBtn: null,
    viewBtn: null,
    captionBtn: null,
    playBtn: null,
    sceneDots: null,
    exitBtn: null,
  };

  function hasDocument() {
    return typeof global.document !== 'undefined' && global.document !== null;
  }

  function prefersReducedMotion() {
    try {
      if (typeof global.matchMedia !== 'function') return false;
      return Boolean(global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function isDocHidden() {
    return hasDocument() && Boolean(global.document.hidden);
  }

  function byId(id) {
    if (!hasDocument() || typeof global.document.getElementById !== 'function') return null;
    return global.document.getElementById(id);
  }

  function refreshDomRefs() {
    dom.canvasContainer = byId('canvas-container');
    dom.caption = byId('screensaver-caption');
    dom.captionDim = byId('ss-caption-dim');
    dom.captionTopo = byId('ss-caption-topo');
    dom.captionView = byId('ss-caption-view');
    dom.captionAlgo = byId('ss-caption-algo');
    dom.progressFill = byId('ss-progress-fill');
    dom.controls = byId('screensaver-controls');
    dom.prevBtn = byId('ss-prev-btn');
    dom.pauseBtn = byId('ss-pause-btn');
    dom.nextBtn = byId('ss-next-btn');
    dom.viewBtn = byId('ss-view-btn');
    dom.captionBtn = byId('ss-caption-btn');
    dom.playBtn = byId('ss-play-btn');
    dom.sceneDots = byId('ss-scene-dots');
    dom.exitBtn = byId('ss-exit-btn');
  }

  function nextSeed() {
    seedCounter = (seedCounter + 1) % 999999;
    const nowPart = Date.now() % 1000000;
    const randPart = Math.floor(Math.random() * 100000);
    return Math.max(1, (nowPart + randPart + seedCounter * 7919) & 0x7fffffff);
  }

  function getActiveViewLabel(scene) {
    if (!scene || !deps || typeof deps.getState !== 'function') return '';
    const s = deps.getState();
    if (!s) return '';
    if (scene.dimension >= 4) {
      const vs = s.hyper4dView;
      const vm = vs ? vs.viewMode : (scene.initialView && scene.initialView.viewMode);
      const base = VIEW_LABELS[vm] || vm || '4D';
      if (vm === 'morph' && vs && vs.plane) {
        return `${base} (${vs.plane.toUpperCase()})`;
      }
      return base;
    }
    const vs = s.cube3dView;
    const vm = vs ? vs.viewMode : (scene.initialView && scene.initialView.viewMode);
    return VIEW_LABELS[vm] || vm || '3D';
  }

  function updateSceneDots() {
    if (!dom.sceneDots) return;
    if (!active || playlist.length === 0) {
      dom.sceneDots.innerHTML = '';
      return;
    }
    const maxDots = Math.min(playlist.length, 24);
    const activeIdx = playlistIndex >= 0 ? (playlistIndex % maxDots) : 0;
    let html = '';
    for (let i = 0; i < maxDots; i++) {
      html += `<span class="ss-scene-dot${i === activeIdx ? ' is-active' : ''}" aria-hidden="true"></span>`;
    }
    dom.sceneDots.innerHTML = html;
  }

  function updateCaption() {
    if (!dom.caption) return;
    if (!active || !currentScene) {
      dom.caption.classList.remove('is-visible', 'is-dimmed');
      updateSceneDots();
      return;
    }
    dom.caption.classList.toggle('is-visible', captionEnabled);
    dom.caption.classList.toggle('is-dimmed', !captionEnabled);
    if (dom.captionDim) dom.captionDim.textContent = `${currentScene.dimension}D`;
    if (dom.captionTopo) dom.captionTopo.textContent = currentScene.topologyName || TOPO_LABELS[currentScene.topology] || currentScene.topology;
    if (dom.captionView) dom.captionView.textContent = getActiveViewLabel(currentScene);
    if (dom.captionAlgo) dom.captionAlgo.textContent = currentScene.algorithmName || currentScene.algorithm;
    if (dom.pauseBtn) {
      dom.pauseBtn.textContent = paused ? '▶' : '⏸';
      dom.pauseBtn.setAttribute('aria-label', paused ? 'Resume showcase' : 'Pause showcase');
      dom.pauseBtn.setAttribute('title', paused ? 'Resume (Space)' : 'Pause (Space)');
    }
    if (dom.captionBtn) {
      dom.captionBtn.classList.toggle('is-active', captionEnabled);
      dom.captionBtn.setAttribute('aria-pressed', captionEnabled ? 'true' : 'false');
    }
    updateSceneDots();
  }

  function updateProgressBar() {
    if (!dom.progressFill || !currentScene) return;
    const dur = Math.max(1, currentScene.durationSec || DEFAULT_SCENE_SEC);
    const pct = clampNum((sceneElapsedSec / dur) * 100, 0, 100);
    dom.progressFill.style.width = `${pct.toFixed(1)}%`;
  }

  function setFading(fading) {
    if (!dom.canvasContainer || !dom.canvasContainer.classList) return;
    dom.canvasContainer.classList.toggle('is-ss-fading', Boolean(fading));
  }

  function setCursorHidden(hidden) {
    if (!hasDocument()) return;
    const targets = [global.document.documentElement, global.document.body];
    for (let i = 0; i < targets.length; i++) {
      if (targets[i] && targets[i].classList) {
        targets[i].classList.toggle('screensaver-cursor-hidden', Boolean(hidden));
      }
    }
  }

  function wakeControls() {
    if (!active || trigger !== 'manual') return;
    if (dom.controls && dom.controls.classList) {
      dom.controls.classList.add('is-awake');
    }
    setCursorHidden(false);
    if (controlsAwakeTimer) {
      clearTimeout(controlsAwakeTimer);
    }
    controlsAwakeTimer = setTimeout(() => {
      controlsAwakeTimer = null;
      if (!active) return;
      if (dom.controls && dom.controls.classList) {
        dom.controls.classList.remove('is-awake');
      }
      setCursorHidden(true);
    }, CONTROLS_AWAKE_MS);
  }

  function hideControlsImmediately() {
    if (controlsAwakeTimer) {
      clearTimeout(controlsAwakeTimer);
      controlsAwakeTimer = null;
    }
    if (dom.controls && dom.controls.classList) {
      dom.controls.classList.remove('is-awake');
    }
  }

  // ── Idle timer ────────────────────────────────────────────────────────────

  function clearIdleTimer() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  }

  function scheduleIdleTimer() {
    clearIdleTimer();
    if (active || idleMinutes <= 0 || !initialized) return;
    const ms = idleMinutes * 60 * 1000;
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (active || idleMinutes <= 0 || !deps) return;
      if (isDocHidden()) {
        scheduleIdleTimer();
        return;
      }
      if (typeof deps.isBusyForIdle === 'function' && deps.isBusyForIdle()) {
        scheduleIdleTimer();
        return;
      }
      start({ trigger: 'idle' });
    }, ms);
  }

  function onUserActivity() {
    if (active) return;
    scheduleIdleTimer();
  }

  // ── Scene loading & playlist ──────────────────────────────────────────────

  function rebuildPlaylist() {
    if (!deps) {
      playlist = [];
      return;
    }
    const topos = typeof deps.getTopologies === 'function' ? deps.getTopologies() : [];
    const algos = typeof deps.getAlgorithms === 'function' ? deps.getAlgorithms() : [];
    const catalog = buildShowcaseCatalog(topos, algos);
    playlist = buildShuffledPlaylist(catalog);
    playlistIndex = -1;
  }

  function getMaxHyperH(scene) {
    if (!scene || !deps || typeof deps.getState !== 'function') return 2;
    const s = deps.getState();
    const h4 = s && s.maze ? s.maze.hyper4d : null;
    const vs = s ? s.hyper4dView : null;
    const plane = vs && vs.plane ? vs.plane : 'xyz';
    if (!h4) return Math.max(0, (scene.sizeT || 3) - 1);
    const dims = [h4.width || 3, h4.height || 3, h4.depth || 3, h4.sizeT || 3];
    if (plane === 'xyt') return Math.max(0, dims[2] - 1);
    if (plane === 'xzt') return Math.max(0, dims[1] - 1);
    if (plane === 'yzt' || plane === 'tyz') return Math.max(0, dims[0] - 1);
    return Math.max(0, dims[3] - 1);
  }

  function getMaxCubeSlice(scene) {
    if (!scene || !deps || typeof deps.getState !== 'function') return 4;
    const s = deps.getState();
    const c3 = s && s.maze ? s.maze.cube3d : null;
    const vs = s ? s.cube3dView : null;
    const axis = vs && vs.sliceAxis ? vs.sliceAxis : 'z';
    if (!c3) return Math.max(0, (scene.depth || 5) - 1);
    if (axis === 'x') return Math.max(0, (c3.width || 5) - 1);
    if (axis === 'y') return Math.max(0, (c3.height || 5) - 1);
    return Math.max(0, (c3.depth || 5) - 1);
  }

  function cancelPendingLoad() {
    if (abortController) {
      try { abortController.abort(); } catch (_) { /* ignore */ }
      abortController = null;
    }
    if (fadeTimer) {
      clearTimeout(fadeTimer);
      fadeTimer = null;
    }
  }

  async function loadPlaylistScene(index) {
    if (!active || !deps || playlist.length === 0) return;
    cancelPendingLoad();

    const wrapped = ((index % playlist.length) + playlist.length) % playlist.length;
    playlistIndex = wrapped;
    const scene = playlist[wrapped];
    currentScene = scene;
    currentTotalSteps = 0;
    lastAppliedStep = -1;
    midShiftApplied = false;
    overlayApplied = false;
    sceneElapsedSec = 0;
    sceneLoading = true;
    sceneTransitioning = false;

    const ac = typeof global.AbortController === 'function' ? new global.AbortController() : null;
    abortController = ac;

    updateCaption();
    updateProgressBar();

    const seed = nextSeed();
    currentSceneSeed = seed;
    const req = {
      topology: scene.topology,
      algorithm: scene.algorithm,
      width: scene.width,
      height: scene.height,
      seed,
      initialView: scene.initialView ? Object.assign({}, scene.initialView) : undefined,
      overlay: { showZones: Boolean(scene.overlay && scene.overlay.showZones), showSolution: false, showHeatmap: false },
    };
    if (scene.depth != null) req.depth = scene.depth;
    if (scene.sizeT != null) req.sizeT = scene.sizeT;
    if (scene.chaos) req.chaos = Object.assign({}, scene.chaos);

    try {
      const res = await deps.loadScene(req, ac ? ac.signal : undefined);
      if (!active || ac !== abortController) return;
      abortController = null;
      sceneLoading = false;

      if (!res || !res.ok) {
        // Skip failed scene gracefully after short pause.
        scheduleNextSceneWithFade(1);
        return;
      }

      currentTotalSteps = Math.max(0, Number(res.totalSteps) || 0);
      lastAppliedStep = 0;
      sceneElapsedSec = 0;
      lastFrameTs = 0;

      // Apply initial view cleanly so caption & orbit start aligned.
      if (scene.initialView && typeof deps.applyViewShift === 'function') {
        const initShift = Object.assign({}, scene.initialView);
        if (scene.dimension >= 4) {
          initShift.plane = sanitizePlane(initShift.plane, scene.topology);
        }
        deps.applyViewShift(initShift);
        applyInitialZoomForView(scene, initShift.viewMode);
      }

      // Immediately show zones for Chaos & spatial-exclusive algos if requested during build.
      if (scene.overlay && scene.overlay.showZones && typeof deps.setOverlays === 'function') {
        deps.setOverlays({ showZones: true, showSolution: false, showHeatmap: false });
      }

      if (typeof deps.render === 'function') deps.render();
      setFading(false);
      updateCaption();
      updateProgressBar();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (!active || ac !== abortController) return;
      abortController = null;
      sceneLoading = false;
      setFading(false);
      scheduleNextSceneWithFade(1);
    }
  }

  function scheduleNextSceneWithFade(delta) {
    if (!active || sceneTransitioning) return;
    cancelPendingLoad();
    sceneLoading = false;
    sceneTransitioning = true;
    pendingFadeDelta = delta >= 0 ? 1 : -1;
    setFading(true);
    if (isDocHidden()) return;
    fadeTimer = setTimeout(() => {
      fadeTimer = null;
      if (!active || isDocHidden()) return;
      if (playlist.length === 0) rebuildPlaylist();
      if (playlist.length === 0) return;
      loadPlaylistScene(playlistIndex + pendingFadeDelta);
    }, CROSSFADE_MS);
  }

  // ── Animation loop ────────────────────────────────────────────────────────

  function stopRaf() {
    if (rafId != null && typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(rafId);
    }
    rafId = null;
    lastFrameTs = 0;
  }

  function ensureRaf() {
    if (!active || isDocHidden() || rafId != null) return;
    if (typeof global.requestAnimationFrame !== 'function') return;
    rafId = global.requestAnimationFrame(tick);
  }

  function applyInitialZoomForView(scene, _viewMode) {
    if (!scene || !deps || typeof deps.getState !== 'function') return;
    const s = deps.getState();
    const vs = scene.dimension >= 4 ? (s && s.hyper4dView) : (s && s.cube3dView);
    if (!vs) return;
    vs.zoom = vs.targetZoom = 0.96;
  }

  function applyOrbitPose(scene, dtSec) {
    if (!scene || !deps || typeof deps.getState !== 'function') return;
    const s = deps.getState();
    if (!s) return;
    const reduced = prefersReducedMotion();

    if (scene.dimension >= 4) {
      const vs = s.hyper4dView;
      if (!vs) return;
      const pose = computeOrbitPose(4, sceneElapsedSec, vs, {
        reducedMotion: reduced,
        dtSec,
        maxH: getMaxHyperH(scene),
        isPoly4D: scene.isPoly4D,
      });
      // Assign both current AND target so hyper4d.js transitions never fight the orbit.
      vs.yaw = vs.targetYaw = pose.yaw;
      vs.pitch = vs.targetPitch = pose.pitch;
      vs.zoom = vs.targetZoom = pose.zoom;
      vs.rotXW = vs.targetRotXW = pose.rotXW;
      vs.rotYW = vs.targetRotYW = pose.rotYW;
      if (pose.morphH != null && vs.viewMode === 'morph') {
        vs.morphH = vs.targetMorphH = pose.morphH;
      }
      return;
    }

    const vs = s.cube3dView;
    if (!vs) return;
    const pose = computeOrbitPose(3, sceneElapsedSec, vs, {
      reducedMotion: reduced,
      dtSec,
      maxSlice: getMaxCubeSlice(scene),
    });
    // Assign both current AND target so cube3d.js transitions never fight the orbit.
    vs.yaw = vs.targetYaw = pose.yaw;
    vs.pitch = vs.targetPitch = pose.pitch;
    vs.zoom = vs.targetZoom = pose.zoom;
    if (pose.sliceIndex != null && vs.viewMode === 'walls') {
      vs.sliceIndex = pose.sliceIndex;
    }
  }

  function applyChoreography() {
    if (!currentScene || sceneLoading || !deps) return;

    // Phase 1: live algorithm generation 0 -> totalSteps
    if (currentTotalSteps > 0) {
      const tNorm = clampNum(sceneElapsedSec / PHASE1_GEN_SEC, 0, 1);
      // Gentle ease-in-out so build starts crisply and settles smoothly.
      const eased = tNorm < 0.5
        ? 2 * tNorm * tNorm
        : 1 - Math.pow(-2 * tNorm + 2, 2) / 2;
      const targetStep = Math.round(eased * currentTotalSteps);
      if (targetStep !== lastAppliedStep && typeof deps.applyStepIndex === 'function') {
        deps.applyStepIndex(targetStep);
        lastAppliedStep = targetStep;
      }
    }

    // Phase 2: overlay reveal + mid-scene view shift
    if (sceneElapsedSec >= PHASE1_GEN_SEC) {
      if (!overlayApplied && typeof deps.setOverlays === 'function') {
        overlayApplied = true;
        const ov = currentScene.overlay || {};
        deps.setOverlays({
          showZones: Boolean(ov.showZones),
          showSolution: Boolean(ov.showSolution),
          showHeatmap: Boolean(ov.showHeatmap),
        });
      }
      if (!midShiftApplied && currentScene.shiftView && typeof deps.applyViewShift === 'function') {
        midShiftApplied = true;
        const shift = Object.assign({}, currentScene.shiftView);
        if (currentScene.dimension >= 4) {
          shift.plane = sanitizePlane(shift.plane, currentScene.topology);
          // Avoid jarring plane swaps under reduced motion.
          if (prefersReducedMotion() && currentScene.initialView && currentScene.initialView.plane) {
            shift.plane = sanitizePlane(currentScene.initialView.plane, currentScene.topology);
          }
        }
        deps.applyViewShift(shift);
        applyInitialZoomForView(currentScene, shift.viewMode);
        updateCaption();
      }
    }

    // Phase 3: sculptural hold -> cross-fade -> next scene
    const totalDur = Math.max(PHASE1_GEN_SEC + 2, currentScene.durationSec || DEFAULT_SCENE_SEC);
    if (sceneElapsedSec >= totalDur && !sceneTransitioning) {
      scheduleNextSceneWithFade(1);
    }
  }

  function tick(ts) {
    rafId = null;
    if (!active || isDocHidden()) return;

    if (lastFrameTs === 0) lastFrameTs = ts;
    const rawDtMs = ts - lastFrameTs;
    lastFrameTs = ts;
    const dtMs = clampNum(rawDtMs, 0, MAX_DT_MS);
    const dtSec = dtMs / 1000;

    if (!paused && !sceneLoading && currentScene) {
      sceneElapsedSec += dtSec;
      applyChoreography();
      applyOrbitPose(currentScene, dtSec);
      updateProgressBar();
      if (deps && typeof deps.render === 'function') {
        deps.render();
      }
    }

    ensureRaf();
  }

  // ── Controls & public actions ─────────────────────────────────────────────

  function start(opts) {
    if (!initialized || !deps) return false;
    if (active) return true;

    const mode = (opts && opts.trigger === 'idle') ? 'idle' : 'manual';
    if (mode === 'idle' && typeof deps.isBusyForIdle === 'function' && deps.isBusyForIdle()) {
      return false;
    }

    clearIdleTimer();
    refreshDomRefs();
    rebuildPlaylist();
    if (playlist.length === 0) return false;

    if (typeof deps.captureSnapshot === 'function') {
      snapshot = deps.captureSnapshot();
    } else {
      snapshot = null;
    }

    if (typeof deps.closeAllOverlays === 'function') {
      deps.closeAllOverlays();
    }

    active = true;
    trigger = mode;
    paused = false;
    startedAtMs = Date.now();
    idleExitAnchor = null;

    if (typeof deps.onActiveChange === 'function') {
      deps.onActiveChange(true);
    }
    if (typeof deps.resizeCanvas === 'function') {
      deps.resizeCanvas();
    }

    hideControlsImmediately();
    setCursorHidden(true);
    if (mode === 'manual' && typeof deps.playSfx === 'function') {
      deps.playSfx('click');
    }

    setFading(true);
    loadPlaylistScene(0);
    ensureRaf();
    return true;
  }

  function playCurrentScene() {
    if (!active || !currentScene) return;
    const sceneToPlay = currentScene;
    const seedToPlay = currentSceneSeed;
    const cb = deps && typeof deps.playCurrentScene === 'function' ? deps.playCurrentScene : null;
    if (deps && typeof deps.playSfx === 'function') deps.playSfx('click');

    // Exit screensaver WITHOUT restoring the previous snapshot.
    snapshot = null;
    stop({ reason: 'play-scene' });

    if (cb) {
      cb(sceneToPlay, seedToPlay);
    }
  }

  function stop(opts) {
    if (!active) return;
    active = false;
    paused = false;
    sceneLoading = false;
    sceneTransitioning = false;
    currentScene = null;
    idleExitAnchor = null;

    cancelPendingLoad();
    stopRaf();
    hideControlsImmediately();
    setCursorHidden(false);
    setFading(false);
    updateCaption();

    if (dom.progressFill) {
      dom.progressFill.style.width = '0%';
    }

    if (deps) {
      if (snapshot && typeof deps.restoreSnapshot === 'function') {
        try { deps.restoreSnapshot(snapshot); } catch (_) { /* ignore */ }
      }
      snapshot = null;
      if (typeof deps.onActiveChange === 'function') {
        deps.onActiveChange(false);
      }
      if (typeof deps.resizeCanvas === 'function') {
        deps.resizeCanvas();
      }
      if (typeof deps.render === 'function') {
        deps.render();
      }
      if ((!opts || opts.reason !== 'silent') && typeof deps.playSfx === 'function') {
        deps.playSfx('click');
      }
    }

    scheduleIdleTimer();
  }

  function toggle() {
    if (active) {
      stop({ reason: 'toggle' });
      return false;
    }
    return start({ trigger: 'manual' });
  }

  function nextScene() {
    if (!active) return;
    if (typeof deps.playSfx === 'function') deps.playSfx('click');
    scheduleNextSceneWithFade(1);
  }

  function prevScene() {
    if (!active) return;
    if (typeof deps.playSfx === 'function') deps.playSfx('click');
    scheduleNextSceneWithFade(-1);
  }

  function togglePause() {
    if (!active) return false;
    paused = !paused;
    if (!paused) lastFrameTs = 0;
    updateCaption();
    return paused;
  }

  function cycleSceneView() {
    if (!active || !currentScene || !deps || typeof deps.getState !== 'function' || typeof deps.applyViewShift !== 'function') {
      return;
    }
    const s = deps.getState();
    if (!s) return;

    if (currentScene.dimension >= 4) {
      const vs = s.hyper4dView;
      const cur = vs ? vs.viewMode : 'tesseract';
      const order = ['tesseract', 'morph', 'gallery'];
      const next = order[(order.indexOf(cur) + 1) % order.length];
      const shift = { viewMode: next };
      if (next === 'morph') {
        shift.innerMode = 'nowalls';
        shift.morphSweeping = true;
        shift.ghostTemporal = true;
        shift.plane = sanitizePlane(vs ? vs.plane : 'xyz', currentScene.topology);
      } else if (next === 'gallery') {
        shift.showAllRifts = true;
      } else {
        shift.showAllRifts = false;
      }
      deps.applyViewShift(shift);
      applyInitialZoomForView(currentScene, next);
    } else {
      const vs = s.cube3dView;
      const cur = vs ? vs.viewMode : 'nowalls';
      const order = ['nowalls', 'exploded', 'walls'];
      const next = order[(order.indexOf(cur) + 1) % order.length];
      deps.applyViewShift({ viewMode: next, sliceAxis: 'z' });
    }

    if (typeof deps.render === 'function') deps.render();
    updateCaption();
  }

  function toggleCaption() {
    captionEnabled = !captionEnabled;
    updateCaption();
    return captionEnabled;
  }

  function handleKeyDown(e) {
    if (!active || !e) return false;
    const key = e.key;
    const isModifierOnly = key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta';

    if (key === 'Escape') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      stop({ reason: 'escape' });
      return true;
    }
    if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (key === 'S' || key === 's')) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      stop({ reason: 'hotkey' });
      return true;
    }
    if (key === 'ArrowRight' || key === 'n' || key === 'N') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      nextScene();
      return true;
    }
    if (key === 'ArrowLeft' || key === 'p' || key === 'P') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      prevScene();
      return true;
    }
    if (key === ' ' || e.code === 'Space') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      togglePause();
      return true;
    }
    if (key === 'v' || key === 'V') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      cycleSceneView();
      return true;
    }
    if (key === 'c' || key === 'C') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      toggleCaption();
      return true;
    }

    if (trigger === 'idle' && !isModifierOnly) {
      if (Date.now() - startedAtMs >= EXIT_GRACE_MS) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        stop({ reason: 'idle-key' });
        return true;
      }
    }

    return true;
  }

  function setIdleTimeoutMinutes(mins) {
    const n = Number(mins);
    idleMinutes = VALID_IDLE_MINUTES.includes(n) ? n : DEFAULT_IDLE_MINUTES;
    if (!active) scheduleIdleTimer();
    return idleMinutes;
  }

  function getIdleTimeoutMinutes() {
    return idleMinutes;
  }

  function setCaptionEnabled(enabled) {
    captionEnabled = Boolean(enabled);
    updateCaption();
    return captionEnabled;
  }

  function isCaptionEnabled() {
    return captionEnabled;
  }

  function isActive() {
    return active;
  }

  // ── DOM event bindings ────────────────────────────────────────────────────

  function attachListeners() {
    if (listenersAttached || !hasDocument()) return;
    listenersAttached = true;

    const activityEvents = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'];
    for (let i = 0; i < activityEvents.length; i++) {
      global.document.addEventListener(activityEvents[i], onUserActivity, { passive: true });
    }

    global.document.addEventListener('pointermove', (e) => {
      if (!active) return;
      const elapsed = Date.now() - startedAtMs;
      if (trigger === 'idle') {
        if (elapsed < EXIT_GRACE_MS) return;
        const x = Number(e.clientX) || 0;
        const y = Number(e.clientY) || 0;
        if (!idleExitAnchor) {
          idleExitAnchor = { x, y };
          return;
        }
        const dx = x - idleExitAnchor.x;
        const dy = y - idleExitAnchor.y;
        if (dx * dx + dy * dy > IDLE_MOVE_EXIT_PX * IDLE_MOVE_EXIT_PX) {
          stop({ reason: 'idle-pointer' });
        }
        return;
      }
      // Manual mode: wake controls pill + cursor temporarily.
      wakeControls();
    }, { passive: true });

    global.document.addEventListener('click', (e) => {
      if (!active) return;
      const elapsed = Date.now() - startedAtMs;
      if (elapsed < EXIT_GRACE_MS) return;
      const target = e.target;
      if (dom.controls && target && typeof dom.controls.contains === 'function' && dom.controls.contains(target)) {
        return;
      }
      if (trigger === 'idle') {
        stop({ reason: 'idle-click' });
        return;
      }
      // Manual mode: clicking canvas outside controls exits cleanly.
      if (dom.canvasContainer && target && typeof dom.canvasContainer.contains === 'function' && dom.canvasContainer.contains(target)) {
        stop({ reason: 'canvas-click' });
      }
    });

    global.document.addEventListener('visibilitychange', () => {
      if (isDocHidden()) {
        stopRaf();
        clearIdleTimer();
        if (fadeTimer) {
          clearTimeout(fadeTimer);
          fadeTimer = null;
        }
      } else if (active) {
        lastFrameTs = 0;
        if (sceneTransitioning && !fadeTimer) {
          sceneTransitioning = false;
          if (playlist.length === 0) rebuildPlaylist();
          if (playlist.length > 0) {
            loadPlaylistScene(playlistIndex + pendingFadeDelta);
          }
        }
        ensureRaf();
      } else {
        scheduleIdleTimer();
      }
    });

    // Bind control pill buttons if present.
    function bindBtn(node, fn) {
      if (!node || typeof node.addEventListener !== 'function') return;
      node.addEventListener('click', (e) => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        fn();
        if (active && trigger === 'manual') wakeControls();
      });
    }

    bindBtn(dom.prevBtn, prevScene);
    bindBtn(dom.pauseBtn, togglePause);
    bindBtn(dom.nextBtn, nextScene);
    bindBtn(dom.viewBtn, cycleSceneView);
    bindBtn(dom.captionBtn, toggleCaption);
    bindBtn(dom.playBtn, playCurrentScene);
    bindBtn(dom.exitBtn, () => stop({ reason: 'button' }));
  }

  function init(injectedDeps) {
    deps = injectedDeps || null;
    initialized = Boolean(deps);
    refreshDomRefs();
    attachListeners();
    scheduleIdleTimer();
  }

  global.MinotaurScreensaver = {
    init,
    start,
    stop,
    toggle,
    isActive,
    nextScene,
    prevScene,
    togglePause,
    cycleSceneView,
    toggleCaption,
    playCurrentScene,
    handleKeyDown,
    setIdleTimeoutMinutes,
    getIdleTimeoutMinutes,
    setCaptionEnabled,
    isCaptionEnabled,
    _internals: {
      buildShowcaseCatalog,
      clampSceneDims,
      buildShuffledPlaylist,
      computeOrbitPose,
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
