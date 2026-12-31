(function (global) {
  'use strict';

  // ── 6-bit wall bitmask constants (Locked Contract A) ──────────────────────
  const WALL3_NORTH = 1;  // dy = -1
  const WALL3_EAST  = 2;  // dx = +1
  const WALL3_SOUTH = 4;  // dy = +1
  const WALL3_WEST  = 8;  // dx = -1
  const WALL3_UP    = 16; // dz = +1
  const WALL3_DOWN  = 32; // dz = -1

  const OPPOSITE_3D = {
    [WALL3_NORTH]: WALL3_SOUTH,
    [WALL3_EAST]:  WALL3_WEST,
    [WALL3_SOUTH]: WALL3_NORTH,
    [WALL3_WEST]:  WALL3_EAST,
    [WALL3_UP]:    WALL3_DOWN,
    [WALL3_DOWN]:  WALL3_UP,
  };

  const DIRS_3D = [
    { dir: 'north', dirBit: WALL3_NORTH, dx:  0, dy: -1, dz:  0 },
    { dir: 'east',  dirBit: WALL3_EAST,  dx:  1, dy:  0, dz:  0 },
    { dir: 'south', dirBit: WALL3_SOUTH, dx:  0, dy:  1, dz:  0 },
    { dir: 'west',  dirBit: WALL3_WEST,  dx: -1, dy:  0, dz:  0 },
    { dir: 'up',    dirBit: WALL3_UP,    dx:  0, dy:  0, dz:  1 },
    { dir: 'down',  dirBit: WALL3_DOWN,  dx:  0, dy:  0, dz: -1 },
  ];

  const PLANAR_DIRS = [
    { dir: 'north', dx:  0, dy: -1 },
    { dir: 'east',  dx:  1, dy:  0 },
    { dir: 'south', dx:  0, dy:  1 },
    { dir: 'west',  dx: -1, dy:  0 },
  ];

  const DIR_VECTORS = {
    north: [ 0, -1,  0],
    east:  [ 1,  0,  0],
    south: [ 0,  1,  0],
    west:  [-1,  0,  0],
    up:    [ 0,  0,  1],
    down:  [ 0,  0, -1],
  };

  const DEFAULT_THEME = {
    isLight: false,
    bg: '#111113',
    wall: '#cbd5e1',
    active: '#f59e0b',
    erase: '#ef4444',
    cubeFrame: 'rgba(148, 163, 184, 0.34)',
    cubeFloor: 'rgba(30, 41, 59, 0.55)',
    cubeWallPane: 'rgba(51, 65, 85, 0.42)',
    cubeShaftUp: '#38bdf8',
    cubeShaftDown: '#a78bfa',
    cubeText: '#e2e8f0',
    cubeCorridorOutline: 'rgba(226, 232, 240, 0.5)',
    stateColors: {
      0: 'rgba(30, 41, 59, 0.35)',
      1: 'rgba(148, 163, 184, 0.65)',
      2: 'rgba(245, 158, 11, 0.78)',
      3: 'rgba(56, 189, 248, 0.72)',
      4: 'rgba(244, 63, 94, 0.78)',
      5: 'rgba(52, 211, 153, 0.68)',
    },
    hpBarBg: 'rgba(15, 23, 42, 0.85)',
    hpBarBorder: 'rgba(226, 232, 240, 0.65)',
    playerLevelText: '#ffffff',
  };

  const VALID_MODES = { nowalls: 1, walls: 1, exploded: 1 };
  const DEFAULT_WIRE_OPACITY = 0.75;
  const DEFAULT_WIRE_CONTRAST = 1.0;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function normalizeViewMode(mode) {
    if (mode === 'cutaway' || mode === 'xray') return 'nowalls';
    if (mode === 'slice') return 'walls';
    return VALID_MODES[mode] ? mode : 'nowalls';
  }

  function getWireOpacity(viewState) {
    if (!viewState || viewState.wireOpacity == null || !Number.isFinite(viewState.wireOpacity)) {
      return DEFAULT_WIRE_OPACITY;
    }
    return clamp(viewState.wireOpacity, 0, 1);
  }

  function getWireContrast(viewState) {
    if (!viewState || viewState.wireContrast == null || !Number.isFinite(viewState.wireContrast)) {
      return DEFAULT_WIRE_CONTRAST;
    }
    return clamp(viewState.wireContrast, 1.0, 2.0);
  }

  function shapeWireAlpha(baseCutaway, wireOpacity, hasPlayerFocus) {
    if (wireOpacity <= 0.005) return 0;
    if (hasPlayerFocus) {
      const localScale = clamp(wireOpacity / 0.60, 0, 1);
      const xrayMix = smoothstep(0.60, 1.0, wireOpacity);
      return localScale * lerp(clamp(baseCutaway, 0, 1), 1.0, xrayMix);
    }
    return wireOpacity;
  }

  const CAMERA_PRESETS = {
    iso:   { yaw: -0.62, pitch: 0.48, zoom: 1.0 },
    top:   { yaw:  0.0,  pitch: 1.42, zoom: 1.0 },
    front: { yaw:  0.0,  pitch: 0.12, zoom: 1.0 },
    reset: { yaw: -0.62, pitch: 0.48, zoom: 1.0 },
  };

  // ── Math & color helpers ──────────────────────────────────────────────────
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function blendRgb(a, b, t) {
    const u = clamp(t, 0, 1);
    return [
      a[0] + (b[0] - a[0]) * u,
      a[1] + (b[1] - a[1]) * u,
      a[2] + (b[2] - a[2]) * u,
    ];
  }

  function resolveTheme(theme) {
    if (!theme) return DEFAULT_THEME;
    return {
      isLight: !!theme.isLight,
      bg: theme.bg || (Array.isArray(theme.swatches) && theme.swatches[0]) || (theme.isLight ? '#efe9dc' : '#111113'),
      wall: theme.wall || DEFAULT_THEME.wall,
      active: theme.active || DEFAULT_THEME.active,
      erase: theme.erase || DEFAULT_THEME.erase,
      cubeFrame: theme.cubeFrame || (theme.isLight ? 'rgba(71, 58, 42, 0.34)' : DEFAULT_THEME.cubeFrame),
      cubeFloor: theme.cubeFloor || (theme.isLight ? 'rgba(214, 198, 172, 0.55)' : DEFAULT_THEME.cubeFloor),
      cubeWallPane: theme.cubeWallPane || (theme.isLight ? 'rgba(120, 96, 68, 0.24)' : DEFAULT_THEME.cubeWallPane),
      cubeShaftUp: theme.cubeShaftUp || (theme.isLight ? '#0284c7' : DEFAULT_THEME.cubeShaftUp),
      cubeShaftDown: theme.cubeShaftDown || (theme.isLight ? '#7c3aed' : DEFAULT_THEME.cubeShaftDown),
      cubeText: theme.cubeText || (theme.isLight ? '#2c2218' : DEFAULT_THEME.cubeText),
      cubeCorridorOutline: theme.cubeCorridorOutline || (theme.isLight ? 'rgba(56, 44, 30, 0.62)' : DEFAULT_THEME.cubeCorridorOutline),
      stateColors: theme.stateColors || DEFAULT_THEME.stateColors,
      hpBarBg: theme.hpBarBg || DEFAULT_THEME.hpBarBg,
      hpBarBorder: theme.hpBarBorder || DEFAULT_THEME.hpBarBorder,
      playerLevelText: theme.playerLevelText || DEFAULT_THEME.playerLevelText,
    };
  }

  function parseHexToRgb(hex) {
    if (!hex || typeof hex !== 'string') return [148, 163, 184];
    const s = hex.trim();
    if (s.startsWith('#')) {
      const h = s.slice(1);
      if (h.length === 3) {
        return [
          parseInt(h[0] + h[0], 16),
          parseInt(h[1] + h[1], 16),
          parseInt(h[2] + h[2], 16),
        ];
      }
      if (h.length >= 6) {
        return [
          parseInt(h.slice(0, 2), 16),
          parseInt(h.slice(2, 4), 16),
          parseInt(h.slice(4, 6), 16),
        ];
      }
    }
    const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (m) return [+m[1], +m[2], +m[3]];
    return [148, 163, 184];
  }

  function rgbStr(rgb, alpha) {
    const r = Math.round(clamp(rgb[0], 0, 255));
    const g = Math.round(clamp(rgb[1], 0, 255));
    const b = Math.round(clamp(rgb[2], 0, 255));
    if (alpha === undefined) return `rgb(${r},${g},${b})`;
    return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  function scaleRgb(rgb, factor) {
    return [
      clamp(rgb[0] * factor, 0, 255),
      clamp(rgb[1] * factor, 0, 255),
      clamp(rgb[2] * factor, 0, 255),
    ];
  }

  function heatmapColor(t, isLight) {
    const u = clamp(t, 0, 1);
    let r, g, b;
    if (u < 0.33) {
      const k = u / 0.33;
      r = isLight ? 20 + k * 14 : 30 + k * 20;
      g = isLight ? 120 + k * 55 : 185 + k * 35;
      b = isLight ? 175 - k * 20 : 230 - k * 40;
    } else if (u < 0.66) {
      const k = (u - 0.33) / 0.33;
      r = (isLight ? 34 : 50) + k * 195;
      g = (isLight ? 175 : 220) - k * 30;
      b = (isLight ? 155 : 190) - k * 145;
    } else {
      const k = (u - 0.66) / 0.34;
      r = (isLight ? 229 : 245) - k * 15;
      g = (isLight ? 145 : 190) - k * 130;
      b = (isLight ? 45 : 45) + k * 20;
    }
    return [r, g, b];
  }

  function normalizeAngle(a) {
    let r = (a + Math.PI) % (Math.PI * 2);
    if (r < 0) r += Math.PI * 2;
    return r - Math.PI;
  }

  function shortestAngleDelta(from, to) {
    return normalizeAngle(to - from);
  }

  // ── Coordinate & Neighbor Helpers (Contract B) ────────────────────────────
  function cellToCoord(cellId, w, h) {
    const layer = w * h;
    const z = Math.floor(cellId / layer);
    const rem = cellId - z * layer;
    const y = Math.floor(rem / w);
    const x = rem - y * w;
    return { x, y, z };
  }

  function coordToCell(x, y, z, w, h) {
    return z * (w * h) + y * w + x;
  }

  function getOpenNeighbors3D(walls3d, w, h, d, cellId) {
    const out = [];
    if (cellId < 0 || cellId >= w * h * d) {
      for (let i = 0; i < DIRS_3D.length; i++) {
        const info = DIRS_3D[i];
        out.push({ dir: info.dir, dirBit: info.dirBit, neighbor: -1, x: -1, y: -1, z: -1, open: false });
      }
      return out;
    }
    const { x, y, z } = cellToCoord(cellId, w, h);
    const mask = walls3d ? walls3d[cellId] : 63;
    for (let i = 0; i < DIRS_3D.length; i++) {
      const info = DIRS_3D[i];
      const nx = x + info.dx;
      const ny = y + info.dy;
      const nz = z + info.dz;
      const inBounds = nx >= 0 && nx < w && ny >= 0 && ny < h && nz >= 0 && nz < d;
      if (!inBounds) {
        out.push({ dir: info.dir, dirBit: info.dirBit, neighbor: -1, x: nx, y: ny, z: nz, open: false });
      } else {
        const nCell = coordToCell(nx, ny, nz, w, h);
        const open = (mask & info.dirBit) === 0;
        out.push({ dir: info.dir, dirBit: info.dirBit, neighbor: nCell, x: nx, y: ny, z: nz, open });
      }
    }
    return out;
  }

  // ── View state & smooth animation (Contract B) ────────────────────────────
  function createViewState() {
    return {
      yaw: -0.62,
      pitch: 0.48,
      zoom: 1.0,
      targetYaw: -0.62,
      targetPitch: 0.48,
      targetZoom: 1.0,
      zSpread: 1.0,
      targetZSpread: 1.0,
      explodeSpacing: 2.15,
      viewMode: 'nowalls',
      wireOpacity: DEFAULT_WIRE_OPACITY,
      wireContrast: DEFAULT_WIRE_CONTRAST,
      userPickedMode: false,
      sliceAxis: 'z',
      sliceIndex: 0,
      autoFollowSlice: true,
      ghostNeighbors: true,
      hoverTargetCell: -1,
      hitTargets3D: [],
      sliceTransform: null,
      dragState: null,
      rafId: null,
      _rafGen: 0,
    };
  }

  function getPerfNow() {
    return (typeof performance !== 'undefined' && typeof performance.now === 'function')
      ? performance.now()
      : Date.now();
  }

  let _reducedMotionMql = null;
  function prefersReducedMotion() {
    try {
      if (typeof global.matchMedia !== 'function') return false;
      if (!_reducedMotionMql) {
        _reducedMotionMql = global.matchMedia('(prefers-reduced-motion: reduce)');
      }
      return Boolean(_reducedMotionMql && _reducedMotionMql.matches);
    } catch (_) {
      return false;
    }
  }

  function cancelTransition(viewState) {
    if (!viewState) return;
    viewState._rafGen = (viewState._rafGen || 0) + 1;
    if (viewState.rafId == null) return;
    if (viewState._rafKind === 'timeout') {
      if (typeof global.clearTimeout === 'function') global.clearTimeout(viewState.rafId);
    } else if (typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(viewState.rafId);
    }
    viewState.rafId = null;
    viewState._rafKind = null;
  }

  function startTransition(viewState, requestRender) {
    if (!viewState) return;
    if (prefersReducedMotion()) {
      cancelTransition(viewState);
      viewState.yaw = viewState.targetYaw;
      viewState.pitch = viewState.targetPitch;
      viewState.zoom = viewState.targetZoom;
      viewState.zSpread = viewState.targetZSpread;
      if (typeof requestRender === 'function') requestRender();
      return;
    }
    if (viewState.rafId != null) return;
    const useRaf = typeof global.requestAnimationFrame === 'function';
    const raf = useRaf
      ? global.requestAnimationFrame.bind(global)
      : (cb) => setTimeout(cb, 16);
    viewState._rafKind = useRaf ? 'raf' : 'timeout';
    const myGen = (viewState._rafGen = (viewState._rafGen || 0) + 1);
    let lastTime = getPerfNow();

    const step = () => {
      const tNow = getPerfNow();
      const dt = Math.min(64, Math.max(8, tNow - lastTime));
      lastTime = tNow;
      const k = 1 - Math.exp(-0.0155 * dt);
      const dYaw = shortestAngleDelta(viewState.yaw, viewState.targetYaw);
      const dPitch = viewState.targetPitch - viewState.pitch;
      const dZoom = viewState.targetZoom - viewState.zoom;
      const dSpread = viewState.targetZSpread - viewState.zSpread;

      let moving = false;
      if (Math.abs(dYaw) > 0.002) {
        viewState.yaw += dYaw * k;
        moving = true;
      } else {
        viewState.yaw = viewState.targetYaw;
      }
      if (Math.abs(dPitch) > 0.002) {
        viewState.pitch += dPitch * k;
        moving = true;
      } else {
        viewState.pitch = viewState.targetPitch;
      }
      if (Math.abs(dZoom) > 0.002) {
        viewState.zoom += dZoom * k;
        moving = true;
      } else {
        viewState.zoom = viewState.targetZoom;
      }
      if (Math.abs(dSpread) > 0.003) {
        viewState.zSpread += dSpread * k;
        moving = true;
      } else {
        viewState.zSpread = viewState.targetZSpread;
      }

      if (typeof requestRender === 'function') requestRender();

      if (moving && viewState._rafGen === myGen) {
        viewState.rafId = raf(step);
      } else if (viewState._rafGen === myGen) {
        viewState.rafId = null;
        viewState._rafKind = null;
      }
    };

    viewState.rafId = raf(step);
  }

  function setViewMode(viewState, mode, requestRender, userInitiated) {
    if (!viewState) return;
    const m = normalizeViewMode(mode);
    viewState.viewMode = m;
    const spacing = Number.isFinite(viewState.explodeSpacing) ? clamp(viewState.explodeSpacing, 1.15, 3.60) : 2.15;
    viewState.targetZSpread = m === 'exploded' ? spacing : 1.0;
    if (userInitiated === true) viewState.userPickedMode = true;
    const reduced = prefersReducedMotion();
    startTransition(viewState, requestRender);
    if (!reduced && typeof requestRender === 'function') requestRender();
  }

  function setExplodeSpacing(viewState, spacing, requestRender) {
    if (!viewState) return;
    const num = Number(spacing);
    const clamped = Number.isFinite(num) ? clamp(num, 1.15, 3.60) : 2.15;
    viewState.explodeSpacing = clamped;
    if (normalizeViewMode(viewState.viewMode) === 'exploded') {
      viewState.zSpread = clamped;
      viewState.targetZSpread = clamped;
    }
    if (typeof requestRender === 'function') requestRender();
  }

  function setWireOpacity(viewState, opacity, requestRender) {
    if (!viewState) return;
    const num = Number(opacity);
    viewState.wireOpacity = Number.isFinite(num) ? clamp(num, 0, 1) : DEFAULT_WIRE_OPACITY;
    if (typeof requestRender === 'function') requestRender();
  }

  function setWireContrast(viewState, contrast, requestRender) {
    if (!viewState) return;
    const num = Number(contrast);
    viewState.wireContrast = Number.isFinite(num) ? clamp(num, 1.0, 2.0) : DEFAULT_WIRE_CONTRAST;
    if (typeof requestRender === 'function') requestRender();
  }

  function setCameraPreset(viewState, preset, requestRender) {
    if (!viewState) return;
    const p = CAMERA_PRESETS[preset] || CAMERA_PRESETS.iso;
    viewState.targetYaw = p.yaw;
    viewState.targetPitch = p.pitch;
    viewState.targetZoom = p.zoom;
    const reduced = prefersReducedMotion();
    startTransition(viewState, requestRender);
    if (!reduced && typeof requestRender === 'function') requestRender();
  }

  function resolveCameraPlanarDirection(viewState, screenDir) {
    const yaw = viewState ? viewState.yaw : -0.62;
    const pitch = viewState ? viewState.pitch : 0.48;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const pitchSign = pitch < -0.05 ? -1 : 1;

    let ux = 0, uy = -1;
    if (screenDir === 'east') { ux = 1; uy = 0; }
    else if (screenDir === 'south') { ux = 0; uy = 1; }
    else if (screenDir === 'west') { ux = -1; uy = 0; }

    let bestDir = 'north';
    let bestDot = -Infinity;
    for (let i = 0; i < PLANAR_DIRS.length; i++) {
      const p = PLANAR_DIRS[i];
      // World planar vector projected to screen (x right, y down)
      const vx = p.dx * cosY - p.dy * sinY;
      const vy = (p.dx * sinY + p.dy * cosY) * pitchSign;
      const dot = vx * ux + vy * uy;
      if (dot > bestDot) {
        bestDot = dot;
        bestDir = p.dir;
      }
    }
    return bestDir;
  }

  function getPlanarButtonOrder(viewState) {
    return {
      up:    resolveCameraPlanarDirection(viewState, 'north'),
      right: resolveCameraPlanarDirection(viewState, 'east'),
      down:  resolveCameraPlanarDirection(viewState, 'south'),
      left:  resolveCameraPlanarDirection(viewState, 'west'),
    };
  }

  // ── AppState extraction helpers ───────────────────────────────────────────
  function getDims(appState) {
    const maze = appState && appState.maze;
    const c = maze && maze.cube3d;
    const w = Math.max(1, (c && c.width) || (maze && maze.width) || 1);
    const h = Math.max(1, (c && c.height) || (maze && maze.height) || 1);
    const d = Math.max(1, (c && c.depth) || (maze && maze.depth) || 1);
    return { w, h, d };
  }

  function buildEntityLookup(player) {
    const enemyByCell = new Map();
    const potionCells = new Set();
    const visitedSet = new Set();
    let visitedOrder = [];

    if (!player) return { enemyByCell, potionCells, visitedSet, visitedOrder };

    const enemies = player.enemies;
    if (enemies instanceof Map) {
      enemies.forEach((e, k) => {
        const cid = typeof e === 'object' && e && e.cell != null ? e.cell : Number(k);
        if (Number.isFinite(cid)) enemyByCell.set(cid, e);
      });
    } else if (Array.isArray(enemies)) {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e == null) continue;
        if (typeof e === 'number') {
          enemyByCell.set(e, { cell: e, kind: 'scout', hp: 1, maxHp: 1 });
        } else {
          const cid = e.cell != null ? e.cell : e.posCell;
          if (cid != null && e.alive !== false && (e.hp === undefined || e.hp > 0)) {
            enemyByCell.set(cid, e);
          }
        }
      }
    } else if (enemies && typeof enemies === 'object') {
      const keys = Object.keys(enemies);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const e = enemies[k];
        if (!e || e.alive === false || (e.hp !== undefined && e.hp <= 0)) continue;
        const cid = e.cell != null ? e.cell : Number(k);
        if (Number.isFinite(cid)) enemyByCell.set(cid, e);
      }
    }

    const potions = player.potions;
    if (potions instanceof Set) {
      potions.forEach((v) => {
        const cid = typeof v === 'object' && v ? v.cell : Number(v);
        if (Number.isFinite(cid)) potionCells.add(cid);
      });
    } else if (Array.isArray(potions)) {
      for (let i = 0; i < potions.length; i++) {
        const p = potions[i];
        if (p == null) continue;
        if (typeof p === 'number') potionCells.add(p);
        else if (p.cell != null && p.used !== true && p.collected !== true) potionCells.add(p.cell);
      }
    } else if (potions && typeof potions === 'object') {
      const keys = Object.keys(potions);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const v = potions[k];
        if (v && v !== false && v.used !== true && v.collected !== true) {
          const cid = Number(k);
          if (Number.isFinite(cid)) potionCells.add(cid);
        }
      }
    }

    const visited = player.visitedCells;
    if (visited instanceof Set) {
      visited.forEach((cid) => visitedSet.add(cid));
      visitedOrder = Array.from(visitedSet);
    } else if (Array.isArray(visited)) {
      visitedOrder = visited.slice();
      for (let i = 0; i < visited.length; i++) visitedSet.add(visited[i]);
    } else if (visited && typeof visited === 'object') {
      const keys = Object.keys(visited);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (visited[k]) {
          const cid = Number(k);
          if (Number.isFinite(cid)) visitedSet.add(cid);
        }
      }
      visitedOrder = Array.from(visitedSet);
    }

    return { enemyByCell, potionCells, visitedSet, visitedOrder };
  }

  function getEnemyKind(enemy) {
    if (!enemy) return 'scout';
    const raw = (enemy.kind || enemy.type || enemy.archetype || enemy.name || 'scout').toString().toLowerCase();
    if (raw.includes('guard')) return 'guardian';
    if (raw.includes('brute') || raw.includes('heavy') || raw.includes('minotaur')) return 'brute';
    if (raw.includes('stalk') || raw.includes('hunter') || raw.includes('shadow')) return 'stalker';
    return 'scout';
  }

  function drawGuardianCrest3D(ctx, p, radius, pulse, chargeTelegraph, alpha, theme) {
    const a = clamp(alpha == null ? 1 : alpha, 0, 1);
    if (a <= 0.02 || !p) return;
    const r = Math.max(7, radius);
    ctx.save();
    ctx.translate(p.sx, p.sy);
    if (chargeTelegraph) {
      const auraR = r * (1.85 + pulse * 0.45);
      const ag = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, auraR);
      ag.addColorStop(0, rgbStr([251, 191, 36], a * (0.58 + pulse * 0.24)));
      ag.addColorStop(0.55, rgbStr([220, 38, 38], a * (0.38 + pulse * 0.18)));
      ag.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const bg = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.45);
      bg.addColorStop(0, rgbStr([220, 38, 38], a * 0.36));
      bg.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgbStr([251, 191, 36], a * 0.96);
    ctx.strokeStyle = rgbStr(theme.isLight ? [127, 29, 29] : [255, 251, 235], a * 0.92);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 0.2);
    ctx.lineTo(-r * 1.02, -r * 0.98);
    ctx.lineTo(-r * 0.15, -r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.45, -r * 0.2);
    ctx.lineTo(r * 1.02, -r * 0.98);
    ctx.lineTo(r * 0.15, -r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.78);
    ctx.lineTo(r * 0.82, -r * 0.12);
    ctx.lineTo(r * 0.52, r * 0.78);
    ctx.lineTo(0, r * 1.0);
    ctx.lineTo(-r * 0.52, r * 0.78);
    ctx.lineTo(-r * 0.82, -r * 0.12);
    ctx.closePath();
    ctx.fillStyle = rgbStr([185, 28, 28], a * 0.95);
    ctx.fill();
    ctx.strokeStyle = rgbStr([251, 191, 36], a * 0.98);
    ctx.lineWidth = chargeTelegraph ? 2.1 : 1.6;
    ctx.stroke();
    ctx.fillStyle = rgbStr(chargeTelegraph ? [254, 240, 138] : [251, 191, 36], a);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSealedMark(ctx, x, y, r, alpha, isLight) {
    const a = clamp(alpha == null ? 0.75 : alpha, 0, 1);
    if (a <= 0.02) return;
    ctx.save();
    ctx.fillStyle = isLight ? rgbStr([71, 85, 105], a * 0.24) : rgbStr([15, 23, 42], a * 0.52);
    ctx.beginPath();
    ctx.arc(x, y, r * 1.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isLight ? rgbStr([100, 116, 139], a * 0.72) : rgbStr([148, 163, 184], a * 0.62);
    ctx.lineWidth = Math.max(1.2, r * 0.22);
    ctx.lineCap = 'round';
    const d = r * 0.68;
    ctx.beginPath();
    ctx.moveTo(x - d, y - d);
    ctx.lineTo(x + d, y + d);
    ctx.moveTo(x + d, y - d);
    ctx.lineTo(x - d, y + d);
    ctx.stroke();
    ctx.restore();
  }

  function getZoneTint(appState, cellId) {
    if (!appState || !appState.showZones) return null;
    const maze = appState.maze;
    const zoneVisuals = appState.zoneVisuals;
    if (!maze || !maze.cellZones || !zoneVisuals || !zoneVisuals.colorByAlgo) return null;
    const raw = maze.cellZones[cellId];
    if (raw == null) return null;
    let algo = null;
    if (typeof raw === 'number' && Array.isArray(maze.zones) && maze.zones[raw]) {
      algo = maze.zones[raw].algorithmId || null;
    } else if (typeof raw === 'string') {
      algo = raw;
    }
    if (!algo) return null;
    const rgb = zoneVisuals.colorByAlgo[algo];
    if (!rgb) return null;
    const focus = appState.hoverZoneAlgo || appState.pinnedZoneAlgo;
    const dimmed = !!(focus && focus !== algo);
    return { rgb, algo, dimmed, focused: !!(focus && focus === algo) };
  }

  function getHeatmapTint(appState, cellId, isLight) {
    if (!appState || !appState.showHeatmap) return null;
    const maze = appState.maze;
    const c = maze && maze.cube3d;
    const dists = c && c.cellDistances;
    if (!dists || cellId < 0 || cellId >= dists.length) return null;
    const dist = dists[cellId];
    if (dist < 0 || dist == null) return null;
    let maxD = maze.maxDistance || 0;
    if (maxD <= 0) {
      for (let i = 0; i < dists.length; i++) {
        if (dists[i] > maxD) maxD = dists[i];
      }
    }
    if (maxD <= 0) return null;
    return heatmapColor(dist / maxD, isLight);
  }

  // ── Gamification helpers (Waystones, Fog-of-War, Chalk, Echo, Ghost, Route) ──
  function toIdSet(raw) {
    if (!raw) return null;
    if (raw instanceof Set) return raw;
    if (Array.isArray(raw)) return new Set(raw);
    if (typeof raw === 'object') {
      const s = new Set();
      const keys = Object.keys(raw);
      for (let i = 0; i < keys.length; i++) {
        if (raw[keys[i]]) {
          const n = Number(keys[i]);
          if (Number.isFinite(n)) s.add(n);
        }
      }
      return s;
    }
    return null;
  }

  function getGamificationCtx(appState) {
    const player = appState && appState.player;
    const rawWs = player && Array.isArray(player.waystones) ? player.waystones : null;
    const waystoneCells = new Set();
    let goalLocked = false;
    if (rawWs && rawWs.length > 0) {
      for (let i = 0; i < rawWs.length; i++) {
        const ws = rawWs[i];
        if (!ws || ws.collected) continue;
        goalLocked = true;
        if (ws.cell != null) waystoneCells.add(ws.cell);
      }
    }

    const fogEnabled = Boolean(player && player.active && player.fogRadius > 0);
    const visibleSet = fogEnabled ? (toIdSet(player.visibleCells) || new Set()) : null;
    const revealedSet = fogEnabled ? (toIdSet(player.revealedCells) || new Set()) : null;

    const chalkSet = toIdSet(appState && appState.chalkCells);
    const sealedSet = toIdSet(player && player.sealedCells);

    const perfNow = getPerfNow();
    const rawEcho = appState && appState.echoHint;
    const echoHint = (rawEcho && rawEcho.untilMs > perfNow && rawEcho.nextCell != null) ? rawEcho : null;

    const rawGhost = appState && appState.ghostPos;
    const ghostCell = (rawGhost && rawGhost.cell != null) ? rawGhost.cell : null;

    const compareRouteCells = (
      appState &&
      appState.compareRoute === true &&
      player &&
      player.summary &&
      Array.isArray(player.summary.optimalTourCells) &&
      player.summary.optimalTourCells.length >= 2
    ) ? player.summary.optimalTourCells : null;

    const fogState = (cid) => {
      if (!fogEnabled) return 2; // 2 = visible, 1 = revealed memory, 0 = unrevealed
      if (visibleSet.has(cid)) return 2;
      if (revealedSet.has(cid)) return 1;
      return 0;
    };

    const fogEntityFactor = (cid) => {
      const s = fogState(cid);
      if (s === 2) return 1.0;
      if (s === 1) return 0.40;
      return 0.0;
    };

    const fogCellFactor = (cid) => {
      const s = fogState(cid);
      if (s === 2) return 1.0;
      if (s === 1) return 0.40;
      return 0.14;
    };

    return {
      waystoneCells,
      goalLocked,
      fogEnabled,
      visibleSet,
      revealedSet,
      fogState,
      fogEntityFactor,
      fogCellFactor,
      chalkSet,
      sealedSet,
      echoHint,
      ghostCell,
      compareRouteCells,
    };
  }

  function drawLockedOctahedron(ctx, proj, wx, wy, wz, r, alpha, isLight) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.01) return;
    const verts = [
      proj.projectWorld(wx, wy, wz + r * 1.2),
      proj.projectWorld(wx, wy, wz - r * 1.2),
      proj.projectWorld(wx + r, wy, wz),
      proj.projectWorld(wx, wy + r, wz),
      proj.projectWorld(wx - r, wy, wz),
      proj.projectWorld(wx, wy - r, wz),
    ];
    const edges = [
      [0,2],[0,3],[0,4],[0,5],
      [1,2],[1,3],[1,4],[1,5],
      [2,3],[3,4],[4,5],[5,2],
    ];
    ctx.save();
    ctx.strokeStyle = isLight ? rgbStr([71, 85, 105], a * 0.92) : rgbStr([203, 213, 225], a * 0.92);
    ctx.fillStyle = isLight ? rgbStr([148, 163, 184], a * 0.18) : rgbStr([148, 163, 184], a * 0.14);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(verts[0].sx, verts[0].sy);
    ctx.lineTo(verts[2].sx, verts[2].sy);
    ctx.lineTo(verts[1].sx, verts[1].sy);
    ctx.lineTo(verts[4].sx, verts[4].sy);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < edges.length; i++) {
      const p0 = verts[edges[i][0]];
      const p1 = verts[edges[i][1]];
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawSolutionSpline3D(ctx, drawPathFn, baseLw, isLight) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    drawPathFn();
    ctx.strokeStyle = isLight ? 'rgba(4, 120, 87, 0.11)' : 'rgba(16, 185, 129, 0.13)';
    ctx.lineWidth = baseLw * 1.55;
    ctx.stroke();
    ctx.strokeStyle = isLight ? 'rgba(4, 120, 87, 0.90)' : 'rgba(52, 211, 153, 0.88)';
    ctx.lineWidth = baseLw;
    ctx.stroke();
    ctx.restore();
  }

  function drawStartMarker2D(ctx, x, y, r, isLight, alpha) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.02) return;
    const stroke = isLight ? '#047857' : '#34d399';
    const fill = isLight ? 'rgba(4, 120, 87, 0.15)' : 'rgba(52, 211, 153, 0.16)';
    const core = isLight ? '#047857' : '#ecfdf5';
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = clamp(r * 0.24, 1.4, 2.4);
    ctx.stroke();
    if (r >= 8) {
      const tickOut = r + r * 0.22;
      const tickIn = r * 0.92;
      ctx.save();
      ctx.globalAlpha *= 0.55;
      ctx.lineWidth = clamp(r * 0.12, 1.0, 1.5);
      ctx.beginPath();
      ctx.moveTo(x, y - tickIn); ctx.lineTo(x, y - tickOut);
      ctx.moveTo(x + tickIn, y); ctx.lineTo(x + tickOut, y);
      ctx.moveTo(x, y + tickIn); ctx.lineTo(x, y + tickOut);
      ctx.moveTo(x - tickIn, y); ctx.lineTo(x - tickOut, y);
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.8, r * 0.36), 0, Math.PI * 2);
    ctx.fillStyle = core;
    ctx.fill();
    if (r >= 7) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEquatorialRing3D(ctx, proj, wx, wy, wz, radius, fill, stroke, lineWidth) {
    const segs = 16;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < segs; i++) {
      const phi = (i / segs) * Math.PI * 2;
      const pt = proj.projectWorld(wx + Math.cos(phi) * radius, wy + Math.sin(phi) * radius, wz);
      if (i === 0) ctx.moveTo(pt.sx, pt.sy);
      else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStartBeacon3D(ctx, proj, wx, wy, wz, sp, theme, alpha) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.02) return;
    const pt = proj.projectWorld(wx, wy, wz);
    const pScale = proj.scale * (proj.zoom != null ? proj.zoom : 1.0) * pt.persp * sp;
    const ringRgb = theme.isLight ? [4, 120, 87] : [52, 211, 153];
    const gemRgb = theme.isLight ? [5, 150, 105] : [167, 243, 208];
    const gemStroke = theme.isLight ? rgbStr([4, 120, 87], a * 0.9) : rgbStr([236, 253, 245], a * 0.9);
    drawBeaconHalo(ctx, pt, ringRgb, Math.max(10, pScale * 0.50), a * 0.28);
    drawEquatorialRing3D(
      ctx, proj, wx, wy, wz, 0.30 * sp,
      rgbStr(ringRgb, a * 0.14),
      rgbStr(ringRgb, a * 0.92),
      1.6
    );
    drawOctahedron(ctx, proj, wx, wy, wz, 0.13 * sp, gemRgb, a, gemStroke);
  }

  function drawGoalDiamond2D(ctx, x, y, r, locked, isLight, alpha) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.02) return;
    ctx.save();
    ctx.globalAlpha *= a;
    if (locked) {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.fillStyle = isLight ? 'rgba(100, 116, 139, 0.18)' : 'rgba(203, 213, 225, 0.14)';
      ctx.fill();
      ctx.strokeStyle = isLight ? '#334155' : '#cbd5e1';
      ctx.lineWidth = clamp(r * 0.18, 1.3, 1.9);
      ctx.stroke();
      const ir = r * 0.48;
      ctx.beginPath();
      ctx.moveTo(x, y - ir);
      ctx.lineTo(x + ir, y);
      ctx.lineTo(x, y + ir);
      ctx.lineTo(x - ir, y);
      ctx.closePath();
      ctx.save();
      ctx.globalAlpha *= 0.75;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    } else {
      const glowR = r * 1.65;
      const g = ctx.createRadialGradient(x, y, r * 0.12, x, y, glowR);
      g.addColorStop(0, 'rgba(251, 191, 36, 0.26)');
      g.addColorStop(0.6, 'rgba(251, 191, 36, 0.08)');
      g.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = isLight ? '#92400e' : '#fffbeb';
      ctx.lineWidth = clamp(r * 0.18, 1.2, 1.9);
      ctx.stroke();

      const ir = r * 0.44;
      ctx.beginPath();
      ctx.moveTo(x, y - ir);
      ctx.lineTo(x + ir, y);
      ctx.lineTo(x, y + ir);
      ctx.lineTo(x - ir, y);
      ctx.closePath();
      ctx.fillStyle = isLight ? '#fffbeb' : '#fef3c7';
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWaystoneDiamond2D(ctx, x, y, r, pulse, isLight) {
    ctx.save();
    const glowR = r * (1.75 + pulse * 0.35);
    const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, glowR);
    g.addColorStop(0, isLight ? 'rgba(8, 145, 178, 0.45)' : 'rgba(34, 211, 238, 0.55)');
    g.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.85, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.85, y);
    ctx.closePath();
    ctx.fillStyle = isLight ? '#0891b2' : '#22d3ee';
    ctx.fill();
    ctx.strokeStyle = isLight ? '#5b21b6' : '#c4b5fd';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  function drawChalkDiamond2D(ctx, x, y, r, isLight) {
    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(71, 85, 105, 0.65)' : 'rgba(241, 245, 249, 0.68)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([2.5, 2]);
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function drawChalkRing3D(ctx, pt, r, isLight) {
    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(71, 85, 105, 0.72)' : 'rgba(241, 245, 249, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2.5, 2]);
    ctx.beginPath();
    ctx.moveTo(pt.sx, pt.sy - r);
    ctx.lineTo(pt.sx + r, pt.sy);
    ctx.lineTo(pt.sx, pt.sy + r);
    ctx.lineTo(pt.sx - r, pt.sy);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function drawEchoRing(ctx, x, y, r, pulse, isLight, isPlayer) {
    ctx.save();
    const ringR = r * (1.1 + pulse * (isPlayer ? 0.85 : 0.45));
    const col = isPlayer
      ? (isLight ? [217, 119, 6] : [251, 191, 36])
      : (isLight ? [194, 65, 12] : [253, 186, 116]);
    ctx.strokeStyle = rgbStr(col, isPlayer ? (0.35 + (1 - pulse) * 0.35) : (0.72 + pulse * 0.25));
    ctx.lineWidth = isPlayer ? 1.5 : 2.2;
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.stroke();
    if (!isPlayer) {
      ctx.fillStyle = rgbStr(col, 0.14 + pulse * 0.12);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGhostOrb(ctx, x, y, r, pulse, isLight) {
    ctx.save();
    const glowR = r * (1.9 + pulse * 0.25);
    const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, glowR);
    g.addColorStop(0, isLight ? 'rgba(99, 102, 241, 0.50)' : 'rgba(165, 180, 252, 0.62)');
    g.addColorStop(0.55, isLight ? 'rgba(14, 165, 233, 0.24)' : 'rgba(125, 211, 252, 0.26)');
    g.addColorStop(1, 'rgba(165, 180, 252, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isLight ? 'rgba(99, 102, 241, 0.42)' : 'rgba(196, 181, 253, 0.48)';
    ctx.strokeStyle = isLight ? 'rgba(67, 56, 202, 0.85)' : 'rgba(224, 231, 255, 0.90)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function computeSafeCylindricalScale(rXY, hz, camDist, halfW, halfH, pitchMin, pitchMax, currentPitch) {
    const pitches = [pitchMin, pitchMax, clamp(currentPitch, -1.45, 1.45)];
    let maxProjX = 0.5;
    let maxProjY = 0.5;
    for (let pi = 0; pi < pitches.length; pi++) {
      const p = pitches[pi];
      const cosP = Math.cos(p);
      const sinP = Math.sin(p);
      for (let i = 0; i < 16; i++) {
        const phi = (i / 16) * Math.PI * 2;
        const camX = rXY * Math.cos(phi);
        const ry = rXY * Math.sin(phi);
        for (let si = -1; si <= 1; si += 2) {
          const wz = si * hz;
          const camY = wz * cosP - ry * sinP;
          const camZ = wz * sinP + ry * cosP;
          const persp = camDist / Math.max(1.5, camDist - camZ);
          const px = Math.abs(camX) * persp;
          const py = Math.abs(camY) * persp;
          if (px > maxProjX) maxProjX = px;
          if (py > maxProjY) maxProjY = py;
        }
      }
    }
    return Math.min(halfW / Math.max(0.5, maxProjX), halfH / Math.max(0.5, maxProjY));
  }

  // ── 3D Projection factory ─────────────────────────────────────────────────
  function createProjector(cssW, cssH, w, h, d, viewState, opts) {
    const yaw = viewState.yaw;
    const pitch = viewState.pitch;
    const zoom = clamp(viewState.zoom || 1.0, 0.55, 2.2);
    const zSpread = viewState.zSpread || 1.0;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const span = Math.max(w, h, d * zSpread);
    const camDist = span * 2.6 + 6;
    const minDim = Math.min(cssW, cssH);
    let scale = (minDim * 0.62) / Math.max(1.5, Math.sqrt(w * w + h * h + (d * zSpread) * (d * zSpread)) * 0.62);
    const cx = cssW * 0.5;
    let cy = cssH * 0.52;
    if (opts && opts.screensaverFit) {
      cy = cssH * 0.5;
      const marginX = Math.max(28, cssW * 0.045);
      const marginY = Math.max(28, cssH * 0.045);
      const halfW = Math.max(40, cssW * 0.5 - marginX);
      const halfH = Math.max(40, cssH * 0.5 - marginY);
      const isExploded = (opts.mode === 'exploded') || zSpread > 1.05;
      const rXY = Math.hypot(w * 0.5, h * 0.5) + (isExploded ? 0.55 : 0.25);
      const hz = d * 0.5 * zSpread + (opts.mode === 'walls' || isExploded ? 0.50 : 0.35);
      scale = computeSafeCylindricalScale(rXY, hz, camDist, halfW, halfH, 0.16, 0.68, pitch);
    }

    function projectWorld(wx, wy, wz) {
      const rx = wx * cosY - wy * sinY;
      const ry = wx * sinY + wy * cosY;
      const camX = rx;
      const camY = wz * cosP - ry * sinP;
      const camZ = wz * sinP + ry * cosP;
      const persp = camDist / Math.max(1.5, camDist - camZ);
      return {
        sx: cx + camX * scale * zoom * persp,
        sy: cy - camY * scale * zoom * persp,
        camX,
        camY,
        camZ,
        persp,
      };
    }

    function cellCenterWorld(x, y, z) {
      return [
        x + 0.5 - w * 0.5,
        y + 0.5 - h * 0.5,
        (z + 0.5 - d * 0.5) * zSpread,
      ];
    }

    function projectCell(x, y, z) {
      return projectWorld(
        x + 0.5 - w * 0.5,
        y + 0.5 - h * 0.5,
        (z + 0.5 - d * 0.5) * zSpread
      );
    }

    return {
      cx, cy, scale, zoom, camDist, zSpread, w, h, d,
      projectWorld, cellCenterWorld, projectCell,
    };
  }

  // ── 3D Primitive Drawing Helpers ──────────────────────────────────────────
  function drawPolygon(ctx, pts, fill, stroke, lineWidth) {
    if (pts.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1;
      ctx.stroke();
    }
  }

  function drawShadedCube(ctx, proj, wx, wy, wz, rx, ry, rz, baseRgb, alpha, strokeColor, lineWidth) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.01) return null;

    const corners = [
      proj.projectWorld(wx - rx, wy - ry, wz - rz), // 0: ---
      proj.projectWorld(wx + rx, wy - ry, wz - rz), // 1: +--
      proj.projectWorld(wx + rx, wy + ry, wz - rz), // 2: ++-
      proj.projectWorld(wx - rx, wy + ry, wz - rz), // 3: -+-
      proj.projectWorld(wx - rx, wy - ry, wz + rz), // 4: --+
      proj.projectWorld(wx + rx, wy - ry, wz + rz), // 5: +-+
      proj.projectWorld(wx + rx, wy + ry, wz + rz), // 6: +++
      proj.projectWorld(wx - rx, wy + ry, wz + rz), // 7: -++
    ];

    const faces = [
      { idx: [4, 5, 6, 7], shade: 1.18 }, // top (+z)
      { idx: [0, 3, 2, 1], shade: 0.56 }, // bottom (-z)
      { idx: [0, 1, 5, 4], shade: 0.88 }, // north (-y)
      { idx: [2, 3, 7, 6], shade: 0.72 }, // south (+y)
      { idx: [1, 2, 6, 5], shade: 0.98 }, // east (+x)
      { idx: [3, 0, 4, 7], shade: 0.66 }, // west (-x)
    ];

    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      let zSum = 0;
      for (let j = 0; j < 4; j++) zSum += corners[f.idx[j]].camZ;
      f.camZ = zSum * 0.25;
    }
    faces.sort((p, q) => p.camZ - q.camZ);

    const stroke = strokeColor ? strokeColor : rgbStr(scaleRgb(baseRgb, 0.35), a * 0.7);
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      const pts = [corners[f.idx[0]], corners[f.idx[1]], corners[f.idx[2]], corners[f.idx[3]]];
      drawPolygon(ctx, pts, rgbStr(scaleRgb(baseRgb, f.shade), a), stroke, lineWidth || 0.75);
    }

    return proj.projectWorld(wx, wy, wz);
  }

  function drawWireframeCube(ctx, proj, wx, wy, wz, rx, ry, rz, stroke, lineWidth) {
    const c = [
      proj.projectWorld(wx - rx, wy - ry, wz - rz),
      proj.projectWorld(wx + rx, wy - ry, wz - rz),
      proj.projectWorld(wx + rx, wy + ry, wz - rz),
      proj.projectWorld(wx - rx, wy + ry, wz - rz),
      proj.projectWorld(wx - rx, wy - ry, wz + rz),
      proj.projectWorld(wx + rx, wy - ry, wz + rz),
      proj.projectWorld(wx + rx, wy + ry, wz + rz),
      proj.projectWorld(wx - rx, wy + ry, wz + rz),
    ];
    const edges = [
      [0,1],[1,2],[2,3],[3,0],
      [4,5],[5,6],[6,7],[7,4],
      [0,4],[1,5],[2,6],[3,7],
    ];
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth || 1.25;
    ctx.beginPath();
    for (let i = 0; i < edges.length; i++) {
      const a = c[edges[i][0]];
      const b = c[edges[i][1]];
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawOctahedron(ctx, proj, wx, wy, wz, r, baseRgb, alpha, strokeColor) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.01) return null;
    const verts = [
      proj.projectWorld(wx, wy, wz + r * 1.2), // 0 top
      proj.projectWorld(wx, wy, wz - r * 1.2), // 1 bottom
      proj.projectWorld(wx + r, wy, wz),       // 2 +x
      proj.projectWorld(wx, wy + r, wz),       // 3 +y
      proj.projectWorld(wx - r, wy, wz),       // 4 -x
      proj.projectWorld(wx, wy - r, wz),       // 5 -y
    ];
    const tris = [
      { idx: [0, 2, 3], shade: 1.20 },
      { idx: [0, 3, 4], shade: 0.96 },
      { idx: [0, 4, 5], shade: 1.05 },
      { idx: [0, 5, 2], shade: 1.28 },
      { idx: [1, 3, 2], shade: 0.72 },
      { idx: [1, 4, 3], shade: 0.54 },
      { idx: [1, 5, 4], shade: 0.62 },
      { idx: [1, 2, 5], shade: 0.80 },
    ];
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      t.camZ = (verts[t.idx[0]].camZ + verts[t.idx[1]].camZ + verts[t.idx[2]].camZ) / 3;
    }
    tris.sort((p, q) => p.camZ - q.camZ);
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      drawPolygon(
        ctx,
        [verts[t.idx[0]], verts[t.idx[1]], verts[t.idx[2]]],
        rgbStr(scaleRgb(baseRgb, t.shade), a),
        strokeColor || rgbStr([255, 248, 214], a * 0.75),
        0.9
      );
    }
    return proj.projectWorld(wx, wy, wz);
  }

  function drawBeaconHalo(ctx, pt, colorRgb, radius, alpha) {
    if (!pt || alpha <= 0.01) return;
    const g = ctx.createRadialGradient(pt.sx, pt.sy, radius * 0.1, pt.sx, pt.sy, radius);
    g.addColorStop(0, rgbStr(colorRgb, alpha * 0.65));
    g.addColorStop(0.55, rgbStr(colorRgb, alpha * 0.2));
    g.addColorStop(1, rgbStr(colorRgb, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBoundingCube(ctx, proj, theme, alphaScale, wireContrast) {
    const hw = proj.w * 0.5;
    const hh = proj.h * 0.5;
    const hd = proj.d * 0.5 * proj.zSpread;
    const c = [
      proj.projectWorld(-hw, -hh, -hd),
      proj.projectWorld( hw, -hh, -hd),
      proj.projectWorld( hw,  hh, -hd),
      proj.projectWorld(-hw,  hh, -hd),
      proj.projectWorld(-hw, -hh,  hd),
      proj.projectWorld( hw, -hh,  hd),
      proj.projectWorld( hw,  hh,  hd),
      proj.projectWorld(-hw,  hh,  hd),
    ];
    const edges = [
      [0,1],[1,2],[2,3],[3,0],
      [4,5],[5,6],[6,7],[7,4],
      [0,4],[1,5],[2,6],[3,7],
    ];
    const baseRgb = parseHexToRgb(theme.cubeFrame);
    const aScale = alphaScale == null ? 1 : alphaScale;
    const cb = clamp((Number.isFinite(wireContrast) ? wireContrast : DEFAULT_WIRE_CONTRAST) - 1.0, 0, 1);
    let minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < 8; i++) {
      if (c[i].camZ < minZ) minZ = c[i].camZ;
      if (c[i].camZ > maxZ) maxZ = c[i].camZ;
    }
    const zSpan = Math.max(0.01, maxZ - minZ);

    ctx.save();
    for (let i = 0; i < edges.length; i++) {
      const a = c[edges[i][0]];
      const b = c[edges[i][1]];
      const depth = ((a.camZ + b.camZ) * 0.5 - minZ) / zSpan;
      const alpha = (lerp(0.18, 0.14, cb) + depth * lerp(0.38, 0.46, cb)) * aScale;
      ctx.strokeStyle = rgbStr(baseRgb, alpha);
      ctx.lineWidth = lerp(0.9, 0.85, cb) + depth * lerp(0.7, 0.9, cb);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCompassTriad(ctx, proj, theme) {
    const ox = -proj.w * 0.5 - 0.35;
    const oy =  proj.h * 0.5 + 0.35;
    const oz = -proj.d * 0.5 * proj.zSpread - 0.1;
    const len = Math.max(0.75, Math.min(1.4, Math.max(proj.w, proj.h) * 0.18));
    const p0 = proj.projectWorld(ox, oy, oz);
    const axes = [
      { label: 'E', vec: [ len, 0, 0], color: theme.isLight ? '#b45309' : '#fbbf24' },
      { label: 'S', vec: [0,  len, 0], color: theme.isLight ? '#0369a1' : '#38bdf8' },
      { label: 'Z+', vec: [0, 0, len], color: theme.isLight ? '#047857' : '#34d399' },
    ];

    ctx.save();
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < axes.length; i++) {
      const ax = axes[i];
      const p1 = proj.projectWorld(ox + ax.vec[0], oy + ax.vec[1], oz + ax.vec[2]);
      ctx.strokeStyle = ax.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();

      const lp = proj.projectWorld(ox + ax.vec[0] * 1.28, oy + ax.vec[1] * 1.28, oz + ax.vec[2] * 1.28);
      ctx.fillStyle = ax.color;
      ctx.fillText(ax.label, lp.sx, lp.sy);
    }
    ctx.restore();
  }

  function layerPlaneToWorld(proj, axis, sliceIdx, u, v, normalOffset) {
    const off = normalOffset || 0;
    if (axis === 'z') {
      const zBase = (sliceIdx - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
      return [u - proj.w * 0.5, v - proj.h * 0.5, zBase + off];
    }
    if (axis === 'y') {
      const zBase = (v - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
      return [u - proj.w * 0.5, sliceIdx - proj.h * 0.5 + off, zBase];
    }
    const zBase = (v - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
    return [sliceIdx - proj.w * 0.5 + off, u - proj.h * 0.5, zBase];
  }

  function drawSlicePlaneQuad(ctx, proj, axis, sliceIdx, u0, u1, v0, v1, fill, stroke, lineWidth, normalOffset) {
    const p0 = layerPlaneToWorld(proj, axis, sliceIdx, u0, v0, normalOffset);
    const p1 = layerPlaneToWorld(proj, axis, sliceIdx, u1, v0, normalOffset);
    const p2 = layerPlaneToWorld(proj, axis, sliceIdx, u1, v1, normalOffset);
    const p3 = layerPlaneToWorld(proj, axis, sliceIdx, u0, v1, normalOffset);
    const pts = [
      proj.projectWorld(p0[0], p0[1], p0[2]),
      proj.projectWorld(p1[0], p1[1], p1[2]),
      proj.projectWorld(p2[0], p2[1], p2[2]),
      proj.projectWorld(p3[0], p3[1], p3[2]),
    ];
    drawPolygon(ctx, pts, fill, stroke, lineWidth || 0.7);
  }

  function drawMergedLayerWalls(ctx, proj, walls3d, w, h, d, axis, sliceIdx, wallHeight, fill, stroke, lineWidth) {
    if (!walls3d) return;
    const cols = axis === 'x' ? h : w;
    const rows = axis === 'z' ? h : d;

    const hWall = new Array(rows + 1);
    for (let v = 0; v <= rows; v++) {
      hWall[v] = new Uint8Array(cols);
      for (let u = 0; u < cols; u++) {
        let bit, cid;
        if (axis === 'z') {
          if (v < rows) { cid = coordToCell(u, v, sliceIdx, w, h); bit = WALL3_NORTH; }
          else { cid = coordToCell(u, rows - 1, sliceIdx, w, h); bit = WALL3_SOUTH; }
        } else if (axis === 'y') {
          if (v < rows) { cid = coordToCell(u, sliceIdx, v, w, h); bit = WALL3_DOWN; }
          else { cid = coordToCell(u, sliceIdx, rows - 1, w, h); bit = WALL3_UP; }
        } else {
          if (v < rows) { cid = coordToCell(sliceIdx, u, v, w, h); bit = WALL3_DOWN; }
          else { cid = coordToCell(sliceIdx, u, rows - 1, w, h); bit = WALL3_UP; }
        }
        hWall[v][u] = (walls3d[cid] & bit) !== 0 ? 1 : 0;
      }
    }

    const vWall = new Array(cols + 1);
    for (let u = 0; u <= cols; u++) {
      vWall[u] = new Uint8Array(rows);
      for (let v = 0; v < rows; v++) {
        let bit, cid;
        if (axis === 'z') {
          if (u < cols) { cid = coordToCell(u, v, sliceIdx, w, h); bit = WALL3_WEST; }
          else { cid = coordToCell(cols - 1, v, sliceIdx, w, h); bit = WALL3_EAST; }
        } else if (axis === 'y') {
          if (u < cols) { cid = coordToCell(u, sliceIdx, v, w, h); bit = WALL3_WEST; }
          else { cid = coordToCell(cols - 1, sliceIdx, v, w, h); bit = WALL3_EAST; }
        } else {
          if (u < cols) { cid = coordToCell(sliceIdx, u, v, w, h); bit = WALL3_NORTH; }
          else { cid = coordToCell(sliceIdx, cols - 1, v, w, h); bit = WALL3_SOUTH; }
        }
        vWall[u][v] = (walls3d[cid] & bit) !== 0 ? 1 : 0;
      }
    }

    const hasPerpAtH = (u, v) => {
      if (v > 0 && vWall[u][v - 1]) return true;
      if (v < rows && vWall[u][v]) return true;
      return false;
    };

    const hasPerpAtV = (u, v) => {
      if (u > 0 && hWall[v][u - 1]) return true;
      if (u < cols && hWall[v][u]) return true;
      return false;
    };

    const quads = [];
    const overlap = 0.004;

    const pushWallQuad = (u0, v0, u1, v1, padStart, padEnd, capStart, capEnd, isHorizontal) => {
      const fU0 = isHorizontal ? u0 - padStart : u0;
      const fV0 = isHorizontal ? v0 : v0 - padStart;
      const fU1 = isHorizontal ? u1 + padEnd : u1;
      const fV1 = isHorizontal ? v1 : v1 + padEnd;

      const fb0 = layerPlaneToWorld(proj, axis, sliceIdx, fU0, fV0, 0);
      const fb1 = layerPlaneToWorld(proj, axis, sliceIdx, fU1, fV1, 0);
      const ft1 = layerPlaneToWorld(proj, axis, sliceIdx, fU1, fV1, wallHeight);
      const ft0 = layerPlaneToWorld(proj, axis, sliceIdx, fU0, fV0, wallHeight);

      const fillPts = [
        proj.projectWorld(fb0[0], fb0[1], fb0[2]),
        proj.projectWorld(fb1[0], fb1[1], fb1[2]),
        proj.projectWorld(ft1[0], ft1[1], ft1[2]),
        proj.projectWorld(ft0[0], ft0[1], ft0[2]),
      ];

      const mid = layerPlaneToWorld(proj, axis, sliceIdx, (u0 + u1) * 0.5, (v0 + v1) * 0.5, wallHeight * 0.5);
      const midP = proj.projectWorld(mid[0], mid[1], mid[2]);

      const sb0 = layerPlaneToWorld(proj, axis, sliceIdx, u0, v0, 0);
      const sb1 = layerPlaneToWorld(proj, axis, sliceIdx, u1, v1, 0);
      const st1 = layerPlaneToWorld(proj, axis, sliceIdx, u1, v1, wallHeight);
      const st0 = layerPlaneToWorld(proj, axis, sliceIdx, u0, v0, wallHeight);

      quads.push({
        camZ: midP.camZ,
        fillPts,
        sb0: proj.projectWorld(sb0[0], sb0[1], sb0[2]),
        sb1: proj.projectWorld(sb1[0], sb1[1], sb1[2]),
        st1: proj.projectWorld(st1[0], st1[1], st1[2]),
        st0: proj.projectWorld(st0[0], st0[1], st0[2]),
        capStart,
        capEnd,
      });
    };

    for (let v = 0; v <= rows; v++) {
      let u = 0;
      while (u < cols) {
        if (!hWall[v][u]) { u++; continue; }
        const uStart = u;
        let uEnd = u + 1;
        while (uEnd < cols && hWall[v][uEnd] && !hasPerpAtH(uEnd, v)) uEnd++;
        const capStart = (uStart === 0 || !hWall[v][uStart - 1]);
        const capEnd = (uEnd === cols || !hWall[v][uEnd]);
        pushWallQuad(uStart, v, uEnd, v, capStart ? 0 : overlap, capEnd ? 0 : overlap, capStart, capEnd, true);
        u = uEnd;
      }
    }

    for (let u = 0; u <= cols; u++) {
      let v = 0;
      while (v < rows) {
        if (!vWall[u][v]) { v++; continue; }
        const vStart = v;
        let vEnd = v + 1;
        while (vEnd < rows && vWall[u][vEnd] && !hasPerpAtV(u, vEnd)) vEnd++;
        const capStart = (vStart === 0 || !vWall[u][vStart - 1]);
        const capEnd = (vEnd === rows || !vWall[u][vEnd]);
        pushWallQuad(u, vStart, u, vEnd, capStart ? 0 : overlap, capEnd ? 0 : overlap, capStart, capEnd, false);
        v = vEnd;
      }
    }

    quads.sort((a, b) => a.camZ - b.camZ);

    const lw = lineWidth || 0.8;
    for (let i = 0; i < quads.length; i++) {
      const q = quads[i];
      drawPolygon(ctx, q.fillPts, fill, null, 0);
      if (stroke) {
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(q.st0.sx, q.st0.sy);
        ctx.lineTo(q.st1.sx, q.st1.sy);
        ctx.moveTo(q.sb0.sx, q.sb0.sy);
        ctx.lineTo(q.sb1.sx, q.sb1.sy);
        if (q.capStart) {
          ctx.moveTo(q.sb0.sx, q.sb0.sy);
          ctx.lineTo(q.st0.sx, q.st0.sy);
        }
        if (q.capEnd) {
          ctx.moveTo(q.sb1.sx, q.sb1.sy);
          ctx.lineTo(q.st1.sx, q.st1.sy);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawRaisedWallQuad(ctx, proj, x, y, z, dirBit, wallHeight, fill, stroke, lineWidth) {
    const x0 = x - proj.w * 0.5;
    const x1 = x0 + 1;
    const y0 = y - proj.h * 0.5;
    const y1 = y0 + 1;
    const zBase = (z - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
    const zTop = zBase + wallHeight;

    let pts;
    if (dirBit === WALL3_NORTH) {
      pts = [
        proj.projectWorld(x0, y0, zBase),
        proj.projectWorld(x1, y0, zBase),
        proj.projectWorld(x1, y0, zTop),
        proj.projectWorld(x0, y0, zTop),
      ];
    } else if (dirBit === WALL3_SOUTH) {
      pts = [
        proj.projectWorld(x0, y1, zBase),
        proj.projectWorld(x1, y1, zBase),
        proj.projectWorld(x1, y1, zTop),
        proj.projectWorld(x0, y1, zTop),
      ];
    } else if (dirBit === WALL3_WEST) {
      pts = [
        proj.projectWorld(x0, y0, zBase),
        proj.projectWorld(x0, y1, zBase),
        proj.projectWorld(x0, y1, zTop),
        proj.projectWorld(x0, y0, zTop),
      ];
    } else {
      pts = [
        proj.projectWorld(x1, y0, zBase),
        proj.projectWorld(x1, y1, zBase),
        proj.projectWorld(x1, y1, zTop),
        proj.projectWorld(x1, y0, zTop),
      ];
    }
    drawPolygon(ctx, pts, fill, stroke, lineWidth || 0.8);
  }

  function drawFloorTile(ctx, proj, x, y, z, fill, stroke, lineWidth, inset) {
    const pad = inset || 0;
    const x0 = x - proj.w * 0.5 + pad;
    const x1 = x + 1 - proj.w * 0.5 - pad;
    const y0 = y - proj.h * 0.5 + pad;
    const y1 = y + 1 - proj.h * 0.5 - pad;
    const zFloor = (z - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
    const pts = [
      proj.projectWorld(x0, y0, zFloor),
      proj.projectWorld(x1, y0, zFloor),
      proj.projectWorld(x1, y1, zFloor),
      proj.projectWorld(x0, y1, zFloor),
    ];
    drawPolygon(ctx, pts, fill, stroke, lineWidth || 0.7);
  }

  function drawPortalChevron(ctx, proj, wx, wy, wz, dir, colorRgb, alpha, isHovered, radiusPx) {
    const pt = proj.projectWorld(wx, wy, wz);
    const r = Math.max(6, radiusPx || (proj.scale * proj.zoom * pt.persp * 0.24));
    ctx.save();
    ctx.translate(pt.sx, pt.sy);

    // Glow disc
    const g = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * (isHovered ? 1.7 : 1.3));
    g.addColorStop(0, rgbStr(colorRgb, alpha * (isHovered ? 0.65 : 0.36)));
    g.addColorStop(1, rgbStr(colorRgb, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * (isHovered ? 1.7 : 1.3), 0, Math.PI * 2);
    ctx.fill();

    // Portal ring
    ctx.beginPath();
    ctx.arc(0, 0, r * (isHovered ? 0.92 : 0.76), 0, Math.PI * 2);
    ctx.fillStyle = rgbStr(colorRgb, alpha * (isHovered ? 0.45 : 0.24));
    ctx.fill();
    ctx.strokeStyle = rgbStr(colorRgb, alpha * (isHovered ? 1.0 : 0.85));
    ctx.lineWidth = isHovered ? 2.2 : 1.5;
    ctx.stroke();

    // Direction arrow or glyph
    ctx.fillStyle = rgbStr([255, 255, 255], alpha * 0.95);
    ctx.font = `700 ${Math.round(Math.max(8, r * 0.9))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (dir === 'up') ctx.fillText('▲', 0, -0.5);
    else if (dir === 'down') ctx.fillText('▼', 0, 0.5);
    else ctx.fillText('•', 0, 0.5);

    ctx.restore();
    return pt;
  }

  function drawHpBar(ctx, sx, sy, width, height, hp, maxHp, theme) {
    if (!maxHp || maxHp <= 0) return;
    const ratio = clamp(hp / maxHp, 0, 1);
    const x = sx - width * 0.5;
    const y = sy;
    ctx.save();
    ctx.fillStyle = theme.hpBarBg;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = ratio > 0.55 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(x + 1, y + 1, Math.max(0, (width - 2) * ratio), Math.max(1, height - 2));
    ctx.strokeStyle = theme.hpBarBorder;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x, y, width, height);
    ctx.restore();
  }

  // ── BFS helpers for cutaway mode ──────────────────────────────────────────
  function computeBfsDistances(walls3d, w, h, d, startCell, maxRadius) {
    const dist = new Map();
    if (startCell < 0 || startCell >= w * h * d || !walls3d) return dist;
    const queue = [startCell];
    dist.set(startCell, 0);
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const cd = dist.get(cur);
      if (cd >= maxRadius) continue;
      const nb = getOpenNeighbors3D(walls3d, w, h, d, cur);
      for (let i = 0; i < nb.length; i++) {
        if (nb[i].open && nb[i].neighbor >= 0 && !dist.has(nb[i].neighbor)) {
          dist.set(nb[i].neighbor, cd + 1);
          queue.push(nb[i].neighbor);
        }
      }
    }
    return dist;
  }

  // ── Collect all open corridor edges once ──────────────────────────────────
  function collectOpenEdges(walls3d, w, h, d) {
    const edges = [];
    if (!walls3d) return edges;
    const total = w * h * d;
    for (let cid = 0; cid < total; cid++) {
      const mask = walls3d[cid];
      const { x, y, z } = cellToCoord(cid, w, h);
      if ((mask & WALL3_EAST) === 0 && x + 1 < w) {
        edges.push({ a: cid, b: coordToCell(x + 1, y, z, w, h), vertical: false, ax: x, ay: y, az: z, bx: x + 1, by: y, bz: z });
      }
      if ((mask & WALL3_SOUTH) === 0 && y + 1 < h) {
        edges.push({ a: cid, b: coordToCell(x, y + 1, z, w, h), vertical: false, ax: x, ay: y, az: z, bx: x, by: y + 1, bz: z });
      }
      if ((mask & WALL3_UP) === 0 && z + 1 < d) {
        edges.push({ a: cid, b: coordToCell(x, y, z + 1, w, h), vertical: true, ax: x, ay: y, az: z, bx: x, by: y, bz: z + 1 });
      }
    }
    return edges;
  }

  function areNeighbors3D(a, b, w, h) {
    const ca = cellToCoord(a, w, h);
    const cb = cellToCoord(b, w, h);
    return Math.abs(ca.x - cb.x) + Math.abs(ca.y - cb.y) + Math.abs(ca.z - cb.z) === 1;
  }

  // ── Polygonal 3D Prism Helpers (BasePoly / Prism3D) ───────────────────────
  function isPoly3D(appState) {
    return Boolean(appState && appState.maze && appState.maze.cube3d && appState.maze.cube3d.basePoly);
  }

  function getPolyMeta(appState) {
    const maze = (appState && appState.maze) || {};
    const cube3d = maze.cube3d || {};
    const bp = cube3d.basePoly || null;
    const cells = (bp && Array.isArray(bp.cells)) ? bp.cells : [];
    const edges = (bp && Array.isArray(bp.edges)) ? bp.edges : [];
    const layerCells = Math.max(1, cube3d.layerCells || cells.length || 1);
    const d = Math.max(1, cube3d.depth || maze.depth || 1);
    const prismEdges = Array.isArray(cube3d.prismEdges) ? cube3d.prismEdges : [];
    const layerSpacing = (bp && bp.layerSpacing > 0) ? bp.layerSpacing : 1.0;
    return {
      maze, cube3d, bp, cells, edges, prismEdges,
      layerCells, d, layerSpacing, total: layerCells * d,
    };
  }

  function isPrismEdgeOpen(appState, edge) {
    if (!edge) return false;
    const eo = appState && appState.edgeOpen;
    if (eo && edge.id >= 0 && edge.id < eo.length) {
      return eo[edge.id] !== 0;
    }
    return !!edge.open;
  }

  function pointInPoly(px, py, verts) {
    if (!Array.isArray(verts) || verts.length < 3) return false;
    let inside = false;
    for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
      const xi = verts[i].x, yi = verts[i].y;
      const xj = verts[j].x, yj = verts[j].y;
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function createPolyProjector3D(cssW, cssH, bp, d, viewState, opts) {
    const yaw = viewState ? viewState.yaw : -0.62;
    const pitch = viewState ? viewState.pitch : 0.48;
    const zoom = clamp((viewState && viewState.zoom) || 1.0, 0.55, 2.2);
    const zSpread = (viewState && viewState.zSpread) || 1.0;
    const sp = (bp && bp.layerSpacing > 0) ? bp.layerSpacing : 1.0;
    const bw = Math.max(0.5, (bp && bp.boundsWidth) || 1);
    const bh = Math.max(0.5, (bp && bp.boundsHeight) || 1);
    const bd = Math.max(0.5, d * sp);
    const effBd = bd * zSpread;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const span = Math.max(bw, bh, effBd);
    const camDist = span * 2.6 + 6;
    const minDim = Math.min(cssW, cssH);
    const diag = Math.sqrt(bw * bw + bh * bh + effBd * effBd);
    let scale = (minDim * 0.62) / Math.max(1.0, diag * 0.62);
    const cx = cssW * 0.5;
    let cy = cssH * 0.52;
    if (opts && opts.screensaverFit) {
      cy = cssH * 0.5;
      const marginX = Math.max(28, cssW * 0.045);
      const marginY = Math.max(28, cssH * 0.045);
      const halfW = Math.max(40, cssW * 0.5 - marginX);
      const halfH = Math.max(40, cssH * 0.5 - marginY);
      const isExploded = (opts.mode === 'exploded') || zSpread > 1.05;
      const baseR = (opts.maxRadiusXY > 0) ? opts.maxRadiusXY : Math.hypot(bw * 0.5, bh * 0.5);
      const rXY = baseR + (isExploded ? 0.55 * sp : 0.25 * sp);
      const hz = bd * 0.5 * zSpread + (opts.mode === 'walls' || isExploded ? 0.50 * sp : 0.35 * sp);
      scale = computeSafeCylindricalScale(rXY, hz, camDist, halfW, halfH, 0.16, 0.68, pitch);
    }

    function projectWorld(wx, wy, wz) {
      const rx = wx * cosY - wy * sinY;
      const ry = wx * sinY + wy * cosY;
      const camX = rx;
      const camY = wz * cosP - ry * sinP;
      const camZ = wz * sinP + ry * cosP;
      const persp = camDist / Math.max(1.5, camDist - camZ);
      return {
        sx: cx + camX * scale * zoom * persp,
        sy: cy - camY * scale * zoom * persp,
        camX,
        camY,
        camZ,
        persp,
      };
    }

    function polyToWorld(px, py, z, normalOffset) {
      const zBase = (z - d * 0.5) * sp * zSpread + (zSpread - 1) * 0.5 * sp;
      return [
        px - bw * 0.5,
        py - bh * 0.5,
        zBase + (normalOffset || 0),
      ];
    }

    function projectPoly(px, py, z, normalOffset) {
      const wp = polyToWorld(px, py, z, normalOffset);
      return projectWorld(wp[0], wp[1], wp[2]);
    }

    function cellCenterWorld(baseIdx, z) {
      const c = (bp && bp.cells && bp.cells[baseIdx]) ? bp.cells[baseIdx].center : { x: bw * 0.5, y: bh * 0.5 };
      return [
        c.x - bw * 0.5,
        c.y - bh * 0.5,
        (z + 0.5 - d * 0.5) * sp * zSpread,
      ];
    }

    function projectCell(baseIdx, z) {
      const wp = cellCenterWorld(baseIdx, z);
      const p = projectWorld(wp[0], wp[1], wp[2]);
      p.wx = wp[0];
      p.wy = wp[1];
      p.wz = wp[2];
      return p;
    }

    return {
      cx, cy, scale, zoom, camDist, zSpread, sp, bw, bh, bd, d, bp,
      projectWorld, polyToWorld, projectPoly, cellCenterWorld, projectCell,
    };
  }

  function computeConvexHull2D(pts) {
    if (!pts || pts.length <= 3) return pts ? pts.slice() : [];
    const sorted = pts.slice().sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (let i = 0; i < sorted.length; i++) {
      const p = sorted[i];
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-6) {
        lower.pop();
      }
      lower.push(p);
    }
    const upper = [];
    for (let i = sorted.length - 1; i >= 0; i--) {
      const p = sorted[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-6) {
        upper.pop();
      }
      upper.push(p);
    }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }

  function sampleHullStrutVerts(hull, maxCount) {
    if (!hull || hull.length <= maxCount) return hull ? hull.slice() : [];
    const m = hull.length;
    const cumLen = new Array(m);
    cumLen[0] = 0;
    let totalLen = 0;
    for (let i = 0; i < m; i++) {
      const a = hull[i];
      const b = hull[(i + 1) % m];
      totalLen += Math.hypot(b.x - a.x, b.y - a.y);
      if (i + 1 < m) cumLen[i + 1] = totalLen;
    }
    if (totalLen <= 1e-9) return hull.slice(0, maxCount);
    const picked = [];
    const used = new Set();
    for (let k = 0; k < maxCount; k++) {
      const target = (k / maxCount) * totalLen;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < m; i++) {
        const diff = Math.abs(cumLen[i] - target);
        const circDist = Math.min(diff, totalLen - diff);
        if (circDist < bestDist) {
          bestDist = circDist;
          bestIdx = i;
        }
      }
      if (!used.has(bestIdx)) {
        used.add(bestIdx);
        picked.push(hull[bestIdx]);
      }
    }
    return picked;
  }

  function buildPerimeterLoops(perimeterEdges) {
    if (!perimeterEdges || perimeterEdges.length === 0) return [];
    const keyOf = (p) => p.x.toFixed(3) + ',' + p.y.toFixed(3);
    const adj = new Map();
    const edges = [];
    for (let i = 0; i < perimeterEdges.length; i++) {
      const e = perimeterEdges[i];
      if (!e || !e.p1 || !e.p2) continue;
      const k1 = keyOf(e.p1);
      const k2 = keyOf(e.p2);
      if (k1 === k2) continue;
      const idx = edges.length;
      edges.push({ p1: e.p1, p2: e.p2, k1, k2, used: false });
      if (!adj.has(k1)) adj.set(k1, []);
      if (!adj.has(k2)) adj.set(k2, []);
      adj.get(k1).push(idx);
      adj.get(k2).push(idx);
    }
    const loops = [];
    for (let i = 0; i < edges.length; i++) {
      if (edges[i].used) continue;
      const loop = [edges[i].p1];
      let curKey = edges[i].k2;
      const startKey = edges[i].k1;
      edges[i].used = true;
      let guard = 0;
      while (curKey !== startKey && guard < edges.length + 2) {
        guard++;
        const inc = adj.get(curKey);
        if (!inc) break;
        let nextIdx = -1;
        for (let j = 0; j < inc.length; j++) {
          if (!edges[inc[j]].used) {
            nextIdx = inc[j];
            break;
          }
        }
        if (nextIdx === -1) break;
        const ne = edges[nextIdx];
        ne.used = true;
        if (ne.k1 === curKey) {
          loop.push(ne.p1);
          curKey = ne.k2;
        } else {
          loop.push(ne.p2);
          curKey = ne.k1;
        }
      }
      if (loop.length >= 3) loops.push(loop);
    }
    return loops;
  }

  function buildPolyPrismCache(appState) {
    const { bp, prismEdges, layerCells, d, total } = getPolyMeta(appState);
    const openEdges = [];
    const adj = new Array(total);
    const hasUp = new Uint8Array(total);
    const hasDown = new Uint8Array(total);
    const upNeighbor = new Int32Array(total);
    const downNeighbor = new Int32Array(total);
    const allAdjSet = new Set();
    const planarEdgeOpenByLayer = new Array(d);
    const baseEdgesLen = (bp && Array.isArray(bp.edges)) ? bp.edges.length : 0;

    for (let i = 0; i < total; i++) {
      adj[i] = [];
      upNeighbor[i] = -1;
      downNeighbor[i] = -1;
    }
    for (let z = 0; z < d; z++) {
      planarEdgeOpenByLayer[z] = new Uint8Array(baseEdgesLen);
    }

    for (let i = 0; i < prismEdges.length; i++) {
      const e = prismEdges[i];
      const a = e.a, b = e.b;
      if (a < 0 || a >= total || b < 0 || b >= total) continue;
      const pk = a < b ? `${a}|${b}` : `${b}|${a}`;
      allAdjSet.add(pk);
      const open = isPrismEdgeOpen(appState, e);
      if (!open) continue;

      const az = Math.floor(a / layerCells);
      const bz = Math.floor(b / layerCells);
      const isVert = e.kind === 'vertical' || az !== bz;
      if (!isVert && e.baseEdgeId >= 0 && e.baseEdgeId < baseEdgesLen && az >= 0 && az < d) {
        planarEdgeOpenByLayer[az][e.baseEdgeId] = 1;
      }

      openEdges.push({
        id: e.id,
        a,
        b,
        kind: isVert ? 'vertical' : 'planar',
        vertical: isVert,
        baseEdgeId: e.baseEdgeId != null ? e.baseEdgeId : -1,
        az,
        bz,
      });
      adj[a].push(b);
      adj[b].push(a);

      if (isVert) {
        if (bz > az) {
          hasUp[a] = 1; upNeighbor[a] = b;
          hasDown[b] = 1; downNeighbor[b] = a;
        } else if (az > bz) {
          hasDown[a] = 1; downNeighbor[a] = b;
          hasUp[b] = 1; upNeighbor[b] = a;
        }
      }
    }

    // Build cell -> base edge IDs mapping once from basePoly.edges
    const cellBaseEdges = new Array(layerCells);
    for (let i = 0; i < layerCells; i++) cellBaseEdges[i] = [];
    const perimeterEdges = [];
    const perimVertMap = new Map();
    if (bp && Array.isArray(bp.edges)) {
      for (let i = 0; i < bp.edges.length; i++) {
        const be = bp.edges[i];
        if (be.a >= 0 && be.a < layerCells) cellBaseEdges[be.a].push(i);
        if (be.b >= 0 && be.b < layerCells) cellBaseEdges[be.b].push(i);
        if (be.b === -1) {
          perimeterEdges.push(be);
          const k1 = `${Math.round(be.p1.x * 1000)},${Math.round(be.p1.y * 1000)}`;
          if (!perimVertMap.has(k1)) perimVertMap.set(k1, be.p1);
          const k2 = `${Math.round(be.p2.x * 1000)},${Math.round(be.p2.y * 1000)}`;
          if (!perimVertMap.has(k2)) perimVertMap.set(k2, be.p2);
        }
      }
    }

    const perimVerts = Array.from(perimVertMap.values());
    const outerLoops = buildPerimeterLoops(perimeterEdges);
    const strutVerts = sampleHullStrutVerts(computeConvexHull2D(perimVerts), 10);
    const bwHalf = Math.max(0.5, (bp && bp.boundsWidth) || 1) * 0.5;
    const bhHalf = Math.max(0.5, (bp && bp.boundsHeight) || 1) * 0.5;
    let maxRadiusXY = 0;
    for (let i = 0; i < perimVerts.length; i++) {
      const r = Math.hypot(perimVerts[i].x - bwHalf, perimVerts[i].y - bhHalf);
      if (r > maxRadiusXY) maxRadiusXY = r;
    }
    if (maxRadiusXY <= 0) maxRadiusXY = Math.hypot(bwHalf, bhHalf);

    return {
      openEdges, adj, hasUp, hasDown, upNeighbor, downNeighbor,
      allAdjSet, planarEdgeOpenByLayer, cellBaseEdges, total, layerCells, d,
      perimeterEdges, outerLoops, strutVerts, maxRadiusXY,
    };
  }

  function computePolyBfsDistances(adj, total, startCell, maxRadius) {
    const dist = new Map();
    if (startCell < 0 || startCell >= total || !adj) return dist;
    const queue = [startCell];
    dist.set(startCell, 0);
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const cd = dist.get(cur);
      if (cd >= maxRadius) continue;
      const nbs = adj[cur];
      for (let i = 0; i < nbs.length; i++) {
        const nb = nbs[i];
        if (!dist.has(nb)) {
          dist.set(nb, cd + 1);
          queue.push(nb);
        }
      }
    }
    return dist;
  }

  function getOpenPrismNeighbors3D(appState, cellId, viewState) {
    const empty = { planar: [], up: null, down: null };
    if (!isPoly3D(appState)) return empty;
    const { bp, prismEdges, layerCells, d, total } = getPolyMeta(appState);
    if (cellId < 0 || cellId >= total) return empty;

    const curZ = Math.floor(cellId / layerCells);
    const curBase = cellId - curZ * layerCells;
    const curCell = bp.cells && bp.cells[curBase];
    if (!curCell || !curCell.center) return empty;

    const size = (viewState && viewState.lastSize && viewState.lastSize.w > 0 && viewState.lastSize.h > 0)
      ? viewState.lastSize
      : { w: 800, h: 600 };
    const proj = createPolyProjector3D(size.w, size.h, bp, d, viewState);
    const p0 = proj.projectCell(curBase, curZ);

    const planar = [];
    let up = null;
    let down = null;

    for (let i = 0; i < prismEdges.length; i++) {
      const e = prismEdges[i];
      if (e.a !== cellId && e.b !== cellId) continue;
      if (!isPrismEdgeOpen(appState, e)) continue;
      const nbId = e.a === cellId ? e.b : e.a;
      if (nbId < 0 || nbId >= total) continue;
      const nbZ = Math.floor(nbId / layerCells);
      const nbBase = nbId - nbZ * layerCells;

      if (e.kind === 'vertical' || nbZ !== curZ) {
        if (nbZ > curZ) up = { open: true, neighbor: nbId };
        else if (nbZ < curZ) down = { open: true, neighbor: nbId };
      } else {
        const nbCell = bp.cells && bp.cells[nbBase];
        if (!nbCell || !nbCell.center) continue;
        const p1 = proj.projectCell(nbBase, nbZ);
        const screenDx = p1.sx - p0.sx;
        const screenDy = p1.sy - p0.sy;
        const screenAngle = Math.atan2(screenDy, screenDx);
        const angle = Math.atan2(nbCell.center.y - curCell.center.y, nbCell.center.x - curCell.center.x);
        planar.push({
          neighbor: nbId,
          edgeId: e.id,
          angle,
          screenAngle,
          screenDx,
          screenDy,
          baseIdx: nbBase,
          z: nbZ,
        });
      }
    }

    planar.sort((a, b) => a.screenAngle - b.screenAngle);
    return { planar, up, down };
  }

  function resolveScreenDirectionMove3D(appState, viewState, dir) {
    if (!isPoly3D(appState) || !appState.player || !appState.player.active) return -1;
    const cellId = appState.player.posCell != null ? appState.player.posCell : -1;
    if (cellId < 0) return -1;

    const nbs = getOpenPrismNeighbors3D(appState, cellId, viewState);
    if (dir === 'up') return (nbs.up && nbs.up.open) ? nbs.up.neighbor : -1;
    if (dir === 'down') return (nbs.down && nbs.down.open) ? nbs.down.neighbor : -1;

    let ux = 0, uy = 0;
    if (dir === 'north') { ux = 0; uy = -1; }
    else if (dir === 'south') { ux = 0; uy = 1; }
    else if (dir === 'east') { ux = 1; uy = 0; }
    else if (dir === 'west') { ux = -1; uy = 0; }
    else return -1;

    let bestNb = -1;
    let bestDot = 0.25;
    for (let i = 0; i < nbs.planar.length; i++) {
      const n = nbs.planar[i];
      const len = Math.hypot(n.screenDx, n.screenDy);
      if (len < 1e-4) continue;
      const dot = (n.screenDx / len) * ux + (n.screenDy / len) * uy;
      if (dot > bestDot) {
        bestDot = dot;
        bestNb = n.neighbor;
      }
    }
    return bestNb;
  }

  function drawPolyBoundingPrism(ctx, proj, cache, theme, alphaScale, wireContrast) {
    const bp = proj.bp;
    if (!bp || !Array.isArray(bp.edges)) return;
    const perimEdges = (cache && cache.perimeterEdges) ? cache.perimeterEdges : [];
    const strutVerts = (cache && cache.strutVerts) ? cache.strutVerts : [];
    if (perimEdges.length === 0) return;

    const baseRgb = parseHexToRgb(theme.cubeFrame);
    const aScale = alphaScale == null ? 1 : alphaScale;
    const cb = clamp((Number.isFinite(wireContrast) ? wireContrast : DEFAULT_WIRE_CONTRAST) - 1.0, 0, 1);
    const segs = [];
    let minZ = Infinity, maxZ = -Infinity;

    const pushSeg = (pa, pb) => {
      const mz = (pa.camZ + pb.camZ) * 0.5;
      if (mz < minZ) minZ = mz;
      if (mz > maxZ) maxZ = mz;
      segs.push({ pa, pb, mz });
    };

    const zLo = -proj.bd * 0.5 * proj.zSpread;
    const zHi = proj.bd * 0.5 * proj.zSpread;
    for (let i = 0; i < perimEdges.length; i++) {
      const e = perimEdges[i];
      pushSeg(
        proj.projectWorld(e.p1.x - proj.bw * 0.5, e.p1.y - proj.bh * 0.5, zLo),
        proj.projectWorld(e.p2.x - proj.bw * 0.5, e.p2.y - proj.bh * 0.5, zLo)
      );
      pushSeg(
        proj.projectWorld(e.p1.x - proj.bw * 0.5, e.p1.y - proj.bh * 0.5, zHi),
        proj.projectWorld(e.p2.x - proj.bw * 0.5, e.p2.y - proj.bh * 0.5, zHi)
      );
    }
    for (let i = 0; i < strutVerts.length; i++) {
      const p = strutVerts[i];
      pushSeg(
        proj.projectWorld(p.x - proj.bw * 0.5, p.y - proj.bh * 0.5, zLo),
        proj.projectWorld(p.x - proj.bw * 0.5, p.y - proj.bh * 0.5, zHi)
      );
    }

    const zSpan = Math.max(0.01, maxZ - minZ);
    ctx.save();
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const depth = (s.mz - minZ) / zSpan;
      ctx.strokeStyle = rgbStr(baseRgb, (lerp(0.18, 0.14, cb) + depth * lerp(0.38, 0.46, cb)) * aScale);
      ctx.lineWidth = lerp(0.9, 0.85, cb) + depth * lerp(0.7, 0.9, cb);
      ctx.beginPath();
      ctx.moveTo(s.pa.sx, s.pa.sy);
      ctx.lineTo(s.pb.sx, s.pb.sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPolyLayerFloorPlate(ctx, proj, cache, z, fill, stroke, lineWidth) {
    const bp = proj.bp;
    const loops = (cache && cache.outerLoops) ? cache.outerLoops : [];
    if (loops.length > 0) {
      for (let li = 0; li < loops.length; li++) {
        const loop = loops[li];
        if (!loop || loop.length < 3) continue;
        const pts = loop.map((p) => proj.projectPoly(p.x, p.y, z, 0));
        drawPolygon(ctx, pts, fill, stroke, lineWidth);
      }
      return;
    }
    if (!bp || !Array.isArray(bp.cells)) return;
    for (let b = 0; b < bp.cells.length; b++) {
      const cell = bp.cells[b];
      if (!cell || !Array.isArray(cell.vertices) || cell.vertices.length < 3) continue;
      const pts = cell.vertices.map((v) => proj.projectPoly(v.x, v.y, z, 0));
      drawPolygon(ctx, pts, fill, stroke, lineWidth);
    }
  }

  function drawPolyCompassTriad(ctx, proj, theme) {
    const ox = -proj.bw * 0.5 - 0.35;
    const oy =  proj.bh * 0.5 + 0.35;
    const oz = -proj.bd * 0.5 * proj.zSpread - 0.1;
    const len = Math.max(0.75, Math.min(1.6, Math.max(proj.bw, proj.bh) * 0.18));
    const p0 = proj.projectWorld(ox, oy, oz);
    const axes = [
      { label: 'E', vec: [ len, 0, 0], color: theme.isLight ? '#b45309' : '#fbbf24' },
      { label: 'S', vec: [0,  len, 0], color: theme.isLight ? '#0369a1' : '#38bdf8' },
      { label: 'Z+', vec: [0, 0, len], color: theme.isLight ? '#047857' : '#34d399' },
    ];
    ctx.save();
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < axes.length; i++) {
      const ax = axes[i];
      const p1 = proj.projectWorld(ox + ax.vec[0], oy + ax.vec[1], oz + ax.vec[2]);
      ctx.strokeStyle = ax.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();
      const lp = proj.projectWorld(ox + ax.vec[0] * 1.28, oy + ax.vec[1] * 1.28, oz + ax.vec[2] * 1.28);
      ctx.fillStyle = ax.color;
      ctx.fillText(ax.label, lp.sx, lp.sy);
    }
    ctx.restore();
  }

  function drawRaisedPolyWalls(ctx, proj, bp, openMask, z, wallHeight, fill, stroke, lineWidth) {
    if (!bp || !Array.isArray(bp.edges)) return;
    const vKey = (p) => `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`;
    const segKey = (p1, p2) => {
      const k1 = vKey(p1);
      const k2 = vKey(p2);
      return k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
    };

    const seen = new Set();
    const closedSegs = [];
    const incidentDirs = new Map();

    const addDir = (k, dx, dy) => {
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) return;
      let list = incidentDirs.get(k);
      if (!list) { list = []; incidentDirs.set(k, list); }
      list.push([dx / len, dy / len]);
    };

    for (let i = 0; i < bp.edges.length; i++) {
      const e = bp.edges[i];
      const isClosed = (e.b === -1) || !(openMask && openMask[i]);
      if (!isClosed) continue;
      const sk = segKey(e.p1, e.p2);
      if (seen.has(sk)) continue;
      seen.add(sk);
      const k1 = vKey(e.p1);
      const k2 = vKey(e.p2);
      closedSegs.push({ p1: e.p1, p2: e.p2, k1, k2 });
      addDir(k1, e.p2.x - e.p1.x, e.p2.y - e.p1.y);
      addDir(k2, e.p1.x - e.p2.x, e.p1.y - e.p2.y);
    }

    // Non-collinear corner posts only
    const isCornerPost = (k) => {
      const dirs = incidentDirs.get(k);
      if (!dirs || dirs.length !== 2) return true;
      const dot = dirs[0][0] * dirs[1][0] + dirs[0][1] * dirs[1][1];
      return dot > -0.96; // not nearly collinear (180°)
    };

    const quads = [];
    for (let i = 0; i < closedSegs.length; i++) {
      const s = closedSegs[i];
      const b0 = proj.projectPoly(s.p1.x, s.p1.y, z, 0);
      const b1 = proj.projectPoly(s.p2.x, s.p2.y, z, 0);
      const t1 = proj.projectPoly(s.p2.x, s.p2.y, z, wallHeight);
      const t0 = proj.projectPoly(s.p1.x, s.p1.y, z, wallHeight);
      const camZ = (b0.camZ + b1.camZ + t1.camZ + t0.camZ) * 0.25;
      quads.push({
        camZ,
        fillPts: [b0, b1, t1, t0],
        b0, b1, t1, t0,
        post1: isCornerPost(s.k1),
        post2: isCornerPost(s.k2),
      });
    }

    quads.sort((a, b) => a.camZ - b.camZ);

    const lw = lineWidth || 0.8;
    const drawnPosts = new Set();
    for (let i = 0; i < quads.length; i++) {
      const q = quads[i];
      drawPolygon(ctx, q.fillPts, fill, null, 0);
      if (stroke) {
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(q.t0.sx, q.t0.sy);
        ctx.lineTo(q.t1.sx, q.t1.sy);
        ctx.moveTo(q.b0.sx, q.b0.sy);
        ctx.lineTo(q.b1.sx, q.b1.sy);
        if (q.post1) {
          const pk = closedSegs[i] ? vKey(closedSegs[i].p1) : null;
          ctx.moveTo(q.b0.sx, q.b0.sy);
          ctx.lineTo(q.t0.sx, q.t0.sy);
          if (pk) drawnPosts.add(pk);
        }
        if (q.post2) {
          const pk = closedSegs[i] ? vKey(closedSegs[i].p2) : null;
          ctx.moveTo(q.b1.sx, q.b1.sy);
          ctx.lineTo(q.t1.sx, q.t1.sy);
          if (pk) drawnPosts.add(pk);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawLuminousWires(ctx, edges, cellProj, depthFactor, appState, theme, alphaFn, outlineRgb, shaftRgb, wireContrast) {
    const sorted = edges.slice();
    sorted.sort((p, q) => (cellProj[p.a].camZ + cellProj[p.b].camZ) - (cellProj[q.a].camZ + cellProj[q.b].camZ));

    const c = clamp((Number.isFinite(wireContrast) ? wireContrast : DEFAULT_WIRE_CONTRAST) - 1.0, 0, 1);
    const bgRgb = parseHexToRgb(theme.bg);
    const rawCasingBaseRgb = theme.isLight ? [40, 32, 22] : [15, 23, 42];
    const casingBaseRgb = theme.isLight ? rawCasingBaseRgb : blendRgb(rawCasingBaseRgb, bgRgb, 0.5 * c);
    const lightInkRgb = [22, 18, 14];
    const coreTintRgb = theme.isLight ? [255, 250, 240] : [255, 255, 255];
    const baseCoreBlend = theme.isLight ? 0.16 : 0.22;
    const defaultHorizRgb = blendRgb(outlineRgb, shaftRgb, lerp(0.48, 0.16, c));
    const outerW = 2.6;
    const backW = lerp(outerW, 2.25, c);
    const frontW = lerp(outerW, 3.25, c);
    const coreRatio = lerp(0.55, 0.62, c);
    const casingWireMix = lerp(0.35, 0.14, c);
    const casingAlphaFactor = lerp(0.72, 0.94, c);
    const haloExtraW = lerp(0, 2.6, c);

    const autoLod = cellProj.length >= 125;
    const styled = [];
    for (let i = 0; i < sorted.length; i++) {
      const e = sorted[i];
      const aRaw = alphaFn ? alphaFn(e) : 1.0;
      if (aRaw <= 0.015) continue;
      const a = c > 0 ? clamp(aRaw * (1 + c * 0.35), 0, 1) : aRaw;
      const pa = cellProj[e.a];
      const pb = cellProj[e.b];
      const df = depthFactor((pa.camZ + pb.camZ) * 0.5);
      const ztA = getZoneTint(appState, e.a);
      const ztB = getZoneTint(appState, e.b);
      const edgeZt = ztA && ztA.focused ? ztA : (ztB && ztB.focused ? ztB : (ztA || ztB));
      const hmA = appState.showHeatmap ? getHeatmapTint(appState, e.a, theme.isLight) : null;
      const hmB = appState.showHeatmap ? getHeatmapTint(appState, e.b, theme.isLight) : null;
      const edgeHm = (hmA && hmB) ? blendRgb(hmA, hmB, 0.5) : (hmA || hmB);

      let wireRgb;
      let wireAlpha = lerp(lerp(0.44, 0.30, c), lerp(0.88, 1.00, c), df) * a;
      let lw = lerp(backW, frontW, df);
      let isDimmed = false;

      if (edgeZt) {
        wireRgb = edgeZt.rgb;
        if (edgeZt.dimmed) {
          wireAlpha = 0.09 * aRaw;
          isDimmed = true;
        } else if (edgeZt.focused) {
          wireAlpha = Math.min(1, lerp(0.96, 1.0, c) * a);
          lw = lerp(backW, frontW, df) * 1.25;
        } else {
          wireAlpha = lerp(lerp(0.48, 0.34, c), lerp(0.90, 1.00, c), df) * a;
        }
      } else if (edgeHm) {
        wireRgb = edgeHm;
        wireAlpha = lerp(lerp(0.46, 0.32, c), lerp(0.88, 1.00, c), df) * a;
      } else {
        wireRgb = e.vertical ? shaftRgb : defaultHorizRgb;
      }

      const isFocusedEdge = Boolean(edgeZt && edgeZt.focused);
      if (autoLod && !isFocusedEdge && !isDimmed) {
        wireAlpha *= lerp(0.38, 1.0, smoothstep(0.0, 0.58, df));
      }

      const casingRgb = blendRgb(casingBaseRgb, wireRgb, casingWireMix);
      const baseCore = blendRgb(wireRgb, coreTintRgb, baseCoreBlend);
      let coreRgb;
      if (c > 0) {
        let hiCore = theme.isLight
          ? blendRgb(wireRgb, lightInkRgb, lerp(0.08, 0.34, df))
          : blendRgb(wireRgb, [255, 255, 255], lerp(0.08, 0.50, df));
        hiCore = blendRgb(hiCore, bgRgb, (1 - df) * 0.16);
        coreRgb = blendRgb(baseCore, hiCore, c);
      } else {
        coreRgb = baseCore;
      }

      styled.push({ pa, pb, df, casingRgb, coreRgb, wireAlpha, lw, isDimmed, isFocusedEdge });
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Pass 1: dark tinted outer casings
    for (let i = 0; i < styled.length; i++) {
      const s = styled[i];
      ctx.strokeStyle = rgbStr(s.casingRgb, s.wireAlpha * casingAlphaFactor);
      ctx.lineWidth = s.lw;
      ctx.beginPath();
      ctx.moveTo(s.pa.sx, s.pa.sy);
      ctx.lineTo(s.pb.sx, s.pb.sy);
      ctx.stroke();
    }

    // Pass 2: luminous inner cores (with junction-safe overpass halos when contrast > 1.0)
    for (let i = 0; i < styled.length; i++) {
      const s = styled[i];
      if (s.isDimmed) continue;
      if (c > 0.005 && (!autoLod || s.df >= 0.38 || s.isFocusedEdge)) {
        const dx = s.pb.sx - s.pa.sx;
        const dy = s.pb.sy - s.pa.sy;
        const len = Math.hypot(dx, dy);
        const haloW = s.lw + haloExtraW;
        if (len > haloW * 1.15) {
          const inset = Math.min(len * 0.26, haloW * 0.52 + 0.6);
          const ux = dx / len;
          const uy = dy / len;
          const x0 = s.pa.sx + ux * inset;
          const y0 = s.pa.sy + uy * inset;
          const x1 = s.pb.sx - ux * inset;
          const y1 = s.pb.sy - uy * inset;
          const haloAlpha = clamp(c * (0.50 + 0.44 * s.df) * clamp(s.wireAlpha * 1.15, 0, 1), 0, 0.94);
          const casingA = clamp(s.wireAlpha * casingAlphaFactor, 0, 1);
          const restoreCasingA = clamp((casingA * haloAlpha) / Math.max(0.05, 1 - casingA * (1 - haloAlpha)), 0, 1);

          ctx.lineCap = 'butt';
          ctx.strokeStyle = rgbStr(bgRgb, haloAlpha);
          ctx.lineWidth = haloW;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          ctx.strokeStyle = rgbStr(s.casingRgb, restoreCasingA);
          ctx.lineWidth = s.lw;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          ctx.lineCap = 'round';
        }
      }

      ctx.strokeStyle = rgbStr(s.coreRgb, s.wireAlpha);
      ctx.lineWidth = s.lw * coreRatio;
      ctx.beginPath();
      ctx.moveTo(s.pa.sx, s.pa.sy);
      ctx.lineTo(s.pb.sx, s.pb.sy);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderPolyMain3D(ctx, cssW, cssH, appState, viewState, rawTheme) {
    const theme = resolveTheme(rawTheme);
    const { maze, cube3d, bp, layerCells, d, layerSpacing, total } = getPolyMeta(appState);
    const cellStates = appState.cellStates;
    const player = appState.player || null;
    const mode = normalizeViewMode(viewState.viewMode);
    const wireOpacity = getWireOpacity(viewState);
    const wireContrast = getWireContrast(viewState);

    ctx.clearRect(0, 0, cssW, cssH);
    viewState.hitTargets3D = [];
    if (!bp || total === 0) return;

    const cache = buildPolyPrismCache(appState);
    const proj = createPolyProjector3D(cssW, cssH, bp, d, viewState, {
      screensaverFit: Boolean(appState.screensaverActive),
      mode,
      maxRadiusXY: cache.maxRadiusXY,
    });
    const sp = proj.sp;
    const now = Date.now();
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);

    const playerActive = Boolean(player && player.active);
    const goalHidden = Boolean(player && player.goalHidden);
    const startCell = (player && player.startCell != null) ? player.startCell
      : (cube3d.startCell != null ? cube3d.startCell : 0);
    const goalCell = (player && player.goalCell != null) ? player.goalCell
      : (cube3d.goalCell != null ? cube3d.goalCell : total - 1);
    const playerCell = (playerActive && player.posCell != null && player.posCell >= 0)
      ? player.posCell : -1;

    drawPolyBoundingPrism(ctx, proj, cache, theme, 1.0, wireContrast);
    const openEdges = cache.openEdges;
    const isGenerating = Boolean(maze && Array.isArray(maze.steps) && appState.stepIndex < maze.steps.length);
    const wallPaneRgb = parseHexToRgb(theme.cubeWallPane);
    const frameRgb = parseHexToRgb(theme.cubeFrame);
    const activeRgb = parseHexToRgb(theme.active);

    // Precompute cell projections
    const cellProj = new Array(total);
    let minCamZ = Infinity, maxCamZ = -Infinity;
    for (let z = 0; z < d; z++) {
      for (let b = 0; b < layerCells; b++) {
        const cid = z * layerCells + b;
        const p = proj.projectCell(b, z);
        p.cid = cid;
        p.baseIdx = b;
        p.z = z;
        cellProj[cid] = p;
        if (p.camZ < minCamZ) minCamZ = p.camZ;
        if (p.camZ > maxCamZ) maxCamZ = p.camZ;
      }
    }
    const camZSpan = Math.max(0.01, maxCamZ - minCamZ);
    const depthFactor = (cz) => clamp((cz - minCamZ) / camZSpan, 0, 1);

    // Shared dual-pass luminous wire drawer (matching 4D Time Slice/Time Morph aesthetic)
    const drawPolyEdgeTubes = (alphaFn, outlineBase, shaftRgb) => {
      drawLuminousWires(ctx, openEdges, cellProj, depthFactor, appState, theme, alphaFn, outlineBase, shaftRgb, wireContrast);
    };

    const drawLayerFloorCells = (z, baseFillRgb, baseAlpha, strokeStr, strokeLw, includeHover) => {
      const openMask = cache.planarEdgeOpenByLayer[z];
      const focusEdges = [];
      for (let b = 0; b < layerCells; b++) {
        const cell = bp.cells[b];
        if (!cell || !Array.isArray(cell.vertices) || cell.vertices.length < 3) continue;
        const cid = z * layerCells + b;
        const hm = getHeatmapTint(appState, cid, theme.isLight);
        const zt = getZoneTint(appState, cid);
        const isVisited = visitedSet.has(cid);
        const isHovered = includeHover && viewState.hoverTargetCell === cid;

        let fill = baseFillRgb ? rgbStr(baseFillRgb, baseAlpha) : null;
        if (hm) fill = rgbStr(hm, Math.min(0.85, baseAlpha + 0.14));
        if (zt) fill = rgbStr(zt.rgb, zt.dimmed ? baseAlpha * 0.22 : zt.focused ? Math.min(0.88, baseAlpha + 0.26) : Math.min(0.76, baseAlpha + 0.08));
        else if (isVisited && baseAlpha >= 0.2) fill = rgbStr([251, 146, 60], 0.25);
        if (isHovered) fill = rgbStr(parseHexToRgb(theme.active), 0.36);

        const pts = cell.vertices.map((v) => proj.projectPoly(v.x, v.y, z, 0));
        drawPolygon(ctx, pts, fill, strokeStr, strokeLw || 0.5);

        if (zt && zt.focused && openMask) {
          const beList = cache.cellBaseEdges[b];
          for (let k = 0; k < beList.length; k++) {
            const beId = beList[k];
            const be = bp.edges[beId];
            if (!be) continue;
            const nBase = be.a === b ? be.b : be.a;
            if (nBase >= 0) {
              const nZt = getZoneTint(appState, z * layerCells + nBase);
              if (nZt && nZt.focused && nZt.algo === zt.algo) continue;
            }
            focusEdges.push({ rgb: zt.rgb, p1: be.p1, p2: be.p2 });
          }
        }
      }

      if (focusEdges.length > 0) {
        ctx.save();
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        for (let i = 0; i < focusEdges.length; i++) {
          const fe = focusEdges[i];
          const s0 = proj.projectPoly(fe.p1.x, fe.p1.y, z, 0.006 * sp);
          const s1 = proj.projectPoly(fe.p2.x, fe.p2.y, z, 0.006 * sp);
          ctx.strokeStyle = rgbStr(fe.rgb, 0.98);
          ctx.beginPath();
          ctx.moveTo(s0.sx, s0.sy);
          ctx.lineTo(s1.sx, s1.sy);
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    const drawLayerPerimOutline = (z, stroke, lineWidth) => {
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.0;
      ctx.beginPath();
      for (let i = 0; i < bp.edges.length; i++) {
        const e = bp.edges[i];
        if (e.b !== -1) continue;
        const p0 = proj.projectPoly(e.p1.x, e.p1.y, z, 0);
        const p1 = proj.projectPoly(e.p2.x, e.p2.y, z, 0);
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
      }
      ctx.stroke();
      ctx.restore();
    };

    let activeAlpha = () => 1.0;

    if (mode === 'walls') {
      const sliceIdx = clamp(Math.round(viewState.sliceIndex || 0), 0, d - 1);
      activeAlpha = (cid) => {
        const z = cellProj[cid].z;
        if (z === sliceIdx) return 1.0;
        if (viewState.ghostNeighbors && Math.abs(z - sliceIdx) === 1) return 0.24;
        return wireOpacity > 0.02 ? 0.14 : 0.0;
      };

      const baseFloorRgb = parseHexToRgb(theme.cubeFloor);
      const plateFill = rgbStr(baseFloorRgb, lerp(theme.isLight ? 0.48 : 0.42, theme.isLight ? 0.28 : 0.22, wireOpacity));
      drawPolyLayerFloorPlate(ctx, proj, cache, sliceIdx, plateFill, rgbStr(frameRgb, 0.72), 1.15);
      drawLayerFloorCells(sliceIdx, null, 0.32, null, 0, true);

      // Deduplicated depth-sorted frosted-glass 3D polygon walls (0.48 * sp, non-collinear corner posts only)
      const wallRgb = parseHexToRgb(theme.wall);
      const wallFill = rgbStr(wallPaneRgb, theme.isLight ? 0.24 : 0.28);
      const wallStroke = rgbStr(wallRgb, theme.isLight ? 0.68 : 0.62);
      drawRaisedPolyWalls(ctx, proj, bp, cache.planarEdgeOpenByLayer[sliceIdx], sliceIdx, 0.48 * sp, wallFill, wallStroke, 0.85);

      // 3D luminous corridor wire paths modulated by wireOpacity with off-slice dimming
      if (wireOpacity > 0.005) {
        let cutawayAlpha = null;
        if (playerCell >= 0 && playerCell < total) {
          const anchorProj = cellProj[playerCell] || proj.projectWorld(0, 0, 0);
          const anchorCamZ = anchorProj.camZ;
          const bfs = computePolyBfsDistances(cache.adj, total, playerCell, 4);
          const immOpen = new Set(cache.adj[playerCell] || []);
          const coneRadiusPx = Math.max(48, proj.scale * proj.zoom * anchorProj.persp * sp * 2.1);
          cutawayAlpha = (cid) => {
            if (cid === playerCell || immOpen.has(cid)) return 1.0;
            if (bfs.has(cid)) return clamp(1.0 - bfs.get(cid) * 0.12, 0.52, 1.0);
            const dz = cellProj[cid].camZ - anchorCamZ;
            const frontFactor = smoothstep(0.15, 1.35, dz);
            const screenDist = Math.hypot(cellProj[cid].sx - anchorProj.sx, cellProj[cid].sy - anchorProj.sy);
            const coneFactor = 1.0 - smoothstep(coneRadiusPx * 0.35, coneRadiusPx, screenDist);
            return 0.30 - (frontFactor * coneFactor) * 0.20;
          };
        }
        const outlineRgb = parseHexToRgb(theme.cubeCorridorOutline);
        const upRgb = parseHexToRgb(theme.cubeShaftUp);
        drawPolyEdgeTubes((e) => {
          const base = cutawayAlpha ? Math.min(cutawayAlpha(e.a), cutawayAlpha(e.b)) : 1.0;
          const focusDim = (cellProj[e.a].z !== sliceIdx && cellProj[e.b].z !== sliceIdx) ? 0.65 : 1.0;
          return shapeWireAlpha(base, wireOpacity, playerCell >= 0) * focusDim;
        }, outlineRgb, upRgb);
      }

      // Transient generation cubes while actively generating
      if (isGenerating) {
        const hlSet = new Set(Array.isArray(appState.highlightCells) ? appState.highlightCells : []);
        const activeCid = appState.activeCell != null ? appState.activeCell : -1;
        const sortedCells = cellProj.slice().sort((a, b) => a.camZ - b.camZ);

        for (let i = 0; i < sortedCells.length; i++) {
          const p = sortedCells[i];
          const cid = p.cid;
          const df = depthFactor(p.camZ);
          const st = cellStates ? cellStates[cid] : 0;

          if (cid === activeCid) {
            const isErase = appState.lastStepKind && /erase|backtrack|loop/i.test(appState.lastStepKind);
            const col = parseHexToRgb(isErase ? theme.erase : theme.active);
            const r = 0.26 * sp;
            drawShadedCube(ctx, proj, p.wx, p.wy, p.wz, r, r, r, col, 0.92, rgbStr([255, 255, 255], 0.8), 1.0);
          } else if (hlSet.has(cid)) {
            const col = parseHexToRgb(appState.lastStepKind && /erase|loop/i.test(appState.lastStepKind) ? theme.erase : theme.active);
            const r = 0.20 * sp;
            drawShadedCube(ctx, proj, p.wx, p.wy, p.wz, r, r, r, col, 0.72, null, 0.7);
          } else if (st >= 2 && st <= 5) {
            const sc = theme.stateColors[st] || theme.active;
            const r = 0.14 * sp;
            drawShadedCube(ctx, proj, p.wx, p.wy, p.wz, r, r, r, parseHexToRgb(sc), 0.38 + df * 0.32, null, 0.5);
          }
        }
      }

      if (playerActive && !goalHidden && goalCell >= 0 && goalCell < total) {
        const gp = cellProj[goalCell];
        const onSlice = gp.z === sliceIdx;
        if (!onSlice) {
          drawBeaconHalo(ctx, gp, [251, 191, 36], Math.max(12, proj.scale * proj.zoom * gp.persp * sp * 0.56), 0.24);
        }
      }

    } else if (mode === 'exploded') {
      const activeZ = (viewState.autoFollowSlice && player && player.active && player.posCell != null && player.posCell >= 0 && player.posCell < total)
        ? Math.floor(player.posCell / layerCells)
        : clamp(Math.round(viewState.sliceIndex || 0), 0, d - 1);

      activeAlpha = (cid) => (cellProj[cid].z === activeZ ? 1.0 : 0.45);

      const floorOrder = [];
      for (let z = 0; z < d; z++) {
        const cz = (z + 0.5 - d * 0.5) * sp * proj.zSpread;
        floorOrder.push({ z, camZ: proj.projectWorld(0, 0, cz).camZ });
      }
      floorOrder.sort((a, b) => a.camZ - b.camZ);

      // Glowing vertical shaft beams
      const shaftRgb = parseHexToRgb(theme.cubeShaftUp);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < openEdges.length; i++) {
        const e = openEdges[i];
        if (!e.vertical) continue;
        const pa = cellProj[e.a];
        const pb = cellProj[e.b];
        const isActivePair = (e.az === activeZ || e.bz === activeZ);
        const alpha = isActivePair ? 0.76 : 0.34;
        ctx.strokeStyle = rgbStr(shaftRgb, alpha);
        ctx.lineWidth = isActivePair ? 2.6 : 1.5;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();
        ctx.strokeStyle = rgbStr([255, 255, 255], alpha * 0.45);
        ctx.lineWidth = isActivePair ? 1.0 : 0.6;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();
      }
      ctx.restore();

      const floorRgb = parseHexToRgb(theme.cubeFloor);
      const wallRgb = parseHexToRgb(theme.wall);

      for (let fi = 0; fi < floorOrder.length; fi++) {
        const z = floorOrder[fi].z;
        const isAct = z === activeZ;

        // Translucent unified polygonal layer plates
        drawPolyLayerFloorPlate(
          ctx, proj, cache, z,
          rgbStr(floorRgb, isAct ? (theme.isLight ? 0.30 : 0.24) : (theme.isLight ? 0.18 : 0.13)),
          isAct ? rgbStr(activeRgb, 0.78) : rgbStr(frameRgb, 0.32),
          isAct ? 1.4 : 0.75
        );
        drawLayerFloorCells(z, null, isAct ? 0.32 : 0.18, null, 0, false);

        // L0.. label
        const lblPt = proj.projectPoly(-0.32, bp.boundsHeight * 0.5, z, 0);
        ctx.save();
        ctx.font = `${isAct ? 700 : 600} 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.fillStyle = isAct ? theme.active : rgbStr(parseHexToRgb(theme.cubeText), 0.65);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`L${z}`, lblPt.sx, lblPt.sy);
        ctx.restore();

        // Deduplicated frosted-glass 3D polygon walls on EVERY stack
        const wHeight = (isAct ? 0.42 : 0.36) * sp;
        const wFill = rgbStr(wallPaneRgb, isAct ? 0.32 : 0.18);
        const wStroke = rgbStr(wallRgb, isAct ? 0.70 : 0.46);
        drawRaisedPolyWalls(ctx, proj, bp, cache.planarEdgeOpenByLayer[z], z, wHeight, wFill, wStroke, 0.85);
      }

      if (playerActive && !goalHidden && goalCell >= 0 && goalCell < total) {
        const gp = cellProj[goalCell];
        drawBeaconHalo(ctx, gp, [251, 191, 36], Math.max(14, proj.scale * proj.zoom * gp.persp * sp * 0.56), 0.18);
      }

    } else {
      // ── nowalls mode (combined Cutaway + X-Ray with wireOpacity slider) ───
      const outlineRgb = parseHexToRgb(theme.cubeCorridorOutline);
      const shaftUpRgb = parseHexToRgb(theme.cubeShaftUp);

      if (playerCell >= 0 && playerCell < total) {
        const anchorProj = cellProj[playerCell] || proj.projectWorld(0, 0, 0);
        const anchorCamZ = anchorProj.camZ;
        const bfs = computePolyBfsDistances(cache.adj, total, playerCell, 4);
        const immOpen = new Set(cache.adj[playerCell] || []);
        const coneRadiusPx = Math.max(48, proj.scale * proj.zoom * anchorProj.persp * sp * 2.1);

        const cutawayAlpha = (cid) => {
          if (cid === playerCell || immOpen.has(cid)) return 1.0;
          if (bfs.has(cid)) return clamp(1.0 - bfs.get(cid) * 0.12, 0.52, 1.0);
          const dz = cellProj[cid].camZ - anchorCamZ;
          const frontFactor = smoothstep(0.15, 1.35, dz);
          const screenDist = Math.hypot(cellProj[cid].sx - anchorProj.sx, cellProj[cid].sy - anchorProj.sy);
          const coneFactor = 1.0 - smoothstep(coneRadiusPx * 0.35, coneRadiusPx, screenDist);
          return 0.30 - (frontFactor * coneFactor) * 0.20;
        };

        // Entities keep Cutaway focus regardless of wireOpacity
        activeAlpha = cutawayAlpha;

        if (wireOpacity > 0.005) {
          drawPolyEdgeTubes(
            (e) => shapeWireAlpha(Math.min(cutawayAlpha(e.a), cutawayAlpha(e.b)), wireOpacity, true),
            outlineRgb,
            shaftUpRgb
          );
        }

        // Frosted polygonal room cage around playerCell
        const pz = Math.floor(playerCell / layerCells);
        const pBase = playerCell - pz * layerCells;
        const pCell = bp.cells[pBase];
        const openMask = cache.planarEdgeOpenByLayer[pz];
        const beList = cache.cellBaseEdges[pBase] || [];
        const paneItems = [];
        const uniqueEdges = new Map();
        const ptKey = (p) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)},${Math.round(p[2] * 1000)}`;

        const addSeg = (w0, w1) => {
          const k0 = ptKey(w0);
          const k1 = ptKey(w1);
          const ek = k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`;
          if (!uniqueEdges.has(ek)) {
            uniqueEdges.set(ek, [proj.projectWorld(w0[0], w0[1], w0[2]), proj.projectWorld(w1[0], w1[1], w1[2])]);
          }
        };

        // Vertical panes on closed edges of the cell's polygon
        for (let i = 0; i < beList.length; i++) {
          const beId = beList[i];
          const be = bp.edges[beId];
          if (!be) continue;
          const isClosed = (be.b === -1) || !(openMask && openMask[beId]);
          if (!isClosed) continue;
          const w0 = proj.polyToWorld(be.p1.x, be.p1.y, pz, 0);
          const w1 = proj.polyToWorld(be.p2.x, be.p2.y, pz, 0);
          const w2 = proj.polyToWorld(be.p2.x, be.p2.y, pz, sp);
          const w3 = proj.polyToWorld(be.p1.x, be.p1.y, pz, sp);
          const ppts = [
            proj.projectWorld(w0[0], w0[1], w0[2]),
            proj.projectWorld(w1[0], w1[1], w1[2]),
            proj.projectWorld(w2[0], w2[1], w2[2]),
            proj.projectWorld(w3[0], w3[1], w3[2]),
          ];
          paneItems.push({ ppts, camZ: (ppts[0].camZ + ppts[1].camZ + ppts[2].camZ + ppts[3].camZ) * 0.25 });
          addSeg(w0, w1);
          addSeg(w1, w2);
          addSeg(w2, w3);
          addSeg(w3, w0);
        }

        // Closed Up / Down polygonal caps
        if (pCell && Array.isArray(pCell.vertices) && pCell.vertices.length >= 3) {
          const pushCap = (offset) => {
            const wVerts = pCell.vertices.map((v) => proj.polyToWorld(v.x, v.y, pz, offset));
            const ppts = wVerts.map((w) => proj.projectWorld(w[0], w[1], w[2]));
            let zSum = 0;
            for (let j = 0; j < ppts.length; j++) zSum += ppts[j].camZ;
            paneItems.push({ ppts, camZ: zSum / ppts.length });
            for (let j = 0; j < wVerts.length; j++) {
              addSeg(wVerts[j], wVerts[(j + 1) % wVerts.length]);
            }
          };
          if (!cache.hasUp[playerCell]) pushCap(sp);
          if (!cache.hasDown[playerCell]) pushCap(0);
        }

        paneItems.sort((a, b) => a.camZ - b.camZ);
        for (let i = 0; i < paneItems.length; i++) {
          drawPolygon(ctx, paneItems[i].ppts, theme.cubeWallPane, null, 0);
        }
        if (uniqueEdges.size > 0) {
          const paneStroke = theme.isLight ? 'rgba(100, 78, 52, 0.58)' : 'rgba(148, 163, 184, 0.58)';
          ctx.save();
          ctx.strokeStyle = paneStroke;
          ctx.lineWidth = 1.1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          uniqueEdges.forEach((seg) => {
            ctx.moveTo(seg[0].sx, seg[0].sy);
            ctx.lineTo(seg[1].sx, seg[1].sy);
          });
          ctx.stroke();
          ctx.restore();
        }

        if (playerActive && !goalHidden && goalCell >= 0 && goalCell < total) {
          const gp = cellProj[goalCell];
          drawBeaconHalo(ctx, gp, [251, 191, 36], Math.max(14, proj.scale * proj.zoom * gp.persp * sp * 0.56), 0.18);
        }
      } else {
        activeAlpha = () => 1.0;

        if (wireOpacity > 0.005) {
          drawPolyEdgeTubes(() => wireOpacity, outlineRgb, shaftUpRgb);
        }

        // Transient generation cubes ONLY while actively generating
        if (isGenerating) {
          const hlSet = new Set(Array.isArray(appState.highlightCells) ? appState.highlightCells : []);
          const activeCid = appState.activeCell != null ? appState.activeCell : -1;
          const sortedCells = cellProj.slice().sort((a, b) => a.camZ - b.camZ);

          for (let i = 0; i < sortedCells.length; i++) {
            const p = sortedCells[i];
            const cid = p.cid;
            const df = depthFactor(p.camZ);
            const st = cellStates ? cellStates[cid] : 0;

            if (cid === activeCid) {
              const isErase = appState.lastStepKind && /erase|backtrack|loop/i.test(appState.lastStepKind);
              const col = parseHexToRgb(isErase ? theme.erase : theme.active);
              const r = 0.26 * sp;
              drawShadedCube(ctx, proj, p.wx, p.wy, p.wz, r, r, r, col, 0.92, rgbStr([255, 255, 255], 0.8), 1.0);
            } else if (hlSet.has(cid)) {
              const col = parseHexToRgb(appState.lastStepKind && /erase|loop/i.test(appState.lastStepKind) ? theme.erase : theme.active);
              const r = 0.20 * sp;
              drawShadedCube(ctx, proj, p.wx, p.wy, p.wz, r, r, r, col, 0.72, null, 0.7);
            } else if (st >= 2 && st <= 5) {
              const sc = theme.stateColors[st] || theme.active;
              const r = 0.14 * sp;
              drawShadedCube(ctx, proj, p.wx, p.wy, p.wz, r, r, r, parseHexToRgb(sc), 0.38 + df * 0.32, null, 0.5);
            }
          }
        } else if (playerActive && !goalHidden && goalCell >= 0 && goalCell < total) {
          const gp = cellProj[goalCell];
          drawBeaconHalo(ctx, gp, [251, 191, 36], Math.max(14, proj.scale * proj.zoom * gp.persp * sp * 0.56), 0.18);
        }
      }
    }

    // ── BFS 3D Solution Spline ──────────────────────────────────────────────
    const optimal = cube3d.optimalCells;
    const solutionPreview = Boolean(appState.showSolution && Array.isArray(optimal) && optimal.length >= 2);
    if (solutionPreview) {
      const baseLw = clamp(proj.scale * proj.zoom * sp * 0.065, 2.0, 4.0);
      drawSolutionSpline3D(ctx, () => {
        let started = false;
        for (let i = 0; i < optimal.length; i++) {
          const cid = optimal[i];
          if (cid < 0 || cid >= total) continue;
          const p = cellProj[cid];
          if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
          else ctx.lineTo(p.sx, p.sy);
        }
      }, baseLw, theme.isLight);
    }

    // ── Orange Breadcrumb Trail ─────────────────────────────────────────────
    if (visitedOrder.length >= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.82)';
      ctx.lineWidth = Math.max(1.8, proj.scale * proj.zoom * sp * 0.085);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 1; i < visitedOrder.length; i++) {
        const prev = visitedOrder[i - 1];
        const cur = visitedOrder[i];
        if (prev < 0 || prev >= total || cur < 0 || cur >= total) continue;
        if (mode === 'walls' && wireOpacity <= 0.02 && Math.max(activeAlpha(prev), activeAlpha(cur)) < 0.5) continue;
        const pk = prev < cur ? `${prev}|${cur}` : `${cur}|${prev}`;
        if (!cache.allAdjSet.has(pk)) continue;
        const pa = cellProj[prev];
        const pb = cellProj[cur];
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // ── Prominent Clickable Exit Portal Orbs around active player ───────────
    if (player && player.active && playerCell >= 0 && playerCell < total) {
      const pp = cellProj[playerCell];
      const nbs = cache.adj[playerCell] || [];
      for (let i = 0; i < nbs.length; i++) {
        const nb = nbs[i];
        const np = cellProj[nb];
        const qx = pp.wx + (np.wx - pp.wx) * 0.46;
        const qy = pp.wy + (np.wy - pp.wy) * 0.46;
        const qz = pp.wz + (np.wz - pp.wz) * 0.46;
        const dir = np.z > pp.z ? 'up' : (np.z < pp.z ? 'down' : 'planar');

        let portalRgb = parseHexToRgb(theme.active);
        if (nb === goalCell) portalRgb = [251, 191, 36];
        else if (enemyByCell.has(nb)) portalRgb = [239, 68, 68];
        else if (potionCells.has(nb)) portalRgb = [16, 185, 129];

        const isHovered = viewState.hoverTargetCell === nb;
        const baseR = clamp(proj.scale * proj.zoom * pp.persp * sp * 0.24, 9, 19);
        const pt = drawPortalChevron(ctx, proj, qx, qy, qz, dir, portalRgb, 0.96, isHovered, baseR);

        viewState.hitTargets3D.push({
          cellId: nb,
          dir,
          sx: pt.sx,
          sy: pt.sy,
          radius: Math.max(18, baseR * 1.45),
        });
      }
    }

    // ── Route Comparison Optimal Tour (emerald, alongside orange trail) ─────
    const gCtx = getGamificationCtx(appState);
    if (gCtx.compareRouteCells) {
      const tour = gCtx.compareRouteCells;
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.92)' : 'rgba(52, 211, 153, 0.92)';
      ctx.lineWidth = Math.max(2.2, proj.scale * proj.zoom * sp * 0.11);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < tour.length; i++) {
        const cid = tour[i];
        if (cid < 0 || cid >= total) continue;
        const p = cellProj[cid];
        if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // ── Entities (depth-sorted ascending camZ) ──────────────────────────────
    const entities = [];
    const showStartEntity = startCell >= 0 && startCell < total && (playerActive
      ? (((player.moves || 0) > 0 || solutionPreview) && startCell !== playerCell)
      : solutionPreview);
    const showGoalEntity = goalCell >= 0 && goalCell < total && (playerActive ? !goalHidden : solutionPreview);
    if (showStartEntity) entities.push({ kind: 'start', cid: startCell, camZ: cellProj[startCell].camZ - 0.01 });
    if (showGoalEntity) entities.push({ kind: 'goal', cid: goalCell, camZ: cellProj[goalCell].camZ });
    if (gCtx.sealedSet && gCtx.sealedSet.size > 0) {
      gCtx.sealedSet.forEach((cid) => { if (cid >= 0 && cid < total) entities.push({ kind: 'sealed', cid, camZ: cellProj[cid].camZ - 0.025 }); });
    }
    if (gCtx.chalkSet && gCtx.chalkSet.size > 0) {
      gCtx.chalkSet.forEach((cid) => { if (cid >= 0 && cid < total) entities.push({ kind: 'chalk', cid, camZ: cellProj[cid].camZ - 0.02 }); });
    }
    gCtx.waystoneCells.forEach((cid) => { if (cid >= 0 && cid < total) entities.push({ kind: 'waystone', cid, camZ: cellProj[cid].camZ }); });
    potionCells.forEach((cid) => { if (cid >= 0 && cid < total) entities.push({ kind: 'potion', cid, camZ: cellProj[cid].camZ }); });
    enemyByCell.forEach((enemy, cid) => { if (cid >= 0 && cid < total) entities.push({ kind: 'enemy', cid, enemy, camZ: cellProj[cid].camZ }); });
    if (gCtx.ghostCell != null && gCtx.ghostCell >= 0 && gCtx.ghostCell < total) entities.push({ kind: 'ghost', cid: gCtx.ghostCell, camZ: cellProj[gCtx.ghostCell].camZ + 0.015 });
    if (player && player.active && playerCell >= 0 && playerCell < total) entities.push({ kind: 'player', cid: playerCell, camZ: cellProj[playerCell].camZ + 0.02 });

    entities.sort((a, b) => a.camZ - b.camZ);
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.005);

    if (gCtx.echoHint) {
      if (player && player.active && playerCell >= 0 && playerCell < total) {
        const pp = cellProj[playerCell];
        drawEchoRing(ctx, pp.sx, pp.sy, Math.max(10, proj.scale * proj.zoom * pp.persp * sp * 0.44), pulse, theme.isLight, true);
      }
      if (gCtx.echoHint.nextCell >= 0 && gCtx.echoHint.nextCell < total) {
        const np = cellProj[gCtx.echoHint.nextCell];
        drawEchoRing(ctx, np.sx, np.sy, Math.max(9, proj.scale * proj.zoom * np.persp * sp * 0.36), pulse, theme.isLight, false);
      }
    }

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      const p = cellProj[ent.cid];
      const baseAlpha = activeAlpha(ent.cid);
      const fogFactor = gCtx.fogEntityFactor(ent.cid);
      const { wx, wy, wz } = p;

      if (ent.kind === 'start') {
        const a = Math.max(playerActive ? 0.25 : 0.88, baseAlpha) * (gCtx.fogEnabled ? gCtx.fogCellFactor(ent.cid) : 1) * (playerActive ? 0.82 : 0.96);
        drawStartBeacon3D(ctx, proj, wx, wy, wz, sp, theme, a);
      } else if (ent.kind === 'goal') {
        const a = Math.max(playerActive ? 0.45 : 0.9, baseAlpha) * (gCtx.fogEnabled ? gCtx.fogCellFactor(ent.cid) : 1);
        const gr = (0.26 + pulse * 0.03) * sp;
        if (playerActive && gCtx.goalLocked) {
          drawLockedOctahedron(ctx, proj, wx, wy, wz, gr, a, theme.isLight);
        } else {
          const pScaleG = proj.scale * proj.zoom * p.persp * sp;
          drawBeaconHalo(ctx, p, [251, 191, 36], Math.max(12, pScaleG * 0.62), a * 0.36);
          drawEquatorialRing3D(
            ctx, proj, wx, wy, wz, 0.33 * sp,
            null,
            theme.isLight ? rgbStr([146, 64, 14], a * 0.42) : rgbStr([254, 243, 199], a * 0.50),
            1.15
          );
          const gStroke = theme.isLight ? rgbStr([146, 64, 14], a * 0.85) : rgbStr([255, 251, 235], a * 0.90);
          drawOctahedron(ctx, proj, wx, wy, wz, gr, [251, 191, 36], a, gStroke);
        }
      } else if (ent.kind === 'sealed') {
        if (gCtx.fogEnabled && gCtx.fogState(ent.cid) === 0) continue;
        drawSealedMark(ctx, p.sx, p.sy, clamp(proj.scale * proj.zoom * p.persp * sp * 0.24, 5, 13), Math.max(0.35, baseAlpha) * 0.82, theme.isLight);
      } else if (ent.kind === 'chalk') {
        if (gCtx.fogEnabled && gCtx.fogState(ent.cid) === 0) continue;
        drawChalkRing3D(ctx, p, clamp(proj.scale * proj.zoom * p.persp * sp * 0.26, 6, 16), theme.isLight);
      } else if (ent.kind === 'waystone') {
        if (gCtx.fogEnabled && fogFactor <= 0.01) continue;
        const a = Math.max(0.35, baseAlpha) * fogFactor;
        drawBeaconHalo(ctx, p, [34, 211, 238], Math.max(12, proj.scale * proj.zoom * p.persp * sp * 0.52), a * (0.45 + pulse * 0.25));
        drawOctahedron(ctx, proj, wx, wy, wz, (0.21 + pulse * 0.025) * sp, theme.isLight ? [8, 145, 178] : [34, 211, 238], a, rgbStr(theme.isLight ? [91, 33, 182] : [196, 181, 253], a));
      } else if (ent.kind === 'ghost') {
        drawGhostOrb(ctx, p.sx, p.sy, clamp(proj.scale * proj.zoom * p.persp * sp * 0.24, 6, 14), pulse, theme.isLight);
      } else if (ent.kind === 'potion') {
        if (gCtx.fogEnabled && fogFactor <= 0.01) continue;
        const a = (mode === 'walls' ? baseAlpha : Math.max(0.2, baseAlpha)) * fogFactor;
        if (a > 0.05) {
          const r = 0.17 * sp;
          const pt = drawShadedCube(ctx, proj, wx, wy, wz, r, r, r, [16, 185, 129], a, rgbStr([209, 250, 229], a * 0.8), 0.9);
          if (pt) {
            ctx.save();
            ctx.fillStyle = rgbStr([255, 255, 255], a);
            ctx.font = `800 ${Math.round(clamp(proj.scale * proj.zoom * p.persp * sp * 0.26, 8, 14))}px ui-sans-serif, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('+', pt.sx, pt.sy + 0.5);
            ctx.restore();
          }
        }
      } else if (ent.kind === 'enemy') {
        if (gCtx.fogEnabled && fogFactor <= 0.01) continue;
        const a = (mode === 'walls' ? baseAlpha : Math.max(0.22, baseAlpha)) * fogFactor;
        if (a > 0.05) {
          const eKind = getEnemyKind(ent.enemy);
          if (eKind === 'guardian') {
            const gr = clamp(proj.scale * proj.zoom * p.persp * sp * 0.34, 9, 22);
            drawGuardianCrest3D(ctx, p, gr, pulse, Boolean(ent.enemy && ent.enemy.chargeTelegraph), a, theme);
            if (ent.enemy && ent.enemy.maxHp > 0 && ent.enemy.hp < ent.enemy.maxHp) {
              const bw = clamp(proj.scale * proj.zoom * p.persp * sp * 0.66, 24, 46);
              drawHpBar(ctx, p.sx, p.sy - gr - 9, bw, 4.5, ent.enemy.hp, ent.enemy.maxHp, theme);
            }
          } else {
          let col = [239, 68, 68];
          let r = 0.21 * sp;
          let stroke = rgbStr([254, 202, 202], a * 0.8);
          if (eKind === 'brute') {
            col = [192, 38, 211];
            r = 0.27 * sp;
            stroke = rgbStr([245, 208, 254], a * 0.85);
          } else if (eKind === 'stalker') {
            col = [244, 63, 94];
            r = 0.22 * sp;
            stroke = rgbStr([251, 191, 36], a * 0.95);
          }
          const alerted = eKind === 'stalker' || !!(ent.enemy && (ent.enemy.alert || ent.enemy.chasing || ent.enemy.alerted));
          if (alerted) {
            drawBeaconHalo(ctx, p, [251, 191, 36], Math.max(12, proj.scale * proj.zoom * p.persp * sp * 0.52), a * (0.42 + pulse * 0.25));
          }
          const pt = drawShadedCube(ctx, proj, wx, wy, wz, r, r, r, col, a, stroke, eKind === 'stalker' ? 1.2 : 0.85);
          if (pt && ent.enemy && ent.enemy.maxHp > 0 && ent.enemy.hp < ent.enemy.maxHp) {
            const bw = clamp(proj.scale * proj.zoom * p.persp * sp * 0.52, 18, 36);
            drawHpBar(ctx, pt.sx, pt.sy - bw * 0.65, bw, 4, ent.enemy.hp, ent.enemy.maxHp, theme);
          }
          }
        }
      } else if (ent.kind === 'player') {
        let pCol = parseHexToRgb(theme.active);
        const cf = appState.combatFlash;
        if (cf && cf.untilMs > now) {
          if (cf.kind === 'combat') pCol = [239, 68, 68];
          else if (cf.kind === 'heal') pCol = [16, 185, 129];
          else if (cf.kind === 'levelup') pCol = [251, 191, 36];
        } else if (player.defeated) {
          pCol = [100, 116, 139];
        } else if (player.solved) {
          pCol = [52, 211, 153];
        }
        const r = 0.24 * sp;
        drawBeaconHalo(ctx, p, pCol, Math.max(14, proj.scale * proj.zoom * p.persp * sp * 0.56), 0.52);
        const pt = drawShadedCube(ctx, proj, wx, wy, wz, r, r, r, pCol, 1.0, 'rgba(255,255,255,0.9)', 1.25);
        if (pt && player.rpgEnabled) {
          const bw = clamp(proj.scale * proj.zoom * p.persp * sp * 0.62, 24, 44);
          if (player.maxHp > 0) drawHpBar(ctx, pt.sx, pt.sy - bw * 0.62, bw, 5, player.hp, player.maxHp, theme);
          if (player.level != null) {
            ctx.save();
            ctx.fillStyle = theme.playerLevelText;
            ctx.font = `800 ${Math.round(clamp(proj.scale * proj.zoom * p.persp * sp * 0.28, 9, 14))}px ui-sans-serif, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(player.level), pt.sx, pt.sy + 0.5);
            ctx.restore();
          }
        }
      }
    }

    if (!appState.screensaverActive) {
      drawPolyCompassTriad(ctx, proj, theme);
    }
  }

  // ── Main 3D Renderer (Contract B) ─────────────────────────────────────────
  function renderMain3D(ctx, cssW, cssH, appState, viewState, rawTheme) {
    if (!ctx || !appState || !viewState) return;
    viewState.lastSize = { w: cssW, h: cssH };
    if (isPoly3D(appState)) {
      renderPolyMain3D(ctx, cssW, cssH, appState, viewState, rawTheme);
      return;
    }
    const theme = resolveTheme(rawTheme);
    const { w, h, d } = getDims(appState);
    const total = w * h * d;
    const walls3d = appState.walls3d;
    const cellStates = appState.cellStates;
    const maze = appState.maze || {};
    const cube3d = maze.cube3d || {};
    const player = appState.player || null;
    const mode = normalizeViewMode(viewState.viewMode);
    const wireOpacity = getWireOpacity(viewState);
    const wireContrast = getWireContrast(viewState);

    ctx.clearRect(0, 0, cssW, cssH);
    viewState.hitTargets3D = [];

    const proj = createProjector(cssW, cssH, w, h, d, viewState, {
      screensaverFit: Boolean(appState.screensaverActive),
      mode,
    });
    const now = Date.now();
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);

    const playerActive = Boolean(player && player.active);
    const goalHidden = Boolean(player && player.goalHidden);
    const startCell = (player && player.startCell != null) ? player.startCell
      : (cube3d.startCell != null ? cube3d.startCell : 0);
    const goalCell = (player && player.goalCell != null) ? player.goalCell
      : (cube3d.goalCell != null ? cube3d.goalCell : total - 1);
    const playerCell = (playerActive && player.posCell != null && player.posCell >= 0)
      ? player.posCell : -1;

    // Bounding wireframe
    drawBoundingCube(ctx, proj, theme, 1.0, wireContrast);
    const wallPaneRgb = parseHexToRgb(theme.cubeWallPane);
    const frameRgb = parseHexToRgb(theme.cubeFrame);
    const activeRgb = parseHexToRgb(theme.active);

    // Precompute cell coordinates projection depths
    const cellProj = new Array(total);
    let minCamZ = Infinity, maxCamZ = -Infinity;
    for (let cid = 0; cid < total; cid++) {
      const { x, y, z } = cellToCoord(cid, w, h);
      const p = proj.projectCell(x, y, z);
      p.x = x; p.y = y; p.z = z; p.cid = cid;
      cellProj[cid] = p;
      if (p.camZ < minCamZ) minCamZ = p.camZ;
      if (p.camZ > maxCamZ) maxCamZ = p.camZ;
    }
    const camZSpan = Math.max(0.01, maxCamZ - minCamZ);
    const depthFactor = (cz) => clamp((cz - minCamZ) / camZSpan, 0, 1);

    const openEdges = collectOpenEdges(walls3d, w, h, d);
    const isGenerating = Boolean(appState.maze && Array.isArray(appState.maze.steps) && appState.stepIndex < appState.maze.steps.length);

    // ── Mode-specific base layers ───────────────────────────────────────────
    const cellAlphaFn = (cid) => 1.0;
    let activeAlpha = cellAlphaFn;

    if (mode === 'walls') {
      const axis = (viewState.sliceAxis === 'x' || viewState.sliceAxis === 'y') ? viewState.sliceAxis : 'z';
      const maxIdx = axis === 'z' ? d - 1 : axis === 'y' ? h - 1 : w - 1;
      const sliceIdx = clamp(Math.round(viewState.sliceIndex || 0), 0, maxIdx);
      const cols = axis === 'x' ? h : w;
      const rows = axis === 'z' ? h : d;

      const getAxisCoord = (cid) => {
        const c = cellToCoord(cid, w, h);
        return axis === 'z' ? c.z : axis === 'y' ? c.y : c.x;
      };

      const sliceUvToCell = (u, v) => {
        if (u < 0 || u >= cols || v < 0 || v >= rows) return -1;
        if (axis === 'z') return coordToCell(u, v, sliceIdx, w, h);
        if (axis === 'y') return coordToCell(u, sliceIdx, v, w, h);
        return coordToCell(sliceIdx, u, v, w, h);
      };

      activeAlpha = (cid) => {
        const a = getAxisCoord(cid);
        if (a === sliceIdx) return 1.0;
        if (viewState.ghostNeighbors && Math.abs(a - sliceIdx) === 1) return 0.24;
        return wireOpacity > 0.02 ? 0.14 : 0.0;
      };

      const wallRgb = parseHexToRgb(theme.wall);
      const wallFill = rgbStr(wallPaneRgb, theme.isLight ? 0.24 : 0.28);
      const wallStroke = rgbStr(wallRgb, theme.isLight ? 0.68 : 0.62);
      const baseFloorRgb = parseHexToRgb(theme.cubeFloor);
      const plateBorder = rgbStr(frameRgb, 0.72);

      // 1. One continuous translucent slice base plate
      drawSlicePlaneQuad(ctx, proj, axis, sliceIdx, 0, cols, 0, rows, rgbStr(baseFloorRgb, lerp(theme.isLight ? 0.48 : 0.42, theme.isLight ? 0.28 : 0.22, wireOpacity)), plateBorder, 1.15, 0);

      // 2. Seamless per-cell tinted fills (only for special tints) + focused Chaos outer boundary
      const focusEdges = [];
      for (let v = 0; v < rows; v++) {
        for (let u = 0; u < cols; u++) {
          const cid = sliceUvToCell(u, v);
          if (cid < 0) continue;
          const hm = getHeatmapTint(appState, cid, theme.isLight);
          const zt = getZoneTint(appState, cid);
          const isVisited = visitedSet.has(cid);
          const isHovered = viewState.hoverTargetCell === cid;

          let fill = null;
          if (hm) fill = rgbStr(hm, 0.58);
          if (zt) fill = rgbStr(zt.rgb, zt.dimmed ? 0.10 : zt.focused ? 0.80 : 0.56);
          else if (isVisited) fill = rgbStr([251, 146, 60], 0.25);
          if (isHovered) fill = rgbStr(parseHexToRgb(theme.active), 0.34);

          if (fill) {
            const pad = -0.006;
            drawSlicePlaneQuad(ctx, proj, axis, sliceIdx, u + pad, u + 1 - pad, v + pad, v + 1 - pad, fill, null, 0, 0.001);
          }

          if (zt && zt.focused) {
            const nbs = [
              { du: 0, dv: -1, e: [u, v, u + 1, v] },
              { du: 0, dv:  1, e: [u, v + 1, u + 1, v + 1] },
              { du: -1, dv: 0, e: [u, v, u, v + 1] },
              { du:  1, dv: 0, e: [u + 1, v, u + 1, v + 1] },
            ];
            for (let k = 0; k < nbs.length; k++) {
              const nCid = sliceUvToCell(u + nbs[k].du, v + nbs[k].dv);
              const nZt = nCid >= 0 ? getZoneTint(appState, nCid) : null;
              if (!nZt || !nZt.focused || nZt.algo !== zt.algo) {
                focusEdges.push({ rgb: zt.rgb, e: nbs[k].e });
              }
            }
          }
        }
      }

      if (focusEdges.length > 0) {
        ctx.save();
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        for (let i = 0; i < focusEdges.length; i++) {
          const fe = focusEdges[i];
          const p0 = layerPlaneToWorld(proj, axis, sliceIdx, fe.e[0], fe.e[1], 0.005);
          const p1 = layerPlaneToWorld(proj, axis, sliceIdx, fe.e[2], fe.e[3], 0.005);
          const s0 = proj.projectWorld(p0[0], p0[1], p0[2]);
          const s1 = proj.projectWorld(p1[0], p1[1], p1[2]);
          ctx.strokeStyle = rgbStr(fe.rgb, 0.98);
          ctx.beginPath();
          ctx.moveTo(s0.sx, s0.sy);
          ctx.lineTo(s1.sx, s1.sy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Deduplicated + collinear-merged frosted-glass raised walls
      if (walls3d) {
        drawMergedLayerWalls(ctx, proj, walls3d, w, h, d, axis, sliceIdx, 0.48, wallFill, wallStroke, 0.85);
      }

      // 5. 3D luminous corridor wire paths modulated by wireOpacity with off-slice dimming
      if (wireOpacity > 0.005) {
        let cutawayAlpha = null;
        if (playerCell >= 0 && playerCell < total) {
          const anchorProj = cellProj[playerCell] || proj.projectWorld(0, 0, 0);
          const anchorCamZ = anchorProj.camZ;
          const bfs = computeBfsDistances(walls3d, w, h, d, playerCell, 4);
          const immOpen = new Set();
          if (walls3d) {
            const nb = getOpenNeighbors3D(walls3d, w, h, d, playerCell);
            for (let i = 0; i < nb.length; i++) {
              if (nb[i].open && nb[i].neighbor >= 0) immOpen.add(nb[i].neighbor);
            }
          }
          const coneRadiusPx = Math.max(48, proj.scale * proj.zoom * anchorProj.persp * 2.1);
          cutawayAlpha = (cid) => {
            if (cid === playerCell || immOpen.has(cid)) return 1.0;
            if (bfs.has(cid)) return clamp(1.0 - bfs.get(cid) * 0.12, 0.52, 1.0);
            const dz = cellProj[cid].camZ - anchorCamZ;
            const frontFactor = smoothstep(0.15, 1.35, dz);
            const screenDist = Math.hypot(cellProj[cid].sx - anchorProj.sx, cellProj[cid].sy - anchorProj.sy);
            const coneFactor = 1.0 - smoothstep(coneRadiusPx * 0.35, coneRadiusPx, screenDist);
            return 0.30 - (frontFactor * coneFactor) * 0.20;
          };
        }
        const outlineRgb = parseHexToRgb(theme.cubeCorridorOutline);
        const upRgb = parseHexToRgb(theme.cubeShaftUp);
        drawLuminousWires(ctx, openEdges, cellProj, depthFactor, appState, theme, (e) => {
          const base = cutawayAlpha ? Math.min(cutawayAlpha(e.a), cutawayAlpha(e.b)) : 1.0;
          const focusDim = (getAxisCoord(e.a) !== sliceIdx && getAxisCoord(e.b) !== sliceIdx) ? 0.65 : 1.0;
          return shapeWireAlpha(base, wireOpacity, playerCell >= 0) * focusDim;
        }, outlineRgb, upRgb, wireContrast);
      }

      // Transient generation cubes while actively generating
      if (isGenerating) {
        const hlSet = new Set(Array.isArray(appState.highlightCells) ? appState.highlightCells : []);
        const activeCid = appState.activeCell != null ? appState.activeCell : -1;
        const sortedCells = cellProj.slice().sort((a, b) => a.camZ - b.camZ);

        for (let i = 0; i < sortedCells.length; i++) {
          const p = sortedCells[i];
          const cid = p.cid;
          const df = depthFactor(p.camZ);
          const wx = p.x + 0.5 - w * 0.5;
          const wy = p.y + 0.5 - h * 0.5;
          const wz = (p.z + 0.5 - d * 0.5) * proj.zSpread;
          const st = cellStates ? cellStates[cid] : 0;

          if (cid === activeCid) {
            const isErase = appState.lastStepKind && /erase|backtrack|loop/i.test(appState.lastStepKind);
            const col = parseHexToRgb(isErase ? theme.erase : theme.active);
            drawShadedCube(ctx, proj, wx, wy, wz, 0.26, 0.26, 0.26, col, 0.92, rgbStr([255,255,255], 0.8), 1.0);
          } else if (hlSet.has(cid)) {
            const col = parseHexToRgb(appState.lastStepKind && /erase|loop/i.test(appState.lastStepKind) ? theme.erase : theme.active);
            drawShadedCube(ctx, proj, wx, wy, wz, 0.20, 0.20, 0.20, col, 0.72, null, 0.7);
          } else if (st >= 2 && st <= 5) {
            const sc = theme.stateColors[st] || theme.active;
            drawShadedCube(ctx, proj, wx, wy, wz, 0.14, 0.14, 0.14, parseHexToRgb(sc), 0.38 + df * 0.32, null, 0.5);
          }
        }
      }

      // Subtle Goal beacon even when on another slice
      if (playerActive && !goalHidden && goalCell >= 0 && goalCell < total) {
        const gp = cellProj[goalCell];
        const onSlice = getAxisCoord(goalCell) === sliceIdx;
        if (!onSlice) {
          drawBeaconHalo(ctx, gp, [251, 191, 36], Math.max(12, proj.scale * proj.zoom * gp.persp * 0.56), 0.24);
        }
      }

    } else if (mode === 'exploded') {
      const activeZ = (viewState.autoFollowSlice && player && player.active && player.pos3d && player.pos3d.z != null)
        ? player.pos3d.z
        : clamp(Math.round(viewState.sliceIndex || 0), 0, d - 1);

      activeAlpha = (cid) => (cellProj[cid].z === activeZ ? 1.0 : 0.45);

      // Sort floors bottom-to-top or by camera Z
      const floorOrder = [];
      for (let z = 0; z < d; z++) {
        const cz = (z + 0.5 - d * 0.5) * proj.zSpread;
        floorOrder.push({ z, camZ: proj.projectWorld(0, 0, cz).camZ });
      }
      floorOrder.sort((a, b) => a.camZ - b.camZ);

      // Luminous vertical elevator shaft beams between z / z+1
      const shaftRgb = parseHexToRgb(theme.cubeShaftUp);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < openEdges.length; i++) {
        const e = openEdges[i];
        if (!e.vertical) continue;
        const pa = cellProj[e.a];
        const pb = cellProj[e.b];
        const isActivePair = (e.az === activeZ || e.bz === activeZ);
        const alpha = isActivePair ? 0.76 : 0.34;
        ctx.strokeStyle = rgbStr(shaftRgb, alpha);
        ctx.lineWidth = isActivePair ? 2.6 : 1.5;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();

        // Glow core
        ctx.strokeStyle = rgbStr([255, 255, 255], alpha * 0.45);
        ctx.lineWidth = isActivePair ? 1.0 : 0.6;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();
      }
      ctx.restore();

      const floorRgb = parseHexToRgb(theme.cubeFloor);
      const wallRgb = parseHexToRgb(theme.wall);

      for (let fi = 0; fi < floorOrder.length; fi++) {
        const z = floorOrder[fi].z;
        const isAct = z === activeZ;
        const zFloor = (z - d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;

        // Unified translucent floor plate per layer (L0..L(D-1))
        drawSlicePlaneQuad(
          ctx, proj, 'z', z, 0, w, 0, h,
          rgbStr(floorRgb, isAct ? (theme.isLight ? 0.30 : 0.24) : (theme.isLight ? 0.18 : 0.13)),
          isAct ? rgbStr(activeRgb, 0.78) : rgbStr(frameRgb, 0.32),
          isAct ? 1.4 : 0.75,
          0
        );

        // Seamless zero-inset cell tints for visited / Chaos / heatmap
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const cid = coordToCell(x, y, z, w, h);
            const zt = getZoneTint(appState, cid);
            const hm = getHeatmapTint(appState, cid, theme.isLight);
            const isVis = visitedSet.has(cid);
            let fill = null;
            if (hm) fill = rgbStr(hm, isAct ? 0.46 : 0.22);
            if (zt) fill = rgbStr(zt.rgb, zt.dimmed ? 0.06 : zt.focused ? (isAct ? 0.72 : 0.46) : (isAct ? 0.44 : 0.22));
            else if (isVis && isAct) fill = rgbStr([251, 146, 60], 0.22);
            if (fill) {
              const pad = -0.006;
              drawSlicePlaneQuad(ctx, proj, 'z', z, x + pad, x + 1 - pad, y + pad, y + 1 - pad, fill, null, 0, 0.001);
            }
          }
        }

        // Floor label L0..L(D-1)
        const lblPt = proj.projectWorld(-w * 0.5 - 0.35, 0, zFloor);
        ctx.save();
        ctx.font = `${isAct ? 700 : 600} 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.fillStyle = isAct ? theme.active : rgbStr(parseHexToRgb(theme.cubeText), 0.65);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`L${z}`, lblPt.sx, lblPt.sy);
        ctx.restore();

        // Deduplicated + collinear-merged frosted-glass raised walls on EVERY stack
        if (walls3d) {
          const wHeight = isAct ? 0.42 : 0.36;
          const wFill = rgbStr(wallPaneRgb, isAct ? 0.32 : 0.18);
          const wStroke = rgbStr(wallRgb, isAct ? 0.70 : 0.46);
          drawMergedLayerWalls(ctx, proj, walls3d, w, h, d, 'z', z, wHeight, wFill, wStroke, 0.85);
        }
      }

      if (playerActive && !goalHidden && goalCell >= 0 && goalCell < total) {
        const gp = cellProj[goalCell];
        drawBeaconHalo(ctx, gp, [251, 191, 36], Math.max(14, proj.scale * proj.zoom * gp.persp * 0.56), 0.18);
      }

    } else {
      // ── nowalls mode (combined Cutaway + X-Ray with wireOpacity slider) ───
      const outlineRgb = parseHexToRgb(theme.cubeCorridorOutline);
      const shaftUpRgb = parseHexToRgb(theme.cubeShaftUp);

      if (playerCell >= 0 && playerCell < total) {
        const anchorProj = cellProj[playerCell] || proj.projectWorld(0, 0, 0);
        const anchorCamZ = anchorProj.camZ;
        const bfs = computeBfsDistances(walls3d, w, h, d, playerCell, 4);
        const immOpen = new Set();
        if (walls3d) {
          const nb = getOpenNeighbors3D(walls3d, w, h, d, playerCell);
          for (let i = 0; i < nb.length; i++) {
            if (nb[i].open && nb[i].neighbor >= 0) immOpen.add(nb[i].neighbor);
          }
        }
        const coneRadiusPx = Math.max(48, proj.scale * proj.zoom * anchorProj.persp * 2.1);

        const cutawayAlpha = (cid) => {
          if (cid === playerCell || immOpen.has(cid)) return 1.0;
          if (bfs.has(cid)) return clamp(1.0 - bfs.get(cid) * 0.12, 0.52, 1.0);
          const dz = cellProj[cid].camZ - anchorCamZ;
          const frontFactor = smoothstep(0.15, 1.35, dz);
          const screenDist = Math.hypot(cellProj[cid].sx - anchorProj.sx, cellProj[cid].sy - anchorProj.sy);
          const coneFactor = 1.0 - smoothstep(coneRadiusPx * 0.35, coneRadiusPx, screenDist);
          return 0.30 - (frontFactor * coneFactor) * 0.20;
        };

        // Entities keep Cutaway focus regardless of wireOpacity
        activeAlpha = cutawayAlpha;

        if (wireOpacity > 0.005) {
          drawLuminousWires(
            ctx, openEdges, cellProj, depthFactor, appState, theme,
            (e) => shapeWireAlpha(Math.min(cutawayAlpha(e.a), cutawayAlpha(e.b)), wireOpacity, true),
            outlineRgb, shaftUpRgb, wireContrast
          );
        }

        // Local player room cage (frosted closed wall panes, deduplicated wireframe edges)
        if (walls3d) {
          const { x, y, z } = cellToCoord(playerCell, w, h);
          const mask = walls3d[playerCell];
          const x0 = x - w * 0.5, x1 = x0 + 1;
          const y0 = y - h * 0.5, y1 = y0 + 1;
          const z0 = (z - d * 0.5) * proj.zSpread, z1 = z0 + 1;
          const eps = 0.004;
          const wallDefs = [
            { bit: WALL3_NORTH, pts: [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]], fillPts: [[x0-eps,y0,z0-eps],[x1+eps,y0,z0-eps],[x1+eps,y0,z1+eps],[x0-eps,y0,z1+eps]] },
            { bit: WALL3_SOUTH, pts: [[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]], fillPts: [[x0-eps,y1,z0-eps],[x1+eps,y1,z0-eps],[x1+eps,y1,z1+eps],[x0-eps,y1,z1+eps]] },
            { bit: WALL3_WEST,  pts: [[x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1]], fillPts: [[x0,y0-eps,z0-eps],[x0,y1+eps,z0-eps],[x0,y1+eps,z1+eps],[x0,y0-eps,z1+eps]] },
            { bit: WALL3_EAST,  pts: [[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]], fillPts: [[x1,y0-eps,z0-eps],[x1,y1+eps,z0-eps],[x1,y1+eps,z1+eps],[x1,y0-eps,z1+eps]] },
            { bit: WALL3_UP,    pts: [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], fillPts: [[x0-eps,y0-eps,z1],[x1+eps,y0-eps,z1],[x1+eps,y1+eps,z1],[x0-eps,y1+eps,z1]] },
            { bit: WALL3_DOWN,  pts: [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]], fillPts: [[x0-eps,y0-eps,z0],[x1+eps,y0-eps,z0],[x1+eps,y1+eps,z0],[x0-eps,y1+eps,z0]] },
          ];
          const paneItems = [];
          const uniqueEdges = new Map();
          const ptKey = (p) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)},${Math.round(p[2] * 1000)}`;
          for (let i = 0; i < wallDefs.length; i++) {
            const wd = wallDefs[i];
            if ((mask & wd.bit) === 0) continue;
            const ppts = wd.fillPts.map((p) => proj.projectWorld(p[0], p[1], p[2]));
            const camZ = (ppts[0].camZ + ppts[1].camZ + ppts[2].camZ + ppts[3].camZ) * 0.25;
            paneItems.push({ ppts, camZ });
            for (let j = 0; j < 4; j++) {
              const a = wd.pts[j];
              const b = wd.pts[(j + 1) % 4];
              const ka = ptKey(a);
              const kb = ptKey(b);
              const ek = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
              if (!uniqueEdges.has(ek)) {
                uniqueEdges.set(ek, [proj.projectWorld(a[0], a[1], a[2]), proj.projectWorld(b[0], b[1], b[2])]);
              }
            }
          }
          paneItems.sort((a, b) => a.camZ - b.camZ);
          for (let i = 0; i < paneItems.length; i++) {
            drawPolygon(ctx, paneItems[i].ppts, theme.cubeWallPane, null, 0);
          }
          if (uniqueEdges.size > 0) {
            const paneStroke = theme.isLight ? 'rgba(100, 78, 52, 0.55)' : 'rgba(148, 163, 184, 0.55)';
            ctx.save();
            ctx.strokeStyle = paneStroke;
            ctx.lineWidth = 1.1;
            ctx.lineCap = 'round';
            ctx.beginPath();
            uniqueEdges.forEach((seg) => {
              ctx.moveTo(seg[0].sx, seg[0].sy);
              ctx.lineTo(seg[1].sx, seg[1].sy);
            });
            ctx.stroke();
            ctx.restore();
          }
        }

        // Subtle Goal beacon halo always visible
        if (playerActive && !goalHidden && goalCell >= 0 && goalCell < total) {
          const gp = cellProj[goalCell];
          drawBeaconHalo(ctx, gp, [251, 191, 36], Math.max(14, proj.scale * proj.zoom * gp.persp * 0.56), 0.18);
        }
      } else {
        activeAlpha = () => 1.0;

        if (wireOpacity > 0.005) {
          drawLuminousWires(ctx, openEdges, cellProj, depthFactor, appState, theme, () => wireOpacity, outlineRgb, shaftUpRgb, wireContrast);
        }

        // Compact transient generation cubes ONLY while actively generating
        if (isGenerating) {
          const hlSet = new Set(Array.isArray(appState.highlightCells) ? appState.highlightCells : []);
          const activeCid = appState.activeCell != null ? appState.activeCell : -1;
          const sortedCells = cellProj.slice().sort((a, b) => a.camZ - b.camZ);

          for (let i = 0; i < sortedCells.length; i++) {
            const p = sortedCells[i];
            const cid = p.cid;
            const df = depthFactor(p.camZ);
            const wx = p.x + 0.5 - w * 0.5;
            const wy = p.y + 0.5 - h * 0.5;
            const wz = (p.z + 0.5 - d * 0.5) * proj.zSpread;
            const st = cellStates ? cellStates[cid] : 0;

            if (cid === activeCid) {
              const isErase = appState.lastStepKind && /erase|backtrack|loop/i.test(appState.lastStepKind);
              const col = parseHexToRgb(isErase ? theme.erase : theme.active);
              drawShadedCube(ctx, proj, wx, wy, wz, 0.26, 0.26, 0.26, col, 0.92, rgbStr([255,255,255], 0.8), 1.0);
            } else if (hlSet.has(cid)) {
              const col = parseHexToRgb(appState.lastStepKind && /erase|loop/i.test(appState.lastStepKind) ? theme.erase : theme.active);
              drawShadedCube(ctx, proj, wx, wy, wz, 0.20, 0.20, 0.20, col, 0.72, null, 0.7);
            } else if (st >= 2 && st <= 5) {
              const sc = theme.stateColors[st] || theme.active;
              drawShadedCube(ctx, proj, wx, wy, wz, 0.14, 0.14, 0.14, parseHexToRgb(sc), 0.38 + df * 0.32, null, 0.5);
            }
          }
        } else if (playerActive && !goalHidden && goalCell >= 0 && goalCell < total) {
          const gp = cellProj[goalCell];
          drawBeaconHalo(ctx, gp, [251, 191, 36], Math.max(14, proj.scale * proj.zoom * gp.persp * 0.56), 0.18);
        }
      }
    }

    // ── BFS 3D Solution Spline (when showSolution is true) ──────────────────
    const optimal = cube3d.optimalCells;
    const solutionPreview = Boolean(appState.showSolution && Array.isArray(optimal) && optimal.length >= 2);
    if (solutionPreview) {
      const baseLw = clamp(proj.scale * proj.zoom * 0.065, 2.0, 4.0);
      drawSolutionSpline3D(ctx, () => {
        let started = false;
        for (let i = 0; i < optimal.length; i++) {
          const cid = optimal[i];
          if (cid < 0 || cid >= total) continue;
          const p = cellProj[cid];
          if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
          else ctx.lineTo(p.sx, p.sy);
        }
      }, baseLw, theme.isLight);
    }

    // ── Orange 3D Breadcrumb Trail ──────────────────────────────────────────
    if (visitedOrder.length >= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.82)';
      ctx.lineWidth = Math.max(1.8, proj.scale * proj.zoom * 0.085);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 1; i < visitedOrder.length; i++) {
        const prev = visitedOrder[i - 1];
        const cur = visitedOrder[i];
        if (prev < 0 || prev >= total || cur < 0 || cur >= total) continue;
        if (mode === 'walls' && wireOpacity <= 0.02 && Math.max(activeAlpha(prev), activeAlpha(cur)) < 0.5) continue;
        if (!areNeighbors3D(prev, cur, w, h)) continue;
        const pa = cellProj[prev];
        const pb = cellProj[cur];
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // ── Clickable open neighbor portals around active player ────────────────
    if (player && player.active && playerCell >= 0 && playerCell < total && walls3d) {
      const nb = getOpenNeighbors3D(walls3d, w, h, d, playerCell);
      const { x: px, y: py, z: pz } = cellToCoord(playerCell, w, h);
      const pwx = px + 0.5 - w * 0.5;
      const pwy = py + 0.5 - h * 0.5;
      const pwz = (pz + 0.5 - d * 0.5) * proj.zSpread;

      for (let i = 0; i < nb.length; i++) {
        const n = nb[i];
        if (!n.open || n.neighbor < 0) continue;
        const vec = DIR_VECTORS[n.dir];
        const offset = 0.46;
        const qx = pwx + vec[0] * offset;
        const qy = pwy + vec[1] * offset;
        const qz = pwz + vec[2] * offset * proj.zSpread;

        let portalRgb = parseHexToRgb(theme.active);
        if (n.neighbor === goalCell) portalRgb = [251, 191, 36]; // gold
        else if (enemyByCell.has(n.neighbor)) portalRgb = [239, 68, 68]; // red
        else if (potionCells.has(n.neighbor)) portalRgb = [16, 185, 129]; // emerald

        const isHovered = viewState.hoverTargetCell === n.neighbor;
        const baseR = clamp(proj.scale * proj.zoom * cellProj[playerCell].persp * 0.22, 8, 18);
        const pt = drawPortalChevron(ctx, proj, qx, qy, qz, n.dir, portalRgb, 0.92, isHovered, baseR);

        viewState.hitTargets3D.push({
          cellId: n.neighbor,
          dir: n.dir,
          sx: pt.sx,
          sy: pt.sy,
          radius: Math.max(18, baseR * 1.45),
        });
      }
    }

    // ── Route Comparison Optimal Tour (emerald, alongside orange trail) ─────
    const gCtx = getGamificationCtx(appState);
    if (gCtx.compareRouteCells) {
      const tour = gCtx.compareRouteCells;
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.92)' : 'rgba(52, 211, 153, 0.92)';
      ctx.lineWidth = Math.max(2.2, proj.scale * proj.zoom * 0.11);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < tour.length; i++) {
        const cid = tour[i];
        if (cid < 0 || cid >= total) continue;
        const p = cellProj[cid];
        if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // ── Entities (depth-sorted ascending camZ) ──────────────────────────────
    const entities = [];

    const showStartEntity = startCell >= 0 && startCell < total && (playerActive
      ? (((player.moves || 0) > 0 || solutionPreview) && startCell !== playerCell)
      : solutionPreview);
    const showGoalEntity = goalCell >= 0 && goalCell < total && (playerActive ? !goalHidden : solutionPreview);
    if (showStartEntity) {
      entities.push({ kind: 'start', cid: startCell, camZ: cellProj[startCell].camZ - 0.01 });
    }
    if (showGoalEntity) {
      entities.push({ kind: 'goal', cid: goalCell, camZ: cellProj[goalCell].camZ });
    }
    if (gCtx.sealedSet && gCtx.sealedSet.size > 0) {
      gCtx.sealedSet.forEach((cid) => {
        if (cid >= 0 && cid < total) entities.push({ kind: 'sealed', cid, camZ: cellProj[cid].camZ - 0.025 });
      });
    }
    if (gCtx.chalkSet && gCtx.chalkSet.size > 0) {
      gCtx.chalkSet.forEach((cid) => {
        if (cid >= 0 && cid < total) entities.push({ kind: 'chalk', cid, camZ: cellProj[cid].camZ - 0.02 });
      });
    }
    gCtx.waystoneCells.forEach((cid) => {
      if (cid >= 0 && cid < total) entities.push({ kind: 'waystone', cid, camZ: cellProj[cid].camZ });
    });
    potionCells.forEach((cid) => {
      if (cid >= 0 && cid < total) {
        entities.push({ kind: 'potion', cid, camZ: cellProj[cid].camZ });
      }
    });
    enemyByCell.forEach((enemy, cid) => {
      if (cid >= 0 && cid < total) {
        entities.push({ kind: 'enemy', cid, enemy, camZ: cellProj[cid].camZ });
      }
    });
    if (gCtx.ghostCell != null && gCtx.ghostCell >= 0 && gCtx.ghostCell < total) {
      entities.push({ kind: 'ghost', cid: gCtx.ghostCell, camZ: cellProj[gCtx.ghostCell].camZ + 0.015 });
    }
    if (player && player.active && playerCell >= 0 && playerCell < total) {
      entities.push({ kind: 'player', cid: playerCell, camZ: cellProj[playerCell].camZ + 0.02 });
    }

    entities.sort((a, b) => a.camZ - b.camZ);

    const pulse = 0.5 + 0.5 * Math.sin(now * 0.005);

    if (gCtx.echoHint) {
      if (player && player.active && playerCell >= 0 && playerCell < total) {
        const pp = cellProj[playerCell];
        drawEchoRing(ctx, pp.sx, pp.sy, Math.max(10, proj.scale * proj.zoom * pp.persp * 0.44), pulse, theme.isLight, true);
      }
      if (gCtx.echoHint.nextCell >= 0 && gCtx.echoHint.nextCell < total) {
        const np = cellProj[gCtx.echoHint.nextCell];
        drawEchoRing(ctx, np.sx, np.sy, Math.max(9, proj.scale * proj.zoom * np.persp * 0.36), pulse, theme.isLight, false);
      }
    }

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      const p = cellProj[ent.cid];
      const baseAlpha = activeAlpha(ent.cid);
      const fogFactor = gCtx.fogEntityFactor(ent.cid);
      const wx = p.x + 0.5 - w * 0.5;
      const wy = p.y + 0.5 - h * 0.5;
      const wz = (p.z + 0.5 - d * 0.5) * proj.zSpread;

      if (ent.kind === 'start') {
        const a = Math.max(playerActive ? 0.25 : 0.88, baseAlpha) * (gCtx.fogEnabled ? gCtx.fogCellFactor(ent.cid) : 1) * (playerActive ? 0.82 : 0.96);
        drawStartBeacon3D(ctx, proj, wx, wy, wz, 1.0, theme, a);
      } else if (ent.kind === 'goal') {
        const a = Math.max(playerActive ? 0.45 : 0.9, baseAlpha) * (gCtx.fogEnabled ? gCtx.fogCellFactor(ent.cid) : 1);
        const gr = 0.26 + pulse * 0.03;
        if (playerActive && gCtx.goalLocked) {
          drawLockedOctahedron(ctx, proj, wx, wy, wz, gr, a, theme.isLight);
        } else {
          const pScaleG = proj.scale * proj.zoom * p.persp;
          drawBeaconHalo(ctx, p, [251, 191, 36], Math.max(12, pScaleG * 0.62), a * 0.36);
          drawEquatorialRing3D(
            ctx, proj, wx, wy, wz, 0.33,
            null,
            theme.isLight ? rgbStr([146, 64, 14], a * 0.42) : rgbStr([254, 243, 199], a * 0.50),
            1.15
          );
          const gStroke = theme.isLight ? rgbStr([146, 64, 14], a * 0.85) : rgbStr([255, 251, 235], a * 0.90);
          drawOctahedron(ctx, proj, wx, wy, wz, gr, [251, 191, 36], a, gStroke);
        }
      } else if (ent.kind === 'sealed') {
        if (gCtx.fogEnabled && gCtx.fogState(ent.cid) === 0) continue;
        drawSealedMark(ctx, p.sx, p.sy, clamp(proj.scale * proj.zoom * p.persp * 0.24, 5, 13), Math.max(0.35, baseAlpha) * 0.82, theme.isLight);
      } else if (ent.kind === 'chalk') {
        if (gCtx.fogEnabled && gCtx.fogState(ent.cid) === 0) continue;
        drawChalkRing3D(ctx, p, clamp(proj.scale * proj.zoom * p.persp * 0.26, 6, 16), theme.isLight);
      } else if (ent.kind === 'waystone') {
        if (gCtx.fogEnabled && fogFactor <= 0.01) continue;
        const a = Math.max(0.35, baseAlpha) * fogFactor;
        drawBeaconHalo(ctx, p, [34, 211, 238], Math.max(12, proj.scale * proj.zoom * p.persp * 0.52), a * (0.45 + pulse * 0.25));
        drawOctahedron(ctx, proj, wx, wy, wz, 0.21 + pulse * 0.025, theme.isLight ? [8, 145, 178] : [34, 211, 238], a, rgbStr(theme.isLight ? [91, 33, 182] : [196, 181, 253], a));
      } else if (ent.kind === 'ghost') {
        drawGhostOrb(ctx, p.sx, p.sy, clamp(proj.scale * proj.zoom * p.persp * 0.24, 6, 14), pulse, theme.isLight);
      } else if (ent.kind === 'potion') {
        if (gCtx.fogEnabled && fogFactor <= 0.01) continue;
        const a = (mode === 'walls' ? baseAlpha : Math.max(0.2, baseAlpha)) * fogFactor;
        if (a > 0.05) {
          const pt = drawShadedCube(ctx, proj, wx, wy, wz, 0.17, 0.17, 0.17, [16, 185, 129], a, rgbStr([209, 250, 229], a * 0.8), 0.9);
          if (pt) {
            ctx.save();
            ctx.fillStyle = rgbStr([255, 255, 255], a);
            ctx.font = `800 ${Math.round(clamp(proj.scale * proj.zoom * p.persp * 0.26, 8, 14))}px ui-sans-serif, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('+', pt.sx, pt.sy + 0.5);
            ctx.restore();
          }
        }
      } else if (ent.kind === 'enemy') {
        if (gCtx.fogEnabled && fogFactor <= 0.01) continue;
        const a = (mode === 'walls' ? baseAlpha : Math.max(0.22, baseAlpha)) * fogFactor;
        if (a > 0.05) {
          const eKind = getEnemyKind(ent.enemy);
          if (eKind === 'guardian') {
            const gr = clamp(proj.scale * proj.zoom * p.persp * 0.34, 9, 22);
            drawGuardianCrest3D(ctx, p, gr, pulse, Boolean(ent.enemy && ent.enemy.chargeTelegraph), a, theme);
            if (ent.enemy && ent.enemy.maxHp > 0 && ent.enemy.hp < ent.enemy.maxHp) {
              const bw = clamp(proj.scale * proj.zoom * p.persp * 0.66, 24, 46);
              drawHpBar(ctx, p.sx, p.sy - gr - 9, bw, 4.5, ent.enemy.hp, ent.enemy.maxHp, theme);
            }
          } else {
          let col = [239, 68, 68]; // Scout #ef4444
          let r = 0.21;
          let stroke = rgbStr([254, 202, 202], a * 0.8);
          if (eKind === 'brute') {
            col = [192, 38, 211]; // Brute #c026d3
            r = 0.27;
            stroke = rgbStr([245, 208, 254], a * 0.85);
          } else if (eKind === 'stalker') {
            col = [244, 63, 94]; // Stalker #f43f5e
            r = 0.22;
            stroke = rgbStr([251, 191, 36], a * 0.95); // #fbbf24
          }
          const alerted = eKind === 'stalker' || !!(ent.enemy && (ent.enemy.alert || ent.enemy.chasing || ent.enemy.alerted));
          if (alerted) {
            drawBeaconHalo(ctx, p, [251, 191, 36], Math.max(12, proj.scale * proj.zoom * p.persp * 0.52), a * (0.42 + pulse * 0.25));
          }
          const pt = drawShadedCube(ctx, proj, wx, wy, wz, r, r, r, col, a, stroke, eKind === 'stalker' ? 1.2 : 0.85);
          if (pt && ent.enemy && ent.enemy.maxHp > 0 && ent.enemy.hp < ent.enemy.maxHp) {
            const bw = clamp(proj.scale * proj.zoom * p.persp * 0.52, 18, 36);
            drawHpBar(ctx, pt.sx, pt.sy - bw * 0.65, bw, 4, ent.enemy.hp, ent.enemy.maxHp, theme);
          }
          }
        }
      } else if (ent.kind === 'player') {
        let bx = 0, by = 0, bz = 0;
        const bump = appState.bump;
        if (bump && bump.untilMs > now && DIR_VECTORS[bump.dir]) {
          const frac = clamp((bump.untilMs - now) / 180, 0, 1);
          const v = DIR_VECTORS[bump.dir];
          const mag = Math.sin(frac * Math.PI) * 0.22;
          bx = v[0] * mag;
          by = v[1] * mag;
          bz = v[2] * mag;
        }

        let pCol = parseHexToRgb(theme.active);
        const cf = appState.combatFlash;
        if (cf && cf.untilMs > now) {
          if (cf.kind === 'combat') pCol = [239, 68, 68];
          else if (cf.kind === 'heal') pCol = [16, 185, 129];
          else if (cf.kind === 'levelup') pCol = [251, 191, 36];
        } else if (player.defeated) {
          pCol = [100, 116, 139];
        } else if (player.solved) {
          pCol = [52, 211, 153];
        }

        drawBeaconHalo(ctx, p, pCol, Math.max(14, proj.scale * proj.zoom * p.persp * 0.56), 0.52);
        const pt = drawShadedCube(ctx, proj, wx + bx, wy + by, wz + bz, 0.24, 0.24, 0.24, pCol, 1.0, 'rgba(255,255,255,0.9)', 1.25);
        if (pt && player.rpgEnabled) {
          const bw = clamp(proj.scale * proj.zoom * p.persp * 0.62, 24, 44);
          if (player.maxHp > 0) {
            drawHpBar(ctx, pt.sx, pt.sy - bw * 0.62, bw, 5, player.hp, player.maxHp, theme);
          }
          if (player.level != null) {
            ctx.save();
            ctx.fillStyle = theme.playerLevelText;
            ctx.font = `800 ${Math.round(clamp(proj.scale * proj.zoom * p.persp * 0.28, 9, 14))}px ui-sans-serif, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(player.level), pt.sx, pt.sy + 0.5);
            ctx.restore();
          }
        }
      }
    }

    // Base compass triad
    if (!appState.screensaverActive) {
      drawCompassTriad(ctx, proj, theme);
    }
  }

  // ── Exact 2D Polygonal Cross-Section Slice Renderer ───────────────────────
  function renderPolySlice2D(ctx, cssW, cssH, appState, viewState, rawTheme) {
    const theme = resolveTheme(rawTheme);
    const { cube3d, bp, layerCells, d, total } = getPolyMeta(appState);
    const player = appState.player || null;
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);

    const maxIdx = Math.max(0, d - 1);
    const sliceIdx = clamp(Math.round(viewState.sliceIndex || 0), 0, maxIdx);

    const pad = 16;
    const headerH = 18;
    const availW = Math.max(20, cssW - pad * 2);
    const availH = Math.max(20, cssH - pad * 2 - headerH);
    const bw = Math.max(0.5, (bp && bp.boundsWidth) || 1);
    const bh = Math.max(0.5, (bp && bp.boundsHeight) || 1);
    const scale = Math.min(availW / bw, availH / bh);
    const drawW = bw * scale;
    const drawH = bh * scale;
    const ox = Math.floor((cssW - drawW) * 0.5);
    const oy = Math.floor((cssH - drawH + headerH) * 0.5);

    viewState.sliceTransform = {
      isPoly: true,
      index: sliceIdx,
      ox,
      oy,
      scale,
      layerCells,
      bp,
    };

    ctx.clearRect(0, 0, cssW, cssH);
    if (!bp || total === 0) return;

    ctx.save();
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = theme.cubeText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Z = ${sliceIdx} / ${maxIdx}`, ox, Math.max(4, oy - headerH));
    ctx.restore();

    const cache = buildPolyPrismCache(appState);
    const openMask = cache.planarEdgeOpenByLayer[sliceIdx];
    const playerActive = Boolean(player && player.active);
    const goalHidden = Boolean(player && player.goalHidden);
    const startCell = (player && player.startCell != null) ? player.startCell
      : (cube3d.startCell != null ? cube3d.startCell : 0);
    const goalCell = (player && player.goalCell != null) ? player.goalCell
      : (cube3d.goalCell != null ? cube3d.goalCell : total - 1);
    const playerCell = (playerActive && player.posCell != null && player.posCell >= 0)
      ? player.posCell : -1;

    const toScreen = (x, y) => ({ x: ox + x * scale, y: oy + y * scale });
    const cellCenterOnSlice = (cid) => {
      if (cid < 0 || cid >= total) return null;
      const z = Math.floor(cid / layerCells);
      if (z !== sliceIdx) return null;
      const b = cid - z * layerCells;
      const c = bp.cells[b];
      if (!c || !c.center) return null;
      return toScreen(c.center.x, c.center.y);
    };

    const floorRgb = parseHexToRgb(theme.cubeFloor);
    const gridStroke = rgbStr(parseHexToRgb(theme.cubeFrame), 0.25);
    const gCtx = getGamificationCtx(appState);
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);

    // 1. Exact 2D polygon cell fills
    for (let b = 0; b < layerCells; b++) {
      const cell = bp.cells[b];
      if (!cell || !Array.isArray(cell.vertices) || cell.vertices.length < 3) continue;
      const cid = sliceIdx * layerCells + b;
      const fState = gCtx.fogState(cid);

      ctx.beginPath();
      const v0 = toScreen(cell.vertices[0].x, cell.vertices[0].y);
      ctx.moveTo(v0.x, v0.y);
      for (let i = 1; i < cell.vertices.length; i++) {
        const vi = toScreen(cell.vertices[i].x, cell.vertices[i].y);
        ctx.lineTo(vi.x, vi.y);
      }
      ctx.closePath();

      ctx.fillStyle = rgbStr(floorRgb, 0.72);
      ctx.fill();

      const hm = getHeatmapTint(appState, cid, theme.isLight);
      if (hm) {
        ctx.fillStyle = rgbStr(hm, 0.45);
        ctx.fill();
      }

      const zt = getZoneTint(appState, cid);
      if (zt) {
        ctx.fillStyle = rgbStr(zt.rgb, zt.dimmed ? 0.10 : zt.focused ? 0.74 : 0.48);
        ctx.fill();
      } else if (visitedSet.has(cid)) {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.22)';
        ctx.fill();
      }

      if (viewState.hoverTargetCell === cid) {
        ctx.fillStyle = rgbStr(parseHexToRgb(theme.active), 0.34);
        ctx.fill();
      }

      if (gCtx.fogEnabled && fState < 2) {
        ctx.fillStyle = fState === 0
          ? (theme.isLight ? 'rgba(214, 198, 172, 0.86)' : 'rgba(9, 13, 24, 0.84)')
          : (theme.isLight ? 'rgba(214, 198, 172, 0.50)' : 'rgba(9, 13, 24, 0.55)');
        ctx.fill();
      }

      ctx.strokeStyle = gridStroke;
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    // 2. BFS solution segment on this slice
    const optimal = cube3d.optimalCells;
    const solutionPreview = Boolean(appState.showSolution && Array.isArray(optimal) && optimal.length >= 2);
    if (solutionPreview) {
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(4, 120, 87, 0.88)' : 'rgba(52, 211, 153, 0.88)';
      ctx.lineWidth = clamp(scale * 0.13, 2.0, 4.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 1; i < optimal.length; i++) {
        const prev = optimal[i - 1], cur = optimal[i];
        const a = cellCenterOnSlice(prev);
        const b = cellCenterOnSlice(cur);
        if (!a || !b) continue;
        const pk = prev < cur ? `${prev}|${cur}` : `${cur}|${prev}`;
        if (cache.allAdjSet.has(pk)) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. Breadcrumb segment on this slice
    if (visitedOrder.length >= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
      ctx.lineWidth = Math.max(1.5, scale * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 1; i < visitedOrder.length; i++) {
        const prev = visitedOrder[i - 1], cur = visitedOrder[i];
        const a = cellCenterOnSlice(prev);
        const b = cellCenterOnSlice(cur);
        if (!a || !b) continue;
        const pk = prev < cur ? `${prev}|${cur}` : `${cur}|${prev}`;
        if (cache.allAdjSet.has(pk)) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3b. Route comparison optimal tour on this slice
    if (gCtx.compareRouteCells) {
      const tour = gCtx.compareRouteCells;
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.90)' : 'rgba(52, 211, 153, 0.90)';
      ctx.lineWidth = Math.max(2, scale * 0.13);
      ctx.lineCap = 'round';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let i = 1; i < tour.length; i++) {
        const prev = tour[i - 1], cur = tour[i];
        const a = cellCenterOnSlice(prev);
        const b = cellCenterOnSlice(cur);
        if (!a || !b) continue;
        const pk = prev < cur ? `${prev}|${cur}` : `${cur}|${prev}`;
        if (cache.allAdjSet.has(pk)) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Closed internal + perimeter walls
    ctx.save();
    ctx.strokeStyle = theme.wall;
    ctx.lineWidth = Math.max(1.5, Math.min(3, scale * 0.08));
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < bp.edges.length; i++) {
      const e = bp.edges[i];
      const isClosed = (e.b === -1) || !(openMask && openMask[i]);
      if (!isClosed) continue;
      if (gCtx.fogEnabled) {
        const ca = sliceIdx * layerCells + e.a;
        const cb = e.b >= 0 ? sliceIdx * layerCells + e.b : -1;
        if (gCtx.fogState(ca) === 0 && (cb < 0 || gCtx.fogState(cb) === 0)) continue;
      }
      const p1 = toScreen(e.p1.x, e.p1.y);
      const p2 = toScreen(e.p2.x, e.p2.y);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.stroke();
    ctx.restore();

    // 5. Vertical shaft glyphs (▲/▼/◆)
    const glyphSize = clamp(scale * bp.layerSpacing * 0.42, 8, 16);
    ctx.save();
    ctx.font = `700 ${Math.round(glyphSize)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let b = 0; b < layerCells; b++) {
      const cid = sliceIdx * layerCells + b;
      const hasU = cache.hasUp[cid];
      const hasD = cache.hasDown[cid];
      if (!hasU && !hasD) continue;
      const pt = cellCenterOnSlice(cid);
      if (!pt) continue;
      if (hasU && hasD) {
        ctx.fillStyle = theme.isLight ? '#0369a1' : '#7dd3fc';
        ctx.fillText('◆', pt.x, pt.y);
      } else if (hasU) {
        ctx.fillStyle = theme.cubeShaftUp;
        ctx.fillText('▲', pt.x, pt.y);
      } else {
        ctx.fillStyle = theme.cubeShaftDown;
        ctx.fillText('▼', pt.x, pt.y);
      }
    }
    ctx.restore();

    // 6. Entities on this slice
    const markerR = Math.max(4, Math.min(13, scale * bp.layerSpacing * 0.28));

    if (gCtx.chalkSet && gCtx.chalkSet.size > 0) {
      gCtx.chalkSet.forEach((cid) => {
        if (gCtx.fogEnabled && gCtx.fogState(cid) === 0) return;
        const pt = cellCenterOnSlice(cid);
        if (pt) drawChalkDiamond2D(ctx, pt.x, pt.y, markerR * 0.9, theme.isLight);
      });
    }

    if (gCtx.echoHint) {
      if (player && player.active && playerCell >= 0) {
        const pp = cellCenterOnSlice(playerCell);
        if (pp) drawEchoRing(ctx, pp.x, pp.y, markerR * 1.1, pulse, theme.isLight, true);
      }
      const np = cellCenterOnSlice(gCtx.echoHint.nextCell);
      if (np) drawEchoRing(ctx, np.x, np.y, markerR * 1.0, pulse, theme.isLight, false);
    }

    if (gCtx.sealedSet && gCtx.sealedSet.size > 0) {
      gCtx.sealedSet.forEach((cid) => {
        if (gCtx.fogEnabled && gCtx.fogState(cid) === 0) return;
        const pt = cellCenterOnSlice(cid);
        if (pt) drawSealedMark(ctx, pt.x, pt.y, Math.max(4, markerR * 0.95), 0.78, theme.isLight);
      });
    }

    const showStartSlice = playerActive
      ? (((player.moves || 0) > 0 || solutionPreview) && startCell !== playerCell)
      : solutionPreview;
    const showGoalSlice = playerActive ? !goalHidden : solutionPreview;
    const startPt = showStartSlice ? cellCenterOnSlice(startCell) : null;
    if (startPt && (!gCtx.fogEnabled || gCtx.fogState(startCell) > 0)) {
      drawStartMarker2D(ctx, startPt.x, startPt.y, markerR * 1.0, theme.isLight, (gCtx.fogEnabled ? gCtx.fogCellFactor(startCell) : 1) * (playerActive ? 0.82 : 0.96));
    }

    const goalPt = showGoalSlice ? cellCenterOnSlice(goalCell) : null;
    if (goalPt && (!gCtx.fogEnabled || gCtx.fogState(goalCell) > 0)) {
      drawGoalDiamond2D(ctx, goalPt.x, goalPt.y, markerR * 1.1, playerActive && gCtx.goalLocked, theme.isLight, gCtx.fogEnabled ? Math.max(0.45, gCtx.fogCellFactor(goalCell)) : 1);
    } else if (showGoalSlice && goalCell >= 0 && goalCell < total) {
      const gz = Math.floor(goalCell / layerCells);
      ctx.save();
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = (playerActive && gCtx.goalLocked) ? 'rgba(148, 163, 184, 0.85)' : (theme.isLight ? '#92400e' : 'rgba(251, 191, 36, 0.82)');
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`◆ Goal ${gz > sliceIdx ? '▲' : '▼'} Z${gz}`, ox + drawW, Math.max(4, oy - headerH));
      ctx.restore();
    }

    gCtx.waystoneCells.forEach((cid) => {
      const f = gCtx.fogEntityFactor(cid);
      if (gCtx.fogEnabled && f <= 0.01) return;
      const pt = cellCenterOnSlice(cid);
      if (!pt) return;
      ctx.save();
      ctx.globalAlpha = f;
      drawWaystoneDiamond2D(ctx, pt.x, pt.y, markerR * 0.95, pulse, theme.isLight);
      ctx.restore();
    });

    potionCells.forEach((cid) => {
      const f = gCtx.fogEntityFactor(cid);
      if (gCtx.fogEnabled && f <= 0.01) return;
      const pt = cellCenterOnSlice(cid);
      if (!pt) return;
      const r = Math.max(4, markerR * 0.85);
      ctx.save();
      ctx.globalAlpha = f;
      ctx.fillStyle = '#10b981';
      ctx.fillRect(pt.x - r, pt.y - r, r * 2, r * 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.max(8, Math.round(r * 1.8))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', pt.x, pt.y + 0.5);
      ctx.restore();
    });

    enemyByCell.forEach((enemy, cid) => {
      const f = gCtx.fogEntityFactor(cid);
      if (gCtx.fogEnabled && f <= 0.01) return;
      const pt = cellCenterOnSlice(cid);
      if (!pt) return;
      const kind = getEnemyKind(enemy);
      if (kind === 'guardian') {
        drawGuardianCrest3D(ctx, { sx: pt.x, sy: pt.y }, Math.max(6, markerR * 1.35), pulse, Boolean(enemy && enemy.chargeTelegraph), f, theme);
        return;
      }
      const r = Math.max(4, markerR * (kind === 'brute' ? 1.05 : 0.85));
      ctx.save();
      ctx.globalAlpha = f;
      ctx.fillStyle = kind === 'brute' ? '#c026d3' : kind === 'stalker' ? '#f43f5e' : '#ef4444';
      ctx.strokeStyle = kind === 'stalker' ? (theme.isLight ? '#92400e' : '#fbbf24') : (theme.isLight ? 'rgba(44,34,24,0.65)' : 'rgba(255,255,255,0.75)');
      ctx.lineWidth = kind === 'stalker' ? 1.6 : 1.1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    if (gCtx.ghostCell != null) {
      const gp = cellCenterOnSlice(gCtx.ghostCell);
      if (gp) drawGhostOrb(ctx, gp.x, gp.y, Math.max(4, markerR * 0.85), pulse, theme.isLight);
    }

    if (player && player.active && playerCell >= 0) {
      const pt = cellCenterOnSlice(playerCell);
      if (pt) {
        const r = Math.max(5, markerR);
        ctx.save();
        ctx.fillStyle = player.solved ? '#34d399' : player.defeated ? '#64748b' : theme.active;
        ctx.strokeStyle = theme.isLight ? '#2c2218' : '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ── 2D Cross-Section Slice Renderer (Contract B) ──────────────────────────
  function renderSlice2D(ctx, cssW, cssH, appState, viewState, rawTheme) {
    if (!ctx || !appState || !viewState) return;
    if (isPoly3D(appState)) {
      renderPolySlice2D(ctx, cssW, cssH, appState, viewState, rawTheme);
      return;
    }
    const theme = resolveTheme(rawTheme);
    const { w, h, d } = getDims(appState);
    const total = w * h * d;
    const walls3d = appState.walls3d;
    const maze = appState.maze || {};
    const cube3d = maze.cube3d || {};
    const player = appState.player || null;
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);

    const axis = (viewState.sliceAxis === 'x' || viewState.sliceAxis === 'y') ? viewState.sliceAxis : 'z';
    const maxIdx = axis === 'z' ? d - 1 : axis === 'y' ? h - 1 : w - 1;
    const sliceIdx = clamp(Math.round(viewState.sliceIndex || 0), 0, maxIdx);

    const cols = axis === 'x' ? h : w;
    const rows = axis === 'z' ? h : d;

    const pad = 16;
    const headerH = 18;
    const availW = Math.max(20, cssW - pad * 2);
    const availH = Math.max(20, cssH - pad * 2 - headerH);
    const cellSize = Math.floor(Math.min(availW / cols, availH / rows));
    const gridW = cellSize * cols;
    const gridH = cellSize * rows;
    const ox = Math.floor((cssW - gridW) * 0.5);
    const oy = Math.floor((cssH - gridH + headerH) * 0.5);

    viewState.sliceTransform = { axis, index: sliceIdx, ox, oy, cellSize, cols, rows, w, h, d };

    ctx.clearRect(0, 0, cssW, cssH);

    // Slice header label
    ctx.save();
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = theme.cubeText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${axis.toUpperCase()} = ${sliceIdx} / ${maxIdx}`, ox, Math.max(4, oy - headerH));
    ctx.restore();

    const toCell = (col, row) => {
      let x, y, z;
      if (axis === 'z') { x = col; y = row; z = sliceIdx; }
      else if (axis === 'y') { x = col; y = sliceIdx; z = d - 1 - row; }
      else { x = sliceIdx; y = col; z = d - 1 - row; }
      if (x < 0 || x >= w || y < 0 || y >= h || z < 0 || z >= d) return -1;
      return coordToCell(x, y, z, w, h);
    };

    const playerActive = Boolean(player && player.active);
    const goalHidden = Boolean(player && player.goalHidden);
    const startCell = (player && player.startCell != null) ? player.startCell
      : (cube3d.startCell != null ? cube3d.startCell : 0);
    const goalCell = (player && player.goalCell != null) ? player.goalCell
      : (cube3d.goalCell != null ? cube3d.goalCell : total - 1);
    const playerCell = (playerActive && player.posCell != null && player.posCell >= 0)
      ? player.posCell : -1;

    const floorRgb = parseHexToRgb(theme.cubeFloor);
    const wallStroke = theme.wall;
    const gridStroke = rgbStr(parseHexToRgb(theme.cubeFrame), 0.25);
    const gCtx = getGamificationCtx(appState);
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);

    // 1. Cell fills
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cid = toCell(col, row);
        if (cid < 0) continue;
        const rx = ox + col * cellSize;
        const ry = oy + row * cellSize;
        const fState = gCtx.fogState(cid);

        ctx.fillStyle = rgbStr(floorRgb, 0.72);
        ctx.fillRect(rx, ry, cellSize, cellSize);

        const hm = getHeatmapTint(appState, cid, theme.isLight);
        if (hm) {
          ctx.fillStyle = rgbStr(hm, 0.45);
          ctx.fillRect(rx, ry, cellSize, cellSize);
        }

        const zt = getZoneTint(appState, cid);
        if (zt) {
          ctx.fillStyle = rgbStr(zt.rgb, zt.dimmed ? 0.10 : zt.focused ? 0.74 : 0.48);
          ctx.fillRect(rx, ry, cellSize, cellSize);
          if (zt.focused) {
            ctx.strokeStyle = rgbStr(zt.rgb, 0.98);
            ctx.lineWidth = 1.6;
            ctx.strokeRect(rx + 1, ry + 1, Math.max(0, cellSize - 2), Math.max(0, cellSize - 2));
          }
        } else if (visitedSet.has(cid)) {
          ctx.fillStyle = 'rgba(251, 146, 60, 0.22)';
          ctx.fillRect(rx, ry, cellSize, cellSize);
        }

        if (viewState.hoverTargetCell === cid) {
          ctx.fillStyle = rgbStr(parseHexToRgb(theme.active), 0.34);
          ctx.fillRect(rx, ry, cellSize, cellSize);
        }

        if (gCtx.fogEnabled && fState < 2) {
          ctx.fillStyle = fState === 0
            ? (theme.isLight ? 'rgba(214, 198, 172, 0.86)' : 'rgba(9, 13, 24, 0.84)')
            : (theme.isLight ? 'rgba(214, 198, 172, 0.50)' : 'rgba(9, 13, 24, 0.55)');
          ctx.fillRect(rx, ry, cellSize, cellSize);
        }

        ctx.strokeStyle = gridStroke;
        ctx.lineWidth = 0.6;
        ctx.strokeRect(rx, ry, cellSize, cellSize);
      }
    }

    // Helper: screen center of cell if on this slice
    const cellToSliceCenter = (cid) => {
      if (cid < 0 || cid >= total) return null;
      const c = cellToCoord(cid, w, h);
      let col, row;
      if (axis === 'z') { if (c.z !== sliceIdx) return null; col = c.x; row = c.y; }
      else if (axis === 'y') { if (c.y !== sliceIdx) return null; col = c.x; row = d - 1 - c.z; }
      else { if (c.x !== sliceIdx) return null; col = c.y; row = d - 1 - c.z; }
      return {
        x: ox + (col + 0.5) * cellSize,
        y: oy + (row + 0.5) * cellSize,
      };
    };

    // 2. BFS solution segment on this slice
    const optimal = cube3d.optimalCells;
    const solutionPreview = Boolean(appState.showSolution && Array.isArray(optimal) && optimal.length >= 2);
    if (solutionPreview) {
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(4, 120, 87, 0.88)' : 'rgba(52, 211, 153, 0.88)';
      ctx.lineWidth = clamp(cellSize * 0.14, 2.0, 4.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 1; i < optimal.length; i++) {
        const a = cellToSliceCenter(optimal[i - 1]);
        const b = cellToSliceCenter(optimal[i]);
        if (a && b && areNeighbors3D(optimal[i - 1], optimal[i], w, h)) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. Breadcrumb segment on this slice
    if (visitedOrder.length >= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
      ctx.lineWidth = Math.max(1.5, cellSize * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 1; i < visitedOrder.length; i++) {
        const a = cellToSliceCenter(visitedOrder[i - 1]);
        const b = cellToSliceCenter(visitedOrder[i]);
        if (a && b && areNeighbors3D(visitedOrder[i - 1], visitedOrder[i], w, h)) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3b. Route comparison optimal tour on this slice
    if (gCtx.compareRouteCells) {
      const tour = gCtx.compareRouteCells;
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.90)' : 'rgba(52, 211, 153, 0.90)';
      ctx.lineWidth = Math.max(2, cellSize * 0.13);
      ctx.lineCap = 'round';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let i = 1; i < tour.length; i++) {
        const a = cellToSliceCenter(tour[i - 1]);
        const b = cellToSliceCenter(tour[i]);
        if (a && b && areNeighbors3D(tour[i - 1], tour[i], w, h)) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Vertical shaft glyphs & walls
    ctx.save();
    ctx.strokeStyle = wallStroke;
    ctx.lineWidth = Math.max(1.5, Math.min(3, cellSize * 0.08));
    ctx.lineCap = 'square';
    ctx.font = `700 ${Math.max(8, Math.round(cellSize * 0.42))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cid = toCell(col, row);
        if (cid < 0) continue;
        const fState = gCtx.fogState(cid);
        if (gCtx.fogEnabled && fState === 0) continue;
        const rx = ox + col * cellSize;
        const ry = oy + row * cellSize;
        const mask = walls3d ? walls3d[cid] : 63;
        ctx.globalAlpha = fState === 1 ? 0.45 : 1.0;

        // Walls
        let wTop, wRight, wBottom, wLeft;
        if (axis === 'z') {
          wTop = (mask & WALL3_NORTH) !== 0;
          wRight = (mask & WALL3_EAST) !== 0;
          wBottom = (mask & WALL3_SOUTH) !== 0;
          wLeft = (mask & WALL3_WEST) !== 0;
        } else if (axis === 'y') {
          wTop = (mask & WALL3_UP) !== 0;
          wRight = (mask & WALL3_EAST) !== 0;
          wBottom = (mask & WALL3_DOWN) !== 0;
          wLeft = (mask & WALL3_WEST) !== 0;
        } else {
          wTop = (mask & WALL3_UP) !== 0;
          wRight = (mask & WALL3_SOUTH) !== 0;
          wBottom = (mask & WALL3_DOWN) !== 0;
          wLeft = (mask & WALL3_NORTH) !== 0;
        }

        ctx.beginPath();
        if (wTop) { ctx.moveTo(rx, ry); ctx.lineTo(rx + cellSize, ry); }
        if (wRight) { ctx.moveTo(rx + cellSize, ry); ctx.lineTo(rx + cellSize, ry + cellSize); }
        if (wBottom) { ctx.moveTo(rx, ry + cellSize); ctx.lineTo(rx + cellSize, ry + cellSize); }
        if (wLeft) { ctx.moveTo(rx, ry); ctx.lineTo(rx, ry + cellSize); }
        ctx.stroke();

        // Shaft glyphs (▲ up only, ▼ down only, ◆ both)
        const hasPos = axis === 'z' ? (mask & WALL3_UP) === 0
          : axis === 'y' ? (mask & WALL3_SOUTH) === 0 : (mask & WALL3_EAST) === 0;
        const hasNeg = axis === 'z' ? (mask & WALL3_DOWN) === 0
          : axis === 'y' ? (mask & WALL3_NORTH) === 0 : (mask & WALL3_WEST) === 0;

        if (hasPos || hasNeg) {
          const cx = rx + cellSize * 0.5;
          const cy = ry + cellSize * 0.5;
          if (hasPos && hasNeg) {
            ctx.fillStyle = theme.isLight ? '#0369a1' : '#7dd3fc';
            ctx.fillText('◆', cx, cy);
          } else if (hasPos) {
            ctx.fillStyle = theme.cubeShaftUp;
            ctx.fillText('▲', cx, cy);
          } else {
            ctx.fillStyle = theme.cubeShaftDown;
            ctx.fillText('▼', cx, cy);
          }
        }
      }
    }
    ctx.restore();

    // 5. Entities on this slice
    if (gCtx.chalkSet && gCtx.chalkSet.size > 0) {
      gCtx.chalkSet.forEach((cid) => {
        if (gCtx.fogEnabled && gCtx.fogState(cid) === 0) return;
        const pt = cellToSliceCenter(cid);
        if (pt) drawChalkDiamond2D(ctx, pt.x, pt.y, cellSize * 0.26, theme.isLight);
      });
    }

    if (gCtx.echoHint) {
      if (player && player.active && playerCell >= 0) {
        const pp = cellToSliceCenter(playerCell);
        if (pp) drawEchoRing(ctx, pp.x, pp.y, cellSize * 0.34, pulse, theme.isLight, true);
      }
      const np = cellToSliceCenter(gCtx.echoHint.nextCell);
      if (np) drawEchoRing(ctx, np.x, np.y, cellSize * 0.30, pulse, theme.isLight, false);
    }

    if (gCtx.sealedSet && gCtx.sealedSet.size > 0) {
      gCtx.sealedSet.forEach((cid) => {
        if (gCtx.fogEnabled && gCtx.fogState(cid) === 0) return;
        const pt = cellToSliceCenter(cid);
        if (pt) drawSealedMark(ctx, pt.x, pt.y, Math.max(4, cellSize * 0.30), 0.78, theme.isLight);
      });
    }

    const showStartSlice = playerActive
      ? (((player.moves || 0) > 0 || solutionPreview) && startCell !== playerCell)
      : solutionPreview;
    const showGoalSlice = playerActive ? !goalHidden : solutionPreview;
    const startPt = showStartSlice ? cellToSliceCenter(startCell) : null;
    if (startPt && (!gCtx.fogEnabled || gCtx.fogState(startCell) > 0)) {
      drawStartMarker2D(ctx, startPt.x, startPt.y, cellSize * 0.30, theme.isLight, (gCtx.fogEnabled ? gCtx.fogCellFactor(startCell) : 1) * (playerActive ? 0.82 : 0.96));
    }

    const goalPt = showGoalSlice ? cellToSliceCenter(goalCell) : null;
    if (goalPt && (!gCtx.fogEnabled || gCtx.fogState(goalCell) > 0)) {
      drawGoalDiamond2D(ctx, goalPt.x, goalPt.y, cellSize * 0.34, playerActive && gCtx.goalLocked, theme.isLight, gCtx.fogEnabled ? Math.max(0.45, gCtx.fogCellFactor(goalCell)) : 1);
    } else if (showGoalSlice && goalCell >= 0 && goalCell < total) {
      // Faint arrow indicating Goal is on another slice
      const gc = cellToCoord(goalCell, w, h);
      const gAxis = axis === 'z' ? gc.z : axis === 'y' ? gc.y : gc.x;
      ctx.save();
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = (playerActive && gCtx.goalLocked) ? 'rgba(148, 163, 184, 0.85)' : (theme.isLight ? '#92400e' : 'rgba(251, 191, 36, 0.82)');
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`◆ Goal ${gAxis > sliceIdx ? '▲' : '▼'} ${axis.toUpperCase()}${gAxis}`, ox + gridW, Math.max(4, oy - headerH));
      ctx.restore();
    }

    gCtx.waystoneCells.forEach((cid) => {
      const f = gCtx.fogEntityFactor(cid);
      if (gCtx.fogEnabled && f <= 0.01) return;
      const pt = cellToSliceCenter(cid);
      if (!pt) return;
      ctx.save();
      ctx.globalAlpha = f;
      drawWaystoneDiamond2D(ctx, pt.x, pt.y, Math.max(4, cellSize * 0.28), pulse, theme.isLight);
      ctx.restore();
    });

    potionCells.forEach((cid) => {
      const f = gCtx.fogEntityFactor(cid);
      if (gCtx.fogEnabled && f <= 0.01) return;
      const pt = cellToSliceCenter(cid);
      if (!pt) return;
      const r = Math.max(4, cellSize * 0.24);
      ctx.save();
      ctx.globalAlpha = f;
      ctx.fillStyle = '#10b981';
      ctx.fillRect(pt.x - r, pt.y - r, r * 2, r * 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.max(8, Math.round(r * 1.8))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', pt.x, pt.y + 0.5);
      ctx.restore();
    });

    enemyByCell.forEach((enemy, cid) => {
      const f = gCtx.fogEntityFactor(cid);
      if (gCtx.fogEnabled && f <= 0.01) return;
      const pt = cellToSliceCenter(cid);
      if (!pt) return;
      const kind = getEnemyKind(enemy);
      if (kind === 'guardian') {
        drawGuardianCrest3D(ctx, { sx: pt.x, sy: pt.y }, Math.max(6, cellSize * 0.38), pulse, Boolean(enemy && enemy.chargeTelegraph), f, theme);
        return;
      }
      const r = Math.max(4, cellSize * (kind === 'brute' ? 0.30 : 0.24));
      ctx.save();
      ctx.globalAlpha = f;
      ctx.fillStyle = kind === 'brute' ? '#c026d3' : kind === 'stalker' ? '#f43f5e' : '#ef4444';
      ctx.strokeStyle = kind === 'stalker' ? (theme.isLight ? '#92400e' : '#fbbf24') : (theme.isLight ? 'rgba(44,34,24,0.65)' : 'rgba(255,255,255,0.75)');
      ctx.lineWidth = kind === 'stalker' ? 1.6 : 1.1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    if (gCtx.ghostCell != null) {
      const gp = cellToSliceCenter(gCtx.ghostCell);
      if (gp) drawGhostOrb(ctx, gp.x, gp.y, Math.max(4, cellSize * 0.24), pulse, theme.isLight);
    }

    if (player && player.active && playerCell >= 0) {
      const pt = cellToSliceCenter(playerCell);
      if (pt) {
        const r = Math.max(5, cellSize * 0.28);
        ctx.save();
        ctx.fillStyle = player.solved ? '#34d399' : player.defeated ? '#64748b' : theme.active;
        ctx.strokeStyle = theme.isLight ? '#2c2218' : '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ── Hit testing (Contract B) ──────────────────────────────────────────────
  function hitTest3D(canvasX, canvasY, viewState) {
    if (!viewState || !Array.isArray(viewState.hitTargets3D)) return -1;
    let bestCell = -1;
    let bestScore = Infinity;
    for (let i = 0; i < viewState.hitTargets3D.length; i++) {
      const t = viewState.hitTargets3D[i];
      const dx = canvasX - t.sx;
      const dy = canvasY - t.sy;
      const distSq = dx * dx + dy * dy;
      const rSq = t.radius * t.radius;
      if (distSq <= rSq) {
        const score = Math.sqrt(distSq) - (t.camZ || 0) * 0.05;
        if (score < bestScore) {
          bestScore = score;
          bestCell = t.cellId;
        }
      }
    }
    return bestCell;
  }

  function hitTestSlice2D(canvasX, canvasY, appState, viewState) {
    if (!viewState || !viewState.sliceTransform) return -1;
    const tf = viewState.sliceTransform;
    if (tf.isPoly) {
      if (!tf.bp || !Array.isArray(tf.bp.cells) || !tf.scale || tf.scale <= 0) return -1;
      const dims = appState ? getDims(appState) : { d: Infinity };
      if (tf.index < 0 || tf.index >= dims.d) return -1;
      const px = (canvasX - tf.ox) / tf.scale;
      const py = (canvasY - tf.oy) / tf.scale;
      for (let b = 0; b < tf.layerCells; b++) {
        const cell = tf.bp.cells[b];
        if (cell && pointInPoly(px, py, cell.vertices)) {
          return tf.index * tf.layerCells + b;
        }
      }
      return -1;
    }
    if (!tf.cellSize || tf.cellSize <= 0) return -1;
    const col = Math.floor((canvasX - tf.ox) / tf.cellSize);
    const row = Math.floor((canvasY - tf.oy) / tf.cellSize);
    if (col < 0 || col >= tf.cols || row < 0 || row >= tf.rows) return -1;

    const dims = appState ? getDims(appState) : { w: tf.w, h: tf.h, d: tf.d };
    let x, y, z;
    if (tf.axis === 'z') { x = col; y = row; z = tf.index; }
    else if (tf.axis === 'y') { x = col; y = tf.index; z = dims.d - 1 - row; }
    else { x = tf.index; y = col; z = dims.d - 1 - row; }

    if (x < 0 || x >= dims.w || y < 0 || y >= dims.h || z < 0 || z >= dims.d) return -1;
    return coordToCell(x, y, z, dims.w, dims.h);
  }

  // ── Canvas pointer/wheel/dblclick interactions (Contract B) ───────────────
  function attachCanvasInteractions(canvas, isActiveFn, viewState, onRequestRender, onClickCell) {
    if (!canvas || !viewState) return function () {};

    const active = () => (typeof isActiveFn === 'function' ? !!isActiveFn() : true);
    const getPos = (evt) => {
      const rect = canvas.getBoundingClientRect();
      return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
    };

    const onPointerDown = (evt) => {
      if (!active()) return;
      if (evt.button !== 0 && evt.pointerType === 'mouse') return;
      const pos = getPos(evt);
      viewState.dragState = {
        pointerId: evt.pointerId,
        startX: pos.x,
        startY: pos.y,
        lastX: pos.x,
        lastY: pos.y,
        moved: false,
      };
      if (typeof canvas.setPointerCapture === 'function') {
        try { canvas.setPointerCapture(evt.pointerId); } catch (_) { /* ignore */ }
      }
    };

    const onPointerMove = (evt) => {
      if (!active()) return;
      const pos = getPos(evt);
      const ds = viewState.dragState;
      if (ds && ds.pointerId === evt.pointerId) {
        const totalDist = Math.hypot(pos.x - ds.startX, pos.y - ds.startY);
        if (totalDist >= 5) ds.moved = true;
        if (ds.moved) {
          const dx = pos.x - ds.lastX;
          const dy = pos.y - ds.lastY;
          viewState.yaw += dx * 0.009;
          viewState.pitch = clamp(viewState.pitch + dy * 0.008, -1.35, 1.48);
          viewState.targetYaw = viewState.yaw;
          viewState.targetPitch = viewState.pitch;
          if (typeof onRequestRender === 'function') onRequestRender();
        }
        ds.lastX = pos.x;
        ds.lastY = pos.y;
      } else {
        const hit = hitTest3D(pos.x, pos.y, viewState);
        if (hit !== viewState.hoverTargetCell) {
          viewState.hoverTargetCell = hit;
          canvas.style.cursor = hit >= 0 ? 'pointer' : 'grab';
          if (typeof onRequestRender === 'function') onRequestRender();
        }
      }
    };

    const onPointerUp = (evt) => {
      const ds = viewState.dragState;
      if (!ds || ds.pointerId !== evt.pointerId) return;
      const wasMoved = ds.moved;
      viewState.dragState = null;
      if (typeof canvas.releasePointerCapture === 'function') {
        try { canvas.releasePointerCapture(evt.pointerId); } catch (_) { /* ignore */ }
      }
      if (!active() || wasMoved) return;
      const pos = getPos(evt);
      const hit = hitTest3D(pos.x, pos.y, viewState);
      if (hit >= 0 && typeof onClickCell === 'function') {
        onClickCell(hit);
      }
    };

    const onPointerCancel = (evt) => {
      if (viewState.dragState && viewState.dragState.pointerId === evt.pointerId) {
        viewState.dragState = null;
        if (typeof canvas.releasePointerCapture === 'function') {
          try { canvas.releasePointerCapture(evt.pointerId); } catch (_) { /* ignore */ }
        }
      }
    };

    const onPointerLeave = () => {
      if (!viewState.dragState) {
        canvas.style.cursor = '';
      }
      if (viewState.hoverTargetCell !== -1) {
        viewState.hoverTargetCell = -1;
        if (typeof onRequestRender === 'function') onRequestRender();
      }
    };

    const onWheel = (evt) => {
      if (!active()) return;
      evt.preventDefault();
      const factor = evt.deltaY < 0 ? 1.1 : 1 / 1.1;
      const next = clamp((viewState.targetZoom || viewState.zoom || 1.0) * factor, 0.55, 2.2);
      viewState.zoom = next;
      viewState.targetZoom = next;
      if (typeof onRequestRender === 'function') onRequestRender();
    };

    const onDblClick = () => {
      if (!active()) return;
      setCameraPreset(viewState, 'reset', onRequestRender);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);

    return function detach() {
      cancelTransition(viewState);
      viewState.dragState = null;
      viewState.hoverTargetCell = -1;
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
    };
  }

  // ── Public API (Locked Contract B) ────────────────────────────────────────
  global.MinotaurCube3D = {
    WALL3_NORTH,
    WALL3_EAST,
    WALL3_SOUTH,
    WALL3_WEST,
    WALL3_UP,
    WALL3_DOWN,
    OPPOSITE_3D,
    createViewState,
    cancelTransition,
    setViewMode,
    setExplodeSpacing,
    setWireOpacity,
    setWireContrast,
    setCameraPreset,
    resolveCameraPlanarDirection,
    getPlanarButtonOrder,
    cellToCoord,
    coordToCell,
    getOpenNeighbors3D,
    getOpenPrismNeighbors3D,
    getOpenMeshNeighbors3D: getOpenPrismNeighbors3D,
    resolveScreenDirectionMove3D,
    isPoly3D,
    isMesh3D: isPoly3D,
    renderMain3D,
    renderSlice2D,
    hitTest3D,
    hitTestSlice2D,
    attachCanvasInteractions,
  };
})(typeof window !== 'undefined' ? window : globalThis);
