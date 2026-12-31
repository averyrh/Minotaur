(function (global) {
  'use strict';

  // ── 8-bit wall bitmask constants (Locked Contract A) ──────────────────────
  const WALL4_NORTH  = 1;   // dy = -1
  const WALL4_EAST   = 2;   // dx = +1
  const WALL4_SOUTH  = 4;   // dy = +1
  const WALL4_WEST   = 8;   // dx = -1
  const WALL4_UP     = 16;  // dz = +1
  const WALL4_DOWN   = 32;  // dz = -1
  const WALL4_FUTURE = 64;  // dt = +1 (+T)
  const WALL4_PAST   = 128; // dt = -1 (−T)

  const OPPOSITE_4D = {
    [WALL4_NORTH]:  WALL4_SOUTH,
    [WALL4_EAST]:   WALL4_WEST,
    [WALL4_SOUTH]:  WALL4_NORTH,
    [WALL4_WEST]:   WALL4_EAST,
    [WALL4_UP]:     WALL4_DOWN,
    [WALL4_DOWN]:   WALL4_UP,
    [WALL4_FUTURE]: WALL4_PAST,
    [WALL4_PAST]:   WALL4_FUTURE,
  };

  const DIRS_4D = [
    { dir: 'north',  dirBit: WALL4_NORTH,  dx:  0, dy: -1, dz:  0, dt:  0 },
    { dir: 'east',   dirBit: WALL4_EAST,   dx:  1, dy:  0, dz:  0, dt:  0 },
    { dir: 'south',  dirBit: WALL4_SOUTH,  dx:  0, dy:  1, dz:  0, dt:  0 },
    { dir: 'west',   dirBit: WALL4_WEST,   dx: -1, dy:  0, dz:  0, dt:  0 },
    { dir: 'up',     dirBit: WALL4_UP,     dx:  0, dy:  0, dz:  1, dt:  0 },
    { dir: 'down',   dirBit: WALL4_DOWN,   dx:  0, dy:  0, dz: -1, dt:  0 },
    { dir: 'future', dirBit: WALL4_FUTURE, dx:  0, dy:  0, dz:  0, dt:  1 },
    { dir: 'past',   dirBit: WALL4_PAST,   dx:  0, dy:  0, dz:  0, dt: -1 },
  ];

  const PLANAR_DIRS = [
    { dir: 'north', dx:  0, dy: -1 },
    { dir: 'east',  dx:  1, dy:  0 },
    { dir: 'south', dx:  0, dy:  1 },
    { dir: 'west',  dx: -1, dy:  0 },
  ];

  const DIR_VECTORS_4D = {
    north:  [ 0, -1,  0,  0],
    east:   [ 1,  0,  0,  0],
    south:  [ 0,  1,  0,  0],
    west:   [-1,  0,  0,  0],
    up:     [ 0,  0,  1,  0],
    down:   [ 0,  0, -1,  0],
    future: [ 0,  0,  0,  1],
    past:   [ 0,  0,  0, -1],
  };

  const DEFAULT_THEME = {
    isLight: false,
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
    hyperFuture: '#22d3ee',
    hyperPast: '#e879f9',
    hyperBridge: '#67e8f9',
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

  const VALID_VIEW_MODES = { morph: 1, gallery: 1, tesseract: 1 };
  const VALID_INNER_MODES = { nowalls: 1, walls: 1, exploded: 1 };
  const DEFAULT_WIRE_OPACITY = 0.75;

  function normalizeViewMode(mode) {
    if (mode === 'hyperslice') return 'morph';
    return VALID_VIEW_MODES[mode] ? mode : 'tesseract';
  }

  function normalizeInnerMode(mode) {
    if (mode === 'cutaway' || mode === 'xray') return 'nowalls';
    if (mode === 'slice') return 'walls';
    if (mode === 'exploded') return 'exploded';
    return VALID_INNER_MODES[mode] ? mode : 'nowalls';
  }

  const CAMERA_PRESETS = {
    iso:   { yaw: -0.62, pitch: 0.48, zoom: 1.0, rotXW: 0.35, rotYW: 0.22 },
    top:   { yaw:  0.0,  pitch: 1.42, zoom: 1.0, rotXW: 0.0,  rotYW: 0.0  },
    front: { yaw:  0.0,  pitch: 0.12, zoom: 1.0, rotXW: 0.28, rotYW: 0.0  },
    reset: { yaw: -0.62, pitch: 0.48, zoom: 1.0, rotXW: 0.35, rotYW: 0.22 },
  };

  // Spectral palette for timeline eras T0 .. T(sizeT-1)
  const ERA_PALETTE_DARK = [
    [129, 140, 248], // indigo
    [56,  189, 248], // sky/cyan
    [52,  211, 153], // emerald
    [251, 191, 36],  // amber
    [244, 114, 182], // pink/rose
  ];
  const ERA_PALETTE_LIGHT = [
    [67,  56,  202], // deep indigo
    [3,   105, 161], // deep cyan-blue
    [4,   120, 87],  // deep emerald
    [180, 83,  9],   // deep amber
    [190, 24,  93],  // deep rose
  ];

  // ── Math & color helpers ──────────────────────────────────────────────────
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    const u = clamp(t, 0, 1);
    return u * u * (3 - 2 * u);
  }

  function getWireOpacity(vs) {
    if (!vs || vs.wireOpacity == null || !Number.isFinite(vs.wireOpacity)) {
      return DEFAULT_WIRE_OPACITY;
    }
    return clamp(vs.wireOpacity, 0, 1);
  }

  function shapeWireVisibility(baseVis, u, hasPlayerFocus) {
    if (u <= 0.005) return 0;
    if (hasPlayerFocus) {
      const localScale = clamp(u / 0.60, 0, 1);
      const xrayMix = smoothstep((u - 0.60) / 0.40);
      return localScale * lerp(clamp(baseVis, 0, 1), 1.0, xrayMix);
    }
    return u;
  }

  function easeOutCubic(t) {
    const u = 1 - clamp(t, 0, 1);
    return 1 - u * u * u;
  }

  function resolveTheme(theme) {
    if (!theme) return DEFAULT_THEME;
    const isLight = !!theme.isLight;
    return {
      isLight,
      wall: theme.wall || DEFAULT_THEME.wall,
      active: theme.active || DEFAULT_THEME.active,
      erase: theme.erase || DEFAULT_THEME.erase,
      cubeFrame: theme.cubeFrame || (isLight ? 'rgba(71, 58, 42, 0.36)' : DEFAULT_THEME.cubeFrame),
      cubeFloor: theme.cubeFloor || (isLight ? 'rgba(214, 198, 172, 0.58)' : DEFAULT_THEME.cubeFloor),
      cubeWallPane: theme.cubeWallPane || (isLight ? 'rgba(120, 96, 68, 0.25)' : DEFAULT_THEME.cubeWallPane),
      cubeShaftUp: theme.cubeShaftUp || (isLight ? '#0284c7' : DEFAULT_THEME.cubeShaftUp),
      cubeShaftDown: theme.cubeShaftDown || (isLight ? '#7c3aed' : DEFAULT_THEME.cubeShaftDown),
      cubeText: theme.cubeText || (isLight ? '#2c2218' : DEFAULT_THEME.cubeText),
      cubeCorridorOutline: theme.cubeCorridorOutline || (isLight ? 'rgba(56, 44, 30, 0.62)' : DEFAULT_THEME.cubeCorridorOutline),
      hyperFuture: theme.hyperFuture || (isLight ? '#0891b2' : DEFAULT_THEME.hyperFuture),
      hyperPast: theme.hyperPast || (isLight ? '#c026d3' : DEFAULT_THEME.hyperPast),
      hyperBridge: theme.hyperBridge || (isLight ? '#0284c7' : DEFAULT_THEME.hyperBridge),
      stateColors: theme.stateColors || DEFAULT_THEME.stateColors,
      hpBarBg: theme.hpBarBg || DEFAULT_THEME.hpBarBg,
      hpBarBorder: theme.hpBarBorder || DEFAULT_THEME.hpBarBorder,
      playerLevelText: theme.playerLevelText || DEFAULT_THEME.playerLevelText,
    };
  }

  function getEraRgb(t, sizeT, isLight) {
    const pal = isLight ? ERA_PALETTE_LIGHT : ERA_PALETTE_DARK;
    if (sizeT <= 1) return pal[1];
    const u = clamp(t / Math.max(1, sizeT - 1), 0, 1) * (pal.length - 1);
    const i0 = Math.floor(u);
    const i1 = Math.min(pal.length - 1, i0 + 1);
    const f = u - i0;
    return [
      lerp(pal[i0][0], pal[i1][0], f),
      lerp(pal[i0][1], pal[i1][1], f),
      lerp(pal[i0][2], pal[i1][2], f),
    ];
  }

  function parseColorToRgb(col) {
    if (!col || typeof col !== 'string') return [148, 163, 184];
    const s = col.trim();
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

  function blendRgb(a, b, t) {
    return [
      lerp(a[0], b[0], t),
      lerp(a[1], b[1], t),
      lerp(a[2], b[2], t),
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
  function cellToCoord(cellId, w, h, d) {
    const layer = w * h;
    const cube = layer * d;
    const t = Math.floor(cellId / cube);
    const remT = cellId - t * cube;
    const z = Math.floor(remT / layer);
    const remZ = remT - z * layer;
    const y = Math.floor(remZ / w);
    const x = remZ - y * w;
    return { x, y, z, t };
  }

  function coordToCell(x, y, z, t, w, h, d) {
    return t * (w * h * d) + z * (w * h) + y * w + x;
  }

  function getOpenNeighbors4D(walls4d, w, h, d, sizeT, cellId) {
    const total = w * h * d * sizeT;
    const out = [];
    if (cellId < 0 || cellId >= total) {
      for (let i = 0; i < DIRS_4D.length; i++) {
        const info = DIRS_4D[i];
        out.push({ dir: info.dir, dirBit: info.dirBit, neighbor: -1, x: -1, y: -1, z: -1, t: -1, open: false });
      }
      return out;
    }
    const { x, y, z, t } = cellToCoord(cellId, w, h, d);
    const mask = walls4d ? walls4d[cellId] : 255;
    for (let i = 0; i < DIRS_4D.length; i++) {
      const info = DIRS_4D[i];
      const nx = x + info.dx;
      const ny = y + info.dy;
      const nz = z + info.dz;
      const nt = t + info.dt;
      const inBounds =
        nx >= 0 && nx < w &&
        ny >= 0 && ny < h &&
        nz >= 0 && nz < d &&
        nt >= 0 && nt < sizeT;
      if (!inBounds) {
        out.push({ dir: info.dir, dirBit: info.dirBit, neighbor: -1, x: nx, y: ny, z: nz, t: nt, open: false });
      } else {
        const nCell = coordToCell(nx, ny, nz, nt, w, h, d);
        const open = (mask & info.dirBit) === 0;
        out.push({ dir: info.dir, dirBit: info.dirBit, neighbor: nCell, x: nx, y: ny, z: nz, t: nt, open });
      }
    }
    return out;
  }

  // ── 4D Hyperplane Orientation Basis Table (SO(4), det = +1) ──────────────
  const PLANE_ORDER = ['xyz', 'tyz', 'xtz', 'xyt'];

  const HYPERPLANES = {
    xyz: {
      id: 'xyz', label: 'XYZ',
      uAxis: 0, vAxis: 1, wAxis: 2, hAxis: 3,
      uName: 'X', vName: 'Y', wName: 'Z', hName: 'T',
      uPosDir: 'east',   uNegDir: 'west',
      vPosDir: 'south',  vNegDir: 'north',
      wPosDir: 'up',     wNegDir: 'down',
      hPosDir: 'future', hNegDir: 'past',
      uPosBit: WALL4_EAST,   uNegBit: WALL4_WEST,
      vPosBit: WALL4_SOUTH,  vNegBit: WALL4_NORTH,
      wPosBit: WALL4_UP,     wNegBit: WALL4_DOWN,
      hPosBit: WALL4_FUTURE, hNegBit: WALL4_PAST,
      triad: ['E', 'S', 'Z+'],
      hPosLabel: 'Future', hNegLabel: 'Past',
      basis: [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, 0, 0, 1],
      ],
    },
    tyz: {
      id: 'tyz', label: 'TYZ',
      uAxis: 3, vAxis: 1, wAxis: 2, hAxis: 0,
      uName: 'T', vName: 'Y', wName: 'Z', hName: 'X',
      uPosDir: 'future', uNegDir: 'past',
      vPosDir: 'south',  vNegDir: 'north',
      wPosDir: 'up',     wNegDir: 'down',
      hPosDir: 'east',   hNegDir: 'west',
      uPosBit: WALL4_FUTURE, uNegBit: WALL4_PAST,
      vPosBit: WALL4_SOUTH,  vNegBit: WALL4_NORTH,
      wPosBit: WALL4_UP,     wNegBit: WALL4_DOWN,
      hPosBit: WALL4_EAST,   hNegBit: WALL4_WEST,
      triad: ['T+', 'S', 'Z+'],
      hPosLabel: 'East', hNegLabel: 'West',
      basis: [
        [ 0, 0, 0, 1],
        [ 0, 1, 0, 0],
        [ 0, 0, 1, 0],
        [-1, 0, 0, 0],
      ],
    },
    xtz: {
      id: 'xtz', label: 'XTZ',
      uAxis: 0, vAxis: 3, wAxis: 2, hAxis: 1,
      uName: 'X', vName: 'T', wName: 'Z', hName: 'Y',
      uPosDir: 'east',   uNegDir: 'west',
      vPosDir: 'future', vNegDir: 'past',
      wPosDir: 'up',     wNegDir: 'down',
      hPosDir: 'south',  hNegDir: 'north',
      uPosBit: WALL4_EAST,   uNegBit: WALL4_WEST,
      vPosBit: WALL4_FUTURE, vNegBit: WALL4_PAST,
      wPosBit: WALL4_UP,     wNegBit: WALL4_DOWN,
      hPosBit: WALL4_SOUTH,  hNegBit: WALL4_NORTH,
      triad: ['E', 'T+', 'Z+'],
      hPosLabel: 'South', hNegLabel: 'North',
      basis: [
        [1,  0, 0, 0],
        [0,  0, 0, 1],
        [0,  0, 1, 0],
        [0, -1, 0, 0],
      ],
    },
    xyt: {
      id: 'xyt', label: 'XYT',
      uAxis: 0, vAxis: 1, wAxis: 3, hAxis: 2,
      uName: 'X', vName: 'Y', wName: 'T', hName: 'Z',
      uPosDir: 'east',   uNegDir: 'west',
      vPosDir: 'south',  vNegDir: 'north',
      wPosDir: 'future', wNegDir: 'past',
      hPosDir: 'up',     hNegDir: 'down',
      uPosBit: WALL4_EAST,   uNegBit: WALL4_WEST,
      vPosBit: WALL4_SOUTH,  vNegBit: WALL4_NORTH,
      wPosBit: WALL4_FUTURE, wNegBit: WALL4_PAST,
      hPosBit: WALL4_UP,     hNegBit: WALL4_DOWN,
      triad: ['E', 'S', 'T+'],
      hPosLabel: 'Up', hNegLabel: 'Down',
      basis: [
        [1, 0,  0, 0],
        [0, 1,  0, 0],
        [0, 0,  0, 1],
        [0, 0, -1, 0],
      ],
    },
  };

  function matTranspose4(m) {
    const out = [[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) out[r][c] = m[c][r];
    }
    return out;
  }

  function matMul4(a, b) {
    const out = [[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        out[r][c] = a[r][0]*b[0][c] + a[r][1]*b[1][c] + a[r][2]*b[2][c] + a[r][3]*b[3][c];
      }
    }
    return out;
  }

  function matVec4(m, v) {
    return [
      m[0][0]*v[0] + m[0][1]*v[1] + m[0][2]*v[2] + m[0][3]*v[3],
      m[1][0]*v[0] + m[1][1]*v[1] + m[1][2]*v[2] + m[1][3]*v[3],
      m[2][0]*v[0] + m[2][1]*v[1] + m[2][2]*v[2] + m[2][3]*v[3],
      m[3][0]*v[0] + m[3][1]*v[1] + m[3][2]*v[2] + m[3][3]*v[3],
    ];
  }

  function dot4(a, b) {
    return a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];
  }

  function easeInOutCubic(t) {
    const u = clamp(t, 0, 1);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  }

  // Exact geodesic interpolation in SO(4) between two hyperplane basis matrices
  function interpolateBasis4D(bFrom, bTo, alpha) {
    if (alpha <= 0) return bFrom;
    if (alpha >= 1) return bTo;

    const R = matMul4(bTo, matTranspose4(bFrom));
    const fixed = [];
    const active = [];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(R[i][i] - 1) < 1e-6) fixed.push(i);
      else active.push(i);
    }

    if (active.length === 0) return bFrom;

    const Ra = [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];

    if (active.length === 2) {
      // Case 1: Simple 90° rotation in a single coordinate plane (a, b)
      const a = active[0];
      const b = active[1];
      const s = R[a][b] >= 0 ? 1 : -1;
      const theta = alpha * Math.PI * 0.5;
      const c = Math.cos(theta);
      const sn = Math.sin(theta);
      Ra[a][a] = c;
      Ra[b][b] = c;
      Ra[a][b] = s * sn;
      Ra[b][a] = -s * sn;
      return matMul4(Ra, bFrom);
    }

    if (active.length === 3) {
      // Case 2: Direct swap between two rotated hyperplanes — exact 120° SO(3) rotation
      const i0 = active[0], i1 = active[1], i2 = active[2];
      const R3 = [
        [R[i0][i0], R[i0][i1], R[i0][i2]],
        [R[i1][i0], R[i1][i1], R[i1][i2]],
        [R[i2][i0], R[i2][i1], R[i2][i2]],
      ];
      const trace = R3[0][0] + R3[1][1] + R3[2][2];
      const phi = Math.acos(clamp((trace - 1) * 0.5, -1, 1));
      const sinPhi = Math.sin(phi);
      if (Math.abs(sinPhi) < 1e-6) return bFrom;
      const inv2s = 1 / (2 * sinPhi);
      const kx = (R3[2][1] - R3[1][2]) * inv2s;
      const ky = (R3[0][2] - R3[2][0]) * inv2s;
      const kz = (R3[1][0] - R3[0][1]) * inv2s;

      const theta = alpha * phi;
      const s = Math.sin(theta);
      const omc = 1 - Math.cos(theta);

      // K = [[0,-kz,ky],[kz,0,-kx],[-ky,kx,0]], R3(theta) = I + s*K + omc*K^2
      const K = [
        [0, -kz, ky],
        [kz, 0, -kx],
        [-ky, kx, 0],
      ];
      const K2 = [
        [K[0][0]*K[0][0] + K[0][1]*K[1][0] + K[0][2]*K[2][0], K[0][0]*K[0][1] + K[0][1]*K[1][1] + K[0][2]*K[2][1], K[0][0]*K[0][2] + K[0][1]*K[1][2] + K[0][2]*K[2][2]],
        [K[1][0]*K[0][0] + K[1][1]*K[1][0] + K[1][2]*K[2][0], K[1][0]*K[0][1] + K[1][1]*K[1][1] + K[1][2]*K[2][1], K[1][0]*K[0][2] + K[1][1]*K[1][2] + K[1][2]*K[2][2]],
        [K[2][0]*K[0][0] + K[2][1]*K[1][0] + K[2][2]*K[2][0], K[2][0]*K[0][1] + K[2][1]*K[1][1] + K[2][2]*K[2][1], K[2][0]*K[0][2] + K[2][1]*K[1][2] + K[2][2]*K[2][2]],
      ];
      const idx = [i0, i1, i2];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          Ra[idx[r]][idx[c]] = (r === c ? 1 : 0) + s * K[r][c] + omc * K2[r][c];
        }
      }
      return matMul4(Ra, bFrom);
    }

    return bFrom;
  }

  function getPlaneInfo(vs) {
    const id = vs && vs.plane && HYPERPLANES[vs.plane] ? vs.plane : 'xyz';
    return HYPERPLANES[id];
  }

  function getPlaneDims(appState, planeOrId) {
    const { w, h, d, sizeT } = getDims(appState);
    const dims4 = [w, h, d, sizeT];
    const p = typeof planeOrId === 'string'
      ? (HYPERPLANES[planeOrId] || HYPERPLANES.xyz)
      : (planeOrId || HYPERPLANES.xyz);
    return {
      dimU: dims4[p.uAxis],
      dimV: dims4[p.vAxis],
      dimW: dims4[p.wAxis],
      dimH: dims4[p.hAxis],
      dims4,
      plane: p,
    };
  }

  function getPlaneDirections(vs) {
    const p = getPlaneInfo(vs);
    return {
      planar: getPlanarButtonOrder(vs),
      vertUp: p.wPosDir,
      vertDown: p.wNegDir,
      portalPos: p.hPosDir,
      portalNeg: p.hNegDir,
      plane: p,
    };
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
      rotXW: 0.35,
      rotYW: 0.22,
      targetRotXW: 0.35,
      targetRotYW: 0.22,
      zSpread: 1.0,
      targetZSpread: 1.0,
      explodeSpacing: 2.05,
      viewMode: 'tesseract',
      innerMode: 'nowalls',
      wireOpacity: DEFAULT_WIRE_OPACITY,
      userPickedMode: false,
      plane: 'xyz',
      fromPlane: 'xyz',
      planeSwapProgress: 1.0,
      swapAnchor: null,
      sliceH: 0,
      prevH: 0,
      sliceW: 0,
      morphH: 0.0,
      targetMorphH: 0.0,
      morphMaxH: 3,
      morphSweeping: false,
      morphSweepDir: 1,
      autoFollowH: true,
      autoFollowW: true,
      peekH: null,
      activeT: 0,
      prevT: 0,
      warpProgress: 1.0,
      warpDir: 0,
      autoFollowT: true,
      sliceZ: 0,
      autoFollowZ: true,
      ghostTemporal: false,
      peekT: null,
      showAllRifts: false,
      hoverTargetCell: -1,
      hitTargets4D: [],
      sliceTransform: null,
      dragState: null,
      rafId: null,
      _rafGen: 0,
    };
  }

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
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

  function cancelTransition(vs) {
    if (!vs) return;
    vs._rafGen = (vs._rafGen || 0) + 1;
    if (vs.rafId == null) return;
    if (vs._rafKind === 'timeout') {
      if (typeof global.clearTimeout === 'function') global.clearTimeout(vs.rafId);
    } else if (typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(vs.rafId);
    }
    vs.rafId = null;
    vs._rafKind = null;
  }

  function startTransition(vs, requestRender) {
    if (!vs) return;
    if (prefersReducedMotion() && !vs.morphSweeping) {
      cancelTransition(vs);
      vs.yaw = vs.targetYaw;
      vs.pitch = vs.targetPitch;
      vs.zoom = vs.targetZoom;
      vs.rotXW = vs.targetRotXW;
      vs.rotYW = vs.targetRotYW;
      vs.zSpread = vs.targetZSpread;
      vs.warpProgress = 1.0;
      vs.planeSwapProgress = 1.0;
      const maxH = Math.max(0, vs.morphMaxH || 0);
      if (vs.targetMorphH != null) {
        vs.targetMorphH = clamp(vs.targetMorphH, 0, maxH);
        vs.morphH = vs.targetMorphH;
      }
      if (typeof requestRender === 'function') requestRender();
      return;
    }
    if (vs.rafId != null) return;
    const useRaf = typeof global.requestAnimationFrame === 'function';
    const raf = useRaf
      ? global.requestAnimationFrame.bind(global)
      : (cb) => setTimeout(cb, 16);
    vs._rafKind = useRaf ? 'raf' : 'timeout';
    const myGen = (vs._rafGen = (vs._rafGen || 0) + 1);

    let lastTime = nowMs();

    const step = () => {
      const tNow = nowMs();
      const dt = Math.min(64, Math.max(8, tNow - lastTime));
      lastTime = tNow;
      const k = 1 - Math.exp(-0.0155 * dt);

      const dYaw = shortestAngleDelta(vs.yaw, vs.targetYaw);
      const dPitch = vs.targetPitch - vs.pitch;
      const dZoom = vs.targetZoom - vs.zoom;
      const dRotXW = vs.targetRotXW - vs.rotXW;
      const dRotYW = vs.targetRotYW - vs.rotYW;
      const dSpread = vs.targetZSpread - vs.zSpread;

      let moving = false;

      if (Math.abs(dYaw) > 0.002) { vs.yaw += dYaw * k; moving = true; }
      else vs.yaw = vs.targetYaw;

      if (Math.abs(dPitch) > 0.002) { vs.pitch += dPitch * k; moving = true; }
      else vs.pitch = vs.targetPitch;

      if (Math.abs(dZoom) > 0.002) { vs.zoom += dZoom * k; moving = true; }
      else vs.zoom = vs.targetZoom;

      if (Math.abs(dRotXW) > 0.002) { vs.rotXW += dRotXW * k; moving = true; }
      else vs.rotXW = vs.targetRotXW;

      if (Math.abs(dRotYW) > 0.002) { vs.rotYW += dRotYW * k; moving = true; }
      else vs.rotYW = vs.targetRotYW;

      if (Math.abs(dSpread) > 0.003) { vs.zSpread += dSpread * k; moving = true; }
      else vs.zSpread = vs.targetZSpread;

      if (vs.warpProgress < 1.0) {
        vs.warpProgress = Math.min(1.0, vs.warpProgress + dt / 260);
        if (vs.warpProgress < 1.0) moving = true;
      }

      if (vs.planeSwapProgress < 1.0) {
        vs.planeSwapProgress = Math.min(1.0, vs.planeSwapProgress + dt / 480);
        if (vs.planeSwapProgress < 1.0) moving = true;
      }

      const maxH = Math.max(0, vs.morphMaxH || 0);
      if (vs.morphSweeping && vs.viewMode === 'morph' && maxH > 0) {
        vs.morphH = clamp((vs.morphH || 0) + (vs.morphSweepDir || 1) * (dt / 1000) * 0.70, 0, maxH);
        if (vs.morphH >= maxH) {
          vs.morphH = maxH;
          vs.morphSweepDir = -1;
        } else if (vs.morphH <= 0) {
          vs.morphH = 0;
          vs.morphSweepDir = 1;
        }
        vs.targetMorphH = vs.morphH;
        const roundH = Math.round(vs.morphH);
        vs.sliceH = roundH;
        if (getPlaneInfo(vs).id === 'xyz') vs.activeT = roundH;
        moving = true;
      } else if (Math.abs(clamp(vs.targetMorphH || 0, 0, maxH) - clamp(vs.morphH || 0, 0, maxH)) > 0.002) {
        const tgt = clamp(vs.targetMorphH || 0, 0, maxH);
        vs.morphH = clamp((vs.morphH || 0) + (tgt - (vs.morphH || 0)) * k, 0, maxH);
        const roundH = Math.round(vs.morphH);
        vs.sliceH = roundH;
        if (getPlaneInfo(vs).id === 'xyz') vs.activeT = roundH;
        moving = true;
      } else if (vs.targetMorphH != null) {
        vs.targetMorphH = clamp(vs.targetMorphH, 0, maxH);
        vs.morphH = vs.targetMorphH;
      }

      if (typeof requestRender === 'function') requestRender();

      if (moving && vs._rafGen === myGen) {
        vs.rafId = raf(step);
      } else if (vs._rafGen === myGen) {
        vs.rafId = null;
        vs._rafKind = null;
      }
    };

    vs.rafId = raf(step);
  }

  function setViewMode(vs, mode, requestRender, userInitiated) {
    if (!vs) return;
    const next = normalizeViewMode(mode);
    vs.viewMode = next;
    const usesInner = (next === 'morph' || next === 'gallery');
    const spacing = Number.isFinite(vs.explodeSpacing) ? clamp(vs.explodeSpacing, 1.15, 3.60) : 2.05;
    vs.targetZSpread = (usesInner && normalizeInnerMode(vs.innerMode) === 'exploded') ? spacing : 1.0;
    if (next === 'morph') {
      const h = clamp((vs.sliceH != null ? vs.sliceH : vs.activeT) || 0, 0, Math.max(0, vs.morphMaxH || 0));
      vs.morphH = h;
      vs.targetMorphH = h;
    } else {
      vs.morphSweeping = false;
    }
    if (userInitiated === true) vs.userPickedMode = true;
    const reduced = prefersReducedMotion() && !vs.morphSweeping;
    startTransition(vs, requestRender);
    if (!reduced && typeof requestRender === 'function') requestRender();
  }

  function setExplodeSpacing(vs, spacing, requestRender) {
    if (!vs) return;
    const num = Number(spacing);
    const clamped = Number.isFinite(num) ? clamp(num, 1.15, 3.60) : 2.05;
    vs.explodeSpacing = clamped;
    const usesInner = (vs.viewMode === 'morph' || vs.viewMode === 'gallery');
    if (usesInner && normalizeInnerMode(vs.innerMode) === 'exploded') {
      vs.zSpread = clamped;
      vs.targetZSpread = clamped;
    }
    if (typeof requestRender === 'function') requestRender();
  }

  function setWireOpacity(vs, opacity, requestRender) {
    if (!vs) return;
    const num = Number(opacity);
    vs.wireOpacity = Number.isFinite(num) ? clamp(num, 0, 1) : DEFAULT_WIRE_OPACITY;
    if (typeof requestRender === 'function') requestRender();
  }

  function setMorphH(vs, val, maxH, immediate, requestRender) {
    if (!vs) return;
    vs.morphMaxH = Math.max(0, maxH || 0);
    const target = clamp(val, 0, vs.morphMaxH);
    vs.targetMorphH = target;
    if (immediate) vs.morphH = target;
    const roundH = Math.round(target);
    vs.sliceH = roundH;
    if (getPlaneInfo(vs).id === 'xyz') vs.activeT = roundH;
    const reduced = prefersReducedMotion() && !vs.morphSweeping;
    if (!immediate) startTransition(vs, requestRender);
    if ((immediate || !reduced) && typeof requestRender === 'function') requestRender();
  }

  function setMorphSweeping(vs, enabled, maxH, requestRender) {
    if (!vs) return;
    vs.morphMaxH = Math.max(0, maxH || 0);
    vs.morphSweeping = Boolean(enabled && vs.morphMaxH > 0);
    if (vs.morphSweeping) startTransition(vs, requestRender);
    if (typeof requestRender === 'function') requestRender();
  }

  function setInnerMode(vs, innerMode, requestRender) {
    if (!vs) return;
    const m = normalizeInnerMode(innerMode);
    vs.innerMode = m;
    const usesInner = (vs.viewMode === 'morph' || vs.viewMode === 'gallery');
    const spacing = Number.isFinite(vs.explodeSpacing) ? clamp(vs.explodeSpacing, 1.15, 3.60) : 2.05;
    vs.targetZSpread = (usesInner && m === 'exploded') ? spacing : 1.0;
    const reduced = prefersReducedMotion() && !vs.morphSweeping;
    startTransition(vs, requestRender);
    if (!reduced && typeof requestRender === 'function') requestRender();
  }

  function setSliceH(vs, nextH, requestRender) {
    if (!vs) return;
    const target = Math.max(0, Math.round(nextH));
    const cur = vs.sliceH != null ? vs.sliceH : vs.activeT;
    if (target === cur) return;
    vs.prevH = cur;
    vs.prevT = vs.activeT;
    vs.warpDir = target > cur ? 1 : -1;
    vs.sliceH = target;
    vs.targetMorphH = target;
    if (getPlaneInfo(vs).id === 'xyz') {
      vs.activeT = target;
    }
    vs.warpProgress = 0.0;
    const reduced = prefersReducedMotion() && !vs.morphSweeping;
    startTransition(vs, requestRender);
    if (!reduced && typeof requestRender === 'function') requestRender();
  }

  function setActiveT(vs, nextT, requestRender) {
    if (!vs) return;
    const target = Math.max(0, Math.round(nextT));
    if (target === vs.activeT && target === vs.sliceH) return;
    vs.prevT = vs.activeT;
    vs.prevH = vs.sliceH != null ? vs.sliceH : vs.activeT;
    vs.warpDir = target > vs.activeT ? 1 : -1;
    vs.activeT = target;
    if (getPlaneInfo(vs).id === 'xyz') {
      vs.sliceH = target;
      vs.targetMorphH = target;
    }
    vs.warpProgress = 0.0;
    const reduced = prefersReducedMotion() && !vs.morphSweeping;
    startTransition(vs, requestRender);
    if (!reduced && typeof requestRender === 'function') requestRender();
  }

  function setPlane(vs, nextPlaneId, appState, requestRender) {
    if (!vs || !HYPERPLANES[nextPlaneId]) return;
    const isPoly = isPoly4D(appState);
    if (isPoly) nextPlaneId = normalizePolyPlaneId(nextPlaneId);
    const curId = vs.plane && HYPERPLANES[vs.plane] ? (isPoly ? normalizePolyPlaneId(vs.plane) : vs.plane) : 'xyz';
    const effCurId = curId;
    if (nextPlaneId === effCurId) return;

    const oldP = HYPERPLANES[effCurId];
    const newP = HYPERPLANES[nextPlaneId];
    const { w, h, d, sizeT } = getDims(appState);
    const dims4 = [w, h, d, sizeT];

    // Anchor rotation pivot at player's 4D coord if active, else current slice coord + midpoints
    const player = appState && appState.player;
    let anchor;
    if (isPoly) {
      const info = getPoly4DInfo(appState);
      const newDimH = newP.id === 'xyt' ? info.depth : info.sizeT;
      const newDimW = newP.id === 'xyt' ? info.sizeT : info.depth;
      let nextH = clamp(vs.sliceH != null ? vs.sliceH : 0, 0, Math.max(0, newDimH - 1));
      let nextW = clamp(vs.sliceW != null ? vs.sliceW : 0, 0, Math.max(0, newDimW - 1));
      if (player && player.active && player.posCell != null && player.posCell >= 0 && player.posCell < info.total) {
        const pc = polyCellCoord(info, player.posCell);
        nextH = newP.id === 'xyt' ? pc.z : pc.t;
        nextW = newP.id === 'xyt' ? pc.t : pc.z;
      }
      vs.fromPlane = effCurId;
      vs.plane = nextPlaneId;
      vs.planeSwapProgress = 0.0;
      vs.swapAnchor = null;
      vs.sliceH = nextH;
      vs.sliceW = nextW;
      vs.morphMaxH = Math.max(0, newDimH - 1);
      vs.morphH = nextH;
      vs.targetMorphH = nextH;
      vs.prevH = nextH;
      vs.warpProgress = 1.0;
      if (newP.id === 'xyz') vs.activeT = nextH;
      if (newP.id === 'xyz') vs.sliceZ = nextW;
      vs.peekH = null;
      vs.peekT = null;
      const reduced = prefersReducedMotion() && !vs.morphSweeping;
      startTransition(vs, requestRender);
      if (!reduced && typeof requestRender === 'function') requestRender();
      return;
    } else if (player && player.active && player.posCell != null) {
      const c = cellToCoord(player.posCell, w, h, d);
      anchor = [c.x, c.y, c.z, c.t];
    } else {
      anchor = [
        Math.floor((w - 1) * 0.5),
        Math.floor((h - 1) * 0.5),
        Math.floor((d - 1) * 0.5),
        Math.floor((sizeT - 1) * 0.5),
      ];
      const curH = vs.sliceH != null ? vs.sliceH : vs.activeT;
      const curW = vs.sliceW != null ? vs.sliceW : vs.sliceZ;
      anchor[oldP.hAxis] = clamp(curH || 0, 0, dims4[oldP.hAxis] - 1);
      anchor[oldP.wAxis] = clamp(curW || 0, 0, dims4[oldP.wAxis] - 1);
    }

    vs.fromPlane = effCurId;
    vs.plane = nextPlaneId;
    vs.planeSwapProgress = 0.0;
    vs.swapAnchor = anchor.slice();
    vs.sliceH = clamp(anchor[newP.hAxis], 0, dims4[newP.hAxis] - 1);
    vs.sliceW = clamp(anchor[newP.wAxis], 0, dims4[newP.wAxis] - 1);
    vs.morphMaxH = Math.max(0, dims4[newP.hAxis] - 1);
    vs.morphH = vs.sliceH;
    vs.targetMorphH = vs.sliceH;
    vs.prevH = vs.sliceH;
    vs.warpProgress = 1.0;
    if (newP.id === 'xyz') vs.activeT = vs.sliceH;
    if (newP.wAxis === 2) vs.sliceZ = vs.sliceW;
    vs.peekH = null;
    vs.peekT = null;

    const reduced = prefersReducedMotion() && !vs.morphSweeping;
    startTransition(vs, requestRender);
    if (!reduced && typeof requestRender === 'function') requestRender();
  }

  function setCameraPreset(vs, preset, requestRender) {
    if (!vs) return;
    const p = CAMERA_PRESETS[preset] || CAMERA_PRESETS.iso;
    vs.targetYaw = p.yaw;
    vs.targetPitch = p.pitch;
    vs.targetZoom = p.zoom;
    vs.targetRotXW = p.rotXW;
    vs.targetRotYW = p.rotYW;
    const reduced = prefersReducedMotion() && !vs.morphSweeping;
    startTransition(vs, requestRender);
    if (!reduced && typeof requestRender === 'function') requestRender();
  }

  function resolveCameraPlanarDirection(vs, screenDir) {
    const yaw = vs ? vs.yaw : -0.62;
    const pitch = vs ? vs.pitch : 0.48;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const pitchSign = pitch < -0.05 ? -1 : 1;
    const p = getPlaneInfo(vs);

    let ux = 0, uy = -1;
    if (screenDir === 'east') { ux = 1; uy = 0; }
    else if (screenDir === 'south') { ux = 0; uy = 1; }
    else if (screenDir === 'west') { ux = -1; uy = 0; }

    const candidates = [
      { dir: p.vNegDir, dx:  0, dy: -1 },
      { dir: p.uPosDir, dx:  1, dy:  0 },
      { dir: p.vPosDir, dx:  0, dy:  1 },
      { dir: p.uNegDir, dx: -1, dy:  0 },
    ];

    let bestDir = p.vNegDir;
    let bestDot = -Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const vx = c.dx * cosY - c.dy * sinY;
      const vy = (c.dx * sinY + c.dy * cosY) * pitchSign;
      const dot = vx * ux + vy * uy;
      if (dot > bestDot) {
        bestDot = dot;
        bestDir = c.dir;
      }
    }
    return bestDir;
  }

  function getPlanarButtonOrder(vs) {
    return {
      up:    resolveCameraPlanarDirection(vs, 'north'),
      right: resolveCameraPlanarDirection(vs, 'east'),
      down:  resolveCameraPlanarDirection(vs, 'south'),
      left:  resolveCameraPlanarDirection(vs, 'west'),
    };
  }

  // ── AppState extraction helpers ───────────────────────────────────────────
  function getDims(appState) {
    const maze = appState && appState.maze;
    const h4 = maze && maze.hyper4d;
    const w = Math.max(1, (h4 && h4.width) || (maze && maze.width) || 1);
    const h = Math.max(1, (h4 && h4.height) || (maze && maze.height) || 1);
    const d = Math.max(1, (h4 && h4.depth) || (maze && maze.depth) || 1);
    const sizeT = Math.max(1, (h4 && h4.sizeT) || (maze && maze.sizeT) || 1);
    return { w, h, d, sizeT };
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

  function drawGuardianCrest4D(ctx, p, radius, pulse, chargeTelegraph, alpha, theme) {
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

  function drawSealedMark4D(ctx, x, y, r, alpha, isLight) {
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

  function drawEchoRiftChevron(ctx, fromPt, toPt, r, pulse, isLight) {
    if (!fromPt || !toPt) return;
    const dx = toPt.sx - fromPt.sx;
    const dy = toPt.sy - fromPt.sy;
    const len = Math.hypot(dx, dy);
    if (len < 2) return;
    const ang = Math.atan2(dy, dx);
    const dist = r * (1.28 + pulse * 0.22);
    const cx = fromPt.sx + Math.cos(ang) * dist;
    const cy = fromPt.sy + Math.sin(ang) * dist;
    const sz = Math.max(5, r * 0.58);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = isLight ? rgbStr([217, 119, 6], 0.92) : rgbStr([253, 186, 116], 0.95);
    ctx.strokeStyle = isLight ? 'rgba(120, 53, 15, 0.9)' : 'rgba(255, 251, 235, 0.95)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sz, 0);
    ctx.lineTo(-sz * 0.65, -sz * 0.62);
    ctx.lineTo(-sz * 0.28, 0);
    ctx.lineTo(-sz * 0.65, sz * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawTimeRibbon4D(ctx, visitedOrder, getPt, isLight) {
    if (!Array.isArray(visitedOrder) || visitedOrder.length < 2) return;
    const tail = visitedOrder.length > 12 ? visitedOrder.slice(visitedOrder.length - 12) : visitedOrder;
    const segCount = tail.length - 1;
    if (segCount < 1) return;
    const coolRgb = isLight ? [67, 56, 202] : [34, 211, 238];
    const warmRgb = isLight ? [217, 119, 6] : [251, 146, 60];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < segCount; i++) {
      const p0 = getPt(tail[i]);
      const p1 = getPt(tail[i + 1]);
      if (!p0 || !p1) continue;
      const t = (i + 1) / segCount;
      const col = blendRgb(coolRgb, warmRgb, t);
      const alpha = lerp(0.18, 0.88, t);
      const lw = lerp(1.6, 3.8, t);
      ctx.strokeStyle = rgbStr(col, alpha);
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // CRITICAL CHAOS ZONE RULE: maze.cellZones[cellId] is an integer zone index into maze.zones[zId].algorithmId
  function getZoneTint(appState, cellId) {
    if (!appState || !appState.showZones) return null;
    const maze = appState.maze;
    const zoneVisuals = appState.zoneVisuals;
    if (!maze || !maze.cellZones || !zoneVisuals || !zoneVisuals.colorByAlgo) return null;
    const raw = maze.cellZones[cellId];
    if (raw == null) return null;
    const algo = typeof raw === 'number' ? maze.zones?.[raw]?.algorithmId : raw;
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
    const h4 = maze && maze.hyper4d;
    const dists = h4 && h4.cellDistances;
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

  function getHighlightSet(appState) {
    const s = new Set();
    if (appState && Array.isArray(appState.highlightCells)) {
      for (let i = 0; i < appState.highlightCells.length; i++) s.add(appState.highlightCells[i]);
    }
    return s;
  }

  function getOptimalPath(appState) {
    const h4 = appState && appState.maze && appState.maze.hyper4d;
    return h4 && Array.isArray(h4.optimalCells) ? h4.optimalCells : [];
  }

  function getOptimalSet(optimalCells) {
    const s = new Set();
    for (let i = 0; i < optimalCells.length; i++) s.add(optimalCells[i]);
    return s;
  }

  function getStartGoal(appState, total) {
    const player = appState && appState.player;
    const h4 = appState && appState.maze && appState.maze.hyper4d;
    const startCell = (player && player.startCell != null) ? player.startCell
      : (h4 && h4.startCell != null ? h4.startCell : 0);
    const goalCell = (player && player.goalCell != null) ? player.goalCell
      : (h4 && h4.goalCell != null ? h4.goalCell : total - 1);
    return { startCell, goalCell };
  }

  function getStateRgb(theme, stateCode) {
    const col = theme.stateColors && theme.stateColors[stateCode];
    return parseColorToRgb(col || DEFAULT_THEME.stateColors[stateCode] || theme.wall);
  }

  function getBumpOffset(appState) {
    const bump = appState && appState.bump;
    if (!bump || !bump.dir || !bump.untilMs) return null;
    const now = Date.now();
    if (now >= bump.untilMs) return null;
    const v = DIR_VECTORS_4D[bump.dir];
    if (!v) return null;
    const k = clamp((bump.untilMs - now) / 180, 0, 1);
    const mag = Math.sin(k * Math.PI) * 0.24;
    return [v[0] * mag, v[1] * mag, v[2] * mag, v[3] * mag];
  }

  function getCombatFlashAlpha(appState) {
    const cf = appState && appState.combatFlash;
    if (!cf || !cf.untilMs) return { kind: null, alpha: 0 };
    const now = Date.now();
    if (now >= cf.untilMs) return { kind: null, alpha: 0 };
    return { kind: cf.kind || 'hit', alpha: clamp((cf.untilMs - now) / 260, 0, 1) };
  }

  function computeBfsDistances4D(walls4d, w, h, d, sizeT, startCell, maxRadius) {
    const dist = new Map();
    const total = w * h * d * sizeT;
    if (!walls4d || startCell < 0 || startCell >= total) return dist;
    const queue = [startCell];
    dist.set(startCell, 0);
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const cd = dist.get(cur);
      if (cd >= maxRadius) continue;
      const nb = getOpenNeighbors4D(walls4d, w, h, d, sizeT, cur);
      for (let i = 0; i < nb.length; i++) {
        if (nb[i].open && nb[i].neighbor >= 0 && !dist.has(nb[i].neighbor)) {
          dist.set(nb[i].neighbor, cd + 1);
          queue.push(nb[i].neighbor);
        }
      }
    }
    return dist;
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

    const perfNow = nowMs();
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
      if (!fogEnabled) return 2;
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

  function drawLockedOctahedron3D(ctx, proj, wx, wy, wz, r, alpha, isLight) {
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

  function drawChalkDiamond(ctx, x, y, r, isLight) {
    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(71, 85, 105, 0.72)' : 'rgba(241, 245, 249, 0.72)';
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
  function createProjector3D(cx, cy, boxW, boxH, w, h, d, vs, opts) {
    const yaw = vs.yaw;
    const pitch = vs.pitch;
    const zoom = clamp(vs.zoom || 1.0, 0.5, 2.2);
    const zSpread = (opts && opts.zSpread != null) ? opts.zSpread : (vs.zSpread || 1.0);
    const xOffset = (opts && opts.xOffset) || 0;
    const yOffset = (opts && opts.yOffset) || 0;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const span = Math.max(w, h, d * zSpread);
    const camDist = span * 2.65 + 6;
    const minDim = Math.min(boxW, boxH);
    const diag = Math.max(1.5, Math.sqrt(w * w + h * h + (d * zSpread) * (d * zSpread)) * 0.62);
    let scale = (minDim * ((opts && opts.fitRatio) || 0.66)) / diag;
    if (opts && opts.screensaverFit) {
      const halfW = Math.max(30, (opts.availHalfW != null ? opts.availHalfW : (boxW * 0.5 - Math.max(28, boxW * 0.045))));
      const halfH = Math.max(30, (opts.availHalfH != null ? opts.availHalfH : (boxH * 0.5 - Math.max(28, boxH * 0.045))));
      const isExploded = zSpread > 1.05 || (opts.innerMode === 'exploded');
      const rXY = Math.hypot(w * 0.5, h * 0.5) + (isExploded ? 0.55 : 0.25);
      const hz = d * 0.5 * zSpread + (opts.innerMode === 'walls' || isExploded ? 0.50 : 0.35);
      scale = computeSafeCylindricalScale(rXY, hz, camDist, halfW, halfH, 0.20, 0.60, pitch) * (opts.scaleMult || 1.0);
    }

    function projectWorld(wx, wy, wz) {
      const rx = wx * cosY - wy * sinY;
      const ry = wx * sinY + wy * cosY;
      const camX = rx;
      const camY = wz * cosP - ry * sinP;
      const camZ = wz * sinP + ry * cosP;
      const persp = camDist / Math.max(1.5, camDist - camZ);
      return {
        sx: cx + xOffset + camX * scale * zoom * persp,
        sy: cy + yOffset - camY * scale * zoom * persp,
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
      cx: cx + xOffset, cy: cy + yOffset,
      scale, zoom, camDist, zSpread, w, h, d,
      projectWorld, cellCenterWorld, projectCell,
    };
  }

  // ── 4D → 3D → 2D Tesseract Projection factory ─────────────────────────────
  function createProjector4D(cssW, cssH, w, h, d, sizeT, vs, opts) {
    const yaw = vs.yaw;
    const pitch = vs.pitch;
    const zoom = clamp(vs.zoom || 1.0, 0.5, 2.2);
    const rotXW = vs.rotXW || 0;
    const rotYW = vs.rotYW || 0;

    const cosXW = Math.cos(rotXW);
    const sinXW = Math.sin(rotXW);
    const cosYW = Math.cos(rotYW);
    const sinYW = Math.sin(rotYW);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const maxSpan = Math.max(w, h, d, sizeT, 2);
    const normScale = 2.0 / Math.max(1, maxSpan);
    const wCam = 3.8;
    const zCam = 5.4;
    const cx = cssW * 0.5;
    let cy = cssH * 0.53;
    let screenScale = Math.min(cssW, cssH) * 0.34;
    if (opts && opts.screensaverFit) {
      cy = cssH * 0.5;
      const marginX = Math.max(30, cssW * 0.05);
      const marginY = Math.max(30, cssH * 0.05);
      const halfAvail = Math.max(40, Math.min(cssW * 0.5 - marginX, cssH * 0.5 - marginY));
      const r4 = Math.hypot(w * 0.5 * normScale, h * 0.5 * normScale, d * 0.5 * normScale, sizeT * 0.5 * normScale);
      const r3 = r4 * wCam / Math.sqrt(Math.max(0.25, wCam * wCam - r4 * r4));
      const r2 = r3 * zCam / Math.sqrt(Math.max(0.25, zCam * zCam - r3 * r3));
      screenScale = halfAvail / Math.max(0.5, r2);
    }

    function projectWorld4D(wx, wy, wz, wt) {
      // Optional hyperplane basis rotation Q before XW/YW tesseract orbit
      let bx = wx, by = wy, bz = wz, bt = wt;
      if (vs.planeBasis) {
        const q = matVec4(vs.planeBasis, [wx, wy, wz, wt]);
        bx = q[0]; by = q[1]; bz = q[2]; bt = q[3];
      }

      // Normalize to roughly [-1, 1]^4
      const x0 = bx * normScale;
      const y0 = by * normScale;
      const z0 = bz * normScale;
      const t0 = bt * normScale;

      // Rotate in XW plane
      const x1 = x0 * cosXW - t0 * sinXW;
      const t1 = x0 * sinXW + t0 * cosXW;

      // Rotate in YW plane
      const y1 = y0 * cosYW - t1 * sinYW;
      const t2 = y0 * sinYW + t1 * cosYW;

      // Perspective 4D → 3D
      const p4 = wCam / Math.max(1.25, wCam - t2);
      const vx = x1 * p4;
      const vy = y1 * p4;
      const vz = z0 * p4;

      // Standard 3D orbit
      const rx = vx * cosY - vy * sinY;
      const ry = vx * sinY + vy * cosY;
      const camX = rx;
      const camY = vz * cosP - ry * sinP;
      const camZ = vz * sinP + ry * cosP;

      const p3 = zCam / Math.max(1.4, zCam - camZ);
      const totalPersp = p4 * p3;

      return {
        sx: cx + camX * screenScale * zoom * p3,
        sy: cy - camY * screenScale * zoom * p3,
        camX,
        camY,
        camZ,
        wDepth: t2,
        p4,
        p3,
        persp: totalPersp,
      };
    }

    function cellCenterWorld4D(x, y, z, t) {
      return [
        x + 0.5 - w * 0.5,
        y + 0.5 - h * 0.5,
        z + 0.5 - d * 0.5,
        t + 0.5 - sizeT * 0.5,
      ];
    }

    function projectCell4D(x, y, z, t) {
      return projectWorld4D(
        x + 0.5 - w * 0.5,
        y + 0.5 - h * 0.5,
        z + 0.5 - d * 0.5,
        t + 0.5 - sizeT * 0.5
      );
    }

    return {
      cx, cy, screenScale, zoom, normScale, w, h, d, sizeT,
      projectWorld4D, cellCenterWorld4D, projectCell4D,
    };
  }

  // ── Primitive Drawing Helpers ─────────────────────────────────────────────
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

  function drawShadedCube3D(ctx, proj, wx, wy, wz, rx, ry, rz, baseRgb, alpha, strokeColor, lineWidth) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.01) return null;

    const corners = [
      proj.projectWorld(wx - rx, wy - ry, wz - rz),
      proj.projectWorld(wx + rx, wy - ry, wz - rz),
      proj.projectWorld(wx + rx, wy + ry, wz - rz),
      proj.projectWorld(wx - rx, wy + ry, wz - rz),
      proj.projectWorld(wx - rx, wy - ry, wz + rz),
      proj.projectWorld(wx + rx, wy - ry, wz + rz),
      proj.projectWorld(wx + rx, wy + ry, wz + rz),
      proj.projectWorld(wx - rx, wy + ry, wz + rz),
    ];

    const faces = [
      { idx: [4, 5, 6, 7], shade: 1.18 },
      { idx: [0, 3, 2, 1], shade: 0.56 },
      { idx: [0, 1, 5, 4], shade: 0.88 },
      { idx: [2, 3, 7, 6], shade: 0.72 },
      { idx: [1, 2, 6, 5], shade: 0.98 },
      { idx: [3, 0, 4, 7], shade: 0.66 },
    ];
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      f.camZ = (corners[f.idx[0]].camZ + corners[f.idx[1]].camZ + corners[f.idx[2]].camZ + corners[f.idx[3]].camZ) * 0.25;
    }
    faces.sort((p, q) => p.camZ - q.camZ);

    const stroke = strokeColor || rgbStr(scaleRgb(baseRgb, 0.35), a * 0.7);
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      drawPolygon(
        ctx,
        [corners[f.idx[0]], corners[f.idx[1]], corners[f.idx[2]], corners[f.idx[3]]],
        rgbStr(scaleRgb(baseRgb, f.shade), a),
        stroke,
        lineWidth || 0.75
      );
    }
    return proj.projectWorld(wx, wy, wz);
  }

  function drawOctahedron3D(ctx, proj, wx, wy, wz, r, baseRgb, alpha, strokeColor) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.01) return null;
    const verts = [
      proj.projectWorld(wx, wy, wz + r * 1.2),
      proj.projectWorld(wx, wy, wz - r * 1.2),
      proj.projectWorld(wx + r, wy, wz),
      proj.projectWorld(wx, wy + r, wz),
      proj.projectWorld(wx - r, wy, wz),
      proj.projectWorld(wx, wy - r, wz),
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

  function drawWireframeCube3D(ctx, proj, wx, wy, wz, rx, ry, rz, stroke, lineWidth) {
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

  function drawEmeraldSolutionSpline(ctx, drawPathFn, lineWidth, alpha, isLight) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.02) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    drawPathFn();
    ctx.strokeStyle = isLight ? `rgba(4, 120, 87, ${(0.11 * a).toFixed(3)})` : `rgba(16, 185, 129, ${(0.13 * a).toFixed(3)})`;
    ctx.lineWidth = lineWidth * 1.55;
    ctx.stroke();
    ctx.strokeStyle = isLight ? `rgba(4, 120, 87, ${(0.90 * a).toFixed(3)})` : `rgba(52, 211, 153, ${(0.88 * a).toFixed(3)})`;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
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
    drawOctahedron3D(ctx, proj, wx, wy, wz, 0.13 * sp, gemRgb, a, gemStroke);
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

  function drawGoalMarker2D(ctx, x, y, r, locked, isLight, alpha) {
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

  function drawEntity3D(ctx, proj, wx, wy, wz, sp, kind, info, theme, alpha) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.02) return;
    const pt = proj.projectWorld(wx, wy, wz);
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);
    const s = sp || 1.0;
    const pScale = proj.scale * (proj.zoom != null ? proj.zoom : 1.0) * pt.persp * s;

    if (kind === 'start') {
      drawStartBeacon3D(ctx, proj, wx, wy, wz, s, theme, a);
    } else if (kind === 'goal') {
      const gr = (0.26 + pulse * 0.03) * s;
      if (info && info.locked) {
        drawLockedOctahedron3D(ctx, proj, wx, wy, wz, gr, a, theme.isLight);
      } else {
        drawBeaconHalo(ctx, pt, [251, 191, 36], Math.max(12, pScale * 0.62), a * 0.36);
        drawEquatorialRing3D(
          ctx, proj, wx, wy, wz, 0.33 * s,
          null,
          theme.isLight ? rgbStr([146, 64, 14], a * 0.42) : rgbStr([254, 243, 199], a * 0.50),
          1.15
        );
        const gStroke = theme.isLight ? rgbStr([146, 64, 14], a * 0.85) : rgbStr([255, 251, 235], a * 0.90);
        drawOctahedron3D(ctx, proj, wx, wy, wz, gr, [251, 191, 36], a, gStroke);
      }
    } else if (kind === 'waystone') {
      drawBeaconHalo(ctx, pt, [34, 211, 238], Math.max(10, pScale * 0.52), a * (0.45 + pulse * 0.25));
      drawOctahedron3D(
        ctx, proj, wx, wy, wz, (0.21 + pulse * 0.025) * s,
        theme.isLight ? [8, 145, 178] : [34, 211, 238],
        a,
        rgbStr(theme.isLight ? [91, 33, 182] : [196, 181, 253], a)
      );
    } else if (kind === 'potion') {
      const r = 0.17 * s;
      const cp = drawShadedCube3D(ctx, proj, wx, wy, wz, r, r, r, [16, 185, 129], a, rgbStr([209, 250, 229], a * 0.8), 0.9);
      if (cp) {
        ctx.save();
        ctx.fillStyle = rgbStr([255, 255, 255], a);
        ctx.font = `800 ${Math.round(clamp(pScale * 0.26, 8, 14))}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', cp.sx, cp.sy + 0.5);
        ctx.restore();
      }
    } else if (kind === 'enemy') {
      const enemy = info && info.enemy;
      const eKind = getEnemyKind(enemy);
      if (eKind === 'guardian') {
        const gr = clamp(pScale * 0.34, 9, 22);
        drawGuardianCrest4D(ctx, pt, gr, pulse, Boolean(enemy && enemy.chargeTelegraph), a, theme);
        if (enemy && enemy.maxHp > 0 && enemy.hp < enemy.maxHp) {
          const bw = clamp(pScale * 0.66, 24, 46);
          drawHpBar(ctx, pt.sx, pt.sy - gr - 9, bw, 4.5, enemy.hp, enemy.maxHp, theme);
        }
      } else {
      let col = [239, 68, 68];
      let r = 0.21 * s;
      let stroke = rgbStr([254, 202, 202], a * 0.8);
      if (eKind === 'brute') {
        col = [192, 38, 211];
        r = 0.27 * s;
        stroke = rgbStr([245, 208, 254], a * 0.85);
      } else if (eKind === 'stalker') {
        col = [244, 63, 94];
        r = 0.22 * s;
        stroke = rgbStr([251, 191, 36], a * 0.95);
      }
      const alerted = eKind === 'stalker' || !!(enemy && (enemy.alert || enemy.chasing || enemy.alerted));
      if (alerted) {
        drawBeaconHalo(ctx, pt, [251, 191, 36], Math.max(10, pScale * 0.52), a * (0.42 + pulse * 0.25));
      }
      const cp = drawShadedCube3D(ctx, proj, wx, wy, wz, r, r, r, col, a, stroke, eKind === 'stalker' ? 1.2 : 0.85);
      if (cp && enemy && enemy.maxHp > 0 && enemy.hp < enemy.maxHp) {
        const bw = clamp(pScale * 0.52, 16, 36);
        drawHpBar(ctx, cp.sx, cp.sy - bw * 0.65, bw, 4, enemy.hp, enemy.maxHp, theme);
      }
      }
    } else if (kind === 'player') {
      const player = (info && info.player) || {};
      let pCol = parseColorToRgb(theme.active);
      if (player.defeated) pCol = [100, 116, 139];
      else if (player.solved) pCol = [52, 211, 153];
      const r = 0.24 * s;
      drawBeaconHalo(ctx, pt, pCol, Math.max(12, pScale * 0.56), a * 0.52);
      const cp = drawShadedCube3D(ctx, proj, wx, wy, wz, r, r, r, pCol, a, rgbStr([255, 255, 255], a * 0.9), 1.25);
      if (cp && player.rpgEnabled) {
        const bw = clamp(pScale * 0.62, 22, 44);
        if (player.maxHp > 0) drawHpBar(ctx, cp.sx, cp.sy - bw * 0.62, bw, 5, player.hp, player.maxHp, theme);
        if (player.level != null) {
          ctx.save();
          ctx.fillStyle = theme.playerLevelText;
          ctx.font = `800 ${Math.round(clamp(pScale * 0.28, 9, 14))}px ui-sans-serif, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(player.level), cp.sx, cp.sy + 0.5);
          ctx.restore();
        }
      }
    } else if (kind === 'ghost') {
      drawGhostOrb(ctx, pt.sx, pt.sy, clamp(pScale * 0.24, 5, 14), pulse, theme.isLight);
    }
  }

  function drawPlayerRoomCage3D(ctx, proj, u, v, w3, mask, plane, theme) {
    const x0 = u - proj.w * 0.5, x1 = x0 + 1;
    const y0 = v - proj.h * 0.5, y1 = y0 + 1;
    const z0 = (w3 + 0.5 - proj.d * 0.5) * proj.zSpread - 0.5, z1 = z0 + 1;
    const eps = 0.004;
    const wallDefs = [
      { bit: plane.vNegBit, pts: [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]], fillPts: [[x0-eps,y0,z0-eps],[x1+eps,y0,z0-eps],[x1+eps,y0,z1+eps],[x0-eps,y0,z1+eps]] },
      { bit: plane.vPosBit, pts: [[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]], fillPts: [[x0-eps,y1,z0-eps],[x1+eps,y1,z0-eps],[x1+eps,y1,z1+eps],[x0-eps,y1,z1+eps]] },
      { bit: plane.uNegBit, pts: [[x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1]], fillPts: [[x0,y0-eps,z0-eps],[x0,y1+eps,z0-eps],[x0,y1+eps,z1+eps],[x0,y0-eps,z1+eps]] },
      { bit: plane.uPosBit, pts: [[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]], fillPts: [[x1,y0-eps,z0-eps],[x1,y1+eps,z0-eps],[x1,y1+eps,z1+eps],[x1,y0-eps,z1+eps]] },
      { bit: plane.wPosBit, pts: [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], fillPts: [[x0-eps,y0-eps,z1],[x1+eps,y0-eps,z1],[x1+eps,y1+eps,z1],[x0-eps,y1+eps,z1]] },
      { bit: plane.wNegBit, pts: [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]], fillPts: [[x0-eps,y0-eps,z0],[x1+eps,y0-eps,z0],[x1+eps,y1+eps,z0],[x0-eps,y1+eps,z0]] },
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

  function drawPolyPlayerRoomCage3D(ctx, proj, info, edgeOpen, baseIdx, z, t, wIdx, planeId, theme) {
    const cell = info.baseCells[baseIdx];
    if (!cell || !Array.isArray(cell.vertices) || cell.vertices.length < 3) return;
    const zBase = proj.wToWorldZ(wIdx) - info.layerSpacing * 0.5;
    const zTop = zBase + info.layerSpacing;
    const paneItems = [];
    const uniqueEdges = new Map();
    const ptKey = (p) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)},${Math.round(p[2] * 1000)}`;
    const toWorld = (px, py, wz) => [px - info.boundsW * 0.5, py - info.boundsH * 0.5, wz];
    const addSeg = (w0, w1) => {
      const k0 = ptKey(w0);
      const k1 = ptKey(w1);
      const ek = k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`;
      if (!uniqueEdges.has(ek)) {
        uniqueEdges.set(ek, [proj.projectWorld(w0[0], w0[1], w0[2]), proj.projectWorld(w1[0], w1[1], w1[2])]);
      }
    };

    for (let i = 0; i < info.baseEdges.length; i++) {
      const be = info.baseEdges[i];
      if (be.a !== baseIdx && be.b !== baseIdx) continue;
      const isClosed = (be.b === -1) || !isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyPlanarEdgeId(info, z, t, i));
      if (!isClosed) continue;
      const w0 = toWorld(be.p1.x, be.p1.y, zBase);
      const w1 = toWorld(be.p2.x, be.p2.y, zBase);
      const w2 = toWorld(be.p2.x, be.p2.y, zTop);
      const w3 = toWorld(be.p1.x, be.p1.y, zTop);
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

    const pushCap = (wz) => {
      const wVerts = cell.vertices.map((v) => toWorld(v.x, v.y, wz));
      const ppts = wVerts.map((w) => proj.projectWorld(w[0], w[1], w[2]));
      let zSum = 0;
      for (let j = 0; j < ppts.length; j++) zSum += ppts[j].camZ;
      paneItems.push({ ppts, camZ: zSum / ppts.length });
      for (let j = 0; j < wVerts.length; j++) addSeg(wVerts[j], wVerts[(j + 1) % wVerts.length]);
    };
    const dimW = planeId === 'xyt' ? info.sizeT : info.depth;
    const hasUp = wIdx < dimW - 1 && getPolyWEdgeOpen(info, edgeOpen, baseIdx, wIdx, planeId === 'xyt' ? z : t, planeId);
    const hasDown = wIdx > 0 && getPolyWEdgeOpen(info, edgeOpen, baseIdx, wIdx - 1, planeId === 'xyt' ? z : t, planeId);
    if (!hasUp) pushCap(zTop);
    if (!hasDown) pushCap(zBase);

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
  }

  function drawBeaconHalo(ctx, pt, colorRgb, radius, alpha) {
    if (!pt || alpha <= 0.01 || radius <= 0.5) return;
    const g = ctx.createRadialGradient(pt.sx, pt.sy, radius * 0.1, pt.sx, pt.sy, radius);
    g.addColorStop(0, rgbStr(colorRgb, alpha * 0.65));
    g.addColorStop(0.55, rgbStr(colorRgb, alpha * 0.22));
    g.addColorStop(1, rgbStr(colorRgb, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBoundingCube3D(ctx, proj, theme, alphaScale, highlightColor) {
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
    const baseRgb = highlightColor ? parseColorToRgb(highlightColor) : parseColorToRgb(theme.cubeFrame);
    const aScale = alphaScale == null ? 1 : alphaScale;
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
      const alpha = (0.18 + depth * 0.38) * aScale;
      ctx.strokeStyle = rgbStr(baseRgb, alpha);
      ctx.lineWidth = (highlightColor ? 1.3 : 0.9) + depth * 0.7;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCompassTriad3D(ctx, proj, theme, plane) {
    const ox = -proj.w * 0.5 - 0.35;
    const oy =  proj.h * 0.5 + 0.35;
    const oz = -proj.d * 0.5 * proj.zSpread - 0.1;
    const len = Math.max(0.65, Math.min(1.25, Math.max(proj.w, proj.h) * 0.22));
    const p0 = proj.projectWorld(ox, oy, oz);
    const triad = (plane && plane.triad) ? plane.triad : ['E', 'S', 'Z+'];
    const axes = [
      { label: triad[0], vec: [len, 0, 0], color: theme.isLight ? '#b45309' : '#fbbf24' },
      { label: triad[1], vec: [0, len, 0], color: theme.isLight ? '#0369a1' : '#38bdf8' },
      { label: triad[2], vec: [0, 0, len], color: theme.isLight ? '#047857' : '#34d399' },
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

  function drawFloorTile3D(ctx, proj, x, y, z, fill, stroke, lineWidth, inset) {
    const pad = inset || 0;
    const x0 = x - proj.w * 0.5 + pad;
    const x1 = x + 1 - proj.w * 0.5 - pad;
    const y0 = y - proj.h * 0.5 + pad;
    const y1 = y + 1 - proj.h * 0.5 - pad;
    const zFloor = (z - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
    drawPolygon(ctx, [
      proj.projectWorld(x0, y0, zFloor),
      proj.projectWorld(x1, y0, zFloor),
      proj.projectWorld(x1, y1, zFloor),
      proj.projectWorld(x0, y1, zFloor),
    ], fill, stroke, lineWidth || 0.7);
  }

  function drawRaisedWallQuad3D(ctx, proj, x, y, z, dirBit, wallHeight, fill, stroke, lineWidth) {
    const x0 = x - proj.w * 0.5;
    const x1 = x0 + 1;
    const y0 = y - proj.h * 0.5;
    const y1 = y0 + 1;
    const zBase = (z - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
    const zTop = zBase + wallHeight;

    let pts;
    if (dirBit === WALL4_NORTH) {
      pts = [proj.projectWorld(x0, y0, zBase), proj.projectWorld(x1, y0, zBase), proj.projectWorld(x1, y0, zTop), proj.projectWorld(x0, y0, zTop)];
    } else if (dirBit === WALL4_SOUTH) {
      pts = [proj.projectWorld(x0, y1, zBase), proj.projectWorld(x1, y1, zBase), proj.projectWorld(x1, y1, zTop), proj.projectWorld(x0, y1, zTop)];
    } else if (dirBit === WALL4_WEST) {
      pts = [proj.projectWorld(x0, y0, zBase), proj.projectWorld(x0, y1, zBase), proj.projectWorld(x0, y1, zTop), proj.projectWorld(x0, y0, zTop)];
    } else {
      pts = [proj.projectWorld(x1, y0, zBase), proj.projectWorld(x1, y1, zBase), proj.projectWorld(x1, y1, zTop), proj.projectWorld(x1, y0, zTop)];
    }
    drawPolygon(ctx, pts, fill, stroke, lineWidth || 0.8);
  }

  function drawLayerFloorPlate3D(ctx, proj, z, fill, stroke, lineWidth) {
    const x0 = -proj.w * 0.5;
    const x1 =  proj.w * 0.5;
    const y0 = -proj.h * 0.5;
    const y1 =  proj.h * 0.5;
    const zFloor = (z - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
    drawPolygon(ctx, [
      proj.projectWorld(x0, y0, zFloor),
      proj.projectWorld(x1, y0, zFloor),
      proj.projectWorld(x1, y1, zFloor),
      proj.projectWorld(x0, y1, zFloor),
    ], fill, stroke || null, lineWidth || 0.8);
  }

  function drawMergedWalls3D(ctx, proj, dimU, dimV, w3, getWallSegment) {
    const zBase = (w3 - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
    const hw = proj.w * 0.5;
    const hh = proj.h * 0.5;

    // Sample canonical horizontal boundaries (v = 0..dimV, u = 0..dimU-1)
    const hSegs = new Array(dimV + 1);
    for (let v = 0; v <= dimV; v++) {
      const row = new Array(dimU);
      for (let u = 0; u < dimU; u++) {
        row[u] = getWallSegment('h', u, v);
      }
      hSegs[v] = row;
    }

    // Sample canonical vertical boundaries (u = 0..dimU, v = 0..dimV-1)
    const vSegs = new Array(dimU + 1);
    for (let u = 0; u <= dimU; u++) {
      const col = new Array(dimV);
      for (let v = 0; v < dimV; v++) {
        col[v] = getWallSegment('v', u, v);
      }
      vSegs[u] = col;
    }

    const hasH = (u, v) => v >= 0 && v <= dimV && u >= 0 && u < dimU && hSegs[v][u] != null;
    const hasV = (u, v) => u >= 0 && u <= dimU && v >= 0 && v < dimV && vSegs[u][v] != null;

    const runs = [];
    const overlap = 0.004;

    // Merge consecutive collinear horizontal runs between corners/T-junctions
    for (let v = 0; v <= dimV; v++) {
      let u = 0;
      while (u < dimU) {
        const seg = hSegs[v][u];
        if (!seg) { u++; continue; }
        const start = u;
        let end = u + 1;
        while (end < dimU) {
          const next = hSegs[v][end];
          if (!next || next.key !== seg.key || next.height !== seg.height) break;
          // Break run at perpendicular T-junction / corner
          if (hasV(end, v - 1) || hasV(end, v)) break;
          end++;
        }
        const prevSame = start > 0 && hSegs[v][start - 1] && hSegs[v][start - 1].key === seg.key && hSegs[v][start - 1].height === seg.height;
        const nextSame = end < dimU && hSegs[v][end] && hSegs[v][end].key === seg.key && hSegs[v][end].height === seg.height;
        const yW = v - hh;
        const midPt = proj.projectWorld((start + end) * 0.5 - hw, yW, zBase + seg.height * 0.5);
        runs.push({
          orient: 'h',
          fixed: yW,
          start: start - hw,
          end: end - hw,
          height: seg.height,
          fill: seg.fill,
          stroke: seg.stroke,
          lineWidth: seg.lineWidth || 0.85,
          drawStartCap: !prevSame || hasV(start, v - 1) || hasV(start, v),
          drawEndCap: !nextSame || hasV(end, v - 1) || hasV(end, v),
          camZ: midPt.camZ,
        });
        u = end;
      }
    }

    // Merge consecutive collinear vertical runs between corners/T-junctions
    for (let u = 0; u <= dimU; u++) {
      let v = 0;
      while (v < dimV) {
        const seg = vSegs[u][v];
        if (!seg) { v++; continue; }
        const start = v;
        let end = v + 1;
        while (end < dimV) {
          const next = vSegs[u][end];
          if (!next || next.key !== seg.key || next.height !== seg.height) break;
          // Break run at perpendicular T-junction / corner
          if (hasH(u - 1, end) || hasH(u, end)) break;
          end++;
        }
        const prevSame = start > 0 && vSegs[u][start - 1] && vSegs[u][start - 1].key === seg.key && vSegs[u][start - 1].height === seg.height;
        const nextSame = end < dimV && vSegs[u][end] && vSegs[u][end].key === seg.key && vSegs[u][end].height === seg.height;
        const xW = u - hw;
        const midPt = proj.projectWorld(xW, (start + end) * 0.5 - hh, zBase + seg.height * 0.5);
        runs.push({
          orient: 'v',
          fixed: xW,
          start: start - hh,
          end: end - hh,
          height: seg.height,
          fill: seg.fill,
          stroke: seg.stroke,
          lineWidth: seg.lineWidth || 0.85,
          drawStartCap: !prevSame || hasH(u - 1, start) || hasH(u, start),
          drawEndCap: !nextSame || hasH(u - 1, end) || hasH(u, end),
          camZ: midPt.camZ,
        });
        v = end;
      }
    }

    if (runs.length === 0) return;
    runs.sort((a, b) => a.camZ - b.camZ);

    ctx.save();
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      const zTop = zBase + r.height;
      const fs = r.start - overlap;
      const fe = r.end + overlap;
      let fb0, fb1, ft1, ft0;
      let sb0, sb1, st1, st0;
      if (r.orient === 'h') {
        fb0 = proj.projectWorld(fs, r.fixed, zBase);
        fb1 = proj.projectWorld(fe, r.fixed, zBase);
        ft1 = proj.projectWorld(fe, r.fixed, zTop);
        ft0 = proj.projectWorld(fs, r.fixed, zTop);
        sb0 = proj.projectWorld(r.start, r.fixed, zBase);
        sb1 = proj.projectWorld(r.end, r.fixed, zBase);
        st1 = proj.projectWorld(r.end, r.fixed, zTop);
        st0 = proj.projectWorld(r.start, r.fixed, zTop);
      } else {
        fb0 = proj.projectWorld(r.fixed, fs, zBase);
        fb1 = proj.projectWorld(r.fixed, fe, zBase);
        ft1 = proj.projectWorld(r.fixed, fe, zTop);
        ft0 = proj.projectWorld(r.fixed, fs, zTop);
        sb0 = proj.projectWorld(r.fixed, r.start, zBase);
        sb1 = proj.projectWorld(r.fixed, r.end, zBase);
        st1 = proj.projectWorld(r.fixed, r.end, zTop);
        st0 = proj.projectWorld(r.fixed, r.start, zTop);
      }

      if (r.fill) {
        drawPolygon(ctx, [fb0, fb1, ft1, ft0], r.fill, null, 0);
      }
      if (r.stroke) {
        ctx.strokeStyle = r.stroke;
        ctx.lineWidth = r.lineWidth;
        ctx.lineCap = 'round';
        ctx.beginPath();
        // Top ridge
        ctx.moveTo(st0.sx, st0.sy);
        ctx.lineTo(st1.sx, st1.sy);
        // Bottom base
        ctx.moveTo(sb0.sx, sb0.sy);
        ctx.lineTo(sb1.sx, sb1.sy);
        // True end-cap / corner verticals only
        if (r.drawStartCap) {
          ctx.moveTo(sb0.sx, sb0.sy);
          ctx.lineTo(st0.sx, st0.sy);
        }
        if (r.drawEndCap) {
          ctx.moveTo(sb1.sx, sb1.sy);
          ctx.lineTo(st1.sx, st1.sy);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawExplodedShaftBeam3D(ctx, p0, p1, beamRgb, isActivePair, alphaScale, isGallery, isLight, activeAlphaOverride) {
    const aScale = alphaScale == null ? 1 : alphaScale;
    const baseAlpha = isActivePair
      ? (activeAlphaOverride != null ? activeAlphaOverride : 0.76)
      : (activeAlphaOverride != null ? activeAlphaOverride * 0.5 : 0.34);
    const alpha = clamp(baseAlpha * aScale, 0, 1);
    if (alpha <= 0.015) return;
    const outerW = isGallery ? (isActivePair ? 2.2 : 1.2) : (isActivePair ? 2.6 : 1.5);
    const coreW = isGallery ? (isActivePair ? 0.85 : 0.5) : (isActivePair ? 1.0 : 0.6);

    ctx.strokeStyle = rgbStr(beamRgb, alpha);
    ctx.lineWidth = outerW;
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.stroke();

    ctx.strokeStyle = rgbStr(isLight ? [255, 252, 245] : [255, 255, 255], alpha * 0.45);
    ctx.lineWidth = coreW;
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.stroke();
  }

  function drawCorridorTubes3D(ctx, segments) {
    if (!segments || segments.length === 0) return;
    segments.sort((a, b) => a.camZ - b.camZ);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Pass 1: outer casings back-to-front
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      if (!s.outerColor || s.outerWidth <= 0) continue;
      ctx.strokeStyle = s.outerColor;
      ctx.lineWidth = s.outerWidth;
      ctx.beginPath();
      ctx.moveTo(s.a.sx, s.a.sy);
      ctx.lineTo(s.b.sx, s.b.sy);
      ctx.stroke();
    }

    // Pass 2: inner cores back-to-front so bends & T-junctions fuse seamlessly
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      if (!s.innerColor || s.innerWidth <= 0) continue;
      ctx.strokeStyle = s.innerColor;
      ctx.lineWidth = s.innerWidth;
      ctx.beginPath();
      ctx.moveTo(s.a.sx, s.a.sy);
      ctx.lineTo(s.b.sx, s.b.sy);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Draws Future (+T) cyan inner diamond/ring, Past (−T) magenta outer halo ring, or dual-ring bi-directional rift
  function drawTemporalPortal(ctx, pt, hasFuture, hasPast, r, alpha, theme, isHovered) {
    if ((!hasFuture && !hasPast) || alpha <= 0.02 || r <= 1) return;
    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    const scale = isHovered ? 1.25 : 1.0;
    const rr = r * scale;

    ctx.save();
    ctx.translate(pt.sx, pt.sy);

    // Past (−T) outer magenta halo ring
    if (hasPast) {
      const g = ctx.createRadialGradient(0, 0, rr * 0.4, 0, 0, rr * 1.45);
      g.addColorStop(0, rgbStr(pastRgb, 0));
      g.addColorStop(0.55, rgbStr(pastRgb, alpha * (hasFuture ? 0.36 : 0.46)));
      g.addColorStop(1, rgbStr(pastRgb, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rr * 1.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgbStr(pastRgb, alpha * 0.92);
      ctx.lineWidth = isHovered ? 2.2 : (hasFuture ? 1.6 : 1.8);
      ctx.beginPath();
      ctx.arc(0, 0, rr * (hasFuture ? 1.02 : 0.86), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Future (+T) cyan inner diamond/ring
    if (hasFuture) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rr * 0.95);
      g.addColorStop(0, rgbStr(futureRgb, alpha * 0.55));
      g.addColorStop(1, rgbStr(futureRgb, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rr * 0.95, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgbStr(futureRgb, alpha * 0.95);
      ctx.lineWidth = isHovered ? 2.0 : 1.45;
      ctx.beginPath();
      ctx.arc(0, 0, rr * (hasPast ? 0.68 : 0.72), 0, Math.PI * 2);
      ctx.stroke();

      // Inner diamond
      const dr = rr * (hasPast ? 0.38 : 0.46);
      ctx.fillStyle = rgbStr(futureRgb, alpha * 0.92);
      ctx.beginPath();
      ctx.moveTo(0, -dr);
      ctx.lineTo(dr, 0);
      ctx.lineTo(0, dr);
      ctx.lineTo(-dr, 0);
      ctx.closePath();
      ctx.fill();
    } else if (hasPast) {
      // Inner subtle minus/chevron ring for past-only
      ctx.strokeStyle = rgbStr(pastRgb, alpha * 0.7);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, rr * 0.44, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawHpBar(ctx, sx, sy, width, height, hp, maxHp, theme) {
    if (!maxHp || maxHp <= 0) return;
    const ratio = clamp(hp / maxHp, 0, 1);
    const x = sx - width * 0.5;
    ctx.save();
    ctx.fillStyle = theme.hpBarBg;
    ctx.fillRect(x, sy, width, height);
    ctx.fillStyle = ratio > 0.55 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(x + 1, sy + 1, Math.max(0, (width - 2) * ratio), Math.max(1, height - 2));
    ctx.strokeStyle = theme.hpBarBorder;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x, sy, width, height);
    ctx.restore();
  }

  function drawEntityAtScreen(ctx, pt, r, kind, info, theme, alpha) {
    const a = alpha == null ? 1 : clamp(alpha, 0, 1);
    if (a <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = a;

    if (kind === 'player') {
      const player = info.player || {};
      const baseHex = player.solved ? '#34d399' : player.defeated ? '#64748b' : theme.active;
      const baseRgb = parseColorToRgb(baseHex);
      drawBeaconHalo(ctx, pt, baseRgb, r * 2.5, 0.7);
      ctx.fillStyle = baseHex;
      ctx.strokeStyle = theme.isLight ? '#1e1b18' : '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (player.rpgEnabled && player.level != null) {
        ctx.fillStyle = theme.playerLevelText;
        ctx.font = `700 ${Math.max(8, Math.round(r * 1.15))}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(player.level), pt.sx, pt.sy + 0.5);
      }
      if (player.rpgEnabled && player.maxHp > 0) {
        drawHpBar(ctx, pt.sx, pt.sy - r - 8, Math.max(22, r * 2.8), 4.5, player.hp, player.maxHp, theme);
      }
    } else if (kind === 'enemy') {
      const eKind = getEnemyKind(info.enemy);
      if (eKind === 'guardian') {
        const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);
        const gr = Math.max(7, r * 1.42);
        drawGuardianCrest4D(ctx, pt, gr, pulse, Boolean(info.enemy && info.enemy.chargeTelegraph), a, theme);
        if (info.enemy && info.enemy.maxHp > 0) {
          drawHpBar(ctx, pt.sx, pt.sy - gr - 7, Math.max(20, gr * 2.4), 4, info.enemy.hp, info.enemy.maxHp, theme);
        }
        ctx.restore();
        return;
      }
      const er = r * (eKind === 'brute' ? 1.16 : 0.92);
      const fill = eKind === 'brute' ? '#c026d3' : eKind === 'stalker' ? '#f43f5e' : '#ef4444';
      const stroke = eKind === 'stalker' ? '#fbbf24' : (theme.isLight ? '#1f2937' : '#ffffff');
      drawBeaconHalo(ctx, pt, parseColorToRgb(fill), er * 2.0, 0.45);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = eKind === 'stalker' ? 1.7 : 1.1;
      ctx.beginPath();
      if (eKind === 'brute') {
        ctx.rect(pt.sx - er * 0.85, pt.sy - er * 0.85, er * 1.7, er * 1.7);
      } else if (eKind === 'stalker') {
        ctx.moveTo(pt.sx, pt.sy - er);
        ctx.lineTo(pt.sx + er, pt.sy);
        ctx.lineTo(pt.sx, pt.sy + er);
        ctx.lineTo(pt.sx - er, pt.sy);
        ctx.closePath();
      } else {
        ctx.arc(pt.sx, pt.sy, er, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      if (info.enemy && info.enemy.maxHp > 0) {
        drawHpBar(ctx, pt.sx, pt.sy - er - 6, Math.max(16, er * 2.4), 3.5, info.enemy.hp, info.enemy.maxHp, theme);
      }
    } else if (kind === 'potion') {
      const pr = Math.max(4, r * 0.82);
      drawBeaconHalo(ctx, pt, [16, 185, 129], pr * 2.1, 0.45);
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = theme.isLight ? '#064e3b' : '#d1fae5';
      ctx.lineWidth = 1.0;
      ctx.fillRect(pt.sx - pr, pt.sy - pr, pr * 2, pr * 2);
      ctx.strokeRect(pt.sx - pr, pt.sy - pr, pr * 2, pr * 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.max(8, Math.round(pr * 1.65))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', pt.sx, pt.sy + 0.5);
    } else if (kind === 'start') {
      const sr = Math.max(4.5, r * 0.92);
      drawStartMarker2D(ctx, pt.sx, pt.sy, sr, theme.isLight, 1.0);
    } else if (kind === 'goal') {
      const gr = Math.max(5.5, r * 1.10);
      drawGoalMarker2D(ctx, pt.sx, pt.sy, gr, Boolean(info && info.locked), theme.isLight, 1.0);
    } else if (kind === 'waystone') {
      const wr = Math.max(4.5, r * 0.95);
      const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);
      drawBeaconHalo(ctx, pt, [34, 211, 238], wr * (2.0 + pulse * 0.35), 0.62);
      ctx.fillStyle = theme.isLight ? '#0891b2' : '#22d3ee';
      ctx.strokeStyle = theme.isLight ? '#5b21b6' : '#c4b5fd';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pt.sx, pt.sy - wr);
      ctx.lineTo(pt.sx + wr * 0.85, pt.sy);
      ctx.lineTo(pt.sx, pt.sy + wr);
      ctx.lineTo(pt.sx - wr * 0.85, pt.sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'ghost') {
      const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);
      drawGhostOrb(ctx, pt.sx, pt.sy, Math.max(4, r * 0.88), pulse, theme.isLight);
    }

    ctx.restore();
  }

  // ── Plane-Slice Cube Renderer (shared by hyperslice + gallery) ─────────────
  function renderPlaneCube(ctx, proj, plane, sliceHVal, appState, vs, theme, opts) {
    const { dimU, dimV, dimW, dimH, dims4 } = getPlaneDims(appState, plane);
    const [w, h, d, sizeT] = dims4;
    const total = w * h * d * sizeT;
    const walls4d = appState.walls4d;
    const cellStates = appState.cellStates;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { startCell, goalCell } = getStartGoal(appState, total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const highlightSet = getHighlightSet(appState);
    const optimalCells = getOptimalPath(appState);
    const optimalSet = getOptimalSet(optimalCells);
    const activeCell = appState.activeCell != null ? appState.activeCell : -1;

    const alphaScale = (opts && opts.alphaScale != null) ? clamp(opts.alphaScale, 0, 1) : 1.0;
    const innerMode = normalizeInnerMode((opts && opts.innerMode) || vs.innerMode);
    const wireOpacity = getWireOpacity(vs);
    const hasPlayer = playerCell >= 0;
    const recordHits = !(opts && opts.recordHits === false);
    const hitPriority = (opts && opts.hitPriority) || 0;
    const ghostTintRgb = opts && opts.ghostTintRgb;
    const isGallery = !!(opts && opts.isGallery);
    const isActiveGallery = isGallery && !!(opts && opts.highlightFrame);
    const compareH = opts && opts.compareH;
    const showGhostTargets = !!(opts && opts.showGhostTargets);
    const isGenerating = Boolean(
      appState.maze &&
      Array.isArray(appState.maze.steps) &&
      appState.stepIndex < appState.maze.steps.length
    );

    const wallRgb = parseColorToRgb(theme.wall);
    const eraRgb = getEraRgb(sliceHVal, dimH, theme.isLight);
    const floorRgb = parseColorToRgb(theme.cubeFloor);
    const wallPaneRgb = parseColorToRgb(theme.cubeWallPane);
    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    const solRgb = parseColorToRgb(theme.active);
    const shaftRgb = parseColorToRgb(theme.cubeShaftUp);
    const outlineRgb = parseColorToRgb(theme.cubeCorridorOutline);
    const defaultHorizRgb = blendRgb(outlineRgb, shaftRgb, 0.48);
    const frameRgb = parseColorToRgb(theme.cubeFrame);
    const textRgb = parseColorToRgb(theme.cubeText);
    const emeraldRgb = theme.isLight ? [4, 120, 87] : [52, 211, 153];

    const focusW = clamp((vs.sliceW != null ? vs.sliceW : vs.sliceZ) || 0, 0, dimW - 1);
    const bfsFocus = hasPlayer
      ? computeBfsDistances4D(walls4d, w, h, d, sizeT, playerCell, isGallery ? 3 : 5)
      : null;

    if (!(opts && opts.skipBoundingBox)) {
      const highContrast = isGallery && Boolean(appState && appState.ui && appState.ui.galleryHighContrast);
      const boxHighlight = (opts && opts.highlightFrame) ? theme.active : (ghostTintRgb ? rgbStr(ghostTintRgb, 0.7) : null);
      drawBoundingCube3D(ctx, proj, theme, highContrast ? Math.min(1.45, alphaScale * 1.45) : alphaScale, boxHighlight);
    }

    // Helper: map local (u, v, w3) at fixed h = sliceHVal to global 4D cellID
    const coord4 = [0, 0, 0, 0];
    coord4[plane.hAxis] = sliceHVal;
    const cellIdAt = (u, v, w3) => {
      coord4[plane.uAxis] = u;
      coord4[plane.vAxis] = v;
      coord4[plane.wAxis] = w3;
      return coordToCell(coord4[0], coord4[1], coord4[2], coord4[3], w, h, d);
    };

    // Dedicated spectral ghost pass for Ghost T±1 / peekH overlays
    if (ghostTintRgb) {
      ctx.save();
      // 1. Open 3D corridor edges (+U, +V, +W) as crisp dashed spectral wireframe
      ctx.setLineDash([5, 3]);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = rgbStr(ghostTintRgb, alphaScale * 0.92);
      ctx.beginPath();
      const ghostDirs = [
        [plane.uPosBit, 1, 0, 0],
        [plane.vPosBit, 0, 1, 0],
        [plane.wPosBit, 0, 0, 1],
      ];
      for (let w3 = 0; w3 < dimW; w3++) {
        for (let v = 0; v < dimV; v++) {
          for (let u = 0; u < dimU; u++) {
            const cid = cellIdAt(u, v, w3);
            const mask = walls4d ? walls4d[cid] : 255;
            const p0 = proj.projectCell(u, v, w3);
            for (let k = 0; k < ghostDirs.length; k++) {
              const [bit, du, dv, dw] = ghostDirs[k];
              if ((mask & bit) === 0) {
                const nu = u + du, nv = v + dv, nw = w3 + dw;
                if (nu < dimU && nv < dimV && nw < dimW) {
                  const p1 = proj.projectCell(nu, nv, nw);
                  ctx.moveTo(p0.sx, p0.sy);
                  ctx.lineTo(p1.sx, p1.sy);
                }
              }
            }
          }
        }
      }
      ctx.stroke();

      // 2. Subtle glowing connector rings where curH connects directly to this ghost slice
      const hasCompareBridge = compareH != null && Math.abs(compareH - sliceHVal) === 1;
      if (hasCompareBridge) {
        const bridgeBit = compareH > sliceHVal ? plane.hPosBit : plane.hNegBit;
        ctx.setLineDash([]);
        for (let w3 = 0; w3 < dimW; w3++) {
          for (let v = 0; v < dimV; v++) {
            for (let u = 0; u < dimU; u++) {
              const cid = cellIdAt(u, v, w3);
              const mask = walls4d ? walls4d[cid] : 255;
              if ((mask & bridgeBit) === 0) {
                const pt = proj.projectCell(u, v, w3);
                const rr = clamp(proj.scale * proj.zoom * pt.persp * 0.16, 3.5, 10);
                drawBeaconHalo(ctx, pt, ghostTintRgb, rr * 1.9, alphaScale * 0.7);
                ctx.strokeStyle = rgbStr(ghostTintRgb, clamp(alphaScale * 1.25, 0, 0.92));
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(pt.sx, pt.sy, rr, 0, Math.PI * 2);
                ctx.stroke();
              }
            }
          }
        }
      }

      // 3. Translucent dashed ghost beacons for Goal and living Enemies on the ghost slice
      if (showGhostTargets) {
        if (goalCell >= 0 && goalCell < total) {
          const gc = cellToCoord(goalCell, w, h, d);
          const gv = [gc.x, gc.y, gc.z, gc.t];
          if (gv[plane.hAxis] === sliceHVal) {
            const pt = proj.projectCell(gv[plane.uAxis], gv[plane.vAxis], gv[plane.wAxis]);
            const gr = clamp(proj.scale * proj.zoom * pt.persp * 0.28, 6, 15);
            ctx.strokeStyle = rgbStr([251, 191, 36], 0.62);
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(pt.sx, pt.sy, gr, 0, Math.PI * 2);
            ctx.stroke();
            const dr = gr * 0.68;
            ctx.beginPath();
            ctx.moveTo(pt.sx, pt.sy - dr);
            ctx.lineTo(pt.sx + dr, pt.sy);
            ctx.lineTo(pt.sx, pt.sy + dr);
            ctx.lineTo(pt.sx - dr, pt.sy);
            ctx.closePath();
            ctx.stroke();
          }
        }
        enemyByCell.forEach((enemy, cid) => {
          if (cid < 0 || cid >= total) return;
          const ec = cellToCoord(cid, w, h, d);
          const ev = [ec.x, ec.y, ec.z, ec.t];
          if (ev[plane.hAxis] === sliceHVal) {
            const pt = proj.projectCell(ev[plane.uAxis], ev[plane.vAxis], ev[plane.wAxis]);
            const er = clamp(proj.scale * proj.zoom * pt.persp * 0.24, 5, 13);
            ctx.strokeStyle = rgbStr([239, 68, 68], 0.58);
            ctx.lineWidth = 1.6;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.arc(pt.sx, pt.sy, er, 0, Math.PI * 2);
            ctx.stroke();
          }
        });
      }

      ctx.restore();
      return;
    }

    // Collect renderable cells in this slice sorted back-to-front by camZ
    const cells = [];
    const visByUvw = new Float32Array(dimU * dimV * dimW);
    const cellIdByUvw = new Int32Array(dimU * dimV * dimW);
    const idxUvw = (u, v, w3) => (w3 * dimV + v) * dimU + u;
    let minCamZ = Infinity;
    let maxCamZ = -Infinity;

    for (let w3 = 0; w3 < dimW; w3++) {
      for (let v = 0; v < dimV; v++) {
        for (let u = 0; u < dimU; u++) {
          const cid = cellIdAt(u, v, w3);
          const pt = proj.projectCell(u, v, w3);
          if (pt.camZ < minCamZ) minCamZ = pt.camZ;
          if (pt.camZ > maxCamZ) maxCamZ = pt.camZ;
          const mask = walls4d ? walls4d[cid] : 255;
          const state = cellStates ? cellStates[cid] : 0;
          const isPlayer = cid === playerCell;
          const solPreviewPC = Boolean(appState.showSolution && optimalCells.length > 1);
          const playerActivePC = Boolean(player && player.active);
          const isGoal = (playerActivePC ? !player.goalHidden : solPreviewPC) && cid === goalCell;
          const isStart = (playerActivePC ? (((player.moves || 0) > 0 || solPreviewPC) && cid !== playerCell) : solPreviewPC) && cid === startCell;
          const isActive = cid === activeCell;
          const isHighlight = highlightSet.has(cid);
          const isVisited = visitedSet.has(cid);
          const isOptimal = appState.showSolution && optimalSet.has(cid);
          const hasFuture = sliceHVal + 1 < dimH && (mask & plane.hPosBit) === 0;
          const hasPast = sliceHVal - 1 >= 0 && (mask & plane.hNegBit) === 0;
          const hasEnemy = enemyByCell.has(cid);
          const hasPotion = potionCells.has(cid);

          let vis = 1.0;
          if (isPlayer || isGoal || isStart || isActive || isHighlight || hasEnemy || hasPotion || isOptimal || isVisited) {
            vis = 1.0;
          } else if (bfsFocus) {
            const dist = bfsFocus.get(cid);
            if (dist != null) vis = Math.max(0.32, 1.0 - dist * 0.14);
            else if (hasFuture || hasPast) vis = 0.28;
            else vis = 0.12;
          } else if (hasFuture || hasPast || state > 0) {
            vis = isGallery ? 0.62 : 0.68;
          } else {
            vis = isGallery ? 0.44 : 0.52;
          }

          const ii = idxUvw(u, v, w3);
          visByUvw[ii] = vis;
          cellIdByUvw[ii] = cid;
          cells.push({
            cid, x: u, y: v, z: w3, pt, mask, state,
            isPlayer, isGoal, isStart, isActive, isHighlight,
            isVisited, isOptimal, hasFuture, hasPast, hasEnemy, hasPotion,
            vis,
          });
        }
      }
    }
    const camZSpan = Math.max(0.01, maxCamZ - minCamZ);
    cells.sort((a, b) => a.pt.camZ - b.pt.camZ);

    const drawSliceTile = (c, alphaMult) => {
      const { cid, x, y, z, isPlayer, isGoal, isVisited, isOptimal, vis } = c;
      const cellAlpha = vis * alphaScale * alphaMult;
      if (cellAlpha <= 0.02) return null;

      const isHovered = vs.hoverTargetCell === cid;
      const zoneTint = getZoneTint(appState, cid);
      const heatRgb = getHeatmapTint(appState, cid, theme.isLight);

      const drawTiles = (innerMode === 'walls' && z === focusW) ||
        innerMode === 'exploded';

      if (!drawTiles) return null;

      let tileRgb = floorRgb;
      let tileAlpha = cellAlpha * 0.16;
      let hasTint = false;

      if (zoneTint) {
        tileRgb = zoneTint.rgb;
        tileAlpha = zoneTint.dimmed ? cellAlpha * 0.06 : (zoneTint.focused ? cellAlpha * 0.48 : cellAlpha * 0.22);
        hasTint = true;
      } else if (heatRgb) {
        tileRgb = heatRgb;
        tileAlpha = cellAlpha * 0.28;
        hasTint = true;
      } else if (isVisited) {
        tileRgb = [251, 146, 60];
        tileAlpha = cellAlpha * 0.24;
        hasTint = true;
      } else if (isOptimal) {
        tileRgb = emeraldRgb;
        tileAlpha = cellAlpha * 0.15;
        hasTint = true;
      } else if (isPlayer || isGoal) {
        tileRgb = parseColorToRgb(isGoal ? '#fbbf24' : theme.active);
        tileAlpha = cellAlpha * 0.22;
        hasTint = true;
      }

      if (hasTint) {
        drawFloorTile3D(ctx, proj, x, y, z, rgbStr(tileRgb, tileAlpha), null, 0, -0.006);
      }
      if ((zoneTint && zoneTint.focused) || isHovered) {
        return {
          x, y, z,
          stroke: isHovered
            ? rgbStr(solRgb, 0.95)
            : rgbStr(zoneTint.rgb, clamp(cellAlpha * 0.95, 0, 1)),
          lineWidth: isHovered ? 1.8 : 1.4,
        };
      }
      return null;
    };

    const drawSliceWallStack = (w3, wh, fillRatio, strokeRatio) => {
      drawMergedWalls3D(ctx, proj, dimU, dimV, w3, (orient, u, v) => {
        const isH = orient === 'h';
        const cA_u = isH ? u : u - 1;
        const cA_v = isH ? v - 1 : v;
        const cB_u = u;
        const cB_v = v;
        const inA = cA_u >= 0 && cA_u < dimU && cA_v >= 0 && cA_v < dimV;
        const inB = cB_u >= 0 && cB_u < dimU && cB_v >= 0 && cB_v < dimV;
        if (!inA && !inB) return null;

        const cidA = inA ? cellIdByUvw[idxUvw(cA_u, cA_v, w3)] : -1;
        const cidB = inB ? cellIdByUvw[idxUvw(cB_u, cB_v, w3)] : -1;
        const bitA = isH ? plane.vPosBit : plane.uPosBit;
        const bitB = isH ? plane.vNegBit : plane.uNegBit;

        const closedA = inA && walls4d ? (walls4d[cidA] & bitA) !== 0 : false;
        const closedB = inB && walls4d ? (walls4d[cidB] & bitB) !== 0 : false;
        if (!closedA && !closedB) return null;

        const visA = inA ? visByUvw[idxUvw(cA_u, cA_v, w3)] : 0;
        const visB = inB ? visByUvw[idxUvw(cB_u, cB_v, w3)] : 0;
        const segVis = Math.max(visA, visB, isGallery ? 0.65 : 0.45);
        const segAlpha = segVis * alphaScale;
        if (segAlpha <= 0.02) return null;

        const alphaBucket = Math.round(segAlpha * 10);
        return {
          height: wh,
          key: `w:${alphaBucket}:${wh}`,
          fill: rgbStr(wallPaneRgb, segAlpha * fillRatio),
          stroke: rgbStr(wallRgb, segAlpha * strokeRatio),
          lineWidth: isGallery ? 0.75 : 0.85,
        };
      });
    };

    if (innerMode === 'exploded') {
      // Luminous vertical ±W elevator shaft beams between separated stacks
      ctx.save();
      ctx.lineCap = 'round';
      for (let w3 = 0; w3 < dimW - 1; w3++) {
        const isActivePair = (w3 === focusW || w3 + 1 === focusW);
        for (let v = 0; v < dimV; v++) {
          for (let u = 0; u < dimU; u++) {
            const ii = idxUvw(u, v, w3);
            const cid = cellIdByUvw[ii];
            const openW = walls4d ? (walls4d[cid] & plane.wPosBit) === 0 : false;
            if (!openW) continue;
            const p0 = proj.projectCell(u, v, w3);
            const p1 = proj.projectCell(u, v, w3 + 1);
            drawExplodedShaftBeam3D(ctx, p0, p1, shaftRgb, isActivePair, alphaScale, isGallery, theme.isLight);
          }
        }
      }
      ctx.restore();

      // Back-to-front exploded stacks with floor plate, label, tints, and raised walls
      const layerOrder = [];
      for (let w3 = 0; w3 < dimW; w3++) {
        const zFloor = (w3 - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
        layerOrder.push({ w3, zFloor, camZ: proj.projectWorld(0, 0, zFloor).camZ });
      }
      layerOrder.sort((a, b) => a.camZ - b.camZ);

      for (let li = 0; li < layerOrder.length; li++) {
        const { w3, zFloor } = layerOrder[li];
        const isActiveStack = w3 === focusW;
        drawLayerFloorPlate3D(
          ctx, proj, w3,
          rgbStr(floorRgb, alphaScale * (isActiveStack ? (theme.isLight ? 0.30 : 0.24) : (theme.isLight ? 0.18 : 0.13))),
          isActiveStack ? rgbStr(solRgb, alphaScale * 0.78) : rgbStr(frameRgb, alphaScale * 0.32),
          isActiveStack ? 1.4 : 0.75
        );

        if (!isGallery || isActiveGallery) {
          const lblPt = proj.projectWorld(-proj.w * 0.5 - 0.35, 0, zFloor);
          ctx.save();
          ctx.font = `${isActiveStack ? '700' : '600'} 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isActiveStack ? rgbStr(solRgb, 0.96 * alphaScale) : rgbStr(textRgb, 0.65 * alphaScale);
          ctx.fillText(`${plane.wName}${w3}`, lblPt.sx, lblPt.sy);
          ctx.restore();
        }

        const stackBorders = [];
        for (let i = 0; i < cells.length; i++) {
          if (cells[i].z !== w3) continue;
          const b = drawSliceTile(cells[i], isActiveStack ? 1.0 : 0.78);
          if (b) stackBorders.push(b);
        }
        for (let i = 0; i < stackBorders.length; i++) {
          const b = stackBorders[i];
          drawFloorTile3D(ctx, proj, b.x, b.y, b.z, null, b.stroke, b.lineWidth, -0.002);
        }

        if (isActiveStack) {
          drawSliceWallStack(w3, 0.42, 0.32, 0.70);
        } else {
          drawSliceWallStack(w3, 0.36, 0.18, 0.46);
        }
      }
    } else {
      // nowalls or walls mode
      if (innerMode === 'walls') {
        drawLayerFloorPlate3D(
          ctx, proj, focusW,
          rgbStr(floorRgb, alphaScale * lerp(theme.isLight ? 0.48 : 0.42, theme.isLight ? 0.28 : 0.22, wireOpacity)),
          rgbStr(frameRgb, alphaScale * 0.72),
          1.15
        );
      }

      // Pass 1: Seamless floor tiles (only for highlights/hovered)
      const hoveredBorders = [];
      for (let i = 0; i < cells.length; i++) {
        const b = drawSliceTile(cells[i], 1.0);
        if (b) hoveredBorders.push(b);
      }
      for (let i = 0; i < hoveredBorders.length; i++) {
        const b = hoveredBorders[i];
        drawFloorTile3D(ctx, proj, b.x, b.y, b.z, null, b.stroke, b.lineWidth, -0.002);
      }

      // Pass 2: In 'walls' mode, raised walls across ALL closed edges of focusW
      if (innerMode === 'walls') {
        const wallFillRatio = theme.isLight ? 0.24 : 0.28;
        const wallStrokeRatio = theme.isLight ? 0.68 : 0.62;
        drawSliceWallStack(focusW, 0.48, wallFillRatio, wallStrokeRatio);
      }

      // Pass 3: Two-pass round-capped seamless 3D corridor tubes modulated by wireOpacity
      if (wireOpacity > 0.005) {
        const tubeSegments = [];
        const outerW = isGallery ? 2.0 : 2.6;
        const innerW = outerW * 0.55;
        const casingBaseRgb = theme.isLight ? [40, 32, 22] : [15, 23, 42];
        const coreDirs = [
          [plane.uPosBit, 1, 0, 0],
          [plane.vPosBit, 0, 1, 0],
          [plane.wPosBit, 0, 0, 1],
        ];
        const zoneHighlightScale = clamp(wireOpacity / 0.5, 0, 1);

        for (let i = 0; i < cells.length; i++) {
          const c = cells[i];
          const zoneA = getZoneTint(appState, c.cid);
          const heatA = getHeatmapTint(appState, c.cid, theme.isLight);
          const optA = appState.showSolution && optimalSet.has(c.cid);

          for (let k = 0; k < coreDirs.length; k++) {
            const [bit, du, dv, dw] = coreDirs[k];
            if ((c.mask & bit) !== 0) continue;
            const nu = c.x + du, nv = c.y + dv, nw = c.z + dw;
            if (nu >= dimU || nv >= dimV || nw >= dimW) continue;
            const nIdx = idxUvw(nu, nv, nw);
            const nCid = cellIdByUvw[nIdx];
            const nPt = proj.projectCell(nu, nv, nw);
            const midCamZ = (c.pt.camZ + nPt.camZ) * 0.5;
            const depthNorm = clamp((midCamZ - minCamZ) / camZSpan, 0, 1);

            const focusDim = (innerMode === 'walls' && c.z !== focusW && nw !== focusW) ? 0.68 : 1.0;
            const baseVis = isGallery
              ? (hasPlayer && !isActiveGallery ? Math.max(c.vis, 0.40) : Math.max(c.vis, 0.35))
              : (hasPlayer ? Math.max(c.vis, 0.16) : Math.max(c.vis, 0.52));
            const shapedVis = shapeWireVisibility(baseVis, wireOpacity, hasPlayer);
            if (shapedVis <= 0.015) continue;

            let baseAlpha = (0.44 + depthNorm * (isGallery ? 0.40 : 0.44)) * shapedVis * focusDim;

            const zoneB = getZoneTint(appState, nCid);
            const heatB = getHeatmapTint(appState, nCid, theme.isLight);
            const optB = appState.showSolution && optimalSet.has(nCid);

            let tubeRgb = dw !== 0 ? shaftRgb : defaultHorizRgb;
            if ((zoneA && zoneA.focused) || (zoneB && zoneB.focused)) {
              tubeRgb = (zoneA && zoneA.focused) ? zoneA.rgb : zoneB.rgb;
              baseAlpha = Math.max(baseAlpha, 0.85 * zoneHighlightScale);
            } else if (zoneA && zoneB && zoneA.dimmed && zoneB.dimmed) {
              tubeRgb = zoneA.rgb;
              baseAlpha *= 0.25;
            } else if ((zoneA && !zoneA.dimmed) || (zoneB && !zoneB.dimmed)) {
              tubeRgb = (zoneA && !zoneA.dimmed) ? zoneA.rgb : zoneB.rgb;
            } else if (heatA || heatB) {
              tubeRgb = (heatA && heatB) ? blendRgb(heatA, heatB, 0.5) : (heatA || heatB);
            } else if (optA && optB) {
              tubeRgb = emeraldRgb;
              baseAlpha = Math.max(baseAlpha, 0.72 * zoneHighlightScale);
            }

            const finalAlpha = clamp(baseAlpha * alphaScale, 0, 1);
            const coreRgb = blendRgb(tubeRgb, theme.isLight ? [255, 250, 240] : [255, 255, 255], theme.isLight ? 0.16 : 0.22);
            tubeSegments.push({
              a: c.pt,
              b: nPt,
              camZ: midCamZ,
              outerColor: rgbStr(blendRgb(casingBaseRgb, tubeRgb, 0.35), finalAlpha * 0.72),
              innerColor: rgbStr(coreRgb, finalAlpha),
              outerWidth: outerW,
              innerWidth: innerW,
            });
          }
        }
        drawCorridorTubes3D(ctx, tubeSegments);
      }
    }

    // Pass 4: Generation cubes (ONLY while generating, never finalized), shafts, portals, hit targets, entities
    const bump = getBumpOffset(appState);
    const drawEntities = !(opts && opts.skipEntities);

    for (let i = 0; i < cells.length; i++) {
      const {
        cid, x, y, z, pt, mask, state,
        isPlayer, isGoal, isStart, isActive, isHighlight,
        hasFuture, hasPast, hasEnemy, hasPotion, vis,
      } = cells[i];
      const cellAlpha = vis * alphaScale;
      if (cellAlpha <= 0.02) continue;
      const isHovered = vs.hoverTargetCell === cid;
      const zoneTint = getZoneTint(appState, cid);

      // Generation cube pulse ONLY while actively generating (never STATE_FINALIZED === 6)
      if (isGenerating && !ghostTintRgb && (isActive || isHighlight || (state >= 2 && state <= 5))) {
        const cubeRgb = isActive ? parseColorToRgb(theme.active)
          : isHighlight ? parseColorToRgb(theme.hyperFuture)
          : (zoneTint ? zoneTint.rgb : getStateRgb(theme, state));
        const cubeR = (isActive ? 0.34 : isHighlight ? 0.28 : 0.22);
        const [wx, wy, wz] = proj.cellCenterWorld(x, y, z);
        drawShadedCube3D(ctx, proj, wx, wy, wz, cubeR, cubeR, cubeR, cubeRgb, cellAlpha * (isActive ? 0.92 : 0.62), null, 0.7);
      }

      // Vertical ±w3 shaft indicators
      if (!isGallery && ((mask & plane.wPosBit) === 0 || (mask & plane.wNegBit) === 0) && vis >= 0.3) {
        const hasUp = (mask & plane.wPosBit) === 0;
        const hasDown = (mask & plane.wNegBit) === 0;
        const shaftR = Math.max(2.2, proj.scale * proj.zoom * pt.persp * 0.08);
        ctx.save();
        ctx.fillStyle = hasUp ? rgbStr(parseColorToRgb(theme.cubeShaftUp), cellAlpha * 0.72) : rgbStr(parseColorToRgb(theme.cubeShaftDown), cellAlpha * 0.72);
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy - (hasUp ? shaftR * 1.4 : -shaftR * 1.4), shaftR * 0.65, 0, Math.PI * 2);
        ctx.fill();
        if (hasUp && hasDown) {
          ctx.fillStyle = rgbStr(parseColorToRgb(theme.cubeShaftDown), cellAlpha * 0.72);
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy + shaftR * 1.4, shaftR * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Hidden-axis portals: +h cyan inner diamond/ring, −h magenta outer halo ring
      if ((hasFuture || hasPast) && (cellAlpha >= 0.12 || isHovered || isPlayer)) {
        const pr = Math.max(3.8, Math.min(13, proj.scale * proj.zoom * pt.persp * (isGallery ? 0.2 : 0.22)));
        const pAlpha = clamp((zoneTint && zoneTint.dimmed ? 0.32 : 0.88) * Math.max(cellAlpha, 0.35), 0, 1);
        drawTemporalPortal(ctx, pt, hasFuture, hasPast, pr, pAlpha, theme, isHovered);
      }

      // Record hit target
      if (recordHits) {
        const hitR = Math.max(8, proj.scale * proj.zoom * pt.persp * 0.34);
        vs.hitTargets4D.push({
          cellId: cid,
          sx: pt.sx,
          sy: pt.sy,
          radius: hitR,
          camZ: pt.camZ + hitPriority,
        });
      }

      // Entities inside this cell
      if (drawEntities) {
        const gCtx = getGamificationCtx(appState);
        const fState = gCtx.fogState(cid);
        const fEnt = gCtx.fogEntityFactor(cid);
        const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);
        const er = Math.max(4, proj.scale * proj.zoom * pt.persp * (isGallery ? 0.2 : 0.22));
        if (gCtx.sealedSet && gCtx.sealedSet.has(cid) && fState > 0) {
          drawSealedMark4D(ctx, pt.sx, pt.sy, er * 0.92, alphaScale * 0.78, theme.isLight);
        }
        if (gCtx.chalkSet && gCtx.chalkSet.has(cid) && fState > 0) {
          drawChalkDiamond(ctx, pt.sx, pt.sy, er * 0.9, theme.isLight);
        }
        if (gCtx.echoHint) {
          if (isPlayer) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.35, pulse, theme.isLight, true);
          if (cid === gCtx.echoHint.nextCell) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.15, pulse, theme.isLight, false);
        }
        const [wx, wy, wz] = proj.cellCenterWorld(x, y, z);
        const playerActiveCube = Boolean(player && player.active);
        const solPreviewCube = Boolean(appState.showSolution && optimalCells.length > 1);
        const showStartCube = isStart && (playerActiveCube ? (((player.moves || 0) > 0 || solPreviewCube) && !isPlayer) : solPreviewCube);
        const showGoalCube = isGoal && (playerActiveCube ? !player.goalHidden : solPreviewCube);
        if (showStartCube && fState > 0) drawEntity3D(ctx, proj, wx, wy, wz, 1.0, 'start', {}, theme, (playerActiveCube ? alphaScale * 0.82 : alphaScale * 0.96) * (gCtx.fogEnabled ? gCtx.fogCellFactor(cid) : 1));
        if (gCtx.waystoneCells.has(cid) && fEnt > 0.01) drawEntity3D(ctx, proj, wx, wy, wz, 1.0, 'waystone', {}, theme, alphaScale * fEnt);
        if (hasPotion && fEnt > 0.01) drawEntity3D(ctx, proj, wx, wy, wz, 1.0, 'potion', {}, theme, alphaScale * fEnt);
        if (hasEnemy && fEnt > 0.01) drawEntity3D(ctx, proj, wx, wy, wz, 1.0, 'enemy', { enemy: enemyByCell.get(cid) }, theme, alphaScale * fEnt);
        if (showGoalCube) {
          const ga = alphaScale * (gCtx.fogEnabled ? Math.max(0.42, gCtx.fogCellFactor(cid)) : 1);
          drawEntity3D(ctx, proj, wx, wy, wz, 1.0, 'goal', { locked: playerActiveCube && gCtx.goalLocked }, theme, ga);
        }
        if (gCtx.ghostCell === cid) {
          drawEntity3D(ctx, proj, wx, wy, wz, 1.0, 'ghost', {}, theme, alphaScale);
        }
        if (isPlayer) {
          const px = bump ? wx + bump[plane.uAxis] : wx;
          const py = bump ? wy + bump[plane.vAxis] : wy;
          const pz = bump ? wz + bump[plane.wAxis] * proj.zSpread : wz;
          drawEntity3D(ctx, proj, px, py, pz, 1.0, 'player', { player }, theme, alphaScale);
        }
      }
    }

    // Route comparison optimal tour within this hyperplane slice
    {
      const gCtxR = getGamificationCtx(appState);
      if (gCtxR.compareRouteCells) {
        const tour = gCtxR.compareRouteCells;
        ctx.save();
        ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.92)' : 'rgba(52, 211, 153, 0.92)';
        ctx.lineWidth = isGallery ? 2.0 : 2.6;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.setLineDash([6, 4]);
        let drawing = false;
        ctx.beginPath();
        for (let i = 0; i < tour.length; i++) {
          const c = cellToCoord(tour[i], w, h, d);
          const cv = [c.x, c.y, c.z, c.t];
          if (cv[plane.hAxis] === sliceHVal) {
            const p = proj.projectCell(cv[plane.uAxis], cv[plane.vAxis], cv[plane.wAxis]);
            if (!drawing) { ctx.moveTo(p.sx, p.sy); drawing = true; }
            else ctx.lineTo(p.sx, p.sy);
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // Orange Breadcrumb Trail within this hyperplane slice
    if (visitedOrder.length >= 2) {
      const vo = visitedOrder;
      ctx.save();
      ctx.strokeStyle = `rgba(251, 146, 60, ${(0.82 * alphaScale).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, proj.scale * proj.zoom * 0.085);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 1; i < vo.length; i++) {
        const prev = vo[i - 1];
        const cur = vo[i];
        const a = cellToCoord(prev, w, h, d);
        const b = cellToCoord(cur, w, h, d);
        const av = [a.x, a.y, a.z, a.t];
        const bv = [b.x, b.y, b.z, b.t];
        if (av[plane.hAxis] !== sliceHVal || bv[plane.hAxis] !== sliceHVal) continue;
        const manh = Math.abs(av[0] - bv[0]) + Math.abs(av[1] - bv[1]) + Math.abs(av[2] - bv[2]) + Math.abs(av[3] - bv[3]);
        if (manh !== 1) continue;
        const pa = proj.projectCell(av[plane.uAxis], av[plane.vAxis], av[plane.wAxis]);
        const pb = proj.projectCell(bv[plane.uAxis], bv[plane.vAxis], bv[plane.wAxis]);
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // BFS Optimal Solution spline within this hyperplane slice
    if (appState.showSolution && optimalCells.length > 1) {
      drawEmeraldSolutionSpline(ctx, () => {
        let drawing = false;
        for (let i = 0; i < optimalCells.length; i++) {
          const c = cellToCoord(optimalCells[i], w, h, d);
          const cv = [c.x, c.y, c.z, c.t];
          if (cv[plane.hAxis] === sliceHVal) {
            const p = proj.projectCell(cv[plane.uAxis], cv[plane.vAxis], cv[plane.wAxis]);
            if (!drawing) { ctx.moveTo(p.sx, p.sy); drawing = true; }
            else ctx.lineTo(p.sx, p.sy);
          } else {
            drawing = false;
          }
        }
      }, isGallery ? 2.1 : 2.8, alphaScale, theme.isLight);
      ctx.save();

      // Faint portal exit dots where solution jumps along h±1
      for (let i = 0; i < optimalCells.length - 1; i++) {
        const a = cellToCoord(optimalCells[i], w, h, d);
        const b = cellToCoord(optimalCells[i + 1], w, h, d);
        const av = [a.x, a.y, a.z, a.t];
        const bv = [b.x, b.y, b.z, b.t];
        if (av[plane.hAxis] === sliceHVal && bv[plane.hAxis] !== sliceHVal) {
          const p = proj.projectCell(av[plane.uAxis], av[plane.vAxis], av[plane.wAxis]);
          ctx.fillStyle = bv[plane.hAxis] > av[plane.hAxis] ? rgbStr(futureRgb, alphaScale) : rgbStr(pastRgb, alphaScale);
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, isGallery ? 3.2 : 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  // ── Continuous 90° 4D Rotational Plane-Swap Transition ────────────────────
  function renderPlaneSwapTransition(ctx, cssW, cssH, appState, vs, theme) {
    const { w, h, d, sizeT } = getDims(appState);
    const total = w * h * d * sizeT;
    const walls4d = appState.walls4d;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { startCell, goalCell } = getStartGoal(appState, total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const optimalCells = getOptimalPath(appState);
    const optimalSet = getOptimalSet(optimalCells);

    const fromP = HYPERPLANES[vs.fromPlane] || HYPERPLANES.xyz;
    const toP = HYPERPLANES[vs.plane] || HYPERPLANES.xyz;
    const rawProgress = clamp(vs.planeSwapProgress, 0, 1);
    const alpha = easeInOutCubic(rawProgress);
    const Q = interpolateBasis4D(fromP.basis, toP.basis, alpha);

    const anchor = vs.swapAnchor || [
      Math.floor((w - 1) * 0.5),
      Math.floor((h - 1) * 0.5),
      Math.floor((d - 1) * 0.5),
      Math.floor((sizeT - 1) * 0.5),
    ];
    const anchorC = [
      anchor[0] + 0.5 - w * 0.5,
      anchor[1] + 0.5 - h * 0.5,
      anchor[2] + 0.5 - d * 0.5,
      anchor[3] + 0.5 - sizeT * 0.5,
    ];
    const hAnchor = dot4(Q[3], anchorC);

    // Interpolate bounding box extents for smooth projector framing
    const toDims = getPlaneDims(appState, toP);
    const fromDims = getPlaneDims(appState, fromP);
    const effW = lerp(fromDims.dimU, toDims.dimU, alpha);
    const effH = lerp(fromDims.dimV, toDims.dimV, alpha);
    const effD = lerp(fromDims.dimW, toDims.dimW, alpha);
    const proj = createProjector3D(cssW * 0.5, cssH * 0.54, cssW, cssH, effW, effH, effD, vs, { fitRatio: 0.66, zSpread: 1.0 });

    const project4 = (wx, wy, wz, wt) => {
      const q = matVec4(Q, [wx, wy, wz, wt]);
      const dh = q[3] - hAnchor;
      const p4 = 4.6 / Math.max(1.6, 4.6 - dh * 0.55);
      const pt = proj.projectWorld(q[0] * p4, q[1] * p4, q[2] * p4);
      pt.dh = dh;
      pt.p4 = p4;
      return pt;
    };

    // Subtle rotating 4D hypercube wireframe peaking at mid-swap
    const wireAlpha = 0.34 * Math.sin(alpha * Math.PI);
    if (wireAlpha > 0.01) {
      const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5, ht = sizeT * 0.5;
      const verts = [];
      for (let i = 0; i < 16; i++) {
        verts.push(project4(
          (i & 1) ? hw : -hw,
          (i & 2) ? hh : -hh,
          (i & 4) ? hd : -hd,
          (i & 8) ? ht : -ht
        ));
      }
      const frameRgb = parseColorToRgb(theme.cubeFrame);
      const futureRgb = parseColorToRgb(theme.hyperFuture);
      ctx.save();
      for (let a = 0; a < 16; a++) {
        for (let b = a + 1; b < 16; b++) {
          const diff = a ^ b;
          if ((diff & (diff - 1)) !== 0) continue;
          ctx.strokeStyle = diff === 8 ? rgbStr(futureRgb, wireAlpha) : rgbStr(frameRgb, wireAlpha * 0.85);
          ctx.lineWidth = diff === 8 ? 1.2 : 0.8;
          ctx.beginPath();
          ctx.moveTo(verts[a].sx, verts[a].sy);
          ctx.lineTo(verts[b].sx, verts[b].sy);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Project every 4D cell through the instantaneously rotated basis Q
    const pts = new Array(total);
    const visWeight = new Float32Array(total);
    const items = [];
    for (let t = 0; t < sizeT; t++) {
      for (let z = 0; z < d; z++) {
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const cid = coordToCell(x, y, z, t, w, h, d);
            const pt = project4(x + 0.5 - w * 0.5, y + 0.5 - h * 0.5, z + 0.5 - d * 0.5, t + 0.5 - sizeT * 0.5);
            pts[cid] = pt;
            const ad = Math.abs(pt.dh);
            let wSlice = ad < 1.55 ? Math.exp(-pt.dh * pt.dh * 1.4) : 0.0;
            if (cid === playerCell || cid === goalCell || cid === startCell || enemyByCell.has(cid) || potionCells.has(cid)) {
              wSlice = Math.max(wSlice, 0.72);
            }
            visWeight[cid] = wSlice;
            if (wSlice > 0.04) items.push({ cid, x, y, z, t, pt, wSlice });
          }
        }
      }
    }

    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const solRgb = parseColorToRgb(theme.active);

    // Draw open corridor ribs across ALL 4 axes so portals visibly unfold into hallways
    const swapWireOpacity = getWireOpacity(vs);
    if (walls4d && swapWireOpacity > 0.005) {
      const wireScale = clamp(swapWireOpacity / 0.75, 0, 1.3);
      const dirs = [
        [WALL4_EAST,   1, 0, 0, 0, false],
        [WALL4_SOUTH,  0, 1, 0, 0, false],
        [WALL4_UP,     0, 0, 1, 0, false],
        [WALL4_FUTURE, 0, 0, 0, 1, true],
      ];
      ctx.save();
      for (let i = 0; i < items.length; i++) {
        const { cid, x, y, z, t, pt, wSlice } = items[i];
        const mask = walls4d[cid];
        const zoneA = getZoneTint(appState, cid);
        for (let k = 0; k < dirs.length; k++) {
          const [bit, dx, dy, dz, dt, isTime] = dirs[k];
          if ((mask & bit) !== 0) continue;
          const nx = x + dx, ny = y + dy, nz = z + dz, nt = t + dt;
          if (nx >= w || ny >= h || nz >= d || nt >= sizeT) continue;
          const nid = coordToCell(nx, ny, nz, nt, w, h, d);
          const npt = pts[nid];
          const edgeVis = Math.max(wSlice, visWeight[nid]);
          if (edgeVis <= 0.08) continue;
          const col = (zoneA && !zoneA.dimmed) ? zoneA.rgb
            : (appState.showSolution && optimalSet.has(cid) && optimalSet.has(nid)) ? solRgb
            : isTime ? futureRgb
            : getEraRgb(t, sizeT, theme.isLight);
          ctx.strokeStyle = rgbStr(col, clamp(edgeVis * (isTime ? 0.78 : 0.56) * wireScale, 0, 1));
          ctx.lineWidth = isTime ? 2.0 : 1.45;
          ctx.beginPath();
          ctx.moveTo(pt.sx, pt.sy);
          ctx.lineTo(npt.sx, npt.sy);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Draw depth-sorted cell nodes & entities
    items.sort((a, b) => a.pt.camZ - b.pt.camZ);
    for (let i = 0; i < items.length; i++) {
      const { cid, t, pt, wSlice } = items[i];
      const zoneTint = getZoneTint(appState, cid);
      const heatRgb = getHeatmapTint(appState, cid, theme.isLight);
      const eraRgb = getEraRgb(t, sizeT, theme.isLight);
      const nodeRgb = zoneTint ? zoneTint.rgb : heatRgb ? heatRgb : visitedSet.has(cid) ? blendRgb(eraRgb, solRgb, 0.35) : eraRgb;
      const r = Math.max(3, Math.min(11, proj.scale * proj.zoom * pt.persp * 0.14 * pt.p4));
      ctx.save();
      ctx.fillStyle = rgbStr(nodeRgb, clamp(wSlice * (zoneTint && zoneTint.dimmed ? 0.2 : 0.72), 0, 1));
      ctx.strokeStyle = rgbStr(scaleRgb(nodeRgb, theme.isLight ? 0.6 : 1.2), clamp(wSlice * 0.85, 0, 1));
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const er = Math.max(4, proj.scale * proj.zoom * pt.persp * 0.22);
      if (cid === startCell && cid !== playerCell) drawEntityAtScreen(ctx, pt, er, 'start', {}, theme, wSlice);
      if (potionCells.has(cid)) drawEntityAtScreen(ctx, pt, er, 'potion', {}, theme, wSlice);
      if (enemyByCell.has(cid)) drawEntityAtScreen(ctx, pt, er, 'enemy', { enemy: enemyByCell.get(cid) }, theme, wSlice);
      if (cid === goalCell) drawEntityAtScreen(ctx, pt, er * 1.1, 'goal', {}, theme, Math.max(0.85, wSlice));
      if (cid === playerCell) drawEntityAtScreen(ctx, pt, er * 1.15, 'player', { player }, theme, 1.0);
    }

    // Live 4D rotation readout at bottom-left
    const deg = Math.round(alpha * (fromP.id !== 'xyz' && toP.id !== 'xyz' ? 120 : 90));
    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgbStr(futureRgb, 0.96);
    ctx.fillText(`4D ROTATION  ${deg}°  (${fromP.label} → ${toP.label})`, 14, cssH - 42);
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.68)' : 'rgba(226,232,240,0.65)';
    ctx.fillText(`Unfolding ${toP.label} hyperplane through 4th dimension`, 14, cssH - 22);
    ctx.restore();
  }

  // ── Mode 1: hyperslice (Time / Hyperplane Slice) ──────────────────────────
  function renderHyperslice(ctx, cssW, cssH, appState, vs, theme) {
    if (vs.planeSwapProgress < 1.0 && vs.fromPlane && vs.fromPlane !== vs.plane) {
      renderPlaneSwapTransition(ctx, cssW, cssH, appState, vs, theme);
      return;
    }

    const plane = getPlaneInfo(vs);
    const { dimU, dimV, dimW, dimH } = getPlaneDims(appState, plane);
    const curH = clamp((vs.sliceH != null ? vs.sliceH : vs.activeT) || 0, 0, dimH - 1);
    const wp = clamp(vs.warpProgress != null ? vs.warpProgress : 1.0, 0, 1);
    const eased = easeOutCubic(wp);

    const projBase = createProjector3D(cssW * 0.5, cssH * 0.54, cssW, cssH, dimU, dimV, dimW, vs, { fitRatio: 0.66 });

    // Smooth crossfade when scrubbing along the hidden axis h
    const prevHVal = vs.prevH != null ? vs.prevH : vs.prevT;
    if (wp < 1.0 && prevHVal != null && prevHVal !== curH && prevHVal >= 0 && prevHVal < dimH) {
      const shift = (1 - eased) * 46 * (vs.warpDir || 1);
      const projOut = createProjector3D(cssW * 0.5 - (eased * 46 * (vs.warpDir || 1)), cssH * 0.54, cssW, cssH, dimU, dimV, dimW, vs, { fitRatio: 0.66 });
      const projIn = createProjector3D(cssW * 0.5 + shift, cssH * 0.54, cssW, cssH, dimU, dimV, dimW, vs, { fitRatio: 0.66 });
      renderPlaneCube(ctx, projOut, plane, prevHVal, appState, vs, theme, {
        alphaScale: (1 - eased) * 0.65,
        recordHits: false,
        skipEntities: true,
      });
      renderPlaneCube(ctx, projIn, plane, curH, appState, vs, theme, {
        alphaScale: 0.35 + eased * 0.65,
        recordHits: true,
        highlightFrame: true,
      });
    } else {
      // Optional live h±1 spectral ghost overlay or peekH overlay
      const peek = vs.peekH != null ? vs.peekH : vs.peekT;
      if (peek != null && peek !== curH && peek >= 0 && peek < dimH) {
        const isPos = peek > curH;
        renderPlaneCube(ctx, projBase, plane, peek, appState, vs, theme, {
          alphaScale: 0.56,
          innerMode: 'xray',
          recordHits: false,
          skipEntities: true,
          skipBoundingBox: true,
          ghostTintRgb: parseColorToRgb(isPos ? theme.hyperFuture : theme.hyperPast),
          compareH: curH,
          showGhostTargets: true,
        });
      } else if (vs.ghostTemporal) {
        if (curH - 1 >= 0) {
          renderPlaneCube(ctx, projBase, plane, curH - 1, appState, vs, theme, {
            alphaScale: 0.44,
            innerMode: 'xray',
            recordHits: false,
            skipEntities: true,
            skipBoundingBox: true,
            ghostTintRgb: parseColorToRgb(theme.hyperPast),
            compareH: curH,
            showGhostTargets: true,
          });
        }
        if (curH + 1 < dimH) {
          renderPlaneCube(ctx, projBase, plane, curH + 1, appState, vs, theme, {
            alphaScale: 0.44,
            innerMode: 'xray',
            recordHits: false,
            skipEntities: true,
            skipBoundingBox: true,
            ghostTintRgb: parseColorToRgb(theme.hyperFuture),
            compareH: curH,
            showGhostTargets: true,
          });
        }
      }

      renderPlaneCube(ctx, projBase, plane, curH, appState, vs, theme, {
        alphaScale: 1.0,
        recordHits: true,
      });
    }

    drawCompassTriad3D(ctx, projBase, theme, plane);

    // Subtle hyperplane header pill (bottom-left to clear floating #hyper4d-toolbar)
    const eraRgb = getEraRgb(curH, dimH, theme.isLight);
    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const peekLbl = vs.peekH != null ? vs.peekH : vs.peekT;
    const isPeeking = peekLbl != null && peekLbl !== curH;
    const showGhostLegend = Boolean(vs.ghostTemporal && !isPeeking);
    const baseTitle = plane.id === 'xyz'
      ? `TIME SLICE  T${curH} / T${dimH - 1}`
      : `PLANE ${plane.label}  ·  ${plane.hName}${curH} / ${plane.hName}${dimH - 1}`;
    const label = isPeeking
      ? `${baseTitle} (peek ${plane.hName}${peekLbl})`
      : baseTitle;
    ctx.fillStyle = rgbStr(eraRgb, 0.96);
    ctx.fillText(label, 14, showGhostLegend ? cssH - 58 : cssH - 42);

    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    if (showGhostLegend) {
      const ghostY = cssH - 40;
      ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.72)' : 'rgba(226,232,240,0.72)';
      ctx.fillText('Ghost:', 14, ghostY);
      const pastAlpha = curH === 0 ? 0.3 : 0.95;
      ctx.fillStyle = rgbStr(parseColorToRgb(theme.hyperPast), pastAlpha);
      ctx.fillText(`┄ ${plane.hName}−1 ${plane.hNegLabel}`, 58, ghostY);
      const futureAlpha = curH === dimH - 1 ? 0.3 : 0.95;
      ctx.fillStyle = rgbStr(parseColorToRgb(theme.hyperFuture), futureAlpha);
      ctx.fillText(`┄ ${plane.hName}+1 ${plane.hPosLabel}`, 158, ghostY);
    }

    const posText = `◆ +${plane.hName} ${plane.hPosLabel}`;
    const negText = `○ −${plane.hName} ${plane.hNegLabel}`;
    ctx.fillStyle = theme.hyperFuture;
    ctx.fillText(posText, 14, cssH - 22);
    ctx.fillStyle = theme.hyperPast;
    ctx.fillText(negText, 108, cssH - 22);
    ctx.restore();
  }

  // ── Mode 2: gallery (Side-by-Side Hyperplane Gallery) ─────────────────────
  function renderGallery(ctx, cssW, cssH, appState, vs, theme) {
    const plane = getPlaneInfo(vs);
    const { dimU, dimV, dimW, dimH, dims4 } = getPlaneDims(appState, plane);
    const [w, h, d, sizeT] = dims4;
    const walls4d = appState.walls4d;
    const curH = clamp((vs.sliceH != null ? vs.sliceH : vs.activeT) || 0, 0, dimH - 1);
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { visitedSet } = buildEntityLookup(player);
    const optimalCells = getOptimalPath(appState);
    const optimalEdgeSet = new Set();
    for (let i = 0; i < optimalCells.length - 1; i++) {
      const a = optimalCells[i], b = optimalCells[i + 1];
      optimalEdgeSet.add(a < b ? `${a}:${b}` : `${b}:${a}`);
    }

    const isSS = Boolean(appState.screensaverActive);
    const headerH = isSS ? 26 : 0;
    const arcHeadroom = isSS ? Math.min(40, cssH * 0.065) : 0;
    const topPad = isSS ? Math.max(20, cssH * 0.035) : 108;
    const bottomPad = isSS ? Math.max(24, cssH * 0.04) : 36;
    const padX = isSS ? Math.max(24, cssW * 0.035) : Math.max(18, cssW * 0.035);
    const slotW = (cssW - padX * 2) / Math.max(1, dimH);
    const slotTop = isSS ? (topPad + headerH + arcHeadroom) : (topPad + 24);
    const slotH = Math.max(100, cssH - slotTop - bottomPad);
    const cy = isSS ? (slotTop + slotH * 0.5) : (topPad + 24 + (cssH - topPad - 36 - 24) * 0.54);

    const innerMode = normalizeInnerMode(vs.innerMode);
    const spread = vs.zSpread != null ? vs.zSpread : (innerMode === 'exploded' ? (Number.isFinite(vs.explodeSpacing) ? clamp(vs.explodeSpacing, 1.15, 3.60) : 2.05) : 1.0);

    const projs = [];
    for (let hv = 0; hv < dimH; hv++) {
      const cx = padX + slotW * (hv + 0.5);
      const isAct = hv === curH;
      const proj = createProjector3D(cx, cy, slotW * 0.94, slotH, dimU, dimV, dimW, vs, {
        fitRatio: isAct ? 0.78 : 0.70,
        zSpread: spread,
        screensaverFit: isSS,
        innerMode,
        availHalfW: slotW * 0.45,
        availHalfH: slotH * 0.46,
        scaleMult: isAct ? 1.0 : 0.90,
      });
      projs.push(proj);
    }

    // Build scoped set for luminous hyper-bridge arcs
    const scopeNeighbors = new Set();
    if (!vs.showAllRifts && playerCell >= 0) {
      scopeNeighbors.add(playerCell);
      const nb = getOpenNeighbors4D(walls4d, w, h, d, sizeT, playerCell);
      for (let i = 0; i < nb.length; i++) {
        if (nb[i].open && nb[i].neighbor >= 0) scopeNeighbors.add(nb[i].neighbor);
      }
    }

    // Render sibling slices first (62% clarity), then bridge arcs, then active slice (100% clarity)
    for (let hv = 0; hv < dimH; hv++) {
      if (hv === curH) continue;
      renderPlaneCube(ctx, projs[hv], plane, hv, appState, vs, theme, {
        alphaScale: 0.62,
        innerMode,
        isGallery: true,
        recordHits: true,
        hitPriority: -10,
      });
    }

    // Curved 3D hyper-bridge arcs connecting open hPosBit passages between hv and hv+1
    if (walls4d && dimH > 1) {
      const futureRgb = parseColorToRgb(theme.hyperFuture);
      const bridgeRgb = parseColorToRgb(theme.hyperBridge);
      const solRgb = parseColorToRgb(theme.active);
      const ca = [0, 0, 0, 0];
      const cb = [0, 0, 0, 0];

      ctx.save();
      for (let hv = 0; hv < dimH - 1; hv++) {
        ca[plane.hAxis] = hv;
        cb[plane.hAxis] = hv + 1;
        for (let w3 = 0; w3 < dimW; w3++) {
          ca[plane.wAxis] = w3; cb[plane.wAxis] = w3;
          for (let v = 0; v < dimV; v++) {
            ca[plane.vAxis] = v; cb[plane.vAxis] = v;
            for (let u = 0; u < dimU; u++) {
              ca[plane.uAxis] = u; cb[plane.uAxis] = u;
              const a = coordToCell(ca[0], ca[1], ca[2], ca[3], w, h, d);
              if ((walls4d[a] & plane.hPosBit) !== 0) continue;
              const b = coordToCell(cb[0], cb[1], cb[2], cb[3], w, h, d);
              const edgeKey = a < b ? `${a}:${b}` : `${b}:${a}`;
              const isOptimalEdge = appState.showSolution && optimalEdgeSet.has(edgeKey);
              const isLocalEdge = scopeNeighbors.has(a) || scopeNeighbors.has(b) || visitedSet.has(a) || visitedSet.has(b);

              if (!vs.showAllRifts && !isOptimalEdge && !isLocalEdge && (playerCell >= 0 || appState.showSolution)) {
                continue;
              }
              if (!vs.showAllRifts && playerCell < 0 && !appState.showSolution && (u + v + w3) % 2 !== 0) {
                continue;
              }

              const pa = projs[hv].projectCell(u, v, w3);
              const pb = projs[hv + 1].projectCell(u, v, w3);
              const mx = (pa.sx + pb.sx) * 0.5;
              const arch = Math.min(48, Math.abs(pb.sx - pa.sx) * 0.28 + 14);
              let my = Math.min(pa.sy, pb.sy) - arch;
              if (isSS) {
                const minPeakY = topPad + headerH + 4;
                const minMy = 2 * minPeakY - 0.5 * (pa.sy + pb.sy);
                if (my < minMy) my = minMy;
              }

              const emeraldRgbG = theme.isLight ? [4, 120, 87] : [52, 211, 153];
              const color = isOptimalEdge ? emeraldRgbG : (isLocalEdge ? futureRgb : bridgeRgb);
              const alpha = isOptimalEdge ? 0.86 : (isLocalEdge ? 0.72 : (vs.showAllRifts ? 0.28 : 0.42));
              ctx.strokeStyle = rgbStr(color, alpha);
              ctx.lineWidth = isOptimalEdge ? 2.1 : (isLocalEdge ? 1.8 : 1.0);
              ctx.beginPath();
              ctx.moveTo(pa.sx, pa.sy);
              ctx.quadraticCurveTo(mx, my, pb.sx, pb.sy);
              ctx.stroke();

              if (isOptimalEdge || isLocalEdge) {
                const smx = 0.25 * pa.sx + 0.5 * mx + 0.25 * pb.sx;
                const smy = 0.25 * pa.sy + 0.5 * my + 0.25 * pb.sy;
                ctx.fillStyle = rgbStr(color, alpha);
                ctx.beginPath();
                ctx.arc(smx, smy, isOptimalEdge ? 2.8 : 2.2, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
      }
      ctx.restore();
    }

    // Active slice on top at full clarity
    renderPlaneCube(ctx, projs[curH], plane, curH, appState, vs, theme, {
      alphaScale: 1.0,
      innerMode,
      isGallery: true,
      recordHits: true,
      hitPriority: 10,
      highlightFrame: true,
    });

    // Slice headers (T0..T3, X0..X3, Y0..Y3, Z0..Z3)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let hv = 0; hv < dimH; hv++) {
      const cx = padX + slotW * (hv + 0.5);
      const isAct = hv === curH;
      const eraRgb = getEraRgb(hv, dimH, theme.isLight);
      const label = `${plane.hName}${hv}`;
      ctx.font = `${isAct ? '800' : '600'} ${isAct ? 13 : 11}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.fillStyle = isAct
        ? rgbStr(eraRgb, 1.0)
        : (theme.isLight ? 'rgba(44,34,24,0.62)' : 'rgba(226,232,240,0.58)');
      ctx.fillText(label, cx, topPad + 4);
      if (isAct) {
        ctx.fillStyle = rgbStr(eraRgb, 0.9);
        ctx.fillRect(cx - 18, topPad + 20, 36, 2.2);
      }
    }
    ctx.restore();
  }

  // ── Mode 3: tesseract (Genuine 4D → 3D → 2D) ──────────────────────────────
  function drawTesseractWireframe(ctx, proj, theme) {
    const hw = proj.w * 0.5;
    const hh = proj.h * 0.5;
    const hd = proj.d * 0.5;
    const ht = proj.sizeT * 0.5;

    const verts = [];
    for (let i = 0; i < 16; i++) {
      const wx = (i & 1) ? hw : -hw;
      const wy = (i & 2) ? hh : -hh;
      const wz = (i & 4) ? hd : -hd;
      const wt = (i & 8) ? ht : -ht;
      verts.push(proj.projectWorld4D(wx, wy, wz, wt));
    }

    const baseRgb = parseColorToRgb(theme.cubeFrame);
    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);

    ctx.save();
    for (let a = 0; a < 16; a++) {
      for (let b = a + 1; b < 16; b++) {
        const diff = a ^ b;
        // Connect vertices differing in exactly 1 bit (32 edges total)
        if ((diff & (diff - 1)) !== 0) continue;
        const va = verts[a];
        const vb = verts[b];
        const isTemporal = diff === 8;
        const depth = clamp(((va.camZ + vb.camZ) * 0.5 + 1.5) / 3.0, 0, 1);
        if (isTemporal) {
          const tCol = blendRgb(pastRgb, futureRgb, depth);
          ctx.strokeStyle = rgbStr(tCol, 0.22 + depth * 0.28);
          ctx.lineWidth = 1.0 + depth * 0.6;
        } else {
          ctx.strokeStyle = rgbStr(baseRgb, 0.14 + depth * 0.28);
          ctx.lineWidth = 0.8 + depth * 0.5;
        }
        ctx.beginPath();
        ctx.moveTo(va.sx, va.sy);
        ctx.lineTo(vb.sx, vb.sy);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function renderTesseract(ctx, cssW, cssH, appState, vs, theme) {
    const { w, h, d, sizeT } = getDims(appState);
    const total = w * h * d * sizeT;
    const walls4d = appState.walls4d;
    const cellStates = appState.cellStates;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { startCell, goalCell } = getStartGoal(appState, total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const highlightSet = getHighlightSet(appState);
    const optimalCells = getOptimalPath(appState);
    const optimalSet = getOptimalSet(optimalCells);
    const activeCell = appState.activeCell != null ? appState.activeCell : -1;
    const activeT = clamp(vs.activeT || 0, 0, sizeT - 1);

    const curPlane = getPlaneInfo(vs);
    const fromPlaneObj = (vs.planeSwapProgress < 1.0 && vs.fromPlane && HYPERPLANES[vs.fromPlane])
      ? HYPERPLANES[vs.fromPlane]
      : curPlane;
    vs.planeBasis = (vs.planeSwapProgress < 1.0 && fromPlaneObj.id !== curPlane.id)
      ? interpolateBasis4D(fromPlaneObj.basis, curPlane.basis, easeInOutCubic(vs.planeSwapProgress))
      : curPlane.basis;
    const proj = createProjector4D(cssW, cssH, w, h, d, sizeT, vs, { screensaverFit: Boolean(appState.screensaverActive) });
    vs.planeBasis = null;
    drawTesseractWireframe(ctx, proj, theme);

    const focus4D = playerCell >= 0
      ? computeBfsDistances4D(walls4d, w, h, d, sizeT, playerCell, 3)
      : null;

    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    const solRgb = parseColorToRgb(theme.active);

    // Pre-project all cells
    const pts = new Array(total);
    const items = [];
    for (let t = 0; t < sizeT; t++) {
      for (let z = 0; z < d; z++) {
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const cid = coordToCell(x, y, z, t, w, h, d);
            const pt = proj.projectCell4D(x, y, z, t);
            pts[cid] = pt;
            items.push({ cid, x, y, z, t, pt });
          }
        }
      }
    }

    // 1. Open corridor edges (sorted roughly by average camZ)
    const wireOpacity = getWireOpacity(vs);
    if (walls4d && wireOpacity > 0.005) {
      const edges = [];
      const localScale = clamp(wireOpacity / 0.60, 0, 1);
      const xrayMix = smoothstep((wireOpacity - 0.60) / 0.40);
      const noFocusScale = wireOpacity <= 0.75
        ? (wireOpacity / 0.75)
        : lerp(1.0, 1.45, (wireOpacity - 0.75) / 0.25);

      for (let i = 0; i < items.length; i++) {
        const { cid, x, y, z, t, pt } = items[i];
        const mask = walls4d[cid];
        const zoneA = getZoneTint(appState, cid);
        const dirs = [
          [WALL4_EAST,   1, 0, 0, 0, false],
          [WALL4_SOUTH,  0, 1, 0, 0, false],
          [WALL4_UP,     0, 0, 1, 0, false],
          [WALL4_FUTURE, 0, 0, 0, 1, true],
        ];
        for (let k = 0; k < dirs.length; k++) {
          const [bit, dx, dy, dz, dt, isTemporal] = dirs[k];
          if ((mask & bit) !== 0) continue;
          const nx = x + dx, ny = y + dy, nz = z + dz, nt = t + dt;
          if (nx >= w || ny >= h || nz >= d || nt >= sizeT) continue;
          const nid = coordToCell(nx, ny, nz, nt, w, h, d);
          const npt = pts[nid];

          let alpha = isTemporal ? 0.56 : 0.28;
          if (focus4D) {
            const da = focus4D.has(cid);
            const db = focus4D.has(nid);
            const vis = visitedSet.has(cid) || visitedSet.has(nid);
            const fullAlpha = isTemporal ? 0.85 : 0.56;
            if (da || db || vis) alpha = fullAlpha;
            else alpha = isTemporal ? 0.22 : 0.10;
            alpha = localScale * lerp(alpha, Math.max(alpha, fullAlpha), xrayMix);
          } else {
            if (t === activeT || nt === activeT) {
              alpha = isTemporal ? 0.68 : 0.42;
            }
            alpha = clamp(alpha * noFocusScale, 0, 0.96);
          }

          const zoneB = getZoneTint(appState, nid);
          if (zoneA && zoneB && zoneA.dimmed && zoneB.dimmed) alpha *= 0.25;
          else if ((zoneA && zoneA.focused) || (zoneB && zoneB.focused)) alpha = Math.max(alpha, 0.78 * clamp(wireOpacity / 0.5, 0, 1));

          edges.push({
            a: pt, b: npt,
            camZ: (pt.camZ + npt.camZ) * 0.5,
            color: (zoneA && zoneA.focused) ? zoneA.rgb
              : (zoneB && zoneB.focused) ? zoneB.rgb
              : isTemporal ? blendRgb(pastRgb, futureRgb, (t + 0.5) / Math.max(1, sizeT - 0.5))
              : getEraRgb(t, sizeT, theme.isLight),
            alpha,
            width: isTemporal ? 1.55 : 0.95,
          });
        }
      }
      edges.sort((p, q) => p.camZ - q.camZ);
      const autoLod4D = total >= 120;
      const minEZ = autoLod4D && edges.length > 0 ? edges[0].camZ : 0;
      const maxEZ = autoLod4D && edges.length > 0 ? edges[edges.length - 1].camZ : 1;
      const spanEZ = Math.max(0.01, maxEZ - minEZ);

      ctx.save();
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        let a = e.alpha;
        if (autoLod4D) {
          const df = clamp((e.camZ - minEZ) / spanEZ, 0, 1);
          a *= lerp(0.36, 1.0, smoothstep(df / 0.58));
        }
        if (a <= 0.03) continue;
        ctx.strokeStyle = rgbStr(e.color, a);
        ctx.lineWidth = e.width;
        ctx.beginPath();
        ctx.moveTo(e.a.sx, e.a.sy);
        ctx.lineTo(e.b.sx, e.b.sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Depth-sorted 4D cell nodes
    items.sort((a, b) => a.pt.camZ - b.pt.camZ);
    const bump = getBumpOffset(appState);

    for (let i = 0; i < items.length; i++) {
      const { cid, x, y, z, t, pt } = items[i];
      const state = cellStates ? cellStates[cid] : 0;
      const isPlayer = cid === playerCell;
      const isGoal = Boolean(player && player.active && !player.goalHidden) && cid === goalCell;
      const isStart = Boolean(player && player.active && (player.moves || 0) > 0 && cid !== playerCell) && cid === startCell;
      const isActive = cid === activeCell;
      const isHighlight = highlightSet.has(cid);
      const isVisited = visitedSet.has(cid);
      const isOptimal = appState.showSolution && optimalSet.has(cid);
      const hasEnemy = enemyByCell.has(cid);
      const hasPotion = potionCells.has(cid);
      const isHovered = vs.hoverTargetCell === cid;
      const zoneTint = getZoneTint(appState, cid);
      const heatRgb = getHeatmapTint(appState, cid, theme.isLight);
      const eraRgb = getEraRgb(t, sizeT, theme.isLight);

      let alpha = 0.72;
      if (focus4D) {
        if (isPlayer || isGoal || isStart || hasEnemy || hasPotion || isOptimal || isVisited) alpha = 1.0;
        else if (focus4D.has(cid)) alpha = Math.max(0.45, 0.9 - focus4D.get(cid) * 0.16);
        else alpha = 0.14;
      } else if (t === activeT || isActive || isHighlight || isOptimal) {
        alpha = 0.92;
      } else {
        alpha = 0.44;
      }

      if (zoneTint) {
        if (zoneTint.dimmed && !isPlayer && !isGoal) alpha *= 0.2;
        else if (zoneTint.focused) alpha = Math.max(alpha, 0.94);
      }

      const nodeRgb = zoneTint ? zoneTint.rgb
        : heatRgb ? heatRgb
        : (state >= 2 && !(player && player.active)) ? getStateRgb(theme, state)
        : isActive ? solRgb
        : isHighlight ? futureRgb
        : isVisited ? blendRgb(eraRgb, solRgb, 0.45)
        : eraRgb;

      const baseR = Math.max(2.2, Math.min(11, 5.2 * pt.persp * zoomFactor(vs)));
      const r = isActive ? baseR * 1.45
        : isHighlight ? baseR * 1.25
        : (zoneTint && zoneTint.focused) ? baseR * 1.18
        : isOptimal ? baseR * 1.1
        : baseR * (t === activeT ? 1.0 : 0.76);

      // Draw cube-ish 4D node dot
      if (alpha > 0.04) {
        ctx.save();
        ctx.fillStyle = rgbStr(nodeRgb, alpha * (zoneTint && zoneTint.dimmed ? 0.5 : 0.88));
        ctx.strokeStyle = isHovered
          ? rgbStr(solRgb, 1.0)
          : (zoneTint && zoneTint.focused
            ? rgbStr(theme.isLight ? [30, 24, 18] : [255, 255, 255], 0.85)
            : rgbStr(scaleRgb(nodeRgb, theme.isLight ? 0.55 : 1.25), alpha * 0.65));
        ctx.lineWidth = isHovered ? 2.0 : (zoneTint && zoneTint.focused ? 1.4 : 0.75);
        ctx.beginPath();
        if (isActive || isHighlight || (state >= 2 && !(player && player.active))) {
          ctx.rect(pt.sx - r, pt.sy - r, r * 2, r * 2);
        } else {
          ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Hit target
      vs.hitTargets4D.push({
        cellId: cid,
        sx: pt.sx,
        sy: pt.sy,
        radius: Math.max(7, r + 4),
        camZ: pt.camZ + (t === activeT ? 2 : 0),
      });

      // Entities on top
      const gCtx = getGamificationCtx(appState);
      const fState = gCtx.fogState(cid);
      const fEnt = gCtx.fogEntityFactor(cid);
      const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);
      const er = Math.max(4.5, baseR * 1.25);
      if (gCtx.sealedSet && gCtx.sealedSet.has(cid) && fState > 0) drawSealedMark4D(ctx, pt.sx, pt.sy, er * 0.92, 0.78, theme.isLight);
      if (gCtx.chalkSet && gCtx.chalkSet.has(cid) && fState > 0) drawChalkDiamond(ctx, pt.sx, pt.sy, er * 0.9, theme.isLight);
      if (gCtx.echoHint) {
        if (isPlayer) {
          drawEchoRing(ctx, pt.sx, pt.sy, er * 1.35, pulse, theme.isLight, true);
          if (pts[gCtx.echoHint.nextCell]) drawEchoRiftChevron(ctx, pt, pts[gCtx.echoHint.nextCell], er * 1.25, pulse, theme.isLight);
        }
        if (cid === gCtx.echoHint.nextCell) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.15, pulse, theme.isLight, false);
      }
      const playerActiveT = Boolean(player && player.active);
      const solPreviewT = Boolean(appState.showSolution && optimalCells.length > 1);
      if ((playerActiveT ? (((player.moves || 0) > 0 || solPreviewT) && !isPlayer) : solPreviewT) && cid === startCell && fState > 0) {
        drawEntityAtScreen(ctx, pt, er, 'start', {}, theme, (playerActiveT ? 0.82 : 0.96) * (gCtx.fogEnabled ? gCtx.fogCellFactor(cid) : 1));
      }
      if (gCtx.waystoneCells.has(cid) && fEnt > 0.01) drawEntityAtScreen(ctx, pt, er, 'waystone', {}, theme, fEnt);
      if (hasPotion && fEnt > 0.01) drawEntityAtScreen(ctx, pt, er, 'potion', {}, theme, fEnt);
      if (hasEnemy && fEnt > 0.01) drawEntityAtScreen(ctx, pt, er, 'enemy', { enemy: enemyByCell.get(cid) }, theme, fEnt);
      if ((playerActiveT ? !player.goalHidden : solPreviewT) && cid === goalCell) {
        drawEntityAtScreen(ctx, pt, er * 1.15, 'goal', { locked: playerActiveT && gCtx.goalLocked }, theme, gCtx.fogEnabled ? Math.max(0.42, gCtx.fogCellFactor(cid)) : 1.0);
      }
      if (gCtx.ghostCell === cid) drawEntityAtScreen(ctx, pt, er, 'ghost', {}, theme, 1.0);
      if (isPlayer) {
        const [bx, by, bz, bt] = proj.cellCenterWorld4D(x, y, z, t);
        const pPt = bump
          ? proj.projectWorld4D(bx + bump[0], by + bump[1], bz + bump[2], bt + bump[3])
          : pt;
        drawEntityAtScreen(ctx, pPt, er * 1.25, 'player', { player }, theme, 1.0);
      }
    }

    // 3b. 4D Time-Ribbon (last 12 visitedCells across T layers)
    if (visitedOrder.length >= 2) {
      drawTimeRibbon4D(ctx, visitedOrder, (cid) => pts[cid], theme.isLight);
    }

    // 3c. Route comparison optimal tour (emerald, dashed)
    {
      const gCtxR = getGamificationCtx(appState);
      if (gCtxR.compareRouteCells) {
        const tour = gCtxR.compareRouteCells;
        ctx.save();
        ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.92)' : 'rgba(52, 211, 153, 0.92)';
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < tour.length; i++) {
          const p = pts[tour[i]];
          if (!p) continue;
          if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
          else ctx.lineTo(p.sx, p.sy);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. 4D BFS Optimal Solution spline
    if (appState.showSolution && optimalCells.length > 1) {
      drawEmeraldSolutionSpline(ctx, () => {
        let started = false;
        for (let i = 0; i < optimalCells.length; i++) {
          const p = pts[optimalCells[i]];
          if (!p) continue;
          if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
          else ctx.lineTo(p.sx, p.sy);
        }
      }, 2.6, 1.0, theme.isLight);
    }

    // HUD labels (bottom-left stacked cleanly to clear floating #hyper4d-toolbar)
    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.cubeText;
    const planeTag = curPlane.id !== 'xyz' ? ` · ${curPlane.label}` : '';
    ctx.fillText(`TESSERACT 4D  (${w}×${h}×${d}×${sizeT})${planeTag}`, 14, cssH - 54);

    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.68)' : 'rgba(226,232,240,0.65)';
    ctx.fillText(
      `XW ${(vs.rotXW * 57.2958).toFixed(0)}°  YW ${(vs.rotYW * 57.2958).toFixed(0)}°  ·  Shift+Drag / Right-Drag: 4D Orbit`,
      14, cssH - 36
    );

    // Mini spectral era key bottom-left
    const keyY = cssH - 18;
    for (let t = 0; t < sizeT; t++) {
      const kx = 14 + t * 38;
      ctx.fillStyle = rgbStr(getEraRgb(t, sizeT, theme.isLight), 0.95);
      ctx.fillRect(kx, keyY, 10, 10);
      ctx.fillStyle = t === activeT ? theme.cubeText : (theme.isLight ? 'rgba(44,34,24,0.6)' : 'rgba(226,232,240,0.6)');
      ctx.font = `${t === activeT ? '800' : '500'} 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.fillText(`T${t}`, kx + 14, keyY);
    }
    ctx.restore();
  }

  function zoomFactor(vs) {
    return clamp(vs.zoom || 1.0, 0.5, 2.2);
  }

  // ── Mode 4: morph (Continuous Past/Future 3D Slice Morph) ─────────────────
  function renderMorph(ctx, cssW, cssH, appState, vs, theme) {
    if (vs.planeSwapProgress < 1.0 && vs.fromPlane && vs.fromPlane !== vs.plane) {
      renderPlaneSwapTransition(ctx, cssW, cssH, appState, vs, theme);
      return;
    }

    const plane = getPlaneInfo(vs);
    const { dimU, dimV, dimW, dimH, dims4 } = getPlaneDims(appState, plane);
    const [w, h, d, sizeT] = dims4;
    const total = w * h * d * sizeT;
    const maxH = Math.max(0, dimH - 1);
    vs.morphMaxH = maxH;

    const hVal = clamp(vs.morphH != null ? vs.morphH : (vs.sliceH || 0), 0, maxH);
    const h0 = Math.floor(hVal);
    const h1 = Math.min(maxH, h0 + 1);
    const hRound = Math.round(hVal);
    const f = hVal - h0;
    const s = f * f * (3 - 2 * f); // smoothstep
    const midPulse = Math.sin(f * Math.PI);

    const innerMode = normalizeInnerMode(vs.innerMode);
    const wireOpacity = getWireOpacity(vs);
    const focusW = clamp((vs.sliceW != null ? vs.sliceW : vs.sliceZ) || 0, 0, Math.max(0, dimW - 1));
    const spread = (vs.zSpread != null ? vs.zSpread : (innerMode === 'exploded' ? (Number.isFinite(vs.explodeSpacing) ? clamp(vs.explodeSpacing, 1.15, 3.60) : 2.05) : 1.0));

    const walls4d = appState.walls4d;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const hasPlayer = playerCell >= 0;
    const { startCell, goalCell } = getStartGoal(appState, total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const optimalCells = getOptimalPath(appState);
    const optimalSet = getOptimalSet(optimalCells);

    // Slightly elevated center to leave crisp clearance for bottom #hyper4d-morph-bar
    const isSS = Boolean(appState.screensaverActive);
    const proj = createProjector3D(cssW * 0.5, isSS ? cssH * 0.5 : cssH * 0.48, cssW, cssH, dimU, dimV, dimW, vs, {
      fitRatio: 0.62,
      zSpread: spread,
      screensaverFit: isSS,
      innerMode,
    });

    const eraRgb0 = getEraRgb(h0, dimH, theme.isLight);
    const eraRgb1 = getEraRgb(h1, dimH, theme.isLight);
    const eraRgb = blendRgb(eraRgb0, eraRgb1, s);
    const floorRgb = parseColorToRgb(theme.cubeFloor);
    const wallRgb = parseColorToRgb(theme.wall);
    const wallPaneRgb = parseColorToRgb(theme.cubeWallPane);
    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    const solRgb = parseColorToRgb(theme.active);
    const shaftRgb = parseColorToRgb(theme.cubeShaftUp);
    const outlineRgb = parseColorToRgb(theme.cubeCorridorOutline);
    const defaultHorizRgb = blendRgb(outlineRgb, shaftRgb, 0.48);
    const frameRgb = parseColorToRgb(theme.cubeFrame);
    const textRgb = parseColorToRgb(theme.cubeText);
    const emeraldRgb = theme.isLight ? [4, 120, 87] : [52, 211, 153];

    // Optional live h+-1 spectral ghost overlay or peekH overlay
    const peek = vs.peekH != null ? vs.peekH : vs.peekT;
    const isPeeking = peek != null && peek !== hRound && peek >= 0 && peek < dimH;
    if (isPeeking) {
      const isPos = peek > hRound;
      renderPlaneCube(ctx, proj, plane, peek, appState, vs, theme, {
        alphaScale: 0.56,
        innerMode: 'xray',
        recordHits: false,
        skipEntities: true,
        skipBoundingBox: true,
        ghostTintRgb: parseColorToRgb(isPos ? theme.hyperFuture : theme.hyperPast),
        compareH: hRound,
        showGhostTargets: true,
      });
    } else if (vs.ghostTemporal) {
      if (hRound - 1 >= 0) {
        renderPlaneCube(ctx, proj, plane, hRound - 1, appState, vs, theme, {
          alphaScale: 0.44,
          innerMode: 'xray',
          recordHits: false,
          skipEntities: true,
          skipBoundingBox: true,
          ghostTintRgb: pastRgb,
          compareH: hRound,
          showGhostTargets: true,
        });
      }
      if (hRound + 1 < dimH) {
        renderPlaneCube(ctx, proj, plane, hRound + 1, appState, vs, theme, {
          alphaScale: 0.44,
          innerMode: 'xray',
          recordHits: false,
          skipEntities: true,
          skipBoundingBox: true,
          ghostTintRgb: futureRgb,
          compareH: hRound,
          showGhostTargets: true,
        });
      }
    }

    drawBoundingCube3D(ctx, proj, theme, 1.0, null);

    const bfsFocus = playerCell >= 0
      ? computeBfsDistances4D(walls4d, w, h, d, sizeT, playerCell, 5)
      : null;

    const c4a = [0, 0, 0, 0];
    const c4b = [0, 0, 0, 0];
    const c4r = [0, 0, 0, 0];
    c4a[plane.hAxis] = h0;
    c4b[plane.hAxis] = h1;
    c4r[plane.hAxis] = hRound;

    const cellAt = (arr, u, v, w3) => {
      arr[plane.uAxis] = u;
      arr[plane.vAxis] = v;
      arr[plane.wAxis] = w3;
      return coordToCell(arr[0], arr[1], arr[2], arr[3], w, h, d);
    };

    const items = [];
    const visByUvw = new Float32Array(dimU * dimV * dimW);
    const cell0ByUvw = new Int32Array(dimU * dimV * dimW);
    const cell1ByUvw = new Int32Array(dimU * dimV * dimW);
    const idxUvw = (u, v, w3) => (w3 * dimV + v) * dimU + u;
    let minCamZ = Infinity;
    let maxCamZ = -Infinity;

    const calcVis = (cid, mask) => {
      if (cid === playerCell || cid === goalCell || cid === startCell || enemyByCell.has(cid) || potionCells.has(cid) || (appState.showSolution && optimalSet.has(cid)) || visitedSet.has(cid)) {
        return 1.0;
      }
      if (bfsFocus) {
        const dist = bfsFocus.get(cid);
        if (dist != null) return Math.max(0.32, 1.0 - dist * 0.14);
        if ((mask & plane.hPosBit) === 0 || (mask & plane.hNegBit) === 0) return 0.30;
        return 0.13;
      }
      return 0.52;
    };

    for (let w3 = 0; w3 < dimW; w3++) {
      for (let v = 0; v < dimV; v++) {
        for (let u = 0; u < dimU; u++) {
          const cid0 = cellAt(c4a, u, v, w3);
          const cid1 = cellAt(c4b, u, v, w3);
          const cidR = cellAt(c4r, u, v, w3);
          const mask0 = walls4d ? walls4d[cid0] : 255;
          const mask1 = walls4d ? walls4d[cid1] : 255;
          const vis = lerp(calcVis(cid0, mask0), calcVis(cid1, mask1), s);
          const pt = proj.projectCell(u, v, w3);
          if (pt.camZ < minCamZ) minCamZ = pt.camZ;
          if (pt.camZ > maxCamZ) maxCamZ = pt.camZ;
          const ii = idxUvw(u, v, w3);
          visByUvw[ii] = vis;
          cell0ByUvw[ii] = cid0;
          cell1ByUvw[ii] = cid1;
          items.push({ u, v, w3, cid0, cid1, cidR, pt, vis });
        }
      }
    }
    const camZSpan = Math.max(0.01, maxCamZ - minCamZ);
    items.sort((a, b) => a.pt.camZ - b.pt.camZ);

    const drawTileForItem = (it, alphaMult) => {
      const { u, v, w3, cid0, cid1, cidR, vis } = it;
      if (vis <= 0.04) return null;

      const z0 = getZoneTint(appState, cid0);
      const z1 = getZoneTint(appState, cid1);
      const ht0 = getHeatmapTint(appState, cid0, theme.isLight);
      const ht1 = getHeatmapTint(appState, cid1, theme.isLight);

      let tileRgb = floorRgb;
      let tileAlpha = vis * 0.16 * alphaMult;
      let focused = false;
      let hasHighlight = false;

      if (z0 || z1) {
        const rgb0 = z0 ? z0.rgb : floorRgb;
        const rgb1 = z1 ? z1.rgb : floorRgb;
        tileRgb = blendRgb(rgb0, rgb1, s);
        const a0 = z0 ? (z0.dimmed ? 0.06 : (z0.focused ? 0.48 : 0.22)) : 0.10;
        const a1 = z1 ? (z1.dimmed ? 0.06 : (z1.focused ? 0.48 : 0.22)) : 0.10;
        tileAlpha = vis * lerp(a0, a1, s) * alphaMult;
        focused = Boolean((z0 && z0.focused && s < 0.75) || (z1 && z1.focused && s > 0.25));
        hasHighlight = focused || Boolean((z0 && !z0.dimmed) || (z1 && !z1.dimmed));
      } else if (ht0 || ht1) {
        tileRgb = blendRgb(ht0 || floorRgb, ht1 || floorRgb, s);
        tileAlpha = vis * 0.28 * alphaMult;
        hasHighlight = true;
      } else if (visitedSet.has(cid0) || visitedSet.has(cid1)) {
        tileRgb = [251, 146, 60];
        tileAlpha = vis * 0.24 * alphaMult;
        hasHighlight = true;
      } else if (appState.showSolution && (optimalSet.has(cid0) || optimalSet.has(cid1))) {
        tileRgb = emeraldRgb;
        tileAlpha = vis * 0.15 * alphaMult;
        hasHighlight = true;
      } else if (cid0 === playerCell || cid1 === playerCell || (Boolean(player && player.active && !player.goalHidden) && (cid0 === goalCell || cid1 === goalCell))) {
        tileRgb = (Boolean(player && player.active && !player.goalHidden) && (cid0 === goalCell || cid1 === goalCell)) ? [251, 191, 36] : solRgb;
        tileAlpha = vis * 0.22 * alphaMult;
        hasHighlight = true;
      }

      const isHovered = vs.hoverTargetCell === cidR;
      if (innerMode === 'nowalls') {
        if (isHovered) {
          ctx.save();
          ctx.strokeStyle = rgbStr(solRgb, 0.85);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(it.pt.sx, it.pt.sy, Math.max(6, proj.scale * proj.zoom * it.pt.persp * 0.24), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        return null;
      }

      if (hasHighlight || isHovered) {
        drawFloorTile3D(ctx, proj, u, v, w3, rgbStr(tileRgb, tileAlpha), null, 0, -0.006);
      }
      if (focused || isHovered) {
        return {
          u, v, w3,
          stroke: isHovered ? rgbStr(solRgb, 0.95) : rgbStr(tileRgb, 0.96),
          lineWidth: isHovered ? 1.8 : 1.5,
        };
      }
      return null;
    };

    const drawMorphWallStack = (w3, whMax, fillRatio, strokeRatio) => {
      drawMergedWalls3D(ctx, proj, dimU, dimV, w3, (orient, u, v) => {
        const isH = orient === 'h';
        const cA_u = isH ? u : u - 1;
        const cA_v = isH ? v - 1 : v;
        const cB_u = u;
        const cB_v = v;
        const inA = cA_u >= 0 && cA_u < dimU && cA_v >= 0 && cA_v < dimV;
        const inB = cB_u >= 0 && cB_u < dimU && cB_v >= 0 && cB_v < dimV;
        if (!inA && !inB) return null;

        const iA = inA ? idxUvw(cA_u, cA_v, w3) : -1;
        const iB = inB ? idxUvw(cB_u, cB_v, w3) : -1;
        const cid0A = inA ? cell0ByUvw[iA] : -1;
        const cid1A = inA ? cell1ByUvw[iA] : -1;
        const cid0B = inB ? cell0ByUvw[iB] : -1;
        const cid1B = inB ? cell1ByUvw[iB] : -1;

        const bitA = isH ? plane.vPosBit : plane.uPosBit;
        const bitB = isH ? plane.vNegBit : plane.uNegBit;
        const closed0 = ((inA && walls4d && (walls4d[cid0A] & bitA) !== 0) || (inB && walls4d && (walls4d[cid0B] & bitB) !== 0)) ? 1 : 0;
        const closed1 = ((inA && walls4d && (walls4d[cid1A] & bitA) !== 0) || (inB && walls4d && (walls4d[cid1B] & bitB) !== 0)) ? 1 : 0;
        if (!closed0 && !closed1) return null;

        const wh = lerp(closed0 * whMax, closed1 * whMax, s);
        if (wh <= 0.03) return null;

        const segVis = Math.max(inA ? visByUvw[iA] : 0, inB ? visByUvw[iB] : 0);
        if (segVis <= 0.03) return null;
        const wallVis = innerMode === 'walls' ? Math.max(segVis, hasPlayer ? 0.55 : 0.85) : segVis;

        let tint = wallPaneRgb;
        let edge = wallRgb;
        if (closed0 === 0 && closed1 === 1 && midPulse > 0.08) {
          tint = blendRgb(wallPaneRgb, futureRgb, 0.35 * midPulse);
          edge = blendRgb(wallRgb, futureRgb, 0.55 * midPulse);
        } else if (closed0 === 1 && closed1 === 0 && midPulse > 0.08) {
          tint = blendRgb(wallPaneRgb, pastRgb, 0.35 * midPulse);
          edge = blendRgb(wallRgb, pastRgb, 0.55 * midPulse);
        }

        const visBucket = Math.round(wallVis * 8);
        return {
          height: wh,
          key: `m:${closed0}:${closed1}:${visBucket}:${whMax}`,
          fill: rgbStr(tint, wallVis * fillRatio),
          stroke: rgbStr(edge, wallVis * strokeRatio),
          lineWidth: 0.85,
        };
      });
    };

    if (innerMode === 'exploded') {
      // Vertical +-W elevator shaft beams between separated stacks
      ctx.save();
      ctx.lineCap = 'round';
      for (let w3 = 0; w3 < dimW - 1; w3++) {
        const isActivePair = (w3 === focusW || w3 + 1 === focusW);
        for (let v = 0; v < dimV; v++) {
          for (let u = 0; u < dimU; u++) {
            const ii = idxUvw(u, v, w3);
            const cid0 = cell0ByUvw[ii];
            const cid1 = cell1ByUvw[ii];
            const o0 = walls4d ? (walls4d[cid0] & plane.wPosBit) === 0 : false;
            const o1 = walls4d ? (walls4d[cid1] & plane.wPosBit) === 0 : false;
            if (!o0 && !o1) continue;
            const p0 = proj.projectCell(u, v, w3);
            const p1 = proj.projectCell(u, v, w3 + 1);
            if (o0 && o1) {
              drawExplodedShaftBeam3D(ctx, p0, p1, shaftRgb, isActivePair, 1.0, false, theme.isLight);
            } else if (!o0 && o1) {
              const endPt = { sx: lerp(p0.sx, p1.sx, s), sy: lerp(p0.sy, p1.sy, s) };
              drawExplodedShaftBeam3D(ctx, p0, endPt, blendRgb(shaftRgb, futureRgb, 0.55), isActivePair, s, false, theme.isLight, 0.86);
            } else {
              const rem = 1 - s;
              const endPt = { sx: lerp(p0.sx, p1.sx, rem), sy: lerp(p0.sy, p1.sy, rem) };
              drawExplodedShaftBeam3D(ctx, p0, endPt, blendRgb(shaftRgb, pastRgb, 0.55), isActivePair, rem, false, theme.isLight, 0.86);
            }
          }
        }
      }
      ctx.restore();

      // Back-to-front exploded stacks with floor plate, label, tints, and morphing walls
      const floorOrder = [];
      for (let w3 = 0; w3 < dimW; w3++) {
        const zFloor = (w3 - proj.d * 0.5) * proj.zSpread + (proj.zSpread - 1) * 0.5;
        floorOrder.push({ w3, zFloor, camZ: proj.projectWorld(0, 0, zFloor).camZ });
      }
      floorOrder.sort((a, b) => a.camZ - b.camZ);

      for (let fi = 0; fi < floorOrder.length; fi++) {
        const { w3, zFloor } = floorOrder[fi];
        const isActiveStack = w3 === focusW;
        drawLayerFloorPlate3D(
          ctx, proj, w3,
          rgbStr(floorRgb, isActiveStack ? (theme.isLight ? 0.30 : 0.24) : (theme.isLight ? 0.18 : 0.13)),
          isActiveStack ? rgbStr(solRgb, 0.78) : rgbStr(frameRgb, 0.32),
          isActiveStack ? 1.4 : 0.75
        );

        // Left-side layer label
        const lblPt = proj.projectWorld(-proj.w * 0.5 - 0.35, 0, zFloor);
        ctx.save();
        ctx.font = `${isActiveStack ? '700' : '600'} 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isActiveStack ? rgbStr(solRgb, 0.96) : rgbStr(textRgb, 0.65);
        ctx.fillText(`${plane.wName}${w3}`, lblPt.sx, lblPt.sy);
        ctx.restore();

        // Floor cell tints flush at zFloor
        const stackBorders = [];
        for (let i = 0; i < items.length; i++) {
          if (items[i].w3 !== w3) continue;
          const b = drawTileForItem(items[i], isActiveStack ? 1.0 : 0.78);
          if (b) stackBorders.push(b);
        }
        for (let i = 0; i < stackBorders.length; i++) {
          const b = stackBorders[i];
          drawFloorTile3D(ctx, proj, b.u, b.v, b.w3, null, b.stroke, b.lineWidth, -0.002);
        }

        // Morphing raised walls on EVERY stack
        if (isActiveStack) {
          drawMorphWallStack(w3, 0.42, 0.32, 0.70);
        } else {
          drawMorphWallStack(w3, 0.36, 0.18, 0.46);
        }
      }
    } else {
      // nowalls or walls mode
      if (innerMode === 'walls') {
        drawLayerFloorPlate3D(
          ctx, proj, focusW,
          rgbStr(floorRgb, lerp(theme.isLight ? 0.48 : 0.42, theme.isLight ? 0.28 : 0.22, wireOpacity)),
          rgbStr(frameRgb, 0.72),
          1.15
        );
      }

      // Pass 1: Seamless floor tiles (only for highlights/hovered)
      const hoveredBorders = [];
      for (let i = 0; i < items.length; i++) {
        const b = drawTileForItem(items[i], 1.0);
        if (b) hoveredBorders.push(b);
      }
      for (let i = 0; i < hoveredBorders.length; i++) {
        const b = hoveredBorders[i];
        drawFloorTile3D(ctx, proj, b.u, b.v, b.w3, null, b.stroke, b.lineWidth, -0.002);
      }

      // Pass 2: In 'walls' mode, morphing raised walls across ALL closed edges of focusW
      if (innerMode === 'walls') {
        const wallFillRatio = theme.isLight ? 0.24 : 0.28;
        const wallStrokeRatio = theme.isLight ? 0.68 : 0.62;
        drawMorphWallStack(focusW, 0.48, wallFillRatio, wallStrokeRatio);
      }

      // Pass 3: Two-pass round-capped static corridors + smooth emerging/retracting tendrils
      if (wireOpacity > 0.005) {
        const staticTubes = [];
        const tendrilTubes = [];
        const casingBaseRgb = theme.isLight ? [40, 32, 22] : [15, 23, 42];
        const outerW = 2.6;
        const innerW = outerW * 0.55;
        const zoneHighlightScale = clamp(wireOpacity / 0.5, 0, 1);
        const rDefs = [
          [plane.uPosBit, 1, 0, 0],
          [plane.vPosBit, 0, 1, 0],
          [plane.wPosBit, 0, 0, 1],
        ];

        for (let i = 0; i < items.length; i++) {
          const { u, v, w3, cid0, cid1, pt, vis } = items[i];
          if (vis <= 0.04) continue;
          const mask0 = walls4d ? walls4d[cid0] : 255;
          const mask1 = walls4d ? walls4d[cid1] : 255;
          const z0A = getZoneTint(appState, cid0);
          const z1A = getZoneTint(appState, cid1);
          const ht0A = getHeatmapTint(appState, cid0, theme.isLight);
          const ht1A = getHeatmapTint(appState, cid1, theme.isLight);

          for (let k = 0; k < rDefs.length; k++) {
            const [bit, du, dv, dw] = rDefs[k];
            const nu = u + du, nv = v + dv, nw = w3 + dw;
            if (nu >= dimU || nv >= dimV || nw >= dimW) continue;
            const nIdx = idxUvw(nu, nv, nw);
            const nCid0 = cell0ByUvw[nIdx];
            const nCid1 = cell1ByUvw[nIdx];
            const o0 = (mask0 & bit) === 0;
            const o1 = (mask1 & bit) === 0;
            if (!o0 && !o1) continue;

            const p1 = proj.projectCell(nu, nv, nw);
            const midCamZ = (pt.camZ + p1.camZ) * 0.5;
            const depthNorm = clamp((midCamZ - minCamZ) / camZSpan, 0, 1);
            const focusDim = (innerMode === 'walls' && w3 !== focusW && nw !== focusW) ? 0.68 : 1.0;
            const baseVis = hasPlayer ? Math.max(vis, 0.16) : Math.max(vis, 0.52);
            const shapedVis = shapeWireVisibility(baseVis, wireOpacity, hasPlayer);
            if (shapedVis <= 0.015) continue;
            const baseAlpha = clamp((0.44 + depthNorm * 0.44) * shapedVis * focusDim, 0, 1);

            let tubeRgb = dw !== 0 ? shaftRgb : defaultHorizRgb;
            let alphaAdj = baseAlpha;
            const z0B = getZoneTint(appState, nCid0);
            const z1B = getZoneTint(appState, nCid1);
            const ht0B = getHeatmapTint(appState, nCid0, theme.isLight);
            const ht1B = getHeatmapTint(appState, nCid1, theme.isLight);

            const focA = (z0A && z0A.focused) ? z0A.rgb : ((z1A && z1A.focused) ? z1A.rgb : null);
            const focB = (z0B && z0B.focused) ? z0B.rgb : ((z1B && z1B.focused) ? z1B.rgb : null);
            if (focA || focB) {
              tubeRgb = focA || focB;
              alphaAdj = Math.max(alphaAdj, 0.85 * zoneHighlightScale);
            } else if (z0A && z0B && z0A.dimmed && z0B.dimmed && z1A && z1B && z1A.dimmed && z1B.dimmed) {
              tubeRgb = z0A.rgb;
              alphaAdj *= 0.25;
            } else if ((z0A && !z0A.dimmed) || (z1A && !z1A.dimmed)) {
              const c0 = (z0A && !z0A.dimmed) ? z0A.rgb : eraRgb;
              const c1 = (z1A && !z1A.dimmed) ? z1A.rgb : eraRgb;
              tubeRgb = blendRgb(c0, c1, s);
            } else if (ht0A || ht1A || ht0B || ht1B) {
              const h0c = (ht0A && ht0B) ? blendRgb(ht0A, ht0B, 0.5) : (ht0A || ht0B || eraRgb);
              const h1c = (ht1A && ht1B) ? blendRgb(ht1A, ht1B, 0.5) : (ht1A || ht1B || eraRgb);
              tubeRgb = blendRgb(h0c, h1c, s);
            }

            if (o0 && o1) {
              const coreRgb = blendRgb(tubeRgb, theme.isLight ? [255, 250, 240] : [255, 255, 255], theme.isLight ? 0.16 : 0.22);
              staticTubes.push({
                a: pt,
                b: p1,
                camZ: midCamZ,
                outerColor: rgbStr(blendRgb(casingBaseRgb, tubeRgb, 0.35), alphaAdj * 0.72),
                innerColor: rgbStr(coreRgb, alphaAdj),
                outerWidth: outerW,
                innerWidth: innerW,
              });
            } else if (!o0 && o1) {
              // Emerging in Future
              const endPt = { sx: lerp(pt.sx, p1.sx, s), sy: lerp(pt.sy, p1.sy, s) };
              const col = blendRgb(eraRgb1, futureRgb, 0.45);
              const tVis = shapeWireVisibility(hasPlayer ? Math.max(vis, 0.25) : 0.78, wireOpacity, hasPlayer);
              tendrilTubes.push({
                a: pt,
                b: endPt,
                camZ: midCamZ,
                color: rgbStr(col, clamp(s * tVis * 0.9 * focusDim, 0, 1)),
                width: 2.0,
              });
            } else {
              // Retracting from Past
              const rem = 1 - s;
              const endPt = { sx: lerp(pt.sx, p1.sx, rem), sy: lerp(pt.sy, p1.sy, rem) };
              const col = blendRgb(eraRgb0, pastRgb, 0.45);
              const tVis = shapeWireVisibility(hasPlayer ? Math.max(vis, 0.25) : 0.78, wireOpacity, hasPlayer);
              tendrilTubes.push({
                a: pt,
                b: endPt,
                camZ: midCamZ,
                color: rgbStr(col, clamp(rem * tVis * 0.9 * focusDim, 0, 1)),
                width: 2.0,
              });
            }
          }
        }

        drawCorridorTubes3D(ctx, staticTubes);
        if (tendrilTubes.length > 0) {
          tendrilTubes.sort((a, b) => a.camZ - b.camZ);
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let i = 0; i < tendrilTubes.length; i++) {
            const t = tendrilTubes[i];
            ctx.strokeStyle = t.color;
            ctx.lineWidth = t.width;
            ctx.beginPath();
            ctx.moveTo(t.a.sx, t.a.sy);
            ctx.lineTo(t.b.sx, t.b.sy);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    // Pass 4: Portals, hit targets, gamification, and morphing entities
    const bump = getBumpOffset(appState);
    const gCtx = getGamificationCtx(appState);
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);
    for (let i = 0; i < items.length; i++) {
      const { u, v, w3, cid0, cid1, cidR, pt, vis } = items[i];
      if (vis <= 0.04) continue;
      const mask0 = walls4d ? walls4d[cid0] : 255;
      const maskR = walls4d ? walls4d[cidR] : 255;
      const isHovered = vs.hoverTargetCell === cidR;
      const [wx, wy, wz] = proj.cellCenterWorld(u, v, w3);

      // Active temporal wormhole bloom when h0->h1 passage is open
      if (h0 !== h1 && (mask0 & plane.hPosBit) === 0 && midPulse > 0.06) {
        const pr = Math.max(4, Math.min(18, proj.scale * proj.zoom * pt.persp * (0.16 + 0.16 * midPulse)));
        drawTemporalPortal(ctx, pt, true, true, pr, clamp(midPulse * 0.95, 0, 1), theme, isHovered);
      } else if (midPulse < 0.45) {
        const hasPos = hRound + 1 < dimH && (maskR & plane.hPosBit) === 0;
        const hasNeg = hRound - 1 >= 0 && (maskR & plane.hNegBit) === 0;
        if (hasPos || hasNeg) {
          const pr = Math.max(3.8, Math.min(13, proj.scale * proj.zoom * pt.persp * 0.21));
          drawTemporalPortal(ctx, pt, hasPos, hasNeg, pr, clamp((1 - midPulse * 1.4) * Math.max(vis, 0.4), 0, 1), theme, isHovered);
        }
      }

      vs.hitTargets4D.push({
        cellId: cidR,
        sx: pt.sx,
        sy: pt.sy,
        radius: Math.max(8, proj.scale * proj.zoom * pt.persp * 0.34),
        camZ: pt.camZ,
      });

      // Morphing entities (fade smoothly in/out when transitioning between slices)
      const er = Math.max(4, proj.scale * proj.zoom * pt.persp * 0.22);
      const drawMorphEntity = (present0, present1, kind, info) => {
        const a = (present0 ? (1 - s) : 0) + (present1 ? s : 0);
        if (a <= 0.03) return;
        drawEntity3D(ctx, proj, wx, wy, wz, 1.0, kind, info, theme, clamp(a, 0, 1));
      };

      const fStateR = gCtx.fogState(cidR);
      const fEntR = Math.max(gCtx.fogEntityFactor(cid0) * (1 - s) + gCtx.fogEntityFactor(cid1) * s, 0);
      if (gCtx.chalkSet && ((gCtx.chalkSet.has(cid0) && (1 - s) > 0.2) || (gCtx.chalkSet.has(cid1) && s > 0.2)) && fStateR > 0) {
        drawChalkDiamond(ctx, pt.sx, pt.sy, er * 0.9, theme.isLight);
      }
      if (gCtx.echoHint) {
        if (cid0 === playerCell || cid1 === playerCell) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.35, pulse, theme.isLight, true);
        if (cid0 === gCtx.echoHint.nextCell || cid1 === gCtx.echoHint.nextCell) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.15, pulse, theme.isLight, false);
      }

      const playerActiveM = Boolean(player && player.active);
      const solPreviewM = Boolean(appState.showSolution && optimalCells.length > 1);
      if (gCtx.sealedSet && ((gCtx.sealedSet.has(cid0) && (1 - s) > 0.2) || (gCtx.sealedSet.has(cid1) && s > 0.2)) && fStateR > 0) {
        drawSealedMark4D(ctx, pt.sx, pt.sy, er * 0.92, 0.78, theme.isLight);
      }
      const mStart0 = cid0 === startCell && gCtx.fogState(cid0) > 0 && (playerActiveM ? (((player.moves || 0) > 0 || solPreviewM) && cid0 !== playerCell) : solPreviewM);
      const mStart1 = cid1 === startCell && gCtx.fogState(cid1) > 0 && (playerActiveM ? (((player.moves || 0) > 0 || solPreviewM) && cid1 !== playerCell) : solPreviewM);
      drawMorphEntity(mStart0, mStart1, 'start', {});
      if (fEntR > 0.01) {
        drawMorphEntity(gCtx.waystoneCells.has(cid0), gCtx.waystoneCells.has(cid1), 'waystone', {});
        drawMorphEntity(potionCells.has(cid0), potionCells.has(cid1), 'potion', {});
        const e0 = enemyByCell.get(cid0);
        const e1 = enemyByCell.get(cid1);
        if (e0 || e1) drawMorphEntity(Boolean(e0), Boolean(e1), 'enemy', { enemy: (s < 0.5 ? e0 : e1) || e0 || e1 });
      }
      const gA = (playerActiveM ? !player.goalHidden : solPreviewM) ? ((cid0 === goalCell ? (1 - s) : 0) + (cid1 === goalCell ? s : 0)) : 0;
      if (gA > 0.03) {
        const ga = gA * (gCtx.fogEnabled ? Math.max(0.42, gCtx.fogCellFactor(cidR)) : 1);
        drawEntity3D(ctx, proj, wx, wy, wz, 1.0, 'goal', { locked: playerActiveM && gCtx.goalLocked }, theme, ga);
      }
      if (gCtx.ghostCell === cid0 || gCtx.ghostCell === cid1) {
        drawMorphEntity(gCtx.ghostCell === cid0, gCtx.ghostCell === cid1, 'ghost', {});
      }
      const pA = (cid0 === playerCell ? (1 - s) : 0) + (cid1 === playerCell ? s : 0);
      if (pA > 0.03) {
        if (innerMode === 'nowalls' && walls4d && pA > 0.05) {
          drawPlayerRoomCage3D(ctx, proj, u, v, w3, walls4d[cidR], plane, theme);
        }
        const px = bump ? wx + bump[plane.uAxis] : wx;
        const py = bump ? wy + bump[plane.vAxis] : wy;
        const pz = bump ? wz + bump[plane.wAxis] * proj.zSpread : wz;
        drawEntity3D(ctx, proj, px, py, pz, 1.0, 'player', { player }, theme, clamp(pA, 0, 1));
      }
    }

    // Distant Player / Goal ghost anchors when outside [h0, h1]
    const drawDistantAnchor = (cid, rgb) => {
      if (cid < 0 || cid >= total) return;
      const c = cellToCoord(cid, w, h, d);
      const cv = [c.x, c.y, c.z, c.t];
      if (cv[plane.hAxis] === h0 || cv[plane.hAxis] === h1) return;
      const p = proj.projectCell(cv[plane.uAxis], cv[plane.vAxis], cv[plane.wAxis]);
      ctx.save();
      ctx.strokeStyle = rgbStr(rgb, 0.42);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    const solPreviewMD = Boolean(appState.showSolution && optimalCells.length > 1);
    if (player && player.active) {
      drawDistantAnchor(playerCell, solRgb);
      if (!player.goalHidden) drawDistantAnchor(goalCell, [251, 191, 36]);
      if (solPreviewMD && startCell !== playerCell) drawDistantAnchor(startCell, emeraldRgb);
    } else if (solPreviewMD) {
      drawDistantAnchor(startCell, emeraldRgb);
      drawDistantAnchor(goalCell, [251, 191, 36]);
    }

    // Route comparison optimal tour within morphing slices
    if (gCtx.compareRouteCells) {
      const tour = gCtx.compareRouteCells;
      const drawTourSlice = (targetH, alphaVal) => {
        if (alphaVal <= 0.04) return;
        ctx.save();
        ctx.strokeStyle = theme.isLight ? rgbStr([5, 150, 105], alphaVal) : rgbStr([52, 211, 153], alphaVal);
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.setLineDash([6, 4]);
        let drawing = false;
        ctx.beginPath();
        for (let i = 0; i < tour.length; i++) {
          const c = cellToCoord(tour[i], w, h, d);
          const cv = [c.x, c.y, c.z, c.t];
          if (cv[plane.hAxis] === targetH) {
            const p = proj.projectCell(cv[plane.uAxis], cv[plane.vAxis], cv[plane.wAxis]);
            if (!drawing) { ctx.moveTo(p.sx, p.sy); drawing = true; }
            else ctx.lineTo(p.sx, p.sy);
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
        ctx.restore();
      };
      drawTourSlice(h0, 0.92 * (1 - s));
      if (h1 !== h0) drawTourSlice(h1, 0.92 * s);
    }

    // 4D Time-Ribbon across T layers in morph view (last 12 visitedCells)
    if (visitedOrder.length >= 2) {
      drawTimeRibbon4D(ctx, visitedOrder, (cid) => {
        if (cid < 0 || cid >= total) return null;
        const c = cellToCoord(cid, w, h, d);
        const cv = [c.x, c.y, c.z, c.t];
        return proj.projectCell(cv[plane.uAxis], cv[plane.vAxis], cv[plane.wAxis]);
      }, theme.isLight);
    }

    // Connected orange breadcrumb trail within morphing slices
    if (visitedOrder.length >= 2) {
      const vo = visitedOrder;
      const drawTrailSlice = (targetH, alphaVal) => {
        if (alphaVal <= 0.04) return;
        ctx.save();
        ctx.strokeStyle = `rgba(251, 146, 60, ${(0.82 * alphaVal).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, proj.scale * proj.zoom * 0.085);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 1; i < vo.length; i++) {
          const a = cellToCoord(vo[i - 1], w, h, d);
          const b = cellToCoord(vo[i], w, h, d);
          const av = [a.x, a.y, a.z, a.t];
          const bv = [b.x, b.y, b.z, b.t];
          if (av[plane.hAxis] !== targetH || bv[plane.hAxis] !== targetH) continue;
          const manh = Math.abs(av[0] - bv[0]) + Math.abs(av[1] - bv[1]) + Math.abs(av[2] - bv[2]) + Math.abs(av[3] - bv[3]);
          if (manh !== 1) continue;
          const pa = proj.projectCell(av[plane.uAxis], av[plane.vAxis], av[plane.wAxis]);
          const pb = proj.projectCell(bv[plane.uAxis], bv[plane.vAxis], bv[plane.wAxis]);
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
        }
        ctx.stroke();
        ctx.restore();
      };
      drawTrailSlice(h0, 1 - s);
      if (h1 !== h0) drawTrailSlice(h1, s);
    }

    // Morphing BFS solution spline
    if (appState.showSolution && optimalCells.length > 1) {
      const drawSolSlice = (targetH, alphaVal) => {
        if (alphaVal <= 0.04) return;
        drawEmeraldSolutionSpline(ctx, () => {
          let drawing = false;
          for (let i = 0; i < optimalCells.length; i++) {
            const c = cellToCoord(optimalCells[i], w, h, d);
            const cv = [c.x, c.y, c.z, c.t];
            if (cv[plane.hAxis] === targetH) {
              const p = proj.projectCell(cv[plane.uAxis], cv[plane.vAxis], cv[plane.wAxis]);
              if (!drawing) { ctx.moveTo(p.sx, p.sy); drawing = true; }
              else ctx.lineTo(p.sx, p.sy);
            } else {
              drawing = false;
            }
          }
        }, 2.6, alphaVal, theme.isLight);
      };
      drawSolSlice(h0, 0.92 * (1 - s));
      if (h1 !== h0) drawSolSlice(h1, 0.92 * s);
    }

    if (!isSS) {
      drawCompassTriad3D(ctx, proj, theme, plane);
    }

    // Compact bottom-left status readout (above bottom-left edge, clear of morph bar)
    const styleTag = innerMode === 'exploded'
      ? 'EXPLODED'
      : (innerMode === 'walls' ? `WALLS ${plane.wName}${focusW}` : 'NO WALLS');
    const showGhostLegend = Boolean(vs.ghostTemporal && !isPeeking);
    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgbStr(eraRgb, 0.96);
    const label = plane.id === 'xyz'
      ? `TIME MORPH  T ${hVal.toFixed(2)} / ${maxH} · ${styleTag}`
      : `MORPH ${plane.label}  ·  ${plane.hName} ${hVal.toFixed(2)} / ${maxH} · ${styleTag}`;
    const baseLabel = isPeeking ? `${label} (peek ${plane.hName}${peek})` : label;
    ctx.fillText(baseLabel, 14, showGhostLegend ? cssH - 110 : cssH - 94);
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    if (showGhostLegend) {
      const ghostY = cssH - 92;
      ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.72)' : 'rgba(226,232,240,0.72)';
      ctx.fillText('Ghost:', 14, ghostY);
      ctx.fillStyle = rgbStr(pastRgb, hRound === 0 ? 0.3 : 0.95);
      ctx.fillText(`┄ ${plane.hName}−1 ${plane.hNegLabel}`, 58, ghostY);
      ctx.fillStyle = rgbStr(futureRgb, hRound === dimH - 1 ? 0.3 : 0.95);
      ctx.fillText(`┄ ${plane.hName}+1 ${plane.hPosLabel}`, 158, ghostY);
    }
    ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.68)' : 'rgba(226,232,240,0.65)';
    ctx.fillText(h0 !== h1 ? `Blending ${plane.hName}${h0} → ${plane.hName}${h1}` : `Locked on ${plane.hName}${h0}`, 14, cssH - 74);
    ctx.restore();
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ── Polygonal 4D Hyperprism Support (BasePoly × Z × T) ────────────────────
  // Supports extruded hex, pentagon (Cairo), triangle, and polar 4D prisms.

  function isPoly4D(appState) {
    return Boolean(appState && appState.maze && appState.maze.hyper4d && appState.maze.hyper4d.basePoly);
  }
  const isMesh4D = isPoly4D;

  function normalizePolyPlaneId(planeId) {
    return planeId === 'xyt' ? 'xyt' : 'xyz';
  }

  function getPolyPlaneInfo(vs) {
    return HYPERPLANES[normalizePolyPlaneId(vs && vs.plane)];
  }

  function pointInPoly(px, py, verts) {
    if (!verts || verts.length < 3) return false;
    let inside = false;
    for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
      const xi = verts[i].x, yi = verts[i].y;
      const xj = verts[j].x, yj = verts[j].y;
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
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

  const _poly4DInfoCache = new WeakMap();

  function getPoly4DInfo(appState) {
    const hd = appState && appState.maze && appState.maze.hyper4d;
    const bp = hd && hd.basePoly;
    if (!bp || !Array.isArray(bp.cells) || !Array.isArray(bp.edges)) return null;
    if (_poly4DInfoCache.has(bp)) return _poly4DInfoCache.get(bp);

    const baseCells = bp.cells;
    const baseEdges = bp.edges;
    const prismEdges = Array.isArray(hd.prismEdges) ? hd.prismEdges : [];
    const layerCells = hd.layerCells || baseCells.length;
    const depth = Math.max(1, (appState.maze && appState.maze.depth) || 1);
    const sizeT = Math.max(1, (appState.maze && appState.maze.sizeT) || 1);
    const vol = layerCells * depth;
    const total = vol * sizeT;
    const boundsW = Math.max(1e-3, bp.boundsWidth || 1);
    const boundsH = Math.max(1e-3, bp.boundsHeight || 1);
    const layerSpacing = bp.layerSpacing || 1.0;

    // Average planar cell radius for crisp proportional sizing
    let sumDist = 0;
    let distCount = 0;
    for (let i = 0; i < baseEdges.length; i++) {
      const e = baseEdges[i];
      if (e.b < 0 || !baseCells[e.a] || !baseCells[e.b]) continue;
      const ca = baseCells[e.a].center;
      const cb = baseCells[e.b].center;
      sumDist += Math.hypot(cb.x - ca.x, cb.y - ca.y);
      distCount++;
    }
    const avgSpacing = distCount > 0 ? (sumDist / distCount) : layerSpacing;
    const cellRadius = avgSpacing * 0.42;

    // Precompute perimeter edges & sampled outer vertices for prism wireframes
    const perimeterEdges = [];
    const perimVertMap = new Map();
    for (let i = 0; i < baseEdges.length; i++) {
      const e = baseEdges[i];
      if (e.b === -1 && e.p1 && e.p2) {
        perimeterEdges.push(e);
        const k1 = e.p1.x.toFixed(3) + ',' + e.p1.y.toFixed(3);
        const k2 = e.p2.x.toFixed(3) + ',' + e.p2.y.toFixed(3);
        if (!perimVertMap.has(k1)) perimVertMap.set(k1, e.p1);
        if (!perimVertMap.has(k2)) perimVertMap.set(k2, e.p2);
      }
    }
    const allPerimVerts = Array.from(perimVertMap.values());
    // Stride perimeter vertices for struts so dense grids stay airy
    const strutStride = allPerimVerts.length > 24 ? Math.ceil(allPerimVerts.length / 16) : 1;
    const strutVerts = [];
    for (let i = 0; i < allPerimVerts.length; i += strutStride) {
      strutVerts.push(allPerimVerts[i]);
    }
    const tesseractStrutVerts = sampleHullStrutVerts(computeConvexHull2D(allPerimVerts), 8);
    const outerLoops = buildPerimeterLoops(perimeterEdges);
    const bwHalf = boundsW * 0.5;
    const bhHalf = boundsH * 0.5;
    let maxRadiusXY = 0;
    for (let i = 0; i < allPerimVerts.length; i++) {
      const r = Math.hypot(allPerimVerts[i].x - bwHalf, allPerimVerts[i].y - bhHalf);
      if (r > maxRadiusXY) maxRadiusXY = r;
    }
    if (maxRadiusXY <= 0) maxRadiusXY = Math.hypot(bwHalf, bhHalf);

    // Lookup tables from (z, t, baseEdgeId/baseIdx) -> prismEdge.id
    const numLayers = depth * sizeT;
    const baseEdgeCount = baseEdges.length;
    const planarEdgeId = new Int32Array(numLayers * baseEdgeCount);
    planarEdgeId.fill(-1);
    const vertEdgeId = new Int32Array(sizeT * Math.max(0, depth - 1) * layerCells);
    vertEdgeId.fill(-1);
    const tempEdgeId = new Int32Array(Math.max(0, sizeT - 1) * depth * layerCells);
    tempEdgeId.fill(-1);

    // Adjacency list per flat 4D cell
    const adjByCell = new Array(total);
    for (let i = 0; i < total; i++) adjByCell[i] = [];

    for (let i = 0; i < prismEdges.length; i++) {
      const pe = prismEdges[i];
      const eid = pe.id != null ? pe.id : i;
      const a = pe.a;
      const b = pe.b;
      if (a < 0 || a >= total || b < 0 || b >= total) continue;

      const ta = Math.floor(a / vol);
      const ra = a - ta * vol;
      const za = Math.floor(ra / layerCells);
      const ba = ra - za * layerCells;

      const tb = Math.floor(b / vol);
      const rb = b - tb * vol;
      const zb = Math.floor(rb / layerCells);
      const bb = rb - zb * layerCells;

      const kind = pe.kind || 'planar';
      let angle = 0;
      if (kind === 'planar') {
        const layerIdx = ta * depth + za;
        if (pe.baseEdgeId >= 0 && pe.baseEdgeId < baseEdgeCount) {
          planarEdgeId[layerIdx * baseEdgeCount + pe.baseEdgeId] = eid;
        }
        const ca = baseCells[ba] && baseCells[ba].center;
        const cb = baseCells[bb] && baseCells[bb].center;
        if (ca && cb) angle = Math.atan2(cb.y - ca.y, cb.x - ca.x);
      } else if (kind === 'vertical') {
        const zLo = Math.min(za, zb);
        if (zLo >= 0 && zLo < depth - 1) {
          vertEdgeId[(ta * (depth - 1) + zLo) * layerCells + ba] = eid;
        }
      } else if (kind === 'temporal') {
        const tLo = Math.min(ta, tb);
        if (tLo >= 0 && tLo < sizeT - 1) {
          tempEdgeId[(tLo * depth + za) * layerCells + ba] = eid;
        }
      }

      adjByCell[a].push({
        to: b,
        edgeId: eid,
        kind,
        baseEdgeId: pe.baseEdgeId,
        baseTo: bb,
        dz: zb - za,
        dt: tb - ta,
        angle,
      });
      adjByCell[b].push({
        to: a,
        edgeId: eid,
        kind,
        baseEdgeId: pe.baseEdgeId,
        baseTo: ba,
        dz: za - zb,
        dt: ta - tb,
        angle: kind === 'planar' ? normalizeAngle(angle + Math.PI) : 0,
      });
    }

    const info = {
      bp,
      baseShape: hd.baseShape || 'hex',
      baseCells,
      baseEdges,
      prismEdges,
      layerCells,
      depth,
      sizeT,
      vol,
      total,
      boundsW,
      boundsH,
      layerSpacing,
      avgSpacing,
      cellRadius,
      perimeterEdges,
      strutVerts,
      tesseractStrutVerts,
      outerLoops,
      maxRadiusXY,
      planarEdgeId,
      vertEdgeId,
      tempEdgeId,
      adjByCell,
    };
    _poly4DInfoCache.set(bp, info);
    return info;
  }

  function polyCellCoord(info, cellId) {
    const t = Math.floor(cellId / info.vol);
    const rem = cellId - t * info.vol;
    const z = Math.floor(rem / info.layerCells);
    const baseIdx = rem - z * info.layerCells;
    return { baseIdx, z, t };
  }

  function polyCoordToCell(info, baseIdx, z, t) {
    return (t * info.depth + z) * info.layerCells + baseIdx;
  }

  function isPolyEdgeOpen(edgeOpen, prismEdges, edgeId) {
    if (edgeId == null || edgeId < 0) return false;
    if (edgeOpen && edgeOpen.length > edgeId) return Boolean(edgeOpen[edgeId]);
    if (prismEdges && prismEdges[edgeId]) return Boolean(prismEdges[edgeId].open);
    return false;
  }

  function getPolyPlanarEdgeId(info, z, t, baseEdgeId) {
    if (baseEdgeId < 0 || baseEdgeId >= info.baseEdges.length) return -1;
    return info.planarEdgeId[(t * info.depth + z) * info.baseEdges.length + baseEdgeId];
  }

  function getPolyVertEdgeId(info, baseIdx, zLo, t) {
    if (zLo < 0 || zLo >= info.depth - 1) return -1;
    return info.vertEdgeId[(t * (info.depth - 1) + zLo) * info.layerCells + baseIdx];
  }

  function getPolyTempEdgeId(info, baseIdx, z, tLo) {
    if (tLo < 0 || tLo >= info.sizeT - 1) return -1;
    return info.tempEdgeId[(tLo * info.depth + z) * info.layerCells + baseIdx];
  }

  function getPolyCellPortalFlags(info, edgeOpen, baseIdx, sliceW, sliceH, planeId) {
    const dimH = planeId === 'xyt' ? info.depth : info.sizeT;
    let hasPos = false;
    let hasNeg = false;
    if (planeId === 'xyt') {
      // h-axis is Z, w-axis is T
      if (sliceH < dimH - 1) hasPos = isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyVertEdgeId(info, baseIdx, sliceH, sliceW));
      if (sliceH > 0) hasNeg = isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyVertEdgeId(info, baseIdx, sliceH - 1, sliceW));
    } else {
      // h-axis is T, w-axis is Z
      if (sliceH < dimH - 1) hasPos = isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyTempEdgeId(info, baseIdx, sliceW, sliceH));
      if (sliceH > 0) hasNeg = isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyTempEdgeId(info, baseIdx, sliceW, sliceH - 1));
    }
    return { hasPos, hasNeg };
  }

  function getPolyWEdgeOpen(info, edgeOpen, baseIdx, wLo, sliceH, planeId) {
    if (planeId === 'xyt') {
      // w-axis is T, h-axis is Z
      return isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyTempEdgeId(info, baseIdx, sliceH, wLo));
    }
    // w-axis is Z, h-axis is T
    return isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyVertEdgeId(info, baseIdx, wLo, sliceH));
  }

  function getPolySliceCellId(info, baseIdx, wIdx, hIdx, planeId) {
    return planeId === 'xyt'
      ? polyCoordToCell(info, baseIdx, hIdx, wIdx)
      : polyCoordToCell(info, baseIdx, wIdx, hIdx);
  }

  function getPolySliceZT(wIdx, hIdx, planeId) {
    return planeId === 'xyt' ? { z: hIdx, t: wIdx } : { z: wIdx, t: hIdx };
  }

  function computePolyBfsDistances4D(info, edgeOpen, startCell, maxRadius) {
    const dist = new Map();
    if (!info || startCell < 0 || startCell >= info.total) return dist;
    dist.set(startCell, 0);
    const queue = [startCell];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const cd = dist.get(cur);
      if (cd >= maxRadius) continue;
      const nbs = info.adjByCell[cur];
      for (let i = 0; i < nbs.length; i++) {
        const nb = nbs[i];
        if (!dist.has(nb.to) && isPolyEdgeOpen(edgeOpen, info.prismEdges, nb.edgeId)) {
          dist.set(nb.to, cd + 1);
          queue.push(nb.to);
        }
      }
    }
    return dist;
  }

  // ── 3D & 4D Projectors for Polygonal 4D Hyperprisms ───────────────────────
  function createPolyProjector3D(cx, cy, boxW, boxH, info, dimW, vs, opts) {
    const yaw = vs ? vs.yaw : -0.62;
    const pitch = vs ? vs.pitch : 0.48;
    const zoom = clamp((vs && vs.zoom) || 1.0, 0.5, 2.2);
    const spread = (opts && opts.spread != null) ? opts.spread : ((vs && vs.zSpread) || 1.0);
    const xOffset = (opts && opts.xOffset) || 0;
    const yOffset = (opts && opts.yOffset) || 0;
    const fitRatio = (opts && opts.fitRatio) || 0.70;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const bw = info.boundsW;
    const bh = info.boundsH;
    const lSpace = info.layerSpacing;
    const wSpan = Math.max(0.5, (dimW - 1) * lSpace * spread);
    const span = Math.max(bw, bh, wSpan);
    const camDist = span * 2.55 + 6;
    const minDim = Math.min(boxW, boxH);
    const diag = Math.max(1.5, Math.sqrt(bw * bw + bh * bh + wSpan * wSpan) * 0.60);
    let scale = (minDim * fitRatio) / diag;
    if (opts && opts.screensaverFit) {
      const halfW = Math.max(30, (opts.availHalfW != null ? opts.availHalfW : (boxW * 0.5 - Math.max(28, boxW * 0.045))));
      const halfH = Math.max(30, (opts.availHalfH != null ? opts.availHalfH : (boxH * 0.5 - Math.max(28, boxH * 0.045))));
      const isExploded = spread > 1.05 || (opts.innerMode === 'exploded');
      const sp = info.avgSpacing || lSpace;
      const baseR = (info.maxRadiusXY > 0) ? info.maxRadiusXY : Math.hypot(bw * 0.5, bh * 0.5);
      const rXY = baseR + (isExploded ? 0.55 * sp : 0.25 * sp);
      const hz = ((dimW - 1) * spread + 1.0) * lSpace * 0.5 + (opts.innerMode === 'walls' || isExploded ? 0.50 * sp : 0.35 * sp);
      scale = computeSafeCylindricalScale(rXY, hz, camDist, halfW, halfH, 0.20, 0.60, pitch) * (opts.scaleMult || 1.0);
    }

    function projectWorld(wx, wy, wz) {
      const rx = wx * cosY - wy * sinY;
      const ry = wx * sinY + wy * cosY;
      const camX = rx;
      const camY = wz * cosP - ry * sinP;
      const camZ = wz * sinP + ry * cosP;
      const persp = camDist / Math.max(1.5, camDist - camZ);
      return {
        sx: cx + xOffset + camX * scale * zoom * persp,
        sy: cy + yOffset - camY * scale * zoom * persp,
        camX,
        camY,
        camZ,
        persp,
      };
    }

    function wToWorldZ(wIdx) {
      return (wIdx - (dimW - 1) * 0.5) * lSpace * spread;
    }

    function projectBasePoint(x, y, wIdx) {
      return projectWorld(x - bw * 0.5, y - bh * 0.5, wToWorldZ(wIdx));
    }

    function projectBasePointZ(x, y, wz) {
      return projectWorld(x - bw * 0.5, y - bh * 0.5, wz);
    }

    function projectCell(baseIdx, wIdx) {
      const c = info.baseCells[baseIdx];
      if (!c) return projectWorld(0, 0, wToWorldZ(wIdx));
      return projectWorld(c.center.x - bw * 0.5, c.center.y - bh * 0.5, wToWorldZ(wIdx));
    }

    function projectCellId(cellId, planeId) {
      const pc = polyCellCoord(info, cellId);
      const wIdx = planeId === 'xyt' ? pc.t : pc.z;
      return projectCell(pc.baseIdx, wIdx);
    }

    return {
      projectWorld,
      projectBasePoint,
      projectBasePointZ,
      projectCell,
      projectCellId,
      wToWorldZ,
      scale: scale * zoom,
      zoom: 1.0,
      spread,
      lSpace,
      dimW,
      bw,
      bh,
    };
  }

  function createPolyProjector4D(cssW, cssH, info, vs, opts) {
    const yaw = vs ? vs.yaw : -0.62;
    const pitch = vs ? vs.pitch : 0.48;
    const zoom = clamp((vs && vs.zoom) || 1.0, 0.5, 2.2);
    const rotXW = (vs && vs.rotXW != null) ? vs.rotXW : 0.35;
    const rotYW = (vs && vs.rotYW != null) ? vs.rotYW : 0.22;

    const curPlane = getPolyPlaneInfo(vs);
    const fromPlaneObj = (vs && vs.planeSwapProgress < 1.0 && vs.fromPlane)
      ? HYPERPLANES[normalizePolyPlaneId(vs.fromPlane)]
      : curPlane;
    const isSwapping = Boolean(vs && vs.planeSwapProgress < 1.0 && fromPlaneObj.id !== curPlane.id);
    const planeBasis = isSwapping
      ? interpolateBasis4D(fromPlaneObj.basis, curPlane.basis, easeInOutCubic(vs.planeSwapProgress))
      : (curPlane.id !== 'xyz' ? curPlane.basis : null);

    const cosXW = Math.cos(rotXW), sinXW = Math.sin(rotXW);
    const cosYW = Math.cos(rotYW), sinYW = Math.sin(rotYW);
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

    const bw = info.boundsW;
    const bh = info.boundsH;
    const lSpace = info.layerSpacing;
    // Keep hex/pentagon/triangle at exact layerSpacing while giving polar cylinders balanced Z/T depth
    const axisStep = Math.max(lSpace, Math.min(bw, bh) * 0.24);
    const zFull = info.depth * axisStep;
    const tFull = info.sizeT * axisStep;
    const zHalf = zFull * 0.5;
    const tHalf = tFull * 0.5;
    const maxSpan = Math.max(bw, bh, zFull, tFull, 2);
    const normScale = 2.0 / Math.max(1e-3, maxSpan);
    const wCam = 3.8;
    const zCam = 5.4;
    const cx = cssW * 0.5;
    let cy = cssH * 0.53;
    let screenScale = Math.min(cssW, cssH) * 0.34;
    if (opts && opts.screensaverFit) {
      cy = cssH * 0.5;
      const marginX = Math.max(30, cssW * 0.05);
      const marginY = Math.max(30, cssH * 0.05);
      const halfAvail = Math.max(40, Math.min(cssW * 0.5 - marginX, cssH * 0.5 - marginY));
      const baseR = (info.maxRadiusXY > 0) ? info.maxRadiusXY : Math.hypot(bw * 0.5, bh * 0.5);
      const r4 = Math.hypot(baseR * normScale, zHalf * normScale, tHalf * normScale);
      const r3 = r4 * wCam / Math.sqrt(Math.max(0.25, wCam * wCam - r4 * r4));
      const r2 = r3 * zCam / Math.sqrt(Math.max(0.25, zCam * zCam - r3 * r3));
      screenScale = halfAvail / Math.max(0.5, r2);
    }

    function projectWorld4D(wx, wy, wz, wt) {
      // Optional hyperplane basis rotation Q before XW/YW tesseract orbit
      let bx = wx, by = wy, bz = wz, bt = wt;
      if (planeBasis) {
        const q = matVec4(planeBasis, [wx, wy, wz, wt]);
        bx = q[0]; by = q[1]; bz = q[2]; bt = q[3];
      }

      // Normalize to roughly [-1, 1]^4
      const x0 = bx * normScale;
      const y0 = by * normScale;
      const z0 = bz * normScale;
      const t0 = bt * normScale;

      // Rotate in XW plane
      const x1 = x0 * cosXW - t0 * sinXW;
      const t1 = x0 * sinXW + t0 * cosXW;

      // Rotate in YW plane
      const y1 = y0 * cosYW - t1 * sinYW;
      const t2 = y0 * sinYW + t1 * cosYW;

      // Perspective 4D → 3D
      const p4 = wCam / Math.max(1.25, wCam - t2);
      const vx = x1 * p4;
      const vy = y1 * p4;
      const vz = z0 * p4;

      // Standard 3D orbit
      const rx = vx * cosY - vy * sinY;
      const ry = vx * sinY + vy * cosY;
      const camX = rx;
      const camY = vz * cosP - ry * sinP;
      const camZ = vz * sinP + ry * cosP;

      const p3 = zCam / Math.max(1.4, zCam - camZ);
      const totalPersp = p4 * p3;

      return {
        sx: cx + camX * screenScale * zoom * p3,
        sy: cy - camY * screenScale * zoom * p3,
        camX,
        camY,
        camZ,
        wDepth: t2,
        p4,
        p3,
        persp: totalPersp,
      };
    }

    function cellWorld4D(baseIdx, z, t) {
      const c = info.baseCells[baseIdx];
      const x = c ? c.center.x : bw * 0.5;
      const y = c ? c.center.y : bh * 0.5;
      return [
        x - bw * 0.5,
        y - bh * 0.5,
        (z + 0.5 - info.depth * 0.5) * axisStep,
        (t + 0.5 - info.sizeT * 0.5) * axisStep,
      ];
    }

    function projectCell(baseIdx, z, t) {
      const v = cellWorld4D(baseIdx, z, t);
      return projectWorld4D(v[0], v[1], v[2], v[3]);
    }

    function projectCellId(cellId) {
      const pc = polyCellCoord(info, cellId);
      return projectCell(pc.baseIdx, pc.z, pc.t);
    }

    return {
      projectWorld4D,
      cellWorld4D,
      projectCell,
      projectCellId,
      cx,
      cy,
      screenScale,
      zoom,
      normScale,
      scale: screenScale * zoom * normScale,
      bw,
      bh,
      lSpace,
      axisStep,
      zHalf,
      tHalf,
    };
  }

  // ── Shared Primitives for Polygonal 4D Hyperprisms ────────────────────────
  function drawPolyPrismWireframe3D(ctx, proj, info, dimW, theme, alphaScale, highlightColor) {
    const a = alphaScale == null ? 1 : alphaScale;
    if (a <= 0.02 || !info.perimeterEdges.length) return;
    const stroke = highlightColor || (theme.isLight ? 'rgba(71,58,42,0.34)' : 'rgba(148,163,184,0.28)');

    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = a;
    ctx.lineWidth = highlightColor ? 1.5 : 1.0;

    // Bottom and top perimeter rings (and intermediate subtle rings for thick prisms)
    const layers = dimW <= 1 ? [0] : (dimW <= 3 ? [0, dimW - 1] : [0, dimW - 1]);
    ctx.beginPath();
    for (let li = 0; li < layers.length; li++) {
      const wIdx = layers[li];
      for (let i = 0; i < info.perimeterEdges.length; i++) {
        const e = info.perimeterEdges[i];
        const p1 = proj.projectBasePoint(e.p1.x, e.p1.y, wIdx);
        const p2 = proj.projectBasePoint(e.p2.x, e.p2.y, wIdx);
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
      }
    }
    ctx.stroke();

    // Vertical/temporal struts along perimeter
    if (dimW > 1 && info.strutVerts.length > 0) {
      ctx.globalAlpha = a * 0.65;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      for (let i = 0; i < info.strutVerts.length; i++) {
        const v = info.strutVerts[i];
        const p0 = proj.projectBasePoint(v.x, v.y, 0);
        const p1 = proj.projectBasePoint(v.x, v.y, dimW - 1);
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawPolyLayerFloorPlate3D(ctx, proj, info, wIdx, fill, stroke, lineWidth) {
    const zFloor = proj.wToWorldZ(wIdx) - info.layerSpacing * 0.5;
    if (info.outerLoops && info.outerLoops.length > 0) {
      for (let li = 0; li < info.outerLoops.length; li++) {
        const loop = info.outerLoops[li];
        const pts = new Array(loop.length);
        for (let i = 0; i < loop.length; i++) {
          pts[i] = proj.projectBasePointZ(loop[i].x, loop[i].y, zFloor);
        }
        drawPolygon(ctx, pts, fill, stroke || null, lineWidth || 0.8);
      }
      return;
    }
    for (let b = 0; b < info.layerCells; b++) {
      const bc = info.baseCells[b];
      if (!bc || !bc.vertices || bc.vertices.length < 3) continue;
      const pts = bc.vertices.map((v) => proj.projectBasePointZ(v.x, v.y, zFloor));
      drawPolygon(ctx, pts, fill, null, 0);
    }
  }

  function drawPolyCompassTriad3D(ctx, proj, info, dimW, theme, plane) {
    const ox = -info.boundsW * 0.5 - info.avgSpacing * 0.35;
    const oy = info.boundsH * 0.5 + info.avgSpacing * 0.35;
    const oz = -dimW * 0.5 * proj.lSpace * proj.spread - info.avgSpacing * 0.1;
    const len = Math.max(0.65, Math.min(1.25 * info.avgSpacing, Math.max(info.boundsW, info.boundsH) * 0.22));
    const p0 = proj.projectWorld(ox, oy, oz);
    const triad = (plane && plane.triad) ? plane.triad : ['E', 'S', 'Z+'];
    const axes = [
      { label: triad[0], vec: [len, 0, 0], color: theme.isLight ? '#b45309' : '#fbbf24' },
      { label: triad[1], vec: [0, len, 0], color: theme.isLight ? '#0369a1' : '#38bdf8' },
      { label: triad[2], vec: [0, 0, len], color: theme.isLight ? '#047857' : '#34d399' },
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

  function drawPolyRaisedWalls(ctx, proj, info, wIdx, isClosedFn, wallHeight, fillCol, strokeCol, lineWidth, alpha) {
    if (alpha <= 0.02 || wallHeight <= 0.01) return;
    const zBase = proj.wToWorldZ(wIdx) - wallHeight * 0.5;
    const zTop = zBase + wallHeight;
    const quads = [];

    for (let i = 0; i < info.baseEdges.length; i++) {
      const e = info.baseEdges[i];
      if (!e.p1 || !e.p2) continue;
      if (!isClosedFn(i, e)) continue;
      const b1 = proj.projectBasePointZ(e.p1.x, e.p1.y, zBase);
      const b2 = proj.projectBasePointZ(e.p2.x, e.p2.y, zBase);
      const t2 = proj.projectBasePointZ(e.p2.x, e.p2.y, zTop);
      const t1 = proj.projectBasePointZ(e.p1.x, e.p1.y, zTop);
      const camZ = (b1.camZ + b2.camZ + t1.camZ + t2.camZ) * 0.25;
      quads.push({ pts: [b1, b2, t2, t1], camZ, perim: e.b === -1 });
    }

    quads.sort((a, b) => a.camZ - b.camZ);
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let i = 0; i < quads.length; i++) {
      const q = quads[i];
      drawPolygon(ctx, q.pts, fillCol, strokeCol, q.perim ? lineWidth * 1.25 : lineWidth);
    }
    ctx.restore();
  }

  function drawPolyDashedSegment(ctx, p0, p1, color, width, dash, alpha) {
    if (!p0 || !p1 || alpha <= 0.02) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.setLineDash(dash || [5, 5]);
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.stroke();
    ctx.restore();
  }

  function pushPolyHitTarget(vs, cellId, pt, radius, priorityBoost) {
    if (!vs || cellId < 0 || !pt) return;
    vs.hitTargets4D.push({
      cellId,
      sx: pt.sx,
      sy: pt.sy,
      radius: radius,
      camZ: (pt.camZ || 0) + (priorityBoost || 0),
    });
  }

  function drawPolyExitPortals(ctx, projFn, info, edgeOpen, playerCell, sliceH, planeId, vs, theme, appState, is4D) {
    const player = appState && appState.player;
    if (!player || !player.active || playerCell < 0 || playerCell >= info.total) return;
    const p0 = projFn(playerCell);
    if (!p0) return;

    const { goalCell } = getStartGoal(appState, info.total);
    const { enemyByCell, potionCells } = buildEntityLookup(player);
    const nbs = info.adjByCell[playerCell];
    const hoverCell = vs ? vs.hoverTargetCell : -1;

    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    const accentRgb = parseColorToRgb(theme.active);
    const goalRgb = [251, 191, 36];
    const enemyRgb = [244, 63, 94];
    const potionRgb = [52, 211, 153];

    for (let i = 0; i < nbs.length; i++) {
      const nb = nbs[i];
      if (!isPolyEdgeOpen(edgeOpen, info.prismEdges, nb.edgeId)) continue;
      const p1 = projFn(nb.to);
      if (!p1) continue;

      const pt = {
        sx: lerp(p0.sx, p1.sx, 0.46),
        sy: lerp(p0.sy, p1.sy, 0.46),
        camZ: lerp(p0.camZ || 0, p1.camZ || 0, 0.46),
        persp: lerp(p0.persp || 1, p1.persp || 1, 0.46),
      };

      const isHMove = (planeId === 'xyt') ? (nb.dz !== 0) : (nb.dt !== 0);
      const hDelta = (planeId === 'xyt') ? nb.dz : nb.dt;
      let orbRgb = accentRgb;
      let glyph = '';

      if (nb.to === goalCell) {
        orbRgb = goalRgb;
        glyph = '★';
      } else if (enemyByCell.has(nb.to)) {
        orbRgb = enemyRgb;
        glyph = '⚔';
      } else if (potionCells.has(nb.to)) {
        orbRgb = potionRgb;
        glyph = '✚';
      } else if (isHMove && hDelta > 0) {
        orbRgb = futureRgb;
        glyph = '+';
      } else if (isHMove && hDelta < 0) {
        orbRgb = pastRgb;
        glyph = '−';
      } else if (!is4D) {
        const wDelta = (planeId === 'xyt') ? nb.dt : nb.dz;
        if (wDelta > 0) glyph = '▲';
        else if (wDelta < 0) glyph = '▼';
      }

      const hovered = nb.to === hoverCell;
      const rad = clamp(6.5 * (pt.persp || 1) * (hovered ? 1.32 : 1.0), 5.5, 11.5);

      ctx.save();
      // Outer soft glow
      const glow = ctx.createRadialGradient(pt.sx, pt.sy, 0, pt.sx, pt.sy, rad * 2.1);
      glow.addColorStop(0, rgbStr(orbRgb, hovered ? 0.68 : 0.42));
      glow.addColorStop(1, rgbStr(orbRgb, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, rad * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Core orb
      ctx.fillStyle = rgbStr(orbRgb, hovered ? 0.96 : 0.80);
      ctx.strokeStyle = theme.isLight ? '#1e1b18' : '#ffffff';
      ctx.lineWidth = hovered ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (glyph) {
        ctx.fillStyle = theme.isLight ? '#111827' : '#0f172a';
        ctx.font = `800 ${Math.max(8, Math.round(rad * 1.15))}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyph, pt.sx, pt.sy + 0.5);
      }
      ctx.restore();

      // High-priority hit target so clicking exit orbs is never occluded by background cells
      pushPolyHitTarget(vs, nb.to, pt, Math.max(18, rad * 2.1), 1000);
    }
    void sliceH;
  }

  // ── Solid Depth-Shaded Bounding Prism & Shared Plane-Slice Renderer ───────
  function drawPolyBoundingPrism3D(ctx, proj, info, dimW, theme, alphaScale, highlightColor) {
    if (!info || !info.perimeterEdges.length) return;
    const zLo = -dimW * 0.5 * proj.lSpace * proj.spread;
    const zHi = dimW * 0.5 * proj.lSpace * proj.spread;
    const sVerts = (info.tesseractStrutVerts && info.tesseractStrutVerts.length)
      ? info.tesseractStrutVerts
      : info.strutVerts;

    let minZ = Infinity;
    let maxZ = -Infinity;
    const ringSegs = [];
    for (let i = 0; i < info.perimeterEdges.length; i++) {
      const e = info.perimeterEdges[i];
      const b1 = proj.projectBasePointZ(e.p1.x, e.p1.y, zLo);
      const b2 = proj.projectBasePointZ(e.p2.x, e.p2.y, zLo);
      const t1 = proj.projectBasePointZ(e.p1.x, e.p1.y, zHi);
      const t2 = proj.projectBasePointZ(e.p2.x, e.p2.y, zHi);
      if (b1.camZ < minZ) minZ = b1.camZ; if (b1.camZ > maxZ) maxZ = b1.camZ;
      if (b2.camZ < minZ) minZ = b2.camZ; if (b2.camZ > maxZ) maxZ = b2.camZ;
      if (t1.camZ < minZ) minZ = t1.camZ; if (t1.camZ > maxZ) maxZ = t1.camZ;
      if (t2.camZ < minZ) minZ = t2.camZ; if (t2.camZ > maxZ) maxZ = t2.camZ;
      ringSegs.push([b1, b2], [t1, t2]);
    }
    const strutSegs = [];
    for (let i = 0; i < sVerts.length; i++) {
      const v = sVerts[i];
      const p0 = proj.projectBasePointZ(v.x, v.y, zLo);
      const p1 = proj.projectBasePointZ(v.x, v.y, zHi);
      if (p0.camZ < minZ) minZ = p0.camZ; if (p0.camZ > maxZ) maxZ = p0.camZ;
      if (p1.camZ < minZ) minZ = p1.camZ; if (p1.camZ > maxZ) maxZ = p1.camZ;
      strutSegs.push([p0, p1]);
    }

    const zSpan = Math.max(0.01, maxZ - minZ);
    const baseRgb = highlightColor ? parseColorToRgb(highlightColor) : parseColorToRgb(theme.cubeFrame);
    const aScale = alphaScale == null ? 1 : alphaScale;

    ctx.save();
    ctx.setLineDash([]);
    const drawSeg = (a, b) => {
      const depth = clamp(((a.camZ + b.camZ) * 0.5 - minZ) / zSpan, 0, 1);
      const alpha = (0.18 + depth * 0.38) * aScale;
      ctx.strokeStyle = rgbStr(baseRgb, alpha);
      ctx.lineWidth = (highlightColor ? 1.3 : 0.9) + depth * 0.7;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    };
    for (let i = 0; i < ringSegs.length; i++) drawSeg(ringSegs[i][0], ringSegs[i][1]);
    for (let i = 0; i < strutSegs.length; i++) drawSeg(strutSegs[i][0], strutSegs[i][1]);
    ctx.restore();
  }

  function renderPolyPlaneSlice(ctx, proj, info, plane, sliceHVal, appState, vs, theme, opts) {
    const planeId = plane.id;
    const dimW = planeId === 'xyt' ? info.sizeT : info.depth;
    const dimH = planeId === 'xyt' ? info.depth : info.sizeT;
    const edgeOpen = appState.edgeOpen;
    const cellStates = appState.cellStates;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { startCell, goalCell } = getStartGoal(appState, info.total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const highlightSet = getHighlightSet(appState);
    const optimalCells = getOptimalPath(appState);
    const optimalSet = getOptimalSet(optimalCells);
    const activeCell = appState.activeCell != null ? appState.activeCell : -1;

    const alphaScale = (opts && opts.alphaScale != null) ? clamp(opts.alphaScale, 0, 1) : 1.0;
    const innerMode = normalizeInnerMode((opts && opts.innerMode) || vs.innerMode);
    const wireOpacity = getWireOpacity(vs);
    const hasPlayer = playerCell >= 0;
    const recordHits = !(opts && opts.recordHits === false);
    const hitPriority = (opts && opts.hitPriority) || 0;
    const ghostTintRgb = opts && opts.ghostTintRgb;
    const isGallery = !!(opts && opts.isGallery);
    const isActiveGallery = isGallery && !!(opts && opts.highlightFrame);
    const compareH = opts && opts.compareH;
    const showGhostTargets = !!(opts && opts.showGhostTargets);
    const isGenerating = Boolean(
      appState.maze &&
      Array.isArray(appState.maze.steps) &&
      appState.stepIndex < appState.maze.steps.length
    );

    const wallRgb = parseColorToRgb(theme.wall);
    const eraRgb = getEraRgb(sliceHVal, dimH, theme.isLight);
    const floorRgb = parseColorToRgb(theme.cubeFloor);
    const wallPaneRgb = parseColorToRgb(theme.cubeWallPane);
    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    const solRgb = parseColorToRgb(theme.active);
    const shaftRgb = parseColorToRgb(theme.cubeShaftUp);
    const outlineRgb = parseColorToRgb(theme.cubeCorridorOutline);
    const defaultHorizRgb = blendRgb(outlineRgb, shaftRgb, 0.48);
    const frameRgb = parseColorToRgb(theme.cubeFrame);
    const textRgb = parseColorToRgb(theme.cubeText);
    const emeraldRgb = theme.isLight ? [4, 120, 87] : [52, 211, 153];
    const cellPxScale = proj.scale * info.avgSpacing;
    const bw2 = info.boundsW * 0.5;
    const bh2 = info.boundsH * 0.5;

    const focusW = clamp((vs.sliceW != null ? vs.sliceW : vs.sliceZ) || 0, 0, dimW - 1);
    const bfsFocus = hasPlayer
      ? computePolyBfsDistances4D(info, edgeOpen, playerCell, isGallery ? 3 : 5)
      : null;

    if (!(opts && opts.skipBoundingBox)) {
      const boxHighlight = (opts && opts.highlightFrame)
        ? theme.active
        : (ghostTintRgb ? rgbStr(ghostTintRgb, 0.7) : null);
      drawPolyBoundingPrism3D(ctx, proj, info, dimW, theme, alphaScale, boxHighlight);
    }

    // Dedicated spectral ghost pass for Ghost T±1 / peekH overlays
    if (ghostTintRgb) {
      ctx.save();
      // 1. Open 3D corridor edges (planar + vertical w-axis) as crisp dashed spectral wireframe
      ctx.setLineDash([5, 3]);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = rgbStr(ghostTintRgb, alphaScale * 0.92);
      ctx.beginPath();
      for (let wIdx = 0; wIdx < dimW; wIdx++) {
        const zt = getPolySliceZT(wIdx, sliceHVal, planeId);
        for (let ei = 0; ei < info.baseEdges.length; ei++) {
          const e = info.baseEdges[ei];
          if (e.b < 0) continue;
          const eid = getPolyPlanarEdgeId(info, zt.z, zt.t, ei);
          if (!isPolyEdgeOpen(edgeOpen, info.prismEdges, eid)) continue;
          const p0 = proj.projectCell(e.a, wIdx);
          const p1 = proj.projectCell(e.b, wIdx);
          ctx.moveTo(p0.sx, p0.sy);
          ctx.lineTo(p1.sx, p1.sy);
        }
        if (wIdx < dimW - 1) {
          for (let b = 0; b < info.layerCells; b++) {
            if (!getPolyWEdgeOpen(info, edgeOpen, b, wIdx, sliceHVal, planeId)) continue;
            const p0 = proj.projectCell(b, wIdx);
            const p1 = proj.projectCell(b, wIdx + 1);
            ctx.moveTo(p0.sx, p0.sy);
            ctx.lineTo(p1.sx, p1.sy);
          }
        }
      }
      ctx.stroke();

      // 2. Subtle glowing connector rings where compareH connects directly to this ghost slice
      const hasCompareBridge = compareH != null && Math.abs(compareH - sliceHVal) === 1;
      if (hasCompareBridge) {
        ctx.setLineDash([]);
        for (let wIdx = 0; wIdx < dimW; wIdx++) {
          for (let b = 0; b < info.layerCells; b++) {
            const pFlags = getPolyCellPortalFlags(info, edgeOpen, b, wIdx, sliceHVal, planeId);
            const connected = compareH > sliceHVal ? pFlags.hasPos : pFlags.hasNeg;
            if (!connected) continue;
            const pt = proj.projectCell(b, wIdx);
            const rr = clamp(cellPxScale * pt.persp * 0.16, 3.5, 10);
            drawBeaconHalo(ctx, pt, ghostTintRgb, rr * 1.9, alphaScale * 0.7);
            ctx.strokeStyle = rgbStr(ghostTintRgb, clamp(alphaScale * 1.25, 0, 0.92));
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(pt.sx, pt.sy, rr, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      // 3. Translucent dashed ghost beacons for Goal and living Enemies on the ghost slice
      if (showGhostTargets) {
        if (goalCell >= 0 && goalCell < info.total) {
          const gc = polyCellCoord(info, goalCell);
          const gH = planeId === 'xyt' ? gc.z : gc.t;
          if (gH === sliceHVal) {
            const gW = planeId === 'xyt' ? gc.t : gc.z;
            const pt = proj.projectCell(gc.baseIdx, gW);
            const gr = clamp(cellPxScale * pt.persp * 0.28, 6, 15);
            ctx.strokeStyle = rgbStr([251, 191, 36], 0.62);
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(pt.sx, pt.sy, gr, 0, Math.PI * 2);
            ctx.stroke();
            const dr = gr * 0.68;
            ctx.beginPath();
            ctx.moveTo(pt.sx, pt.sy - dr);
            ctx.lineTo(pt.sx + dr, pt.sy);
            ctx.lineTo(pt.sx, pt.sy + dr);
            ctx.lineTo(pt.sx - dr, pt.sy);
            ctx.closePath();
            ctx.stroke();
          }
        }
        enemyByCell.forEach((enemy, cid) => {
          if (cid < 0 || cid >= info.total) return;
          const ec = polyCellCoord(info, cid);
          const eH = planeId === 'xyt' ? ec.z : ec.t;
          if (eH === sliceHVal) {
            const eW = planeId === 'xyt' ? ec.t : ec.z;
            const pt = proj.projectCell(ec.baseIdx, eW);
            const er = clamp(cellPxScale * pt.persp * 0.24, 5, 13);
            ctx.strokeStyle = rgbStr([239, 68, 68], 0.58);
            ctx.lineWidth = 1.6;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.arc(pt.sx, pt.sy, er, 0, Math.PI * 2);
            ctx.stroke();
          }
        });
      }

      ctx.restore();
      return null;
    }

    // Collect renderable cells in this slice sorted back-to-front by camZ
    const ptMap = new Map();
    const cells = [];
    const visByKey = new Float32Array(dimW * info.layerCells);
    let minCamZ = Infinity;
    let maxCamZ = -Infinity;

    for (let wIdx = 0; wIdx < dimW; wIdx++) {
      for (let b = 0; b < info.layerCells; b++) {
        const key = wIdx * info.layerCells + b;
        const cid = getPolySliceCellId(info, b, wIdx, sliceHVal, planeId);
        const pt = proj.projectCell(b, wIdx);
        ptMap.set(key, pt);
        if (pt.camZ < minCamZ) minCamZ = pt.camZ;
        if (pt.camZ > maxCamZ) maxCamZ = pt.camZ;

        const state = cellStates ? cellStates[cid] : 0;
        const isPlayer = cid === playerCell;
        const isGoal = Boolean(player && player.active && !player.goalHidden) && cid === goalCell;
        const isStart = Boolean(player && player.active && (player.moves || 0) > 0 && cid !== playerCell) && cid === startCell;
        const isActive = cid === activeCell;
        const isHighlight = highlightSet.has(cid);
        const isVisited = visitedSet.has(cid);
        const isOptimal = appState.showSolution && optimalSet.has(cid);
        const pFlags = getPolyCellPortalFlags(info, edgeOpen, b, wIdx, sliceHVal, planeId);
        const hasFuture = pFlags.hasPos;
        const hasPast = pFlags.hasNeg;
        const hasEnemy = enemyByCell.has(cid);
        const hasPotion = potionCells.has(cid);

        let vis = 1.0;
        if (isPlayer || isGoal || isStart || isActive || isHighlight || hasEnemy || hasPotion || isOptimal || isVisited) {
          vis = 1.0;
        } else if (bfsFocus) {
          const dist = bfsFocus.get(cid);
          if (dist != null) vis = Math.max(0.32, 1.0 - dist * 0.14);
          else if (hasFuture || hasPast) vis = 0.28;
          else vis = 0.12;
        } else if (hasFuture || hasPast || state > 0) {
          vis = isGallery ? 0.62 : 0.68;
        } else {
          vis = isGallery ? 0.44 : 0.52;
        }

        visByKey[key] = vis;
        cells.push({
          cid, b, wIdx, key, pt, state,
          isPlayer, isGoal, isStart, isActive, isHighlight,
          isVisited, isOptimal, hasFuture, hasPast, hasEnemy, hasPotion,
          vis,
        });
      }
    }
    const camZSpan = Math.max(0.01, maxCamZ - minCamZ);
    cells.sort((a, b) => a.pt.camZ - b.pt.camZ);

    const drawPolySliceTile = (c, alphaMult) => {
      const { cid, b, wIdx, isPlayer, isGoal, isVisited, isOptimal, vis } = c;
      const cellAlpha = vis * alphaScale * alphaMult;
      if (cellAlpha <= 0.02) return null;

      const isHovered = vs.hoverTargetCell === cid;
      const zoneTint = getZoneTint(appState, cid);
      const heatRgb = getHeatmapTint(appState, cid, theme.isLight);

      const drawTiles = (innerMode === 'walls' && wIdx === focusW) ||
        innerMode === 'exploded';
      if (!drawTiles) return null;

      const bc = info.baseCells[b];
      if (!bc || !bc.vertices || bc.vertices.length < 3) return null;

      let tileRgb = floorRgb;
      let tileAlpha = cellAlpha * 0.16;
      let hasTint = false;

      if (zoneTint) {
        tileRgb = zoneTint.rgb;
        tileAlpha = zoneTint.dimmed ? cellAlpha * 0.06 : (zoneTint.focused ? cellAlpha * 0.48 : cellAlpha * 0.22);
        hasTint = true;
      } else if (heatRgb) {
        tileRgb = heatRgb;
        tileAlpha = cellAlpha * 0.28;
        hasTint = true;
      } else if (isVisited) {
        tileRgb = [251, 146, 60];
        tileAlpha = cellAlpha * 0.24;
        hasTint = true;
      } else if (isOptimal) {
        tileRgb = emeraldRgb;
        tileAlpha = cellAlpha * 0.15;
        hasTint = true;
      } else if (isPlayer || isGoal) {
        tileRgb = parseColorToRgb(isGoal ? '#fbbf24' : theme.active);
        tileAlpha = cellAlpha * 0.22;
        hasTint = true;
      }

      const zFloor = proj.wToWorldZ(wIdx) - info.layerSpacing * 0.5;
      const polyPts = bc.vertices.map((v) => proj.projectBasePointZ(v.x, v.y, zFloor));
      if (hasTint) {
        drawPolygon(ctx, polyPts, rgbStr(tileRgb, tileAlpha), null, 0);
      }

      if ((zoneTint && zoneTint.focused) || isHovered) {
        return {
          pts: polyPts,
          stroke: isHovered
            ? rgbStr(solRgb, 0.95)
            : rgbStr(zoneTint.rgb, clamp(cellAlpha * 0.95, 0, 1)),
          lineWidth: isHovered ? 1.8 : 1.4,
        };
      }
      return null;
    };

    const drawPolySliceWallStack = (wIdx, whFrac, fillRatio, strokeRatio) => {
      const zt = getPolySliceZT(wIdx, sliceHVal, planeId);
      const zBase = proj.wToWorldZ(wIdx) - info.layerSpacing * 0.5;
      const zTop = zBase + whFrac * info.layerSpacing;
      const quads = [];

      for (let ei = 0; ei < info.baseEdges.length; ei++) {
        const e = info.baseEdges[ei];
        if (!e.p1 || !e.p2) continue;
        const closed = e.b === -1 || !isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyPlanarEdgeId(info, zt.z, zt.t, ei));
        if (!closed) continue;

        const visA = visByKey[wIdx * info.layerCells + e.a];
        const visB = e.b >= 0 ? visByKey[wIdx * info.layerCells + e.b] : 0;
        const segVis = Math.max(visA, visB, isGallery ? 0.65 : 0.45);
        const segAlpha = segVis * alphaScale;
        if (segAlpha <= 0.02) continue;

        const b1 = proj.projectBasePointZ(e.p1.x, e.p1.y, zBase);
        const b2 = proj.projectBasePointZ(e.p2.x, e.p2.y, zBase);
        const t2 = proj.projectBasePointZ(e.p2.x, e.p2.y, zTop);
        const t1 = proj.projectBasePointZ(e.p1.x, e.p1.y, zTop);
        quads.push({
          pts: [b1, b2, t2, t1],
          camZ: (b1.camZ + b2.camZ + t1.camZ + t2.camZ) * 0.25,
          fill: rgbStr(wallPaneRgb, segAlpha * fillRatio),
          stroke: rgbStr(wallRgb, segAlpha * strokeRatio),
        });
      }
      if (quads.length > 0) {
        quads.sort((a, b) => a.camZ - b.camZ);
        for (let i = 0; i < quads.length; i++) {
          const q = quads[i];
          drawPolygon(ctx, q.pts, q.fill, q.stroke, isGallery ? 0.75 : 0.85);
        }
      }
    };

    if (innerMode === 'exploded') {
      // Luminous vertical ±W elevator shaft beams between separated stacks
      ctx.save();
      ctx.lineCap = 'round';
      for (let wIdx = 0; wIdx < dimW - 1; wIdx++) {
        const isActivePair = (wIdx === focusW || wIdx + 1 === focusW);
        for (let b = 0; b < info.layerCells; b++) {
          if (!getPolyWEdgeOpen(info, edgeOpen, b, wIdx, sliceHVal, planeId)) continue;
          const kA = wIdx * info.layerCells + b;
          const kB = (wIdx + 1) * info.layerCells + b;
          const p0 = ptMap.get(kA) || proj.projectCell(b, wIdx);
          const p1 = ptMap.get(kB) || proj.projectCell(b, wIdx + 1);
          drawExplodedShaftBeam3D(ctx, p0, p1, shaftRgb, isActivePair, alphaScale, isGallery, theme.isLight);
        }
      }
      ctx.restore();

      const layerOrder = [];
      for (let wIdx = 0; wIdx < dimW; wIdx++) {
        const zFloor = proj.wToWorldZ(wIdx) - info.layerSpacing * 0.5;
        layerOrder.push({ wIdx, zFloor, camZ: proj.projectWorld(0, 0, zFloor).camZ });
      }
      layerOrder.sort((a, b) => a.camZ - b.camZ);

      for (let li = 0; li < layerOrder.length; li++) {
        const { wIdx, zFloor } = layerOrder[li];
        const isActiveStack = wIdx === focusW;
        drawPolyLayerFloorPlate3D(
          ctx, proj, info, wIdx,
          rgbStr(floorRgb, alphaScale * (isActiveStack ? (theme.isLight ? 0.30 : 0.24) : (theme.isLight ? 0.18 : 0.13))),
          isActiveStack ? rgbStr(solRgb, alphaScale * 0.78) : rgbStr(frameRgb, alphaScale * 0.32),
          isActiveStack ? 1.4 : 0.75
        );

        if (!isGallery || isActiveGallery) {
          const lblPt = proj.projectWorld(-bw2 - info.avgSpacing * 0.35, 0, zFloor);
          ctx.save();
          ctx.font = `${isActiveStack ? '700' : '600'} 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isActiveStack ? rgbStr(solRgb, 0.96 * alphaScale) : rgbStr(textRgb, 0.65 * alphaScale);
          ctx.fillText(`${plane.wName}${wIdx}`, lblPt.sx, lblPt.sy);
          ctx.restore();
        }

        const stackBorders = [];
        for (let i = 0; i < cells.length; i++) {
          if (cells[i].wIdx !== wIdx) continue;
          const hb = drawPolySliceTile(cells[i], isActiveStack ? 1.0 : 0.78);
          if (hb) stackBorders.push(hb);
        }
        for (let i = 0; i < stackBorders.length; i++) {
          const hb = stackBorders[i];
          drawPolygon(ctx, hb.pts, null, hb.stroke, hb.lineWidth);
        }

        if (isActiveStack) {
          drawPolySliceWallStack(wIdx, 0.42, 0.32, 0.70);
        } else {
          drawPolySliceWallStack(wIdx, 0.36, 0.18, 0.46);
        }
      }
    } else {
      // nowalls or walls mode
      if (innerMode === 'walls') {
        drawPolyLayerFloorPlate3D(
          ctx, proj, info, focusW,
          rgbStr(floorRgb, alphaScale * lerp(theme.isLight ? 0.48 : 0.42, theme.isLight ? 0.28 : 0.22, wireOpacity)),
          rgbStr(frameRgb, alphaScale * 0.72),
          1.15
        );
      }

      // Pass 1: Seamless polygonal floor tiles at zFloor
      const hoveredBorders = [];
      for (let i = 0; i < cells.length; i++) {
        const hb = drawPolySliceTile(cells[i], 1.0);
        if (hb) hoveredBorders.push(hb);
      }
      for (let i = 0; i < hoveredBorders.length; i++) {
        const hb = hoveredBorders[i];
        drawPolygon(ctx, hb.pts, null, hb.stroke, hb.lineWidth);
      }

      // Pass 2: In 'walls' mode, raised walls across ALL closed edges of focusW
      if (innerMode === 'walls') {
        const wallFillRatio = theme.isLight ? 0.24 : 0.28;
        const wallStrokeRatio = theme.isLight ? 0.68 : 0.62;
        drawPolySliceWallStack(focusW, 0.48, wallFillRatio, wallStrokeRatio);
      }

      // Pass 3: Sleek depth-shaded luminous 3D corridor tubes modulated by wireOpacity
      if (wireOpacity > 0.005) {
        const outerW = isGallery ? 2.0 : 2.6;
        const innerW = outerW * 0.55;
        const casingBaseRgb = theme.isLight ? [40, 32, 22] : [15, 23, 42];
        const tubeSegments = [];
        const zoneHighlightScale = clamp(wireOpacity / 0.5, 0, 1);

        const pushTube = (ca, cb, keyA, keyB, wA, wB) => {
          const p0 = ptMap.get(keyA);
          const p1 = ptMap.get(keyB);
          if (!p0 || !p1) return;
          const midCamZ = (p0.camZ + p1.camZ) * 0.5;
          const depthNorm = clamp((midCamZ - minCamZ) / camZSpan, 0, 1);
          const focusDim = (innerMode === 'walls' && wA !== focusW && wB !== focusW) ? 0.68 : 1.0;
          const rawVis = Math.max(visByKey[keyA], visByKey[keyB]);
          const baseVis = isGallery
            ? (hasPlayer && !isActiveGallery ? Math.max(rawVis, 0.40) : Math.max(rawVis, 0.35))
            : (hasPlayer ? Math.max(rawVis, 0.16) : Math.max(rawVis, 0.52));
          const shapedVis = shapeWireVisibility(baseVis, wireOpacity, hasPlayer);
          if (shapedVis <= 0.015) return;

          let baseAlpha = (0.44 + depthNorm * (isGallery ? 0.40 : 0.44)) * shapedVis * focusDim;

          const zoneA = getZoneTint(appState, ca);
          const zoneB = getZoneTint(appState, cb);
          const heatA = getHeatmapTint(appState, ca, theme.isLight);
          const heatB = getHeatmapTint(appState, cb, theme.isLight);
          const optA = appState.showSolution && optimalSet.has(ca);
          const optB = appState.showSolution && optimalSet.has(cb);

          let tubeRgb = wA !== wB ? shaftRgb : defaultHorizRgb;
          if ((zoneA && zoneA.focused) || (zoneB && zoneB.focused)) {
            tubeRgb = (zoneA && zoneA.focused) ? zoneA.rgb : zoneB.rgb;
            baseAlpha = Math.max(baseAlpha, 0.85 * zoneHighlightScale);
          } else if (zoneA && zoneB && zoneA.dimmed && zoneB.dimmed) {
            tubeRgb = zoneA.rgb;
            baseAlpha *= 0.25;
          } else if ((zoneA && !zoneA.dimmed) || (zoneB && !zoneB.dimmed)) {
            tubeRgb = (zoneA && !zoneA.dimmed) ? zoneA.rgb : zoneB.rgb;
          } else if (heatA || heatB) {
            tubeRgb = (heatA && heatB) ? blendRgb(heatA, heatB, 0.5) : (heatA || heatB);
          } else if (optA && optB) {
            tubeRgb = emeraldRgb;
            baseAlpha = Math.max(baseAlpha, 0.72 * zoneHighlightScale);
          }

          const finalAlpha = clamp(baseAlpha * alphaScale, 0, 1);
          const coreRgb = blendRgb(
            tubeRgb,
            theme.isLight ? [255, 250, 240] : [255, 255, 255],
            theme.isLight ? 0.16 : 0.22
          );
          tubeSegments.push({
            a: p0,
            b: p1,
            camZ: midCamZ,
            outerColor: rgbStr(blendRgb(casingBaseRgb, tubeRgb, 0.35), finalAlpha * 0.72),
            innerColor: rgbStr(coreRgb, finalAlpha),
            outerWidth: outerW,
            innerWidth: innerW,
          });
        };

        for (let wIdx = 0; wIdx < dimW; wIdx++) {
          const zt = getPolySliceZT(wIdx, sliceHVal, planeId);
          for (let ei = 0; ei < info.baseEdges.length; ei++) {
            const e = info.baseEdges[ei];
            if (e.b < 0) continue;
            const eid = getPolyPlanarEdgeId(info, zt.z, zt.t, ei);
            if (!isPolyEdgeOpen(edgeOpen, info.prismEdges, eid)) continue;
            const ca = getPolySliceCellId(info, e.a, wIdx, sliceHVal, planeId);
            const cb = getPolySliceCellId(info, e.b, wIdx, sliceHVal, planeId);
            pushTube(ca, cb, wIdx * info.layerCells + e.a, wIdx * info.layerCells + e.b, wIdx, wIdx);
          }
          if (wIdx < dimW - 1) {
            for (let b = 0; b < info.layerCells; b++) {
              if (!getPolyWEdgeOpen(info, edgeOpen, b, wIdx, sliceHVal, planeId)) continue;
              const ca = getPolySliceCellId(info, b, wIdx, sliceHVal, planeId);
              const cb = getPolySliceCellId(info, b, wIdx + 1, sliceHVal, planeId);
              pushTube(ca, cb, wIdx * info.layerCells + b, (wIdx + 1) * info.layerCells + b, wIdx, wIdx + 1);
            }
          }
        }
        drawCorridorTubes3D(ctx, tubeSegments);
      }
    }

    // Pass 4: Generation cubes, vertical ±w shaft dots, portals, hit targets & entities
    const bump = getBumpOffset(appState);
    const drawEntities = !(opts && opts.skipEntities);
    const gCtx = drawEntities ? getGamificationCtx(appState) : null;
    const pulse = drawEntities ? (0.5 + 0.5 * Math.sin(Date.now() * 0.005)) : 0;

    for (let i = 0; i < cells.length; i++) {
      const {
        cid, b, wIdx, pt, state,
        isPlayer, isGoal, isStart, isActive, isHighlight,
        hasFuture, hasPast, hasEnemy, hasPotion, vis,
      } = cells[i];
      const cellAlpha = vis * alphaScale;
      if (cellAlpha <= 0.02) continue;
      const isHovered = vs.hoverTargetCell === cid;
      const zoneTint = getZoneTint(appState, cid);
      const bc = info.baseCells[b];
      const wx = (bc ? bc.center.x : bw2) - bw2;
      const wy = (bc ? bc.center.y : bh2) - bh2;
      const wz = proj.wToWorldZ(wIdx);

      // Generation cube pulse ONLY while actively generating
      if (isGenerating && !ghostTintRgb && (isActive || isHighlight || (state >= 2 && state <= 5))) {
        const cubeRgb = isActive ? solRgb
          : isHighlight ? futureRgb
          : (zoneTint ? zoneTint.rgb : getStateRgb(theme, state));
        const cubeR = info.avgSpacing * (isActive ? 0.34 : isHighlight ? 0.28 : 0.22);
        drawShadedCube3D(ctx, proj, wx, wy, wz, cubeR, cubeR, cubeR, cubeRgb, cellAlpha * (isActive ? 0.92 : 0.62), null, 0.7);
      }

      // Vertical ±w shaft indicators
      if (!isGallery && vis >= 0.3) {
        const hasUp = wIdx < dimW - 1 && getPolyWEdgeOpen(info, edgeOpen, b, wIdx, sliceHVal, planeId);
        const hasDown = wIdx > 0 && getPolyWEdgeOpen(info, edgeOpen, b, wIdx - 1, sliceHVal, planeId);
        if (hasUp || hasDown) {
          const shaftR = Math.max(2.2, cellPxScale * pt.persp * 0.08);
          ctx.save();
          ctx.fillStyle = hasUp
            ? rgbStr(parseColorToRgb(theme.cubeShaftUp), cellAlpha * 0.72)
            : rgbStr(parseColorToRgb(theme.cubeShaftDown), cellAlpha * 0.72);
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy - (hasUp ? shaftR * 1.4 : -shaftR * 1.4), shaftR * 0.65, 0, Math.PI * 2);
          ctx.fill();
          if (hasUp && hasDown) {
            ctx.fillStyle = rgbStr(parseColorToRgb(theme.cubeShaftDown), cellAlpha * 0.72);
            ctx.beginPath();
            ctx.arc(pt.sx, pt.sy + shaftR * 1.4, shaftR * 0.65, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // Hidden-axis temporal portals (+h cyan diamond/ring, −h magenta outer halo ring)
      if ((hasFuture || hasPast) && (cellAlpha >= 0.12 || isHovered || isPlayer)) {
        const pr = Math.max(3.8, Math.min(13, cellPxScale * pt.persp * (isGallery ? 0.2 : 0.22)));
        const pAlpha = clamp((zoneTint && zoneTint.dimmed ? 0.32 : 0.88) * Math.max(cellAlpha, 0.35), 0, 1);
        drawTemporalPortal(ctx, pt, hasFuture, hasPast, pr, pAlpha, theme, isHovered);
      }

      // Record hit target
      if (recordHits) {
        const hitR = Math.max(8, cellPxScale * pt.persp * 0.34);
        pushPolyHitTarget(vs, cid, pt, hitR, hitPriority);
      }

      // Entities & gamification markers
      if (drawEntities) {
        const fState = gCtx.fogState(cid);
        const fEnt = gCtx.fogEntityFactor(cid);
        const er = Math.max(4, cellPxScale * pt.persp * (isGallery ? 0.2 : 0.22));
        if (gCtx.chalkSet && gCtx.chalkSet.has(cid) && fState > 0) {
          drawChalkDiamond(ctx, pt.sx, pt.sy, er * 0.9, theme.isLight);
        }
        if (gCtx.echoHint) {
          if (isPlayer) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.35, pulse, theme.isLight, true);
          if (cid === gCtx.echoHint.nextCell) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.15, pulse, theme.isLight, false);
        }
        const sp = info.avgSpacing;
        const playerActivePoly = Boolean(player && player.active);
        const solPreviewPoly = Boolean(appState.showSolution && optimalCells.length > 1);
        if (gCtx.sealedSet && gCtx.sealedSet.has(cid) && fState > 0) {
          drawSealedMark4D(ctx, pt.sx, pt.sy, er * 0.92, alphaScale * 0.78, theme.isLight);
        }
        const showStartPoly = cid === startCell && (playerActivePoly ? (((player.moves || 0) > 0 || solPreviewPoly) && !isPlayer) : solPreviewPoly);
        const showGoalPoly = cid === goalCell && (playerActivePoly ? !player.goalHidden : solPreviewPoly);
        if (showStartPoly && fState > 0) {
          drawEntity3D(ctx, proj, wx, wy, wz, sp, 'start', {}, theme, (playerActivePoly ? alphaScale * 0.82 : alphaScale * 0.96) * (gCtx.fogEnabled ? gCtx.fogCellFactor(cid) : 1));
        }
        if (gCtx.waystoneCells.has(cid) && fEnt > 0.01) {
          drawEntity3D(ctx, proj, wx, wy, wz, sp, 'waystone', {}, theme, alphaScale * fEnt);
        }
        if (hasPotion && fEnt > 0.01) {
          drawEntity3D(ctx, proj, wx, wy, wz, sp, 'potion', {}, theme, alphaScale * fEnt);
        }
        if (hasEnemy && fEnt > 0.01) {
          drawEntity3D(ctx, proj, wx, wy, wz, sp, 'enemy', { enemy: enemyByCell.get(cid) }, theme, alphaScale * fEnt);
        }
        if (showGoalPoly) {
          const ga = alphaScale * (gCtx.fogEnabled ? Math.max(0.42, gCtx.fogCellFactor(cid)) : 1);
          drawEntity3D(ctx, proj, wx, wy, wz, sp, 'goal', { locked: playerActivePoly && gCtx.goalLocked }, theme, ga);
        }
        if (gCtx.ghostCell === cid) {
          drawEntity3D(ctx, proj, wx, wy, wz, sp, 'ghost', {}, theme, alphaScale);
        }
        if (isPlayer) {
          const px = bump ? wx + bump[0] * sp : wx;
          const py = bump ? wy + bump[1] * sp : wy;
          const pz = bump ? wz + bump[plane.wAxis] * proj.lSpace * proj.spread : wz;
          drawEntity3D(ctx, proj, px, py, pz, sp, 'player', { player }, theme, alphaScale);
        }
      }
    }

    // Route comparison optimal tour within this slice
    if (drawEntities && gCtx.compareRouteCells) {
      const tour = gCtx.compareRouteCells;
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.92)' : 'rgba(52, 211, 153, 0.92)';
      ctx.lineWidth = isGallery ? 2.0 : 2.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash([6, 4]);
      let drawing = false;
      ctx.beginPath();
      for (let i = 0; i < tour.length; i++) {
        const pc = polyCellCoord(info, tour[i]);
        const hVal = planeId === 'xyt' ? pc.z : pc.t;
        if (hVal === sliceHVal) {
          const wVal = planeId === 'xyt' ? pc.t : pc.z;
          const p = ptMap.get(wVal * info.layerCells + pc.baseIdx) || proj.projectCell(pc.baseIdx, wVal);
          if (!drawing) { ctx.moveTo(p.sx, p.sy); drawing = true; }
          else ctx.lineTo(p.sx, p.sy);
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // Orange Breadcrumb Trail within this slice
    if (visitedOrder.length >= 2) {
      const vo = visitedOrder;
      ctx.save();
      ctx.strokeStyle = `rgba(251, 146, 60, ${(0.82 * alphaScale).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, cellPxScale * 0.085);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 1; i < vo.length; i++) {
        const a = polyCellCoord(info, vo[i - 1]);
        const b = polyCellCoord(info, vo[i]);
        const aH = planeId === 'xyt' ? a.z : a.t;
        const bH = planeId === 'xyt' ? b.z : b.t;
        if (aH !== sliceHVal || bH !== sliceHVal) continue;
        const adj = info.adjByCell[vo[i - 1]];
        let linked = false;
        if (adj) {
          for (let j = 0; j < adj.length; j++) {
            if (adj[j].to === vo[i]) { linked = true; break; }
          }
        }
        if (!linked) continue;
        const aW = planeId === 'xyt' ? a.t : a.z;
        const bW = planeId === 'xyt' ? b.t : b.z;
        const pa = ptMap.get(aW * info.layerCells + a.baseIdx) || proj.projectCell(a.baseIdx, aW);
        const pb = ptMap.get(bW * info.layerCells + b.baseIdx) || proj.projectCell(b.baseIdx, bW);
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // BFS Optimal Solution spline within this slice (gated on appState.showSolution)
    if (appState.showSolution && optimalCells.length > 1) {
      drawEmeraldSolutionSpline(ctx, () => {
        let drawing = false;
        for (let i = 0; i < optimalCells.length; i++) {
          const pc = polyCellCoord(info, optimalCells[i]);
          const hVal = planeId === 'xyt' ? pc.z : pc.t;
          if (hVal === sliceHVal) {
            const wVal = planeId === 'xyt' ? pc.t : pc.z;
            const p = ptMap.get(wVal * info.layerCells + pc.baseIdx) || proj.projectCell(pc.baseIdx, wVal);
            if (!drawing) { ctx.moveTo(p.sx, p.sy); drawing = true; }
            else ctx.lineTo(p.sx, p.sy);
          } else {
            drawing = false;
          }
        }
      }, isGallery ? 2.1 : 2.8, alphaScale, theme.isLight);
      ctx.save();

      // Faint portal exit dots where solution jumps along h±1
      for (let i = 0; i < optimalCells.length - 1; i++) {
        const a = polyCellCoord(info, optimalCells[i]);
        const b = polyCellCoord(info, optimalCells[i + 1]);
        const aH = planeId === 'xyt' ? a.z : a.t;
        const bH = planeId === 'xyt' ? b.z : b.t;
        if (aH === sliceHVal && bH !== sliceHVal) {
          const aW = planeId === 'xyt' ? a.t : a.z;
          const p = ptMap.get(aW * info.layerCells + a.baseIdx) || proj.projectCell(a.baseIdx, aW);
          ctx.fillStyle = bH > aH ? rgbStr(futureRgb, alphaScale) : rgbStr(pastRgb, alphaScale);
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, isGallery ? 3.2 : 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    return ptMap;
  }

  // ── Mode Transition: Continuous 90° Z ↔ T Plane Swap ──────────────────────
  function renderPolyPlaneSwapTransition(ctx, cssW, cssH, appState, vs, theme) {
    const info = getPoly4DInfo(appState);
    if (!info) return;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { startCell, goalCell } = getStartGoal(appState, info.total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const optimalCells = getOptimalPath(appState);
    const optimalSet = getOptimalSet(optimalCells);

    const fromP = HYPERPLANES[normalizePolyPlaneId(vs.fromPlane)];
    const toP = HYPERPLANES[normalizePolyPlaneId(vs.plane)];
    const rawProgress = clamp(vs.planeSwapProgress, 0, 1);
    const alpha = easeInOutCubic(rawProgress);
    const Q = interpolateBasis4D(fromP.basis, toP.basis, alpha);

    const bw2 = info.boundsW * 0.5;
    const bh2 = info.boundsH * 0.5;
    const lSpace = info.layerSpacing;
    const zHalf = info.depth * 0.5 * lSpace;
    const tHalf = info.sizeT * 0.5 * lSpace;

    let anchorC = [0, 0, 0, 0];
    if (playerCell >= 0 && playerCell < info.total) {
      const pc = polyCellCoord(info, playerCell);
      const bc = info.baseCells[pc.baseIdx];
      anchorC = [
        (bc ? bc.center.x : bw2) - bw2,
        (bc ? bc.center.y : bh2) - bh2,
        (pc.z + 0.5 - info.depth * 0.5) * lSpace,
        (pc.t + 0.5 - info.sizeT * 0.5) * lSpace,
      ];
    }
    const hAnchor = dot4(Q[3], anchorC);

    const fromDimW = fromP.id === 'xyt' ? info.sizeT : info.depth;
    const toDimW = toP.id === 'xyt' ? info.sizeT : info.depth;
    const effDimW = lerp(fromDimW, toDimW, alpha);
    const isPolar = info.baseShape === 'polar';
    const proj = createPolyProjector3D(cssW * 0.5, cssH * 0.54, cssW, cssH, info, effDimW, vs, {
      fitRatio: isPolar ? 0.68 : 0.64,
      spread: 1.0,
    });
    const cellPxScale = proj.scale * info.avgSpacing;

    const project4 = (wx, wy, wz, wt) => {
      const q = matVec4(Q, [wx, wy, wz, wt]);
      const dh = q[3] - hAnchor;
      const dhNorm = dh / Math.max(1e-3, lSpace);
      const p4 = 4.6 / Math.max(1.6, 4.6 - dhNorm * 0.55);
      const pt = proj.projectWorld(q[0] * p4, q[1] * p4, q[2] * p4);
      pt.dh = dh;
      pt.dhNorm = dhNorm;
      pt.p4 = p4;
      return pt;
    };

    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const solRgb = parseColorToRgb(theme.active);

    // Subtle rotating 4D prism wireframe peaking at mid-swap
    const wireAlpha = 0.34 * Math.sin(alpha * Math.PI);
    if (wireAlpha > 0.01 && info.perimeterEdges.length > 0) {
      const frameRgb = parseColorToRgb(theme.cubeFrame);
      const zVals = [-zHalf, zHalf];
      const tVals = [-tHalf, tHalf];
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = rgbStr(frameRgb, wireAlpha * 0.85);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let ti = 0; ti < 2; ti++) {
        for (let zi = 0; zi < 2; zi++) {
          for (let ei = 0; ei < info.perimeterEdges.length; ei++) {
            const e = info.perimeterEdges[ei];
            const a = project4(e.p1.x - bw2, e.p1.y - bh2, zVals[zi], tVals[ti]);
            const b = project4(e.p2.x - bw2, e.p2.y - bh2, zVals[zi], tVals[ti]);
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
          }
        }
      }
      ctx.stroke();

      const sVerts = (info.tesseractStrutVerts && info.tesseractStrutVerts.length)
        ? info.tesseractStrutVerts
        : info.strutVerts;
      if (sVerts.length > 0) {
        const sPts = [[[], []], [[], []]];
        for (let ti = 0; ti < 2; ti++) {
          for (let zi = 0; zi < 2; zi++) {
            for (let vi = 0; vi < sVerts.length; vi++) {
              const v = sVerts[vi];
              sPts[ti][zi][vi] = project4(v.x - bw2, v.y - bh2, zVals[zi], tVals[ti]);
            }
          }
        }
        ctx.strokeStyle = rgbStr(frameRgb, wireAlpha * 0.85);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let ti = 0; ti < 2; ti++) {
          for (let vi = 0; vi < sVerts.length; vi++) {
            const a = sPts[ti][0][vi], b = sPts[ti][1][vi];
            ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
          }
        }
        ctx.stroke();

        ctx.strokeStyle = rgbStr(futureRgb, wireAlpha);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let zi = 0; zi < 2; zi++) {
          for (let vi = 0; vi < sVerts.length; vi++) {
            const a = sPts[0][zi][vi], b = sPts[1][zi][vi];
            ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Project every 4D cell through the instantaneously rotated basis Q
    const pts = new Array(info.total);
    const visWeight = new Float32Array(info.total);
    const items = [];
    for (let cid = 0; cid < info.total; cid++) {
      const pc = polyCellCoord(info, cid);
      const bc = info.baseCells[pc.baseIdx];
      const wx = (bc ? bc.center.x : bw2) - bw2;
      const wy = (bc ? bc.center.y : bh2) - bh2;
      const wz = (pc.z + 0.5 - info.depth * 0.5) * lSpace;
      const wt = (pc.t + 0.5 - info.sizeT * 0.5) * lSpace;
      const pt = project4(wx, wy, wz, wt);
      pts[cid] = pt;
      const ad = Math.abs(pt.dhNorm);
      let wSlice = ad < 1.55 ? Math.exp(-pt.dhNorm * pt.dhNorm * 1.4) : 0.0;
      if (cid === playerCell || cid === goalCell || cid === startCell || enemyByCell.has(cid) || potionCells.has(cid)) {
        wSlice = Math.max(wSlice, 0.72);
      }
      visWeight[cid] = wSlice;
      if (wSlice > 0.04) items.push({ cid, t: pc.t, pt, wSlice });
    }

    // Open corridor ribs across ALL 4 axes (clean single-pass lines)
    const edgeOpen = appState.edgeOpen;
    const swapWireOpacity = getWireOpacity(vs);
    if (swapWireOpacity > 0.005) {
      const wireScale = clamp(swapWireOpacity / 0.75, 0, 1.3);
      ctx.save();
      for (let i = 0; i < info.prismEdges.length; i++) {
        const pe = info.prismEdges[i];
        if (!isPolyEdgeOpen(edgeOpen, info.prismEdges, pe.id != null ? pe.id : i)) continue;
        const cid = pe.a;
        const nid = pe.b;
        const pt = pts[cid];
        const npt = pts[nid];
        if (!pt || !npt) continue;
        const edgeVis = Math.max(visWeight[cid], visWeight[nid]);
        if (edgeVis <= 0.08) continue;
        const isTime = pe.kind === 'temporal';
        const zoneA = getZoneTint(appState, cid);
        const col = (zoneA && !zoneA.dimmed) ? zoneA.rgb
          : (appState.showSolution && optimalSet.has(cid) && optimalSet.has(nid)) ? solRgb
          : isTime ? futureRgb
          : getEraRgb(polyCellCoord(info, cid).t, info.sizeT, theme.isLight);
        ctx.strokeStyle = rgbStr(col, clamp(edgeVis * (isTime ? 0.78 : 0.56) * wireScale, 0, 1));
        ctx.lineWidth = isTime ? 2.0 : 1.45;
        ctx.beginPath();
        ctx.moveTo(pt.sx, pt.sy);
        ctx.lineTo(npt.sx, npt.sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Depth-sorted cell nodes & entities
    items.sort((a, b) => a.pt.camZ - b.pt.camZ);
    for (let i = 0; i < items.length; i++) {
      const { cid, t, pt, wSlice } = items[i];
      const zoneTint = getZoneTint(appState, cid);
      const heatRgb = getHeatmapTint(appState, cid, theme.isLight);
      const eraRgb = getEraRgb(t, info.sizeT, theme.isLight);
      const nodeRgb = zoneTint ? zoneTint.rgb : heatRgb ? heatRgb : visitedSet.has(cid) ? blendRgb(eraRgb, solRgb, 0.35) : eraRgb;
      const r = Math.max(3, Math.min(11, cellPxScale * pt.persp * 0.14 * pt.p4));
      ctx.save();
      ctx.fillStyle = rgbStr(nodeRgb, clamp(wSlice * (zoneTint && zoneTint.dimmed ? 0.2 : 0.72), 0, 1));
      ctx.strokeStyle = rgbStr(scaleRgb(nodeRgb, theme.isLight ? 0.6 : 1.2), clamp(wSlice * 0.85, 0, 1));
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const er = Math.max(4, cellPxScale * pt.persp * 0.22);
      if (cid === startCell && cid !== playerCell) drawEntityAtScreen(ctx, pt, er, 'start', {}, theme, wSlice);
      if (potionCells.has(cid)) drawEntityAtScreen(ctx, pt, er, 'potion', {}, theme, wSlice);
      if (enemyByCell.has(cid)) drawEntityAtScreen(ctx, pt, er, 'enemy', { enemy: enemyByCell.get(cid) }, theme, wSlice);
      if (cid === goalCell) drawEntityAtScreen(ctx, pt, er * 1.1, 'goal', {}, theme, Math.max(0.85, wSlice));
      if (cid === playerCell) drawEntityAtScreen(ctx, pt, er * 1.15, 'player', { player }, theme, 1.0);
    }

    // Live 4D rotation readout at bottom-left
    const deg = Math.round(alpha * 90);
    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgbStr(futureRgb, 0.96);
    ctx.fillText(`4D ROTATION  ${deg}°  (${fromP.label} → ${toP.label})`, 14, cssH - 42);
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.68)' : 'rgba(226,232,240,0.65)';
    ctx.fillText(`Unfolding ${toP.label} hyperplane through 4th dimension`, 14, cssH - 22);
    ctx.restore();
  }

  // ── Mode 1: Time Slice (Hyperslice) for Polygonal 4D Hyperprism ───────────
  function renderPolyHyperslice(ctx, cssW, cssH, appState, vs, theme) {
    if (vs.planeSwapProgress < 1.0 && vs.fromPlane && normalizePolyPlaneId(vs.fromPlane) !== normalizePolyPlaneId(vs.plane)) {
      renderPolyPlaneSwapTransition(ctx, cssW, cssH, appState, vs, theme);
      return;
    }

    const info = getPoly4DInfo(appState);
    if (!info) return;
    const plane = getPolyPlaneInfo(vs);
    const planeId = plane.id;
    const dimW = planeId === 'xyt' ? info.sizeT : info.depth;
    const dimH = planeId === 'xyt' ? info.depth : info.sizeT;
    const curH = clamp((vs.sliceH != null ? vs.sliceH : vs.activeT) || 0, 0, dimH - 1);
    const wp = clamp(vs.warpProgress != null ? vs.warpProgress : 1.0, 0, 1);
    const eased = easeOutCubic(wp);
    const isPolar = info.baseShape === 'polar';
    const fit = isPolar ? 0.68 : 0.64;

    const projBase = createPolyProjector3D(cssW * 0.5, cssH * 0.54, cssW, cssH, info, dimW, vs, { fitRatio: fit });

    // Smooth crossfade when scrubbing along the hidden axis h
    const prevHVal = vs.prevH != null ? vs.prevH : vs.prevT;
    if (wp < 1.0 && prevHVal != null && prevHVal !== curH && prevHVal >= 0 && prevHVal < dimH) {
      const shift = (1 - eased) * 46 * (vs.warpDir || 1);
      const projOut = createPolyProjector3D(cssW * 0.5 - (eased * 46 * (vs.warpDir || 1)), cssH * 0.54, cssW, cssH, info, dimW, vs, { fitRatio: fit });
      const projIn = createPolyProjector3D(cssW * 0.5 + shift, cssH * 0.54, cssW, cssH, info, dimW, vs, { fitRatio: fit });
      renderPolyPlaneSlice(ctx, projOut, info, plane, prevHVal, appState, vs, theme, {
        alphaScale: (1 - eased) * 0.65,
        recordHits: false,
        skipEntities: true,
      });
      renderPolyPlaneSlice(ctx, projIn, info, plane, curH, appState, vs, theme, {
        alphaScale: 0.35 + eased * 0.65,
        recordHits: true,
        highlightFrame: true,
      });
    } else {
      // Optional live h±1 spectral ghost overlay or peekH overlay
      const peek = vs.peekH != null ? vs.peekH : vs.peekT;
      if (peek != null && peek !== curH && peek >= 0 && peek < dimH) {
        const isPos = peek > curH;
        renderPolyPlaneSlice(ctx, projBase, info, plane, peek, appState, vs, theme, {
          alphaScale: 0.56,
          innerMode: 'xray',
          recordHits: false,
          skipEntities: true,
          skipBoundingBox: true,
          ghostTintRgb: parseColorToRgb(isPos ? theme.hyperFuture : theme.hyperPast),
          compareH: curH,
          showGhostTargets: true,
        });
      } else if (vs.ghostTemporal) {
        if (curH - 1 >= 0) {
          renderPolyPlaneSlice(ctx, projBase, info, plane, curH - 1, appState, vs, theme, {
            alphaScale: 0.44,
            innerMode: 'xray',
            recordHits: false,
            skipEntities: true,
            skipBoundingBox: true,
            ghostTintRgb: parseColorToRgb(theme.hyperPast),
            compareH: curH,
            showGhostTargets: true,
          });
        }
        if (curH + 1 < dimH) {
          renderPolyPlaneSlice(ctx, projBase, info, plane, curH + 1, appState, vs, theme, {
            alphaScale: 0.44,
            innerMode: 'xray',
            recordHits: false,
            skipEntities: true,
            skipBoundingBox: true,
            ghostTintRgb: parseColorToRgb(theme.hyperFuture),
            compareH: curH,
            showGhostTargets: true,
          });
        }
      }

      renderPolyPlaneSlice(ctx, projBase, info, plane, curH, appState, vs, theme, {
        alphaScale: 1.0,
        recordHits: true,
      });
    }

    drawPolyCompassTriad3D(ctx, projBase, info, dimW, theme, plane);

    // Subtle hyperplane header pill (bottom-left to clear floating #hyper4d-toolbar)
    const eraRgb = getEraRgb(curH, dimH, theme.isLight);
    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const peekLbl = vs.peekH != null ? vs.peekH : vs.peekT;
    const isPeeking = peekLbl != null && peekLbl !== curH;
    const showGhostLegend = Boolean(vs.ghostTemporal && !isPeeking);
    const shapeTag = info.baseShape.toUpperCase();
    const baseTitle = plane.id === 'xyz'
      ? `TIME SLICE  T${curH} / T${dimH - 1} · ${shapeTag}`
      : `PLANE ${plane.label}  ·  ${plane.hName}${curH} / ${plane.hName}${dimH - 1} · ${shapeTag}`;
    const label = isPeeking
      ? `${baseTitle} (peek ${plane.hName}${peekLbl})`
      : baseTitle;
    ctx.fillStyle = rgbStr(eraRgb, 0.96);
    ctx.fillText(label, 14, showGhostLegend ? cssH - 58 : cssH - 42);

    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    if (showGhostLegend) {
      const ghostY = cssH - 40;
      ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.72)' : 'rgba(226,232,240,0.72)';
      ctx.fillText('Ghost:', 14, ghostY);
      const pastAlpha = curH === 0 ? 0.3 : 0.95;
      ctx.fillStyle = rgbStr(parseColorToRgb(theme.hyperPast), pastAlpha);
      ctx.fillText(`┄ ${plane.hName}−1 ${plane.hNegLabel}`, 58, ghostY);
      const futureAlpha = curH === dimH - 1 ? 0.3 : 0.95;
      ctx.fillStyle = rgbStr(parseColorToRgb(theme.hyperFuture), futureAlpha);
      ctx.fillText(`┄ ${plane.hName}+1 ${plane.hPosLabel}`, 158, ghostY);
    }

    const posText = `◆ +${plane.hName} ${plane.hPosLabel}`;
    const negText = `○ −${plane.hName} ${plane.hNegLabel}`;
    ctx.fillStyle = theme.hyperFuture;
    ctx.fillText(posText, 14, cssH - 22);
    ctx.fillStyle = theme.hyperPast;
    ctx.fillText(negText, 108, cssH - 22);
    ctx.restore();
  }

  // ── Mode 2: Time Morph (Smoothstep h0 → h1) for Polygonal 4D Hyperprism ───
  function renderPolyMorph(ctx, cssW, cssH, appState, vs, theme) {
    if (vs.planeSwapProgress < 1.0 && vs.fromPlane && normalizePolyPlaneId(vs.fromPlane) !== normalizePolyPlaneId(vs.plane)) {
      renderPolyPlaneSwapTransition(ctx, cssW, cssH, appState, vs, theme);
      return;
    }

    const info = getPoly4DInfo(appState);
    if (!info) return;
    const plane = getPolyPlaneInfo(vs);
    const planeId = plane.id;
    const dimW = planeId === 'xyt' ? info.sizeT : info.depth;
    const dimH = planeId === 'xyt' ? info.depth : info.sizeT;
    const maxH = Math.max(0, dimH - 1);
    vs.morphMaxH = maxH;

    const hVal = clamp(vs.morphH != null ? vs.morphH : (vs.sliceH || 0), 0, maxH);
    const h0 = Math.floor(hVal);
    const h1 = Math.min(maxH, h0 + 1);
    const hRound = Math.round(hVal);
    const f = hVal - h0;
    const s = smoothstep(f);
    const midPulse = Math.sin(f * Math.PI);

    const innerMode = normalizeInnerMode(vs.innerMode);
    const wireOpacity = getWireOpacity(vs);
    const focusW = clamp((vs.sliceW != null ? vs.sliceW : vs.sliceZ) || 0, 0, Math.max(0, dimW - 1));
    const spread = (vs.zSpread != null ? vs.zSpread : (innerMode === 'exploded' ? (Number.isFinite(vs.explodeSpacing) ? clamp(vs.explodeSpacing, 1.15, 3.60) : 2.05) : 1.0));

    const edgeOpen = appState.edgeOpen;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const hasPlayer = playerCell >= 0;
    const { startCell, goalCell } = getStartGoal(appState, info.total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const optimalCells = getOptimalPath(appState);
    const optimalSet = getOptimalSet(optimalCells);

    // Slightly elevated center to leave crisp clearance for bottom #hyper4d-morph-bar
    const isSS = Boolean(appState.screensaverActive);
    const proj = createPolyProjector3D(cssW * 0.5, isSS ? cssH * 0.5 : cssH * 0.48, cssW, cssH, info, dimW, vs, {
      fitRatio: info.baseShape === 'polar' ? 0.64 : 0.60,
      spread,
      screensaverFit: isSS,
      innerMode,
    });
    const cellPxScale = proj.scale * info.avgSpacing;
    const bw2 = info.boundsW * 0.5;
    const bh2 = info.boundsH * 0.5;

    const eraRgb0 = getEraRgb(h0, dimH, theme.isLight);
    const eraRgb1 = getEraRgb(h1, dimH, theme.isLight);
    const eraRgb = blendRgb(eraRgb0, eraRgb1, s);
    const floorRgb = parseColorToRgb(theme.cubeFloor);
    const wallRgb = parseColorToRgb(theme.wall);
    const wallPaneRgb = parseColorToRgb(theme.cubeWallPane);
    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    const solRgb = parseColorToRgb(theme.active);
    const shaftRgb = parseColorToRgb(theme.cubeShaftUp);
    const outlineRgb = parseColorToRgb(theme.cubeCorridorOutline);
    const defaultHorizRgb = blendRgb(outlineRgb, shaftRgb, 0.48);
    const frameRgb = parseColorToRgb(theme.cubeFrame);
    const textRgb = parseColorToRgb(theme.cubeText);
    const emeraldRgb = theme.isLight ? [4, 120, 87] : [52, 211, 153];

    // Optional live h+-1 spectral ghost overlay or peekH overlay
    const peek = vs.peekH != null ? vs.peekH : vs.peekT;
    const isPeeking = peek != null && peek !== hRound && peek >= 0 && peek < dimH;
    if (isPeeking) {
      const isPos = peek > hRound;
      renderPolyPlaneSlice(ctx, proj, info, plane, peek, appState, vs, theme, {
        alphaScale: 0.56,
        innerMode: 'xray',
        recordHits: false,
        skipEntities: true,
        skipBoundingBox: true,
        ghostTintRgb: parseColorToRgb(isPos ? theme.hyperFuture : theme.hyperPast),
        compareH: hRound,
        showGhostTargets: true,
      });
    } else if (vs.ghostTemporal) {
      if (hRound - 1 >= 0) {
        renderPolyPlaneSlice(ctx, proj, info, plane, hRound - 1, appState, vs, theme, {
          alphaScale: 0.44,
          innerMode: 'xray',
          recordHits: false,
          skipEntities: true,
          skipBoundingBox: true,
          ghostTintRgb: pastRgb,
          compareH: hRound,
          showGhostTargets: true,
        });
      }
      if (hRound + 1 < dimH) {
        renderPolyPlaneSlice(ctx, proj, info, plane, hRound + 1, appState, vs, theme, {
          alphaScale: 0.44,
          innerMode: 'xray',
          recordHits: false,
          skipEntities: true,
          skipBoundingBox: true,
          ghostTintRgb: futureRgb,
          compareH: hRound,
          showGhostTargets: true,
        });
      }
    }

    drawPolyBoundingPrism3D(ctx, proj, info, dimW, theme, 1.0, null);

    const bfsFocus = playerCell >= 0
      ? computePolyBfsDistances4D(info, edgeOpen, playerCell, 5)
      : null;

    const calcVis = (cid, b, wIdx, hIdx) => {
      if (cid === playerCell || cid === goalCell || cid === startCell || enemyByCell.has(cid) || potionCells.has(cid) || (appState.showSolution && optimalSet.has(cid)) || visitedSet.has(cid)) {
        return 1.0;
      }
      if (bfsFocus) {
        const dist = bfsFocus.get(cid);
        if (dist != null) return Math.max(0.32, 1.0 - dist * 0.14);
        const pf = getPolyCellPortalFlags(info, edgeOpen, b, wIdx, hIdx, planeId);
        if (pf.hasPos || pf.hasNeg) return 0.30;
        return 0.13;
      }
      return 0.52;
    };

    const items = [];
    const ptMap = new Map();
    const visByKey = new Float32Array(dimW * info.layerCells);
    const cell0ByKey = new Int32Array(dimW * info.layerCells);
    const cell1ByKey = new Int32Array(dimW * info.layerCells);
    let minCamZ = Infinity;
    let maxCamZ = -Infinity;

    for (let wIdx = 0; wIdx < dimW; wIdx++) {
      for (let b = 0; b < info.layerCells; b++) {
        const key = wIdx * info.layerCells + b;
        const cid0 = getPolySliceCellId(info, b, wIdx, h0, planeId);
        const cid1 = getPolySliceCellId(info, b, wIdx, h1, planeId);
        const cidR = getPolySliceCellId(info, b, wIdx, hRound, planeId);
        const vis = lerp(calcVis(cid0, b, wIdx, h0), calcVis(cid1, b, wIdx, h1), s);
        const pt = proj.projectCell(b, wIdx);
        ptMap.set(key, pt);
        if (pt.camZ < minCamZ) minCamZ = pt.camZ;
        if (pt.camZ > maxCamZ) maxCamZ = pt.camZ;
        visByKey[key] = vis;
        cell0ByKey[key] = cid0;
        cell1ByKey[key] = cid1;
        items.push({ b, wIdx, key, cid0, cid1, cidR, pt, vis });
      }
    }
    const camZSpan = Math.max(0.01, maxCamZ - minCamZ);
    items.sort((a, b) => a.pt.camZ - b.pt.camZ);

    const drawPolyTileForItem = (it, alphaMult) => {
      const { b, wIdx, cid0, cid1, cidR, vis } = it;
      if (vis <= 0.04) return null;
      const bc = info.baseCells[b];
      if (!bc || !bc.vertices || bc.vertices.length < 3) return null;

      const z0 = getZoneTint(appState, cid0);
      const z1 = getZoneTint(appState, cid1);
      const ht0 = getHeatmapTint(appState, cid0, theme.isLight);
      const ht1 = getHeatmapTint(appState, cid1, theme.isLight);

      let tileRgb = floorRgb;
      let tileAlpha = vis * 0.16 * alphaMult;
      let focused = false;
      let hasHighlight = false;

      if (z0 || z1) {
        const rgb0 = z0 ? z0.rgb : floorRgb;
        const rgb1 = z1 ? z1.rgb : floorRgb;
        tileRgb = blendRgb(rgb0, rgb1, s);
        const a0 = z0 ? (z0.dimmed ? 0.06 : (z0.focused ? 0.48 : 0.22)) : 0.10;
        const a1 = z1 ? (z1.dimmed ? 0.06 : (z1.focused ? 0.48 : 0.22)) : 0.10;
        tileAlpha = vis * lerp(a0, a1, s) * alphaMult;
        focused = Boolean((z0 && z0.focused && s < 0.75) || (z1 && z1.focused && s > 0.25));
        hasHighlight = focused || Boolean((z0 && !z0.dimmed) || (z1 && !z1.dimmed));
      } else if (ht0 || ht1) {
        tileRgb = blendRgb(ht0 || floorRgb, ht1 || floorRgb, s);
        tileAlpha = vis * 0.28 * alphaMult;
        hasHighlight = true;
      } else if (visitedSet.has(cid0) || visitedSet.has(cid1)) {
        tileRgb = [251, 146, 60];
        tileAlpha = vis * 0.24 * alphaMult;
        hasHighlight = true;
      } else if (appState.showSolution && (optimalSet.has(cid0) || optimalSet.has(cid1))) {
        tileRgb = emeraldRgb;
        tileAlpha = vis * 0.15 * alphaMult;
        hasHighlight = true;
      } else if (cid0 === playerCell || cid1 === playerCell || (Boolean(player && player.active && !player.goalHidden) && (cid0 === goalCell || cid1 === goalCell))) {
        tileRgb = (Boolean(player && player.active && !player.goalHidden) && (cid0 === goalCell || cid1 === goalCell)) ? [251, 191, 36] : solRgb;
        tileAlpha = vis * 0.22 * alphaMult;
        hasHighlight = true;
      }

      const isHovered = vs.hoverTargetCell === cidR;
      if (innerMode === 'nowalls') {
        if (isHovered) {
          ctx.save();
          ctx.strokeStyle = rgbStr(solRgb, 0.85);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(it.pt.sx, it.pt.sy, Math.max(6, cellPxScale * it.pt.persp * 0.24), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        return null;
      }
      if (hasHighlight || isHovered) {
        const zFloor = proj.wToWorldZ(wIdx) - info.layerSpacing * 0.5;
        const polyPts = bc.vertices.map((v) => proj.projectBasePointZ(v.x, v.y, zFloor));
        drawPolygon(ctx, polyPts, rgbStr(tileRgb, tileAlpha), null, 0);
        if (focused || isHovered) {
          return {
            pts: polyPts,
            stroke: isHovered ? rgbStr(solRgb, 0.95) : rgbStr(tileRgb, 0.96),
            lineWidth: isHovered ? 1.8 : 1.5,
          };
        }
      }
      return null;
    };

    const drawPolyMorphWallStack = (wIdx, whMax, fillRatio, strokeRatio) => {
      const zt0 = getPolySliceZT(wIdx, h0, planeId);
      const zt1 = getPolySliceZT(wIdx, h1, planeId);
      const zBase = proj.wToWorldZ(wIdx) - info.layerSpacing * 0.5;
      const wallQuads = [];
      for (let ei = 0; ei < info.baseEdges.length; ei++) {
        const e = info.baseEdges[ei];
        if (!e.p1 || !e.p2) continue;
        const kA = wIdx * info.layerCells + e.a;
        const kB = e.b >= 0 ? wIdx * info.layerCells + e.b : -1;

        const closed0 = e.b === -1 || !isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyPlanarEdgeId(info, zt0.z, zt0.t, ei));
        const closed1 = e.b === -1 || !isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyPlanarEdgeId(info, zt1.z, zt1.t, ei));
        if (!closed0 && !closed1) continue;

        const whFrac = lerp(closed0 ? whMax : 0, closed1 ? whMax : 0, s);
        if (whFrac <= 0.03) continue;

        const segVis = Math.max(visByKey[kA], kB >= 0 ? visByKey[kB] : 0);
        if (segVis <= 0.03) continue;
        const wallVis = innerMode === 'walls' ? Math.max(segVis, hasPlayer ? 0.55 : 0.85) : segVis;

        let tint = wallPaneRgb;
        let edge = wallRgb;
        if (!closed0 && closed1 && midPulse > 0.08) {
          tint = blendRgb(wallPaneRgb, futureRgb, 0.35 * midPulse);
          edge = blendRgb(wallRgb, futureRgb, 0.55 * midPulse);
        } else if (closed0 && !closed1 && midPulse > 0.08) {
          tint = blendRgb(wallPaneRgb, pastRgb, 0.35 * midPulse);
          edge = blendRgb(wallRgb, pastRgb, 0.55 * midPulse);
        }

        const zTop = zBase + whFrac * info.layerSpacing;
        const b1 = proj.projectBasePointZ(e.p1.x, e.p1.y, zBase);
        const b2 = proj.projectBasePointZ(e.p2.x, e.p2.y, zBase);
        const t2 = proj.projectBasePointZ(e.p2.x, e.p2.y, zTop);
        const t1 = proj.projectBasePointZ(e.p1.x, e.p1.y, zTop);
        wallQuads.push({
          pts: [b1, b2, t2, t1],
          camZ: (b1.camZ + b2.camZ + t1.camZ + t2.camZ) * 0.25,
          fill: rgbStr(tint, wallVis * fillRatio),
          stroke: rgbStr(edge, wallVis * strokeRatio),
        });
      }
      if (wallQuads.length > 0) {
        wallQuads.sort((a, b) => a.camZ - b.camZ);
        for (let i = 0; i < wallQuads.length; i++) {
          const q = wallQuads[i];
          drawPolygon(ctx, q.pts, q.fill, q.stroke, 0.85);
        }
      }
    };

    if (innerMode === 'exploded') {
      // Luminous vertical +-W elevator shaft beams between separated stacks
      ctx.save();
      ctx.lineCap = 'round';
      for (let wIdx = 0; wIdx < dimW - 1; wIdx++) {
        const isActivePair = (wIdx === focusW || wIdx + 1 === focusW);
        for (let b = 0; b < info.layerCells; b++) {
          const o0 = getPolyWEdgeOpen(info, edgeOpen, b, wIdx, h0, planeId);
          const o1 = getPolyWEdgeOpen(info, edgeOpen, b, wIdx, h1, planeId);
          if (!o0 && !o1) continue;
          const kA = wIdx * info.layerCells + b;
          const kB = (wIdx + 1) * info.layerCells + b;
          const p0 = ptMap.get(kA) || proj.projectCell(b, wIdx);
          const p1 = ptMap.get(kB) || proj.projectCell(b, wIdx + 1);
          if (o0 && o1) {
            drawExplodedShaftBeam3D(ctx, p0, p1, shaftRgb, isActivePair, 1.0, false, theme.isLight);
          } else if (!o0 && o1) {
            const endPt = { sx: lerp(p0.sx, p1.sx, s), sy: lerp(p0.sy, p1.sy, s) };
            drawExplodedShaftBeam3D(ctx, p0, endPt, blendRgb(shaftRgb, futureRgb, 0.55), isActivePair, s, false, theme.isLight, 0.86);
          } else {
            const rem = 1 - s;
            const endPt = { sx: lerp(p0.sx, p1.sx, rem), sy: lerp(p0.sy, p1.sy, rem) };
            drawExplodedShaftBeam3D(ctx, p0, endPt, blendRgb(shaftRgb, pastRgb, 0.55), isActivePair, rem, false, theme.isLight, 0.86);
          }
        }
      }
      ctx.restore();

      // Back-to-front exploded stacks with floor plate, label, tints, and morphing walls
      const floorOrder = [];
      for (let wIdx = 0; wIdx < dimW; wIdx++) {
        const zFloor = proj.wToWorldZ(wIdx) - info.layerSpacing * 0.5;
        floorOrder.push({ wIdx, zFloor, camZ: proj.projectWorld(0, 0, zFloor).camZ });
      }
      floorOrder.sort((a, b) => a.camZ - b.camZ);

      for (let fi = 0; fi < floorOrder.length; fi++) {
        const { wIdx, zFloor } = floorOrder[fi];
        const isActiveStack = wIdx === focusW;
        drawPolyLayerFloorPlate3D(
          ctx, proj, info, wIdx,
          rgbStr(floorRgb, isActiveStack ? (theme.isLight ? 0.30 : 0.24) : (theme.isLight ? 0.18 : 0.13)),
          isActiveStack ? rgbStr(solRgb, 0.78) : rgbStr(frameRgb, 0.32),
          isActiveStack ? 1.4 : 0.75
        );

        // Left-side layer label
        const lblPt = proj.projectWorld(-bw2 - info.avgSpacing * 0.35, 0, zFloor);
        ctx.save();
        ctx.font = `${isActiveStack ? '700' : '600'} 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isActiveStack ? rgbStr(solRgb, 0.96) : rgbStr(textRgb, 0.65);
        ctx.fillText(`${plane.wName}${wIdx}`, lblPt.sx, lblPt.sy);
        ctx.restore();

        // Floor cell tints flush at zFloor
        const stackBorders = [];
        for (let i = 0; i < items.length; i++) {
          if (items[i].wIdx !== wIdx) continue;
          const hb = drawPolyTileForItem(items[i], isActiveStack ? 1.0 : 0.78);
          if (hb) stackBorders.push(hb);
        }
        for (let i = 0; i < stackBorders.length; i++) {
          const hb = stackBorders[i];
          drawPolygon(ctx, hb.pts, null, hb.stroke, hb.lineWidth);
        }

        // Morphing raised walls on EVERY stack
        if (isActiveStack) {
          drawPolyMorphWallStack(wIdx, 0.42, 0.32, 0.70);
        } else {
          drawPolyMorphWallStack(wIdx, 0.36, 0.18, 0.46);
        }
      }
    } else {
      // nowalls or walls mode
      if (innerMode === 'walls') {
        drawPolyLayerFloorPlate3D(
          ctx, proj, info, focusW,
          rgbStr(floorRgb, lerp(theme.isLight ? 0.48 : 0.42, theme.isLight ? 0.28 : 0.22, wireOpacity)),
          rgbStr(frameRgb, 0.72),
          1.15
        );
      }

      // Pass 1: Seamless blended polygonal floor highlights at zFloor
      const hoveredBorders = [];
      for (let i = 0; i < items.length; i++) {
        const hb = drawPolyTileForItem(items[i], 1.0);
        if (hb) hoveredBorders.push(hb);
      }
      for (let i = 0; i < hoveredBorders.length; i++) {
        const hb = hoveredBorders[i];
        drawPolygon(ctx, hb.pts, null, hb.stroke, hb.lineWidth);
      }

      // Pass 2: In 'walls' mode, morphing raised walls across ALL closed edges of focusW
      if (innerMode === 'walls') {
        const wallFillRatio = theme.isLight ? 0.24 : 0.28;
        const wallStrokeRatio = theme.isLight ? 0.68 : 0.62;
        drawPolyMorphWallStack(focusW, 0.48, wallFillRatio, wallStrokeRatio);
      }

      // Pass 3: Sleek static tubes (2.6/1.43) + single-pass emerging/retracting tendrils (2.0)
      if (wireOpacity > 0.005) {
        const staticTubes = [];
        const tendrilTubes = [];
        const casingBaseRgb = theme.isLight ? [40, 32, 22] : [15, 23, 42];
        const outerW = 2.6;
        const innerW = outerW * 0.55;
        const zoneHighlightScale = clamp(wireOpacity / 0.5, 0, 1);

        const pushMorphEdge = (kA, kB, o0, o1, wA, wB) => {
          if (!o0 && !o1) return;
          const vis = visByKey[kA];
          if (vis <= 0.04) return;
          const pt = ptMap.get(kA);
          const p1 = ptMap.get(kB);
          if (!pt || !p1) return;
          const cid0 = cell0ByKey[kA], cid1 = cell1ByKey[kA];
          const nCid0 = cell0ByKey[kB], nCid1 = cell1ByKey[kB];

          const midCamZ = (pt.camZ + p1.camZ) * 0.5;
          const depthNorm = clamp((midCamZ - minCamZ) / camZSpan, 0, 1);
          const focusDim = (innerMode === 'walls' && wA !== focusW && wB !== focusW) ? 0.68 : 1.0;
          const baseVis = hasPlayer ? Math.max(vis, 0.16) : Math.max(vis, 0.52);
          const shapedVis = shapeWireVisibility(baseVis, wireOpacity, hasPlayer);
          if (shapedVis <= 0.015) return;
          let alphaAdj = clamp((0.44 + depthNorm * 0.44) * shapedVis * focusDim, 0, 1);
          let tubeRgb = wA !== wB ? shaftRgb : defaultHorizRgb;

          const z0A = getZoneTint(appState, cid0);
          const z1A = getZoneTint(appState, cid1);
          const z0B = getZoneTint(appState, nCid0);
          const z1B = getZoneTint(appState, nCid1);
          const ht0A = getHeatmapTint(appState, cid0, theme.isLight);
          const ht1A = getHeatmapTint(appState, cid1, theme.isLight);
          const ht0B = getHeatmapTint(appState, nCid0, theme.isLight);
          const ht1B = getHeatmapTint(appState, nCid1, theme.isLight);

          const focA = (z0A && z0A.focused) ? z0A.rgb : ((z1A && z1A.focused) ? z1A.rgb : null);
          const focB = (z0B && z0B.focused) ? z0B.rgb : ((z1B && z1B.focused) ? z1B.rgb : null);
          if (focA || focB) {
            tubeRgb = focA || focB;
            alphaAdj = Math.max(alphaAdj, 0.85 * zoneHighlightScale);
          } else if (z0A && z0B && z0A.dimmed && z0B.dimmed && z1A && z1B && z1A.dimmed && z1B.dimmed) {
            tubeRgb = z0A.rgb;
            alphaAdj *= 0.25;
          } else if ((z0A && !z0A.dimmed) || (z1A && !z1A.dimmed)) {
            const c0 = (z0A && !z0A.dimmed) ? z0A.rgb : eraRgb;
            const c1 = (z1A && !z1A.dimmed) ? z1A.rgb : eraRgb;
            tubeRgb = blendRgb(c0, c1, s);
          } else if (ht0A || ht1A || ht0B || ht1B) {
            const h0c = (ht0A && ht0B) ? blendRgb(ht0A, ht0B, 0.5) : (ht0A || ht0B || eraRgb);
            const h1c = (ht1A && ht1B) ? blendRgb(ht1A, ht1B, 0.5) : (ht1A || ht1B || eraRgb);
            tubeRgb = blendRgb(h0c, h1c, s);
          }

          if (o0 && o1) {
            const coreRgb = blendRgb(tubeRgb, theme.isLight ? [255, 250, 240] : [255, 255, 255], theme.isLight ? 0.16 : 0.22);
            staticTubes.push({
              a: pt,
              b: p1,
              camZ: midCamZ,
              outerColor: rgbStr(blendRgb(casingBaseRgb, tubeRgb, 0.35), alphaAdj * 0.72),
              innerColor: rgbStr(coreRgb, alphaAdj),
              outerWidth: outerW,
              innerWidth: innerW,
            });
          } else if (!o0 && o1) {
            const endPt = { sx: lerp(pt.sx, p1.sx, s), sy: lerp(pt.sy, p1.sy, s) };
            const col = blendRgb(eraRgb1, futureRgb, 0.45);
            const tVis = shapeWireVisibility(hasPlayer ? Math.max(vis, 0.25) : 0.78, wireOpacity, hasPlayer);
            tendrilTubes.push({
              a: pt,
              b: endPt,
              camZ: midCamZ,
              color: rgbStr(col, clamp(s * tVis * 0.9 * focusDim, 0, 1)),
              width: 2.0,
            });
          } else {
            const rem = 1 - s;
            const endPt = { sx: lerp(pt.sx, p1.sx, rem), sy: lerp(pt.sy, p1.sy, rem) };
            const col = blendRgb(eraRgb0, pastRgb, 0.45);
            const tVis = shapeWireVisibility(hasPlayer ? Math.max(vis, 0.25) : 0.78, wireOpacity, hasPlayer);
            tendrilTubes.push({
              a: pt,
              b: endPt,
              camZ: midCamZ,
              color: rgbStr(col, clamp(rem * tVis * 0.9 * focusDim, 0, 1)),
              width: 2.0,
            });
          }
        };

        for (let wIdx = 0; wIdx < dimW; wIdx++) {
          const ztA = getPolySliceZT(wIdx, h0, planeId);
          const ztB = getPolySliceZT(wIdx, h1, planeId);
          for (let ei = 0; ei < info.baseEdges.length; ei++) {
            const e = info.baseEdges[ei];
            if (e.b < 0) continue;
            const o0 = isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyPlanarEdgeId(info, ztA.z, ztA.t, ei));
            const o1 = isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyPlanarEdgeId(info, ztB.z, ztB.t, ei));
            pushMorphEdge(wIdx * info.layerCells + e.a, wIdx * info.layerCells + e.b, o0, o1, wIdx, wIdx);
          }
          if (wIdx < dimW - 1) {
            for (let b = 0; b < info.layerCells; b++) {
              const o0 = getPolyWEdgeOpen(info, edgeOpen, b, wIdx, h0, planeId);
              const o1 = getPolyWEdgeOpen(info, edgeOpen, b, wIdx, h1, planeId);
              pushMorphEdge(wIdx * info.layerCells + b, (wIdx + 1) * info.layerCells + b, o0, o1, wIdx, wIdx + 1);
            }
          }
        }

        drawCorridorTubes3D(ctx, staticTubes);
        if (tendrilTubes.length > 0) {
          tendrilTubes.sort((a, b) => a.camZ - b.camZ);
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let i = 0; i < tendrilTubes.length; i++) {
            const t = tendrilTubes[i];
            ctx.strokeStyle = t.color;
            ctx.lineWidth = t.width;
            ctx.beginPath();
            ctx.moveTo(t.a.sx, t.a.sy);
            ctx.lineTo(t.b.sx, t.b.sy);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    // Pass 4: Portals, hit targets, gamification, and smoothly crossfading entities
    const bump = getBumpOffset(appState);
    const gCtx = getGamificationCtx(appState);
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);
    for (let i = 0; i < items.length; i++) {
      const { b, wIdx, cid0, cid1, cidR, pt, vis } = items[i];
      if (vis <= 0.04) continue;
      const isHovered = vs.hoverTargetCell === cidR;
      const bc = info.baseCells[b];
      const wx = (bc ? bc.center.x : bw2) - bw2;
      const wy = (bc ? bc.center.y : bh2) - bh2;
      const wz = proj.wToWorldZ(wIdx);

      // Active temporal wormhole bloom when h0->h1 passage is open
      const pFlags0 = getPolyCellPortalFlags(info, edgeOpen, b, wIdx, h0, planeId);
      if (h0 !== h1 && pFlags0.hasPos && midPulse > 0.06) {
        const pr = Math.max(4, Math.min(18, cellPxScale * pt.persp * (0.16 + 0.16 * midPulse)));
        drawTemporalPortal(ctx, pt, true, true, pr, clamp(midPulse * 0.95, 0, 1), theme, isHovered);
      } else if (midPulse < 0.45) {
        const pFlagsR = getPolyCellPortalFlags(info, edgeOpen, b, wIdx, hRound, planeId);
        if (pFlagsR.hasPos || pFlagsR.hasNeg) {
          const pr = Math.max(3.8, Math.min(13, cellPxScale * pt.persp * 0.21));
          drawTemporalPortal(ctx, pt, pFlagsR.hasPos, pFlagsR.hasNeg, pr, clamp((1 - midPulse * 1.4) * Math.max(vis, 0.4), 0, 1), theme, isHovered);
        }
      }

      pushPolyHitTarget(vs, cidR, pt, Math.max(8, cellPxScale * pt.persp * 0.34), 0);

      // Morphing entities
      const er = Math.max(4, cellPxScale * pt.persp * 0.22);
      const sp = info.avgSpacing;
      const drawMorphEntity = (present0, present1, kind, eInfo) => {
        const a = (present0 ? (1 - s) : 0) + (present1 ? s : 0);
        if (a <= 0.03) return;
        drawEntity3D(ctx, proj, wx, wy, wz, sp, kind, eInfo, theme, clamp(a, 0, 1));
      };

      const fStateR = gCtx.fogState(cidR);
      const fEntR = Math.max(gCtx.fogEntityFactor(cid0) * (1 - s) + gCtx.fogEntityFactor(cid1) * s, 0);
      if (gCtx.chalkSet && ((gCtx.chalkSet.has(cid0) && (1 - s) > 0.2) || (gCtx.chalkSet.has(cid1) && s > 0.2)) && fStateR > 0) {
        drawChalkDiamond(ctx, pt.sx, pt.sy, er * 0.9, theme.isLight);
      }
      if (gCtx.echoHint) {
        if (cid0 === playerCell || cid1 === playerCell) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.35, pulse, theme.isLight, true);
        if (cid0 === gCtx.echoHint.nextCell || cid1 === gCtx.echoHint.nextCell) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.15, pulse, theme.isLight, false);
      }

      const playerActiveM = Boolean(player && player.active);
      const solPreviewM = Boolean(appState.showSolution && optimalCells.length > 1);
      if (gCtx.sealedSet && ((gCtx.sealedSet.has(cid0) && (1 - s) > 0.2) || (gCtx.sealedSet.has(cid1) && s > 0.2)) && fStateR > 0) {
        drawSealedMark4D(ctx, pt.sx, pt.sy, er * 0.92, 0.78, theme.isLight);
      }
      const pmStart0 = cid0 === startCell && gCtx.fogState(cid0) > 0 && (playerActiveM ? (((player.moves || 0) > 0 || solPreviewM) && cid0 !== playerCell) : solPreviewM);
      const pmStart1 = cid1 === startCell && gCtx.fogState(cid1) > 0 && (playerActiveM ? (((player.moves || 0) > 0 || solPreviewM) && cid1 !== playerCell) : solPreviewM);
      drawMorphEntity(pmStart0, pmStart1, 'start', {});
      if (fEntR > 0.01) {
        drawMorphEntity(gCtx.waystoneCells.has(cid0), gCtx.waystoneCells.has(cid1), 'waystone', {});
        drawMorphEntity(potionCells.has(cid0), potionCells.has(cid1), 'potion', {});
        const e0 = enemyByCell.get(cid0);
        const e1 = enemyByCell.get(cid1);
        if (e0 || e1) drawMorphEntity(Boolean(e0), Boolean(e1), 'enemy', { enemy: (s < 0.5 ? e0 : e1) || e0 || e1 });
      }
      const gA = (playerActiveM ? !player.goalHidden : solPreviewM) ? ((cid0 === goalCell ? (1 - s) : 0) + (cid1 === goalCell ? s : 0)) : 0;
      if (gA > 0.03) {
        const ga = gA * (gCtx.fogEnabled ? Math.max(0.42, gCtx.fogCellFactor(cidR)) : 1);
        drawEntity3D(ctx, proj, wx, wy, wz, sp, 'goal', { locked: playerActiveM && gCtx.goalLocked }, theme, ga);
      }
      if (gCtx.ghostCell === cid0 || gCtx.ghostCell === cid1) {
        drawMorphEntity(gCtx.ghostCell === cid0, gCtx.ghostCell === cid1, 'ghost', {});
      }
      const pA = (cid0 === playerCell ? (1 - s) : 0) + (cid1 === playerCell ? s : 0);
      if (pA > 0.03) {
        if (innerMode === 'nowalls' && pA > 0.05) {
          const pcR = polyCellCoord(info, cidR);
          drawPolyPlayerRoomCage3D(ctx, proj, info, edgeOpen, b, pcR.z, pcR.t, wIdx, planeId, theme);
        }
        const px = bump ? wx + bump[0] * sp : wx;
        const py = bump ? wy + bump[1] * sp : wy;
        const pz = bump ? wz + bump[plane.wAxis] * proj.lSpace * proj.spread : wz;
        drawEntity3D(ctx, proj, px, py, pz, sp, 'player', { player }, theme, clamp(pA, 0, 1));
      }
    }

    // Distant Player / Goal ghost anchors when outside [h0, h1]
    const drawDistantAnchor = (cid, rgb) => {
      if (cid < 0 || cid >= info.total) return;
      const pc = polyCellCoord(info, cid);
      const hValC = planeId === 'xyt' ? pc.z : pc.t;
      if (hValC === h0 || hValC === h1) return;
      const wValC = planeId === 'xyt' ? pc.t : pc.z;
      const p = ptMap.get(wValC * info.layerCells + pc.baseIdx) || proj.projectCell(pc.baseIdx, wValC);
      ctx.save();
      ctx.strokeStyle = rgbStr(rgb, 0.42);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    const solPreviewMD = Boolean(appState.showSolution && optimalCells.length > 1);
    if (player && player.active) {
      drawDistantAnchor(playerCell, solRgb);
      if (!player.goalHidden) drawDistantAnchor(goalCell, [251, 191, 36]);
      if (solPreviewMD && startCell !== playerCell) drawDistantAnchor(startCell, emeraldRgb);
    } else if (solPreviewMD) {
      drawDistantAnchor(startCell, emeraldRgb);
      drawDistantAnchor(goalCell, [251, 191, 36]);
    }

    // Route comparison optimal tour within morphing slices
    if (gCtx.compareRouteCells) {
      const tour = gCtx.compareRouteCells;
      const drawTourSlice = (targetH, alphaVal) => {
        if (alphaVal <= 0.04) return;
        ctx.save();
        ctx.strokeStyle = theme.isLight ? rgbStr([5, 150, 105], alphaVal) : rgbStr([52, 211, 153], alphaVal);
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.setLineDash([6, 4]);
        let drawing = false;
        ctx.beginPath();
        for (let i = 0; i < tour.length; i++) {
          const pc = polyCellCoord(info, tour[i]);
          const hValC = planeId === 'xyt' ? pc.z : pc.t;
          if (hValC === targetH) {
            const wValC = planeId === 'xyt' ? pc.t : pc.z;
            const p = ptMap.get(wValC * info.layerCells + pc.baseIdx) || proj.projectCell(pc.baseIdx, wValC);
            if (!drawing) { ctx.moveTo(p.sx, p.sy); drawing = true; }
            else ctx.lineTo(p.sx, p.sy);
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
        ctx.restore();
      };
      drawTourSlice(h0, 0.92 * (1 - s));
      if (h1 !== h0) drawTourSlice(h1, 0.92 * s);
    }

    // 4D Time-Ribbon across T layers in morph view (last 12 visitedCells)
    if (visitedOrder.length >= 2) {
      drawTimeRibbon4D(ctx, visitedOrder, (cid) => {
        if (cid < 0 || cid >= total) return null;
        const c = cellToCoord(cid, w, h, d);
        const cv = [c.x, c.y, c.z, c.t];
        return proj.projectCell(cv[plane.uAxis], cv[plane.vAxis], cv[plane.wAxis]);
      }, theme.isLight);
    }

    // Connected orange breadcrumb trail within morphing slices
    if (visitedOrder.length >= 2) {
      const vo = visitedOrder;
      const drawTrailSlice = (targetH, alphaVal) => {
        if (alphaVal <= 0.04) return;
        ctx.save();
        ctx.strokeStyle = `rgba(251, 146, 60, ${(0.82 * alphaVal).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, cellPxScale * 0.085);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 1; i < vo.length; i++) {
          const a = polyCellCoord(info, vo[i - 1]);
          const b = polyCellCoord(info, vo[i]);
          const aH = planeId === 'xyt' ? a.z : a.t;
          const bH = planeId === 'xyt' ? b.z : b.t;
          if (aH !== targetH || bH !== targetH) continue;
          const adj = info.adjByCell[vo[i - 1]];
          let linked = false;
          if (adj) {
            for (let j = 0; j < adj.length; j++) {
              if (adj[j].to === vo[i]) { linked = true; break; }
            }
          }
          if (!linked) continue;
          const aW = planeId === 'xyt' ? a.t : a.z;
          const bW = planeId === 'xyt' ? b.t : b.z;
          const pa = ptMap.get(aW * info.layerCells + a.baseIdx) || proj.projectCell(a.baseIdx, aW);
          const pb = ptMap.get(bW * info.layerCells + b.baseIdx) || proj.projectCell(b.baseIdx, bW);
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
        }
        ctx.stroke();
        ctx.restore();
      };
      drawTrailSlice(h0, 1 - s);
      if (h1 !== h0) drawTrailSlice(h1, s);
    }

    // Morphing BFS solution spline (gated on appState.showSolution)
    if (appState.showSolution && optimalCells.length > 1) {
      const drawSolSlice = (targetH, alphaVal) => {
        if (alphaVal <= 0.04) return;
        drawEmeraldSolutionSpline(ctx, () => {
          let drawing = false;
          for (let i = 0; i < optimalCells.length; i++) {
            const pc = polyCellCoord(info, optimalCells[i]);
            const hValC = planeId === 'xyt' ? pc.z : pc.t;
            if (hValC === targetH) {
              const wValC = planeId === 'xyt' ? pc.t : pc.z;
              const p = ptMap.get(wValC * info.layerCells + pc.baseIdx) || proj.projectCell(pc.baseIdx, wValC);
              if (!drawing) { ctx.moveTo(p.sx, p.sy); drawing = true; }
              else ctx.lineTo(p.sx, p.sy);
            } else {
              drawing = false;
            }
          }
        }, 2.6, alphaVal, theme.isLight);
      };
      drawSolSlice(h0, 0.92 * (1 - s));
      if (h1 !== h0) drawSolSlice(h1, 0.92 * s);
    }

    if (!isSS) {
      drawPolyCompassTriad3D(ctx, proj, info, dimW, theme, plane);
    }

    // Compact bottom-left status readout (clear of #hyper4d-morph-bar)
    const styleTag = innerMode === 'exploded'
      ? 'EXPLODED'
      : (innerMode === 'walls' ? `WALLS ${plane.wName}${focusW}` : 'NO WALLS');
    const showGhostLegend = Boolean(vs.ghostTemporal && !isPeeking);
    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgbStr(eraRgb, 0.96);
    const shapeTag = info.baseShape.toUpperCase();
    const label = plane.id === 'xyz'
      ? `TIME MORPH  T ${hVal.toFixed(2)} / ${maxH} · ${styleTag} · ${shapeTag}`
      : `MORPH ${plane.label}  ·  ${plane.hName} ${hVal.toFixed(2)} / ${maxH} · ${styleTag} · ${shapeTag}`;
    const baseLabel = isPeeking ? `${label} (peek ${plane.hName}${peek})` : label;
    ctx.fillText(baseLabel, 14, showGhostLegend ? cssH - 110 : cssH - 94);
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    if (showGhostLegend) {
      const ghostY = cssH - 92;
      ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.72)' : 'rgba(226,232,240,0.72)';
      ctx.fillText('Ghost:', 14, ghostY);
      ctx.fillStyle = rgbStr(pastRgb, hRound === 0 ? 0.3 : 0.95);
      ctx.fillText(`┄ ${plane.hName}−1 ${plane.hNegLabel}`, 58, ghostY);
      ctx.fillStyle = rgbStr(futureRgb, hRound === dimH - 1 ? 0.3 : 0.95);
      ctx.fillText(`┄ ${plane.hName}+1 ${plane.hPosLabel}`, 158, ghostY);
    }
    ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.68)' : 'rgba(226,232,240,0.65)';
    ctx.fillText(h0 !== h1 ? `Blending ${plane.hName}${h0} → ${plane.hName}${h1}` : `Locked on ${plane.hName}${h0}`, 14, cssH - 74);
    ctx.restore();
  }

  // ── Mode 3: Time Gallery (Side-by-Side 3D Prisms + Hyper-Bridges) ─────────
  function renderPolyGallery(ctx, cssW, cssH, appState, vs, theme) {
    const info = getPoly4DInfo(appState);
    if (!info) return;
    const plane = getPolyPlaneInfo(vs);
    const planeId = plane.id;
    const dimW = planeId === 'xyt' ? info.sizeT : info.depth;
    const dimH = planeId === 'xyt' ? info.depth : info.sizeT;
    const curH = clamp((vs.sliceH != null ? vs.sliceH : vs.activeT) || 0, 0, dimH - 1);
    const edgeOpen = appState.edgeOpen;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { visitedSet } = buildEntityLookup(player);
    const optimalCells = getOptimalPath(appState);
    const optimalEdgeSet = new Set();
    for (let i = 0; i < optimalCells.length - 1; i++) {
      const a = optimalCells[i], b = optimalCells[i + 1];
      optimalEdgeSet.add(a < b ? `${a}:${b}` : `${b}:${a}`);
    }

    const isSS = Boolean(appState.screensaverActive);
    const headerH = isSS ? 26 : 0;
    const arcHeadroom = isSS ? Math.min(40, cssH * 0.065) : 0;
    const topPad = isSS ? Math.max(20, cssH * 0.035) : 108;
    const bottomPad = isSS ? Math.max(24, cssH * 0.04) : 36;
    const padX = isSS ? Math.max(24, cssW * 0.035) : Math.max(18, cssW * 0.035);
    const slotW = (cssW - padX * 2) / Math.max(1, dimH);
    const slotTop = isSS ? (topPad + headerH + arcHeadroom) : (topPad + 24);
    const slotH = Math.max(100, cssH - slotTop - bottomPad);
    const cy = isSS ? (slotTop + slotH * 0.5) : (topPad + 24 + (cssH - topPad - 36 - 24) * 0.54);
    const isPolar = info.baseShape === 'polar';
    const fitAct = isPolar ? 0.74 : 0.66;
    const fitSib = isPolar ? 0.66 : 0.58;

    const innerMode = normalizeInnerMode(vs.innerMode);
    const spread = vs.zSpread != null ? vs.zSpread : (innerMode === 'exploded' ? (Number.isFinite(vs.explodeSpacing) ? clamp(vs.explodeSpacing, 1.15, 3.60) : 2.05) : 1.0);

    const projs = [];
    for (let hv = 0; hv < dimH; hv++) {
      const cx = padX + slotW * (hv + 0.5);
      const isAct = hv === curH;
      projs.push(createPolyProjector3D(cx, cy, slotW * 0.94, slotH, info, dimW, vs, {
        fitRatio: isAct ? fitAct : fitSib,
        spread,
        screensaverFit: isSS,
        innerMode,
        availHalfW: slotW * 0.45,
        availHalfH: slotH * 0.46,
        scaleMult: isAct ? 1.0 : 0.90,
      }));
    }

    // Build scoped set for luminous hyper-bridge arcs
    const scopeNeighbors = new Set();
    if (!vs.showAllRifts && playerCell >= 0 && playerCell < info.total) {
      scopeNeighbors.add(playerCell);
      const nbs = info.adjByCell[playerCell];
      for (let i = 0; i < nbs.length; i++) {
        if (isPolyEdgeOpen(edgeOpen, info.prismEdges, nbs[i].edgeId)) {
          scopeNeighbors.add(nbs[i].to);
        }
      }
    }

    // Render sibling slices first (62% clarity), then bridge arcs, then active slice (100% clarity)
    const eraPts = new Array(dimH);
    for (let hv = 0; hv < dimH; hv++) {
      if (hv === curH) continue;
      eraPts[hv] = renderPolyPlaneSlice(ctx, projs[hv], info, plane, hv, appState, vs, theme, {
        alphaScale: 0.62,
        innerMode,
        isGallery: true,
        recordHits: true,
        hitPriority: -10,
        highlightFrame: false,
      });
    }

    const getEraPt = (hv, b, wIdx) => {
      const map = eraPts[hv];
      if (map) {
        const pt = map.get(wIdx * info.layerCells + b);
        if (pt) return pt;
      }
      return projs[hv].projectCell(b, wIdx);
    };

    // Curved 3D hyper-bridge arcs connecting open h-axis passages between hv and hv+1
    if (dimH > 1) {
      const futureRgb = parseColorToRgb(theme.hyperFuture);
      const bridgeRgb = parseColorToRgb(theme.hyperBridge);
      const solRgb = parseColorToRgb(theme.active);

      ctx.save();
      for (let hv = 0; hv < dimH - 1; hv++) {
        for (let wIdx = 0; wIdx < dimW; wIdx++) {
          for (let b = 0; b < info.layerCells; b++) {
            const pFlags = getPolyCellPortalFlags(info, edgeOpen, b, wIdx, hv, planeId);
            if (!pFlags.hasPos) continue;
            const ca = getPolySliceCellId(info, b, wIdx, hv, planeId);
            const cb = getPolySliceCellId(info, b, wIdx, hv + 1, planeId);
            const edgeKey = ca < cb ? `${ca}:${cb}` : `${cb}:${ca}`;
            const isOptimalEdge = appState.showSolution && optimalEdgeSet.has(edgeKey);
            const isLocalEdge = scopeNeighbors.has(ca) || scopeNeighbors.has(cb) || visitedSet.has(ca) || visitedSet.has(cb);

            if (!vs.showAllRifts && !isOptimalEdge && !isLocalEdge && (playerCell >= 0 || appState.showSolution)) {
              continue;
            }
            if (!vs.showAllRifts && playerCell < 0 && !appState.showSolution && (b + wIdx) % 2 !== 0) {
              continue;
            }

            const pa = getEraPt(hv, b, wIdx);
            const pb = getEraPt(hv + 1, b, wIdx);
            const mx = (pa.sx + pb.sx) * 0.5;
            const arch = Math.min(48, Math.abs(pb.sx - pa.sx) * 0.28 + 14);
            let my = Math.min(pa.sy, pb.sy) - arch;
            if (isSS) {
              const minPeakY = topPad + headerH + 4;
              const minMy = 2 * minPeakY - 0.5 * (pa.sy + pb.sy);
              if (my < minMy) my = minMy;
            }

            const emeraldRgbG = theme.isLight ? [4, 120, 87] : [52, 211, 153];
            const color = isOptimalEdge ? emeraldRgbG : (isLocalEdge ? futureRgb : bridgeRgb);
            const alpha = isOptimalEdge ? 0.86 : (isLocalEdge ? 0.72 : (vs.showAllRifts ? 0.28 : 0.42));
            ctx.strokeStyle = rgbStr(color, alpha);
            ctx.lineWidth = isOptimalEdge ? 2.1 : (isLocalEdge ? 1.8 : 1.0);
            ctx.beginPath();
            ctx.moveTo(pa.sx, pa.sy);
            ctx.quadraticCurveTo(mx, my, pb.sx, pb.sy);
            ctx.stroke();

            if (isOptimalEdge || isLocalEdge) {
              const smx = 0.25 * pa.sx + 0.5 * mx + 0.25 * pb.sx;
              const smy = 0.25 * pa.sy + 0.5 * my + 0.25 * pb.sy;
              ctx.fillStyle = rgbStr(color, alpha);
              ctx.beginPath();
              ctx.arc(smx, smy, isOptimalEdge ? 2.8 : 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      ctx.restore();
    }

    // Active slice on top at full clarity
    renderPolyPlaneSlice(ctx, projs[curH], info, plane, curH, appState, vs, theme, {
      alphaScale: 1.0,
      innerMode,
      isGallery: true,
      recordHits: true,
      hitPriority: 10,
      highlightFrame: true,
    });

    // Slice headers (T0..T3 or Z0..Z3)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let hv = 0; hv < dimH; hv++) {
      const cx = padX + slotW * (hv + 0.5);
      const isAct = hv === curH;
      const eraRgb = getEraRgb(hv, dimH, theme.isLight);
      const label = `${plane.hName}${hv}`;
      ctx.font = `${isAct ? '800' : '600'} ${isAct ? 13 : 11}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.fillStyle = isAct
        ? rgbStr(eraRgb, 1.0)
        : (theme.isLight ? 'rgba(44,34,24,0.62)' : 'rgba(226,232,240,0.58)');
      ctx.fillText(label, cx, topPad + 4);
      if (isAct) {
        ctx.fillStyle = rgbStr(eraRgb, 0.9);
        ctx.fillRect(cx - 18, topPad + 20, 36, 2.2);
      }
    }
    ctx.restore();
  }

  // ── Mode 4: Tesseract / Genuine 4D → 3D → 2D Double-Rotation Hyperprism ──
  function drawPolyTesseractWireframe(ctx, proj, info, theme) {
    if (!info || !info.perimeterEdges.length) return;
    const bw2 = info.boundsW * 0.5;
    const bh2 = info.boundsH * 0.5;
    const zVals = [-proj.zHalf, proj.zHalf];
    const tVals = [-proj.tHalf, proj.tHalf];

    const baseRgb = parseColorToRgb(theme.cubeFrame);
    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);

    ctx.save();
    ctx.setLineDash([]);

    // 4 outer base perimeter rings (z ∈ {-zHalf,+zHalf}, t ∈ {-tHalf,+tHalf})
    for (let ti = 0; ti < 2; ti++) {
      const wt = tVals[ti];
      for (let zi = 0; zi < 2; zi++) {
        const wz = zVals[zi];
        for (let ei = 0; ei < info.perimeterEdges.length; ei++) {
          const e = info.perimeterEdges[ei];
          const va = proj.projectWorld4D(e.p1.x - bw2, e.p1.y - bh2, wz, wt);
          const vb = proj.projectWorld4D(e.p2.x - bw2, e.p2.y - bh2, wz, wt);
          const depth = clamp(((va.camZ + vb.camZ) * 0.5 + 1.5) / 3.0, 0, 1);
          ctx.strokeStyle = rgbStr(baseRgb, 0.14 + depth * 0.28);
          ctx.lineWidth = 0.8 + depth * 0.5;
          ctx.beginPath();
          ctx.moveTo(va.sx, va.sy);
          ctx.lineTo(vb.sx, vb.sy);
          ctx.stroke();
        }
      }
    }

    // Pre-project clean hull strut vertices at all 4 (ti, zi) combinations
    const sVerts = (info.tesseractStrutVerts && info.tesseractStrutVerts.length)
      ? info.tesseractStrutVerts
      : info.strutVerts;
    if (sVerts.length > 0) {
      const sPts = [[[], []], [[], []]];
      for (let ti = 0; ti < 2; ti++) {
        for (let zi = 0; zi < 2; zi++) {
          for (let vi = 0; vi < sVerts.length; vi++) {
            const v = sVerts[vi];
            sPts[ti][zi][vi] = proj.projectWorld4D(v.x - bw2, v.y - bh2, zVals[zi], tVals[ti]);
          }
        }
      }

      // Spatial Z struts
      for (let ti = 0; ti < 2; ti++) {
        for (let vi = 0; vi < sVerts.length; vi++) {
          const va = sPts[ti][0][vi];
          const vb = sPts[ti][1][vi];
          const depth = clamp(((va.camZ + vb.camZ) * 0.5 + 1.5) / 3.0, 0, 1);
          ctx.strokeStyle = rgbStr(baseRgb, 0.14 + depth * 0.28);
          ctx.lineWidth = 0.8 + depth * 0.5;
          ctx.beginPath();
          ctx.moveTo(va.sx, va.sy);
          ctx.lineTo(vb.sx, vb.sy);
          ctx.stroke();
        }
      }

      // Temporal T struts (solid lines, magenta → cyan depth-shaded)
      for (let zi = 0; zi < 2; zi++) {
        for (let vi = 0; vi < sVerts.length; vi++) {
          const va = sPts[0][zi][vi];
          const vb = sPts[1][zi][vi];
          const depth = clamp(((va.camZ + vb.camZ) * 0.5 + 1.5) / 3.0, 0, 1);
          const tCol = blendRgb(pastRgb, futureRgb, depth);
          ctx.strokeStyle = rgbStr(tCol, 0.22 + depth * 0.28);
          ctx.lineWidth = 1.0 + depth * 0.6;
          ctx.beginPath();
          ctx.moveTo(va.sx, va.sy);
          ctx.lineTo(vb.sx, vb.sy);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  function renderPolyTesseract(ctx, cssW, cssH, appState, vs, theme) {
    const info = getPoly4DInfo(appState);
    if (!info) return;
    const edgeOpen = appState.edgeOpen;
    const cellStates = appState.cellStates;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { startCell, goalCell } = getStartGoal(appState, info.total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const highlightSet = getHighlightSet(appState);
    const optimalCells = getOptimalPath(appState);
    const optimalSet = getOptimalSet(optimalCells);
    const activeCell = appState.activeCell != null ? appState.activeCell : -1;
    const activeT = clamp(vs.activeT || 0, 0, info.sizeT - 1);
    const curPlane = getPolyPlaneInfo(vs);

    const proj = createPolyProjector4D(cssW, cssH, info, vs, { screensaverFit: Boolean(appState.screensaverActive) });
    drawPolyTesseractWireframe(ctx, proj, info, theme);

    const focus4D = (playerCell >= 0 && playerCell < info.total)
      ? computePolyBfsDistances4D(info, edgeOpen, playerCell, 3)
      : null;

    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    const solRgb = parseColorToRgb(theme.active);

    // Pre-project all cells
    const pts = new Array(info.total);
    const items = [];
    for (let cid = 0; cid < info.total; cid++) {
      const pc = polyCellCoord(info, cid);
      const pt = proj.projectCell(pc.baseIdx, pc.z, pc.t);
      pts[cid] = pt;
      items.push({ cid, baseIdx: pc.baseIdx, z: pc.z, t: pc.t, pt });
    }

    // 1. Open corridor edges (clean single-pass depth-sorted thin lines)
    const wireOpacity = getWireOpacity(vs);
    if (wireOpacity > 0.005) {
      const edges = [];
      const localScale = clamp(wireOpacity / 0.60, 0, 1);
      const xrayMix = smoothstep((wireOpacity - 0.60) / 0.40);
      const noFocusScale = wireOpacity <= 0.75
        ? (wireOpacity / 0.75)
        : lerp(1.0, 1.45, (wireOpacity - 0.75) / 0.25);

      for (let i = 0; i < info.prismEdges.length; i++) {
        const pe = info.prismEdges[i];
        if (!isPolyEdgeOpen(edgeOpen, info.prismEdges, pe.id != null ? pe.id : i)) continue;
        const cid = pe.a;
        const nid = pe.b;
        const p0 = pts[cid];
        const p1 = pts[nid];
        if (!p0 || !p1) continue;
        const isTemporal = pe.kind === 'temporal';
        const tA = polyCellCoord(info, cid).t;
        const tB = polyCellCoord(info, nid).t;

        let alpha = isTemporal ? 0.56 : 0.28;
        if (focus4D) {
          const da = focus4D.has(cid);
          const db = focus4D.has(nid);
          const vis = visitedSet.has(cid) || visitedSet.has(nid);
          const fullAlpha = isTemporal ? 0.85 : 0.56;
          if (da || db || vis) alpha = fullAlpha;
          else alpha = isTemporal ? 0.22 : 0.10;
          alpha = localScale * lerp(alpha, Math.max(alpha, fullAlpha), xrayMix);
        } else {
          if (tA === activeT || tB === activeT) {
            alpha = isTemporal ? 0.68 : 0.42;
          }
          alpha = clamp(alpha * noFocusScale, 0, 0.96);
        }

        const zoneA = getZoneTint(appState, cid);
        const zoneB = getZoneTint(appState, nid);
        if (zoneA && zoneB && zoneA.dimmed && zoneB.dimmed) alpha *= 0.25;
        else if ((zoneA && zoneA.focused) || (zoneB && zoneB.focused)) alpha = Math.max(alpha, 0.78 * clamp(wireOpacity / 0.5, 0, 1));

        edges.push({
          a: p0,
          b: p1,
          camZ: (p0.camZ + p1.camZ) * 0.5,
          color: (zoneA && zoneA.focused) ? zoneA.rgb
            : (zoneB && zoneB.focused) ? zoneB.rgb
            : isTemporal ? blendRgb(pastRgb, futureRgb, (Math.min(tA, tB) + 0.5) / Math.max(1, info.sizeT - 0.5))
            : getEraRgb(tA, info.sizeT, theme.isLight),
          alpha,
          width: isTemporal ? 1.55 : 0.95,
        });
      }
      edges.sort((p, q) => p.camZ - q.camZ);
      const autoLod4D = info.total >= 120;
      const minEZ = autoLod4D && edges.length > 0 ? edges[0].camZ : 0;
      const maxEZ = autoLod4D && edges.length > 0 ? edges[edges.length - 1].camZ : 1;
      const spanEZ = Math.max(0.01, maxEZ - minEZ);

      ctx.save();
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        let a = e.alpha;
        if (autoLod4D) {
          const df = clamp((e.camZ - minEZ) / spanEZ, 0, 1);
          a *= lerp(0.36, 1.0, smoothstep(df / 0.58));
        }
        if (a <= 0.03) continue;
        ctx.strokeStyle = rgbStr(e.color, a);
        ctx.lineWidth = e.width;
        ctx.beginPath();
        ctx.moveTo(e.a.sx, e.a.sy);
        ctx.lineTo(e.b.sx, e.b.sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Depth-sorted 4D cell nodes & entities
    items.sort((a, b) => a.pt.camZ - b.pt.camZ);
    const bump = getBumpOffset(appState);
    const gCtx = getGamificationCtx(appState);
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);

    for (let i = 0; i < items.length; i++) {
      const { cid, baseIdx, z, t, pt } = items[i];
      const state = cellStates ? cellStates[cid] : 0;
      const isPlayer = cid === playerCell;
      const isGoal = Boolean(player && player.active && !player.goalHidden) && cid === goalCell;
      const isStart = Boolean(player && player.active && (player.moves || 0) > 0 && cid !== playerCell) && cid === startCell;
      const isActive = cid === activeCell;
      const isHighlight = highlightSet.has(cid);
      const isVisited = visitedSet.has(cid);
      const isOptimal = appState.showSolution && optimalSet.has(cid);
      const hasEnemy = enemyByCell.has(cid);
      const hasPotion = potionCells.has(cid);
      const isHovered = vs.hoverTargetCell === cid;
      const zoneTint = getZoneTint(appState, cid);
      const heatRgb = getHeatmapTint(appState, cid, theme.isLight);
      const eraRgb = getEraRgb(t, info.sizeT, theme.isLight);

      let alpha = 0.72;
      if (focus4D) {
        if (isPlayer || isGoal || isStart || hasEnemy || hasPotion || isOptimal || isVisited) alpha = 1.0;
        else if (focus4D.has(cid)) alpha = Math.max(0.45, 0.9 - focus4D.get(cid) * 0.16);
        else alpha = 0.14;
      } else if (t === activeT || isActive || isHighlight || isOptimal) {
        alpha = 0.92;
      } else {
        alpha = 0.44;
      }

      if (zoneTint) {
        if (zoneTint.dimmed && !isPlayer && !isGoal) alpha *= 0.2;
        else if (zoneTint.focused) alpha = Math.max(alpha, 0.94);
      }

      const nodeRgb = zoneTint ? zoneTint.rgb
        : heatRgb ? heatRgb
        : (state >= 2 && !(player && player.active)) ? getStateRgb(theme, state)
        : isActive ? solRgb
        : isHighlight ? futureRgb
        : isVisited ? blendRgb(eraRgb, solRgb, 0.45)
        : eraRgb;

      const baseR = Math.max(2.2, Math.min(11, 5.2 * pt.persp * zoomFactor(vs)));
      const r = isActive ? baseR * 1.45
        : isHighlight ? baseR * 1.25
        : (zoneTint && zoneTint.focused) ? baseR * 1.18
        : isOptimal ? baseR * 1.1
        : baseR * (t === activeT ? 1.0 : 0.76);

      // Draw cube-ish 4D node dot
      if (alpha > 0.04) {
        ctx.save();
        ctx.fillStyle = rgbStr(nodeRgb, alpha * (zoneTint && zoneTint.dimmed ? 0.5 : 0.88));
        ctx.strokeStyle = isHovered
          ? rgbStr(solRgb, 1.0)
          : (zoneTint && zoneTint.focused
            ? rgbStr(theme.isLight ? [30, 24, 18] : [255, 255, 255], 0.85)
            : rgbStr(scaleRgb(nodeRgb, theme.isLight ? 0.55 : 1.25), alpha * 0.65));
        ctx.lineWidth = isHovered ? 2.0 : (zoneTint && zoneTint.focused ? 1.4 : 0.75);
        ctx.beginPath();
        if (isActive || isHighlight || (state >= 2 && !(player && player.active))) {
          ctx.rect(pt.sx - r, pt.sy - r, r * 2, r * 2);
        } else {
          ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Hit target
      vs.hitTargets4D.push({
        cellId: cid,
        sx: pt.sx,
        sy: pt.sy,
        radius: Math.max(7, r + 4),
        camZ: pt.camZ + (t === activeT ? 2 : 0),
      });

      // Entities on top
      const fState = gCtx.fogState(cid);
      const fEnt = gCtx.fogEntityFactor(cid);
      const er = Math.max(4.5, baseR * 1.25);
      if (gCtx.sealedSet && gCtx.sealedSet.has(cid) && fState > 0) drawSealedMark4D(ctx, pt.sx, pt.sy, er * 0.92, 0.78, theme.isLight);
      if (gCtx.chalkSet && gCtx.chalkSet.has(cid) && fState > 0) drawChalkDiamond(ctx, pt.sx, pt.sy, er * 0.9, theme.isLight);
      if (gCtx.echoHint) {
        if (isPlayer) {
          drawEchoRing(ctx, pt.sx, pt.sy, er * 1.35, pulse, theme.isLight, true);
          if (pts[gCtx.echoHint.nextCell]) drawEchoRiftChevron(ctx, pt, pts[gCtx.echoHint.nextCell], er * 1.25, pulse, theme.isLight);
        }
        if (cid === gCtx.echoHint.nextCell) drawEchoRing(ctx, pt.sx, pt.sy, er * 1.15, pulse, theme.isLight, false);
      }
      const playerActivePT = Boolean(player && player.active);
      const solPreviewPT = Boolean(appState.showSolution && optimalCells.length > 1);
      if ((playerActivePT ? (((player.moves || 0) > 0 || solPreviewPT) && !isPlayer) : solPreviewPT) && cid === startCell && fState > 0) {
        drawEntityAtScreen(ctx, pt, er, 'start', {}, theme, (playerActivePT ? 0.82 : 0.96) * (gCtx.fogEnabled ? gCtx.fogCellFactor(cid) : 1));
      }
      if (gCtx.waystoneCells.has(cid) && fEnt > 0.01) drawEntityAtScreen(ctx, pt, er, 'waystone', {}, theme, fEnt);
      if (hasPotion && fEnt > 0.01) drawEntityAtScreen(ctx, pt, er, 'potion', {}, theme, fEnt);
      if (hasEnemy && fEnt > 0.01) drawEntityAtScreen(ctx, pt, er, 'enemy', { enemy: enemyByCell.get(cid) }, theme, fEnt);
      if ((playerActivePT ? !player.goalHidden : solPreviewPT) && cid === goalCell) {
        drawEntityAtScreen(ctx, pt, er * 1.15, 'goal', { locked: playerActivePT && gCtx.goalLocked }, theme, gCtx.fogEnabled ? Math.max(0.42, gCtx.fogCellFactor(cid)) : 1.0);
      }
      if (gCtx.ghostCell === cid) drawEntityAtScreen(ctx, pt, er, 'ghost', {}, theme, 1.0);
      if (isPlayer) {
        const [bx, by, bz, bt] = proj.cellWorld4D(baseIdx, z, t);
        const pPt = bump
          ? proj.projectWorld4D(
            bx + bump[0] * info.avgSpacing,
            by + bump[1] * info.avgSpacing,
            bz + bump[2] * proj.axisStep,
            bt + bump[3] * proj.axisStep
          )
          : pt;
        drawEntityAtScreen(ctx, pPt, er * 1.25, 'player', { player }, theme, 1.0);
      }
    }

    // 3b. 4D Time-Ribbon (last 12 visitedCells across T layers)
    if (visitedOrder.length >= 2) {
      drawTimeRibbon4D(ctx, visitedOrder, (cid) => pts[cid], theme.isLight);
    }

    // 3c. Route comparison optimal tour (emerald, dashed)
    if (gCtx.compareRouteCells) {
      const tour = gCtx.compareRouteCells;
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.92)' : 'rgba(52, 211, 153, 0.92)';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < tour.length; i++) {
        const p = pts[tour[i]];
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. 4D BFS Optimal Solution spline
    if (appState.showSolution && optimalCells.length > 1) {
      drawEmeraldSolutionSpline(ctx, () => {
        let started = false;
        for (let i = 0; i < optimalCells.length; i++) {
          const p = pts[optimalCells[i]];
          if (!p) continue;
          if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
          else ctx.lineTo(p.sx, p.sy);
        }
      }, 2.6, 1.0, theme.isLight);
    }

    // HUD labels (bottom-left stacked cleanly to clear floating #hyper4d-toolbar)
    const { w, h } = getDims(appState);
    const dimLabel = info.baseShape === 'polar'
      ? `${w}R×${info.depth}×${info.sizeT}`
      : `${w}×${h}×${info.depth}×${info.sizeT}`;
    const planeTag = curPlane.id !== 'xyz' ? ` · ${curPlane.label}` : '';

    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.cubeText;
    ctx.fillText(`TESSERACT 4D · ${info.baseShape.toUpperCase()} (${dimLabel})${planeTag}`, 14, cssH - 54);

    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = theme.isLight ? 'rgba(44,34,24,0.68)' : 'rgba(226,232,240,0.65)';
    ctx.fillText(
      `XW ${((vs.rotXW || 0) * 57.2958).toFixed(0)}°  YW ${((vs.rotYW || 0) * 57.2958).toFixed(0)}°  ·  Shift+Drag / Right-Drag: 4D Orbit`,
      14, cssH - 36
    );

    // Mini spectral era key bottom-left
    const keyY = cssH - 18;
    for (let t = 0; t < info.sizeT; t++) {
      const kx = 14 + t * 38;
      ctx.fillStyle = rgbStr(getEraRgb(t, info.sizeT, theme.isLight), 0.95);
      ctx.fillRect(kx, keyY, 10, 10);
      ctx.fillStyle = t === activeT ? theme.cubeText : (theme.isLight ? 'rgba(44,34,24,0.6)' : 'rgba(226,232,240,0.6)');
      ctx.font = `${t === activeT ? '800' : '500'} 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.fillText(`T${t}`, kx + 14, keyY);
    }
    ctx.restore();
  }

  // ── Exact 2D Polygonal Slice Renderer ─────────────────────────────────────
  function renderPolySlice2D(ctx, cssW, cssH, appState, vs, theme) {
    const info = getPoly4DInfo(appState);
    if (!info) return;
    const plane = getPolyPlaneInfo(vs);
    const planeId = plane.id;
    const dimW = planeId === 'xyt' ? info.sizeT : info.depth;
    const dimH = planeId === 'xyt' ? info.depth : info.sizeT;
    const sliceW = clamp(vs.sliceW != null ? vs.sliceW : 0, 0, dimW - 1);
    const sliceH = clamp(vs.sliceH != null ? vs.sliceH : 0, 0, dimH - 1);
    const zt = getPolySliceZT(sliceW, sliceH, planeId);

    const edgeOpen = appState.edgeOpen;
    const cellStates = appState.cellStates;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { startCell, goalCell } = getStartGoal(appState, info.total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const highlightSet = getHighlightSet(appState);
    const optimalSet = getOptimalSet(getOptimalPath(appState));
    const activeCell = appState.activeCell != null ? appState.activeCell : -1;

    ctx.clearRect(0, 0, cssW, cssH);

    const pad = 16;
    const availW = Math.max(20, cssW - pad * 2);
    const availH = Math.max(20, cssH - pad * 2 - 14);
    const scale = Math.min(availW / info.boundsW, availH / info.boundsH);
    const ox = (cssW - info.boundsW * scale) * 0.5;
    const oy = (cssH - 14 - info.boundsH * scale) * 0.5 + 14;

    const hitCells = [];
    const gCtxPS = getGamificationCtx(appState);
    const pulsePS = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);

    // Draw exact polygon cells
    for (let b = 0; b < info.layerCells; b++) {
      const bc = info.baseCells[b];
      if (!bc || !bc.vertices || bc.vertices.length < 3) continue;
      const cid = getPolySliceCellId(info, b, sliceW, sliceH, planeId);
      const fState = gCtxPS.fogState(cid);
      const verts = bc.vertices.map((v) => ({ x: ox + v.x * scale, y: oy + v.y * scale }));
      hitCells.push({ cellId: cid, verts });

      let fill = theme.isLight ? 'rgba(241,233,218,0.65)' : 'rgba(30,41,59,0.52)';
      const st = cellStates ? cellStates[cid] : 0;
      if (st > 0) fill = rgbStr(getStateRgb(theme, st), 0.36);
      if (visitedSet.has(cid)) fill = rgbStr(getEraRgb(sliceH, dimH, theme.isLight), 0.22);
      const zTint = getZoneTint(appState, cid);
      if (zTint) fill = zTint;
      const hTint = getHeatmapTint(appState, cid, theme.isLight);
      if (hTint) fill = hTint;
      if (appState.showSolution && optimalSet.has(cid)) {
        fill = theme.isLight ? 'rgba(4, 120, 87, 0.14)' : 'rgba(52, 211, 153, 0.14)';
      }
      if (highlightSet.has(cid) || cid === activeCell) fill = rgbStr(parseColorToRgb(theme.active), 0.36);

      ctx.beginPath();
      ctx.moveTo(verts[0].x, verts[0].y);
      for (let k = 1; k < verts.length; k++) ctx.lineTo(verts[k].x, verts[k].y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (gCtxPS.fogEnabled && fState < 2) {
        ctx.fillStyle = fState === 0
          ? (theme.isLight ? 'rgba(214, 198, 172, 0.86)' : 'rgba(9, 13, 24, 0.84)')
          : (theme.isLight ? 'rgba(214, 198, 172, 0.50)' : 'rgba(9, 13, 24, 0.55)');
        ctx.fill();
      }
      ctx.strokeStyle = theme.isLight ? 'rgba(71,58,42,0.16)' : 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    vs.sliceTransform = {
      isPoly: true,
      ox,
      oy,
      scale,
      sliceW,
      sliceH,
      planeId,
      cells: hitCells,
    };

    // Draw closed polygon walls
    ctx.save();
    ctx.strokeStyle = theme.wall;
    ctx.lineCap = 'round';
    for (let ei = 0; ei < info.baseEdges.length; ei++) {
      const e = info.baseEdges[ei];
      if (!e.p1 || !e.p2) continue;
      if (gCtxPS.fogEnabled) {
        const ca = getPolySliceCellId(info, e.a, sliceW, sliceH, planeId);
        const cb = e.b >= 0 ? getPolySliceCellId(info, e.b, sliceW, sliceH, planeId) : -1;
        if (gCtxPS.fogState(ca) === 0 && (cb < 0 || gCtxPS.fogState(cb) === 0)) continue;
      }
      const open = e.b >= 0 && isPolyEdgeOpen(edgeOpen, info.prismEdges, getPolyPlanarEdgeId(info, zt.z, zt.t, ei));
      if (open) continue;
      ctx.lineWidth = e.b === -1 ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(ox + e.p1.x * scale, oy + e.p1.y * scale);
      ctx.lineTo(ox + e.p2.x * scale, oy + e.p2.y * scale);
      ctx.stroke();
    }
    ctx.restore();

    // BFS solution path on this polygonal slice
    const polyOptCells = getOptimalPath(appState);
    if (appState.showSolution && polyOptCells.length > 1) {
      drawEmeraldSolutionSpline(ctx, () => {
        let drawing = false;
        for (let i = 0; i < polyOptCells.length; i++) {
          const cid = polyOptCells[i];
          if (cid < 0 || cid >= info.total) { drawing = false; continue; }
          const pc = polyCellCoord(info, cid);
          const wv = planeId === 'xyt' ? pc.t : pc.z;
          const hv = planeId === 'xyt' ? pc.z : pc.t;
          if (wv === sliceW && hv === sliceH && info.baseCells[pc.baseIdx]) {
            const sx = ox + info.baseCells[pc.baseIdx].center.x * scale;
            const sy = oy + info.baseCells[pc.baseIdx].center.y * scale;
            if (!drawing) { ctx.moveTo(sx, sy); drawing = true; }
            else ctx.lineTo(sx, sy);
          } else {
            drawing = false;
          }
        }
      }, clamp(info.cellRadius * scale * 0.24, 2.0, 4.5), 1.0, theme.isLight);
    }

    // Route comparison optimal tour on this polygonal slice
    if (gCtxPS.compareRouteCells) {
      const tour = gCtxPS.compareRouteCells;
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.90)' : 'rgba(52, 211, 153, 0.90)';
      ctx.lineWidth = Math.max(2, info.cellRadius * scale * 0.25);
      ctx.lineCap = 'round';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      let drawing = false;
      for (let i = 0; i < tour.length; i++) {
        const cid = tour[i];
        if (cid < 0 || cid >= info.total) { drawing = false; continue; }
        const pc = polyCellCoord(info, cid);
        const wv = planeId === 'xyt' ? pc.t : pc.z;
        const hv = planeId === 'xyt' ? pc.z : pc.t;
        if (wv === sliceW && hv === sliceH && info.baseCells[pc.b]) {
          const sx = ox + info.baseCells[pc.b].center.x * scale;
          const sy = oy + info.baseCells[pc.b].center.y * scale;
          if (!drawing) { ctx.moveTo(sx, sy); drawing = true; }
          else ctx.lineTo(sx, sy);
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // Draw ▲/▼/◆ w-axis glyphs, cyan/magenta h-axis portal pips, and entities
    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    for (let b = 0; b < info.layerCells; b++) {
      const bc = info.baseCells[b];
      if (!bc) continue;
      const cid = getPolySliceCellId(info, b, sliceW, sliceH, planeId);
      const sx = ox + bc.center.x * scale;
      const sy = oy + bc.center.y * scale;
      const r = clamp(info.cellRadius * scale * 0.56, 3.8, 11);

      const hasUp = sliceW < dimW - 1 && getPolyWEdgeOpen(info, edgeOpen, b, sliceW, sliceH, planeId);
      const hasDn = sliceW > 0 && getPolyWEdgeOpen(info, edgeOpen, b, sliceW - 1, sliceH, planeId);
      if (hasUp || hasDn) {
        const glyph = hasUp && hasDn ? '◆' : hasUp ? '▲' : '▼';
        ctx.save();
        ctx.font = `700 ${Math.max(7, Math.round(r * 0.95))}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = hasUp ? theme.cubeShaftUp : theme.cubeShaftDown;
        ctx.fillText(glyph, sx, sy + (cid === playerCell || cid === goalCell || enemyByCell.has(cid) || potionCells.has(cid) ? r * 0.85 : 0));
        ctx.restore();
      }

      const pFlags = getPolyCellPortalFlags(info, edgeOpen, b, sliceW, sliceH, planeId);
      if (pFlags.hasPos || pFlags.hasNeg) {
        const pr = Math.max(2.1, r * 0.30);
        if (pFlags.hasPos) {
          ctx.fillStyle = rgbStr(futureRgb, 0.92);
          ctx.beginPath();
          ctx.arc(sx + r * 0.72, sy - r * 0.62, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        if (pFlags.hasNeg) {
          ctx.fillStyle = rgbStr(pastRgb, 0.92);
          ctx.beginPath();
          ctx.arc(sx - r * 0.72, sy - r * 0.62, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const pt = { sx, sy };
      const fState = gCtxPS.fogState(cid);
      const fEnt = gCtxPS.fogEntityFactor(cid);
      if (gCtxPS.chalkSet && gCtxPS.chalkSet.has(cid) && fState > 0) drawChalkDiamond(ctx, sx, sy, r * 0.9, theme.isLight);
      if (gCtxPS.echoHint) {
        if (cid === playerCell) drawEchoRing(ctx, sx, sy, r * 1.25, pulsePS, theme.isLight, true);
        if (cid === gCtxPS.echoHint.nextCell) drawEchoRing(ctx, sx, sy, r * 1.1, pulsePS, theme.isLight, false);
      }
      const playerActivePS = Boolean(player && player.active);
      const solPreviewPS = Boolean(appState.showSolution && polyOptCells.length > 1);
      if (cid === playerCell) drawEntityAtScreen(ctx, pt, r * 1.1, 'player', { player }, theme, 1);
      else if ((playerActivePS ? !player.goalHidden : solPreviewPS) && cid === goalCell && fState > 0) drawEntityAtScreen(ctx, pt, r, 'goal', { locked: playerActivePS && gCtxPS.goalLocked }, theme, gCtxPS.fogEnabled ? Math.max(0.45, gCtxPS.fogCellFactor(cid)) : 1);
      else if (gCtxPS.waystoneCells.has(cid) && fEnt > 0.01) drawEntityAtScreen(ctx, pt, r, 'waystone', {}, theme, fEnt);
      else if (enemyByCell.has(cid) && fEnt > 0.01) drawEntityAtScreen(ctx, pt, r, 'enemy', { enemy: enemyByCell.get(cid), kind: getEnemyKind(enemyByCell.get(cid)) }, theme, fEnt);
      else if (potionCells.has(cid) && fEnt > 0.01) drawEntityAtScreen(ctx, pt, r, 'potion', {}, theme, fEnt);
      else if ((playerActivePS ? ((player.moves || 0) > 0 || solPreviewPS) : solPreviewPS) && cid === startCell && fState > 0) drawEntityAtScreen(ctx, pt, r * 0.88, 'start', {}, theme, (gCtxPS.fogEnabled ? gCtxPS.fogCellFactor(cid) : 1) * (playerActivePS ? 0.82 : 0.96));
      if (gCtxPS.sealedSet && gCtxPS.sealedSet.has(cid) && fState > 0) drawSealedMark4D(ctx, sx, sy, r * 0.9, 0.78, theme.isLight);
      if (gCtxPS.ghostCell === cid) drawEntityAtScreen(ctx, pt, r, 'ghost', {}, theme, 1);
    }

    ctx.save();
    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = theme.cubeText;
    ctx.textAlign = 'left';
    ctx.fillText(`${plane.label} · ${plane.wName}${sliceW} · ${plane.hName}${sliceH}`, 8, 12);
    ctx.restore();
  }

  // ── WYSIWYG Camera-Projected Navigation Exports ───────────────────────────
  function getOpenPrismNeighbors4D(appState, cellId, vs) {
    const empty = { planar: [], vertUp: null, vertDown: null, portalPos: null, portalNeg: null, all: [] };
    if (!isPoly4D(appState)) return empty;
    const info = getPoly4DInfo(appState);
    if (!info || cellId < 0 || cellId >= info.total) return empty;
    const plane = getPolyPlaneInfo(vs);
    const planeId = plane.id;
    const dimW = planeId === 'xyt' ? info.sizeT : info.depth;
    const edgeOpen = appState.edgeOpen;
    const mode = (vs && vs.viewMode) || 'tesseract';
    const size = (vs && vs.lastSize) ? vs.lastSize : { w: 800, h: 600 };

    const proj4 = mode === 'tesseract' ? createPolyProjector4D(size.w, size.h, info, vs) : null;
    const proj3 = !proj4 ? createPolyProjector3D(size.w * 0.5, size.h * 0.53, size.w, size.h, info, dimW, vs, { fitRatio: 0.70 }) : null;
    const projectId = (cid) => proj4 ? proj4.projectCellId(cid) : proj3.projectCellId(cid, planeId);

    const p0 = projectId(cellId);
    const nbs = info.adjByCell[cellId];
    const planar = [];
    const all = [];
    let vertUp = null;
    let vertDown = null;
    let portalPos = null;
    let portalNeg = null;

    for (let i = 0; i < nbs.length; i++) {
      const nb = nbs[i];
      if (!isPolyEdgeOpen(edgeOpen, info.prismEdges, nb.edgeId)) continue;
      const p1 = projectId(nb.to);
      const sdx = p1.sx - p0.sx;
      const sdy = p1.sy - p0.sy;
      const screenAngle = Math.atan2(sdy, sdx);
      const pc = polyCellCoord(info, nb.to);
      const entry = {
        open: true,
        neighbor: nb.to,
        edgeId: nb.edgeId,
        angle: nb.angle,
        screenAngle,
        screenDx: sdx,
        screenDy: sdy,
        baseIdx: pc.baseIdx,
        z: pc.z,
        t: pc.t,
        dZ: nb.dz,
        dT: nb.dt,
        dW: planeId === 'xyt' ? nb.dt : nb.dz,
        dH: planeId === 'xyt' ? nb.dz : nb.dt,
      };
      all.push(entry);

      if (nb.kind === 'planar') {
        planar.push(entry);
      } else if (entry.dW > 0) {
        vertUp = entry;
      } else if (entry.dW < 0) {
        vertDown = entry;
      } else if (entry.dH > 0) {
        portalPos = entry;
      } else if (entry.dH < 0) {
        portalNeg = entry;
      }
    }

    planar.sort((a, b) => a.screenAngle - b.screenAngle);
    return { planar, vertUp, vertDown, portalPos, portalNeg, all };
  }
  const getOpenMeshNeighbors4D = getOpenPrismNeighbors4D;

  function resolveScreenDirectionMove4D(appState, vs, dir) {
    if (!isPoly4D(appState)) return -1;
    const player = appState && appState.player;
    const cellId = (player && player.active && player.posCell != null) ? player.posCell : -1;
    if (cellId < 0) return -1;

    const plane = getPolyPlaneInfo(vs);
    const nb = getOpenPrismNeighbors4D(appState, cellId, vs);
    const d = String(dir || '').toLowerCase();

    if (d === plane.wPosDir) return nb.vertUp ? nb.vertUp.neighbor : -1;
    if (d === plane.wNegDir) return nb.vertDown ? nb.vertDown.neighbor : -1;
    if (d === plane.hPosDir) return nb.portalPos ? nb.portalPos.neighbor : -1;
    if (d === plane.hNegDir) return nb.portalNeg ? nb.portalNeg.neighbor : -1;

    let ux = 0, uy = 0;
    if (d === 'north') { ux = 0; uy = -1; }
    else if (d === 'south') { ux = 0; uy = 1; }
    else if (d === 'east') { ux = 1; uy = 0; }
    else if (d === 'west') { ux = -1; uy = 0; }
    else return -1;

    let best = null;
    let bestDot = 0.25;
    for (let i = 0; i < nb.planar.length; i++) {
      const it = nb.planar[i];
      const len = Math.hypot(it.screenDx, it.screenDy);
      if (len < 1e-4) continue;
      const dot = (it.screenDx / len) * ux + (it.screenDy / len) * uy;
      if (dot > bestDot) {
        bestDot = dot;
        best = it;
      }
    }
    return best ? best.neighbor : -1;
  }

  // ── Public Main 4D Render Entry Point (Contract B) ────────────────────────
  function renderMain4D(ctx, cssW, cssH, appState, vs, themeInput) {
    if (!ctx || !appState || !vs) return;
    const theme = resolveTheme(themeInput);
    vs.lastSize = { w: cssW, h: cssH };
    vs.hitTargets4D = [];

    ctx.save();
    ctx.clearRect(0, 0, cssW, cssH);

    // Combat flash vignette
    const flash = getCombatFlashAlpha(appState);

    const mode = normalizeViewMode(vs.viewMode);
    if (isPoly4D(appState)) {
      if (mode === 'morph') {
        renderPolyMorph(ctx, cssW, cssH, appState, vs, theme);
      } else if (mode === 'gallery') {
        renderPolyGallery(ctx, cssW, cssH, appState, vs, theme);
      } else {
        renderPolyTesseract(ctx, cssW, cssH, appState, vs, theme);
      }
    } else if (mode === 'morph') {
      renderMorph(ctx, cssW, cssH, appState, vs, theme);
    } else if (mode === 'gallery') {
      renderGallery(ctx, cssW, cssH, appState, vs, theme);
    } else {
      renderTesseract(ctx, cssW, cssH, appState, vs, theme);
    }

    if (flash.alpha > 0.01) {
      const flashRgb = flash.kind === 'heal' ? [16, 185, 129]
        : flash.kind === 'defeat' ? [239, 68, 68]
        : [245, 158, 11];
      ctx.fillStyle = rgbStr(flashRgb, flash.alpha * 0.16);
      ctx.fillRect(0, 0, cssW, cssH);
    }

    ctx.restore();
  }

  // ── 2D Cross-Section Renderer (Contract B) ────────────────────────────────
  function renderSlice2D(ctx, cssW, cssH, appState, vs, themeInput) {
    if (!ctx || !appState || !vs) return;
    if (isPoly4D(appState)) {
      renderPolySlice2D(ctx, cssW, cssH, appState, vs, resolveTheme(themeInput));
      return;
    }
    const theme = resolveTheme(themeInput);
    const plane = getPlaneInfo(vs);
    const { dimU, dimV, dimW, dimH, dims4 } = getPlaneDims(appState, plane);
    const [w, h, d, sizeT] = dims4;
    const total = w * h * d * sizeT;
    const walls4d = appState.walls4d;
    const cellStates = appState.cellStates;
    const player = appState.player;
    const playerCell = (player && player.active && player.posCell != null) ? player.posCell : -1;
    const { startCell, goalCell } = getStartGoal(appState, total);
    const { enemyByCell, potionCells, visitedSet, visitedOrder } = buildEntityLookup(player);
    const highlightSet = getHighlightSet(appState);
    const optimalCells = getOptimalPath(appState);
    const activeCell = appState.activeCell != null ? appState.activeCell : -1;

    const sliceW = clamp((vs.sliceW != null ? vs.sliceW : vs.sliceZ) || 0, 0, dimW - 1);
    const sliceH = clamp((vs.sliceH != null ? vs.sliceH : vs.activeT) || 0, 0, dimH - 1);

    const coord4 = [0, 0, 0, 0];
    coord4[plane.wAxis] = sliceW;
    coord4[plane.hAxis] = sliceH;
    const cellIdAtUV = (u, v) => {
      coord4[plane.uAxis] = u;
      coord4[plane.vAxis] = v;
      return coordToCell(coord4[0], coord4[1], coord4[2], coord4[3], w, h, d);
    };

    const headerH = 26;
    const pad = 12;
    const availW = Math.max(16, cssW - pad * 2);
    const availH = Math.max(16, cssH - pad * 2 - headerH);
    const cellSize = Math.floor(Math.min(availW / dimU, availH / dimV));
    const gridW = cellSize * dimU;
    const gridH = cellSize * dimV;
    const ox = Math.floor((cssW - gridW) * 0.5);
    const oy = Math.floor(headerH + pad + (availH - gridH) * 0.5);

    vs.sliceTransform = {
      ox, oy, cellSize, cols: dimU, rows: dimV,
      w, h, d, sizeT, planeId: plane.id,
      sliceW, sliceH, sliceZ: sliceW, activeT: sliceH,
    };

    ctx.save();
    ctx.clearRect(0, 0, cssW, cssH);

    // Header
    const eraRgb = getEraRgb(sliceH, dimH, theme.isLight);
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgbStr(eraRgb, 0.96);
    const headerTitle = plane.id === 'xyz'
      ? `T${sliceH} · Z${sliceW}`
      : `${plane.label} ${plane.hName}${sliceH}·${plane.wName}${sliceW}`;
    ctx.fillText(headerTitle, ox, Math.max(6, oy - headerH + 4));

    const futureRgb = parseColorToRgb(theme.hyperFuture);
    const pastRgb = parseColorToRgb(theme.hyperPast);
    const gCtxS2 = getGamificationCtx(appState);
    const pulseS2 = 0.5 + 0.5 * Math.sin(Date.now() * 0.005);

    // 1. Cell fills (states, heatmap, Chaos zones with spotlighting, visited)
    for (let v = 0; v < dimV; v++) {
      for (let u = 0; u < dimU; u++) {
        const cid = cellIdAtUV(u, v);
        const fState = gCtxS2.fogState(cid);
        const rx = ox + u * cellSize;
        const ry = oy + v * cellSize;
        const state = cellStates ? cellStates[cid] : 0;
        const zoneTint = getZoneTint(appState, cid);
        const heatRgb = getHeatmapTint(appState, cid, theme.isLight);

        if (zoneTint) {
          const zAlpha = zoneTint.dimmed ? 0.14 : (zoneTint.focused ? 0.68 : 0.42);
          ctx.fillStyle = rgbStr(zoneTint.rgb, zAlpha);
          ctx.fillRect(rx, ry, cellSize, cellSize);
          if (zoneTint.focused) {
            ctx.strokeStyle = rgbStr(zoneTint.rgb, 0.95);
            ctx.lineWidth = 1.6;
            ctx.strokeRect(rx + 1, ry + 1, cellSize - 2, cellSize - 2);
          }
        } else if (heatRgb) {
          ctx.fillStyle = rgbStr(heatRgb, 0.56);
          ctx.fillRect(rx, ry, cellSize, cellSize);
        } else if (state > 0 && !(player && player.active)) {
          ctx.fillStyle = rgbStr(getStateRgb(theme, state), 0.55);
          ctx.fillRect(rx, ry, cellSize, cellSize);
        } else if (visitedSet.has(cid)) {
          ctx.fillStyle = rgbStr(blendRgb(eraRgb, parseColorToRgb(theme.active), 0.3), 0.28);
          ctx.fillRect(rx, ry, cellSize, cellSize);
        } else {
          ctx.fillStyle = theme.cubeFloor;
          ctx.fillRect(rx, ry, cellSize, cellSize);
        }

        if (cid === activeCell || highlightSet.has(cid)) {
          ctx.fillStyle = rgbStr(parseColorToRgb(cid === activeCell ? theme.active : theme.hyperFuture), 0.42);
          ctx.fillRect(rx + 2, ry + 2, Math.max(0, cellSize - 4), Math.max(0, cellSize - 4));
        }

        if (gCtxS2.fogEnabled && fState < 2) {
          ctx.fillStyle = fState === 0
            ? (theme.isLight ? 'rgba(214, 198, 172, 0.86)' : 'rgba(9, 13, 24, 0.84)')
            : (theme.isLight ? 'rgba(214, 198, 172, 0.50)' : 'rgba(9, 13, 24, 0.55)');
          ctx.fillRect(rx, ry, cellSize, cellSize);
        }

        if (cid === vs.hoverTargetCell) {
          ctx.strokeStyle = theme.active;
          ctx.lineWidth = 2;
          ctx.strokeRect(rx + 1, ry + 1, cellSize - 2, cellSize - 2);
        }
      }
    }

    // 2. BFS Solution path on this slice
    if (appState.showSolution && optimalCells.length > 1) {
      drawEmeraldSolutionSpline(ctx, () => {
        let drawing = false;
        for (let i = 0; i < optimalCells.length; i++) {
          const c = cellToCoord(optimalCells[i], w, h, d);
          const cv = [c.x, c.y, c.z, c.t];
          if (cv[plane.wAxis] === sliceW && cv[plane.hAxis] === sliceH) {
            const sx = ox + (cv[plane.uAxis] + 0.5) * cellSize;
            const sy = oy + (cv[plane.vAxis] + 0.5) * cellSize;
            if (!drawing) { ctx.moveTo(sx, sy); drawing = true; }
            else ctx.lineTo(sx, sy);
          } else {
            drawing = false;
          }
        }
      }, clamp(cellSize * 0.14, 2.0, 4.5), 1.0, theme.isLight);
    }

    // 2b. Route comparison optimal tour on this slice
    if (gCtxS2.compareRouteCells) {
      const tour = gCtxS2.compareRouteCells;
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(5, 150, 105, 0.90)' : 'rgba(52, 211, 153, 0.90)';
      ctx.lineWidth = Math.max(2, cellSize * 0.13);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([5, 4]);
      let drawing = false;
      ctx.beginPath();
      for (let i = 0; i < tour.length; i++) {
        const c = cellToCoord(tour[i], w, h, d);
        const cv = [c.x, c.y, c.z, c.t];
        if (cv[plane.wAxis] === sliceW && cv[plane.hAxis] === sliceH) {
          const sx = ox + (cv[plane.uAxis] + 0.5) * cellSize;
          const sy = oy + (cv[plane.vAxis] + 0.5) * cellSize;
          if (!drawing) { ctx.moveTo(sx, sy); drawing = true; }
          else ctx.lineTo(sx, sy);
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. Crisp walls + ▲/▼/◆ ±w3 glyphs + cyan +h / magenta −h corner pips
    ctx.save();
    ctx.strokeStyle = theme.wall;
    ctx.lineWidth = Math.max(1.2, Math.min(2.6, cellSize * 0.08));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyphFont = `700 ${Math.max(8, Math.round(cellSize * 0.34))}px ui-sans-serif, system-ui, sans-serif`;
    const pipR = Math.max(2.5, Math.min(6, cellSize * 0.13));

    for (let v = 0; v < dimV; v++) {
      for (let u = 0; u < dimU; u++) {
        const cid = cellIdAtUV(u, v);
        const fState = gCtxS2.fogState(cid);
        if (gCtxS2.fogEnabled && fState === 0) continue;
        ctx.globalAlpha = fState === 1 ? 0.45 : 1.0;
        const rx = ox + u * cellSize;
        const ry = oy + v * cellSize;
        const mask = walls4d ? walls4d[cid] : 255;

        ctx.beginPath();
        if ((mask & plane.vNegBit) !== 0) { ctx.moveTo(rx, ry); ctx.lineTo(rx + cellSize, ry); }
        if ((mask & plane.uPosBit) !== 0) { ctx.moveTo(rx + cellSize, ry); ctx.lineTo(rx + cellSize, ry + cellSize); }
        if ((mask & plane.vPosBit) !== 0) { ctx.moveTo(rx, ry + cellSize); ctx.lineTo(rx + cellSize, ry + cellSize); }
        if ((mask & plane.uNegBit) !== 0) { ctx.moveTo(rx, ry); ctx.lineTo(rx, ry + cellSize); }
        ctx.stroke();

        // ±w3 shaft glyphs
        const hasUp = (mask & plane.wPosBit) === 0;
        const hasDown = (mask & plane.wNegBit) === 0;
        if (hasUp || hasDown) {
          ctx.font = glyphFont;
          const cx = rx + cellSize * 0.5;
          const cy = ry + cellSize * 0.5;
          if (hasUp && hasDown) {
            ctx.fillStyle = theme.isLight ? '#0369a1' : '#7dd3fc';
            ctx.fillText('◆', cx, cy);
          } else if (hasUp) {
            ctx.fillStyle = theme.cubeShaftUp;
            ctx.fillText('▲', cx, cy);
          } else {
            ctx.fillStyle = theme.cubeShaftDown;
            ctx.fillText('▼', cx, cy);
          }
        }

        // Cyan +h top-right corner pip
        if (sliceH + 1 < dimH && (mask & plane.hPosBit) === 0) {
          const px = rx + cellSize - pipR - 3;
          const py = ry + pipR + 3;
          ctx.fillStyle = rgbStr(futureRgb, 0.95);
          ctx.beginPath();
          ctx.moveTo(px, py - pipR);
          ctx.lineTo(px + pipR, py);
          ctx.lineTo(px, py + pipR);
          ctx.lineTo(px - pipR, py);
          ctx.closePath();
          ctx.fill();
        }

        // Magenta −h bottom-left corner pip
        if (sliceH - 1 >= 0 && (mask & plane.hNegBit) === 0) {
          const px = rx + pipR + 3;
          const py = ry + cellSize - pipR - 3;
          ctx.fillStyle = rgbStr(pastRgb, 0.92);
          ctx.beginPath();
          ctx.arc(px, py, pipR * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();

    // 4. Entities on this slice
    const centerOf = (cid) => {
      if (cid < 0 || cid >= total) return null;
      const c = cellToCoord(cid, w, h, d);
      const cv = [c.x, c.y, c.z, c.t];
      if (cv[plane.wAxis] !== sliceW || cv[plane.hAxis] !== sliceH) return null;
      return { sx: ox + (cv[plane.uAxis] + 0.5) * cellSize, sy: oy + (cv[plane.vAxis] + 0.5) * cellSize };
    };

    if (gCtxS2.chalkSet && gCtxS2.chalkSet.size > 0) {
      gCtxS2.chalkSet.forEach((cid) => {
        if (gCtxS2.fogEnabled && gCtxS2.fogState(cid) === 0) return;
        const pt = centerOf(cid);
        if (pt) drawChalkDiamond(ctx, pt.sx, pt.sy, cellSize * 0.26, theme.isLight);
      });
    }

    if (gCtxS2.echoHint) {
      if (player && player.active && playerCell >= 0) {
        const pp = centerOf(playerCell);
        if (pp) drawEchoRing(ctx, pp.sx, pp.sy, cellSize * 0.34, pulseS2, theme.isLight, true);
      }
      const np = centerOf(gCtxS2.echoHint.nextCell);
      if (np) drawEchoRing(ctx, np.sx, np.sy, cellSize * 0.30, pulseS2, theme.isLight, false);
    }

    const playerActiveS2 = Boolean(player && player.active);
    if (gCtxS2.sealedSet && gCtxS2.sealedSet.size > 0) {
      gCtxS2.sealedSet.forEach((cid) => {
        if (gCtxS2.fogEnabled && gCtxS2.fogState(cid) === 0) return;
        const pt = centerOf(cid);
        if (pt) drawSealedMark4D(ctx, pt.sx, pt.sy, cellSize * 0.28, 0.78, theme.isLight);
      });
    }
    const solPreviewS2 = Boolean(appState.showSolution && optimalCells.length > 1);
    const showStartS2 = playerActiveS2
      ? (((player.moves || 0) > 0 || solPreviewS2) && startCell !== playerCell)
      : solPreviewS2;
    const showGoalS2 = playerActiveS2 ? !player.goalHidden : solPreviewS2;
    const startPt = showStartS2 ? centerOf(startCell) : null;
    if (startPt && (!gCtxS2.fogEnabled || gCtxS2.fogState(startCell) > 0)) {
      drawEntityAtScreen(ctx, startPt, cellSize * 0.28, 'start', {}, theme, (gCtxS2.fogEnabled ? gCtxS2.fogCellFactor(startCell) : 1.0) * (playerActiveS2 ? 0.82 : 0.96));
    }

    const goalPt = showGoalS2 ? centerOf(goalCell) : null;
    if (goalPt && (!gCtxS2.fogEnabled || gCtxS2.fogState(goalCell) > 0)) {
      drawEntityAtScreen(ctx, goalPt, cellSize * 0.3, 'goal', { locked: playerActiveS2 && gCtxS2.goalLocked }, theme, gCtxS2.fogEnabled ? Math.max(0.45, gCtxS2.fogCellFactor(goalCell)) : 1.0);
    } else if (showGoalS2 && goalCell >= 0 && goalCell < total) {
      const gc = cellToCoord(goalCell, w, h, d);
      const gv = [gc.x, gc.y, gc.z, gc.t];
      ctx.save();
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = (playerActiveS2 && gCtxS2.goalLocked) ? (theme.isLight ? '#475569' : 'rgba(148, 163, 184, 0.85)') : (theme.isLight ? '#92400e' : 'rgba(251,191,36,0.85)');
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`◆ ${plane.hName}${gv[plane.hAxis]} ${plane.wName}${gv[plane.wAxis]}`, ox + gridW, Math.max(6, oy - headerH + 4));
      ctx.restore();
    }

    gCtxS2.waystoneCells.forEach((cid) => {
      const f = gCtxS2.fogEntityFactor(cid);
      if (gCtxS2.fogEnabled && f <= 0.01) return;
      const pt = centerOf(cid);
      if (pt) drawEntityAtScreen(ctx, pt, cellSize * 0.27, 'waystone', {}, theme, f);
    });

    potionCells.forEach((cid) => {
      const f = gCtxS2.fogEntityFactor(cid);
      if (gCtxS2.fogEnabled && f <= 0.01) return;
      const pt = centerOf(cid);
      if (pt) drawEntityAtScreen(ctx, pt, cellSize * 0.24, 'potion', {}, theme, f);
    });
    enemyByCell.forEach((enemy, cid) => {
      const f = gCtxS2.fogEntityFactor(cid);
      if (gCtxS2.fogEnabled && f <= 0.01) return;
      const pt = centerOf(cid);
      if (pt) drawEntityAtScreen(ctx, pt, cellSize * 0.26, 'enemy', { enemy }, theme, f);
    });
    if (gCtxS2.ghostCell != null) {
      const gp = centerOf(gCtxS2.ghostCell);
      if (gp) drawEntityAtScreen(ctx, gp, cellSize * 0.25, 'ghost', {}, theme, 1.0);
    }
    if (player && player.active && playerCell >= 0) {
      const pt = centerOf(playerCell);
      if (pt) drawEntityAtScreen(ctx, pt, cellSize * 0.28, 'player', { player }, theme, 1.0);
    }

    ctx.restore();
  }

  // ── Hit testing (Contract B) ──────────────────────────────────────────────
  function hitTest4D(canvasX, canvasY, vs) {
    if (!vs || !Array.isArray(vs.hitTargets4D)) return -1;
    let bestCell = -1;
    let bestScore = Infinity;
    for (let i = 0; i < vs.hitTargets4D.length; i++) {
      const t = vs.hitTargets4D[i];
      const dist = Math.hypot(canvasX - t.sx, canvasY - t.sy);
      if (dist <= t.radius) {
        // Favor closer pointer distance, breaking ties toward higher camZ (foreground)
        const score = dist - (t.camZ || 0) * 0.05;
        if (score < bestScore) {
          bestScore = score;
          bestCell = t.cellId;
        }
      }
    }
    return bestCell;
  }

  function hitTestSlice2D(canvasX, canvasY, appState, vs) {
    if (!vs || !vs.sliceTransform) return -1;
    const tf = vs.sliceTransform;
    if (tf.isPoly && Array.isArray(tf.cells)) {
      for (let i = 0; i < tf.cells.length; i++) {
        const item = tf.cells[i];
        if (pointInPoly(canvasX, canvasY, item.verts)) return item.cellId;
      }
      return -1;
    }
    if (!tf.cellSize || tf.cellSize <= 0) return -1;
    const u = Math.floor((canvasX - tf.ox) / tf.cellSize);
    const v = Math.floor((canvasY - tf.oy) / tf.cellSize);
    if (u < 0 || u >= tf.cols || v < 0 || v >= tf.rows) return -1;

    const plane = HYPERPLANES[tf.planeId || (vs && vs.plane) || 'xyz'] || HYPERPLANES.xyz;
    const dims4 = appState
      ? [getDims(appState).w, getDims(appState).h, getDims(appState).d, getDims(appState).sizeT]
      : [tf.w, tf.h, tf.d, tf.sizeT];
    const sw = clamp(vs.sliceW != null ? vs.sliceW : tf.sliceW, 0, dims4[plane.wAxis] - 1);
    const sh = clamp(vs.sliceH != null ? vs.sliceH : tf.sliceH, 0, dims4[plane.hAxis] - 1);
    const c4 = [0, 0, 0, 0];
    c4[plane.uAxis] = u;
    c4[plane.vAxis] = v;
    c4[plane.wAxis] = sw;
    c4[plane.hAxis] = sh;
    return coordToCell(c4[0], c4[1], c4[2], c4[3], dims4[0], dims4[1], dims4[2]);
  }

  // ── Canvas pointer/wheel/dblclick interactions (Contract B) ───────────────
  function attachCanvasInteractions(canvas, isActiveFn, vs, onRequestRender, onClickCell) {
    if (!canvas || !vs) return function () {};

    const active = () => (typeof isActiveFn === 'function' ? !!isActiveFn() : true);
    const getPos = (evt) => {
      const rect = canvas.getBoundingClientRect();
      return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
    };

    const onContextMenu = (evt) => {
      if (active()) evt.preventDefault();
    };

    const onPointerDown = (evt) => {
      if (!active()) return;
      const isRight = evt.button === 2;
      const isLeft = evt.button === 0;
      if (evt.pointerType === 'mouse' && !isLeft && !isRight) return;

      const pos = getPos(evt);
      const is4DRotate = vs.viewMode === 'tesseract' && (isRight || evt.shiftKey);
      vs.dragState = {
        pointerId: evt.pointerId,
        startX: pos.x,
        startY: pos.y,
        lastX: pos.x,
        lastY: pos.y,
        moved: false,
        mode4D: is4DRotate,
      };
      if (typeof canvas.setPointerCapture === 'function') {
        try { canvas.setPointerCapture(evt.pointerId); } catch (_) { /* ignore */ }
      }
    };

    const onPointerMove = (evt) => {
      if (!active()) return;
      const pos = getPos(evt);
      const ds = vs.dragState;
      if (ds && ds.pointerId === evt.pointerId) {
        const totalDist = Math.hypot(pos.x - ds.startX, pos.y - ds.startY);
        if (totalDist >= 5) ds.moved = true;
        if (ds.moved) {
          const dx = pos.x - ds.lastX;
          const dy = pos.y - ds.lastY;
          if (ds.mode4D || (vs.viewMode === 'tesseract' && evt.shiftKey)) {
            vs.rotXW += dx * 0.009;
            vs.rotYW = clamp(vs.rotYW + dy * 0.008, -1.45, 1.45);
            vs.targetRotXW = vs.rotXW;
            vs.targetRotYW = vs.rotYW;
          } else {
            vs.yaw += dx * 0.009;
            vs.pitch = clamp(vs.pitch + dy * 0.008, -1.35, 1.48);
            vs.targetYaw = vs.yaw;
            vs.targetPitch = vs.pitch;
          }
          if (typeof onRequestRender === 'function') onRequestRender();
        }
        ds.lastX = pos.x;
        ds.lastY = pos.y;
      } else {
        const hit = hitTest4D(pos.x, pos.y, vs);
        if (hit !== vs.hoverTargetCell) {
          vs.hoverTargetCell = hit;
          canvas.style.cursor = hit >= 0 ? 'pointer' : 'grab';
          if (typeof onRequestRender === 'function') onRequestRender();
        }
      }
    };

    const onPointerUp = (evt) => {
      const ds = vs.dragState;
      if (!ds || ds.pointerId !== evt.pointerId) return;
      const wasMoved = ds.moved;
      const was4D = ds.mode4D;
      vs.dragState = null;
      if (typeof canvas.releasePointerCapture === 'function') {
        try { canvas.releasePointerCapture(evt.pointerId); } catch (_) { /* ignore */ }
      }
      if (!active() || wasMoved || was4D) return;
      const pos = getPos(evt);
      const hit = hitTest4D(pos.x, pos.y, vs);
      if (hit >= 0 && typeof onClickCell === 'function') {
        onClickCell(hit);
      }
    };

    const onPointerCancel = (evt) => {
      if (vs.dragState && vs.dragState.pointerId === evt.pointerId) {
        vs.dragState = null;
        if (typeof canvas.releasePointerCapture === 'function') {
          try { canvas.releasePointerCapture(evt.pointerId); } catch (_) { /* ignore */ }
        }
      }
    };

    const onPointerLeave = () => {
      if (!vs.dragState) {
        canvas.style.cursor = '';
      }
      if (vs.hoverTargetCell !== -1) {
        vs.hoverTargetCell = -1;
        if (typeof onRequestRender === 'function') onRequestRender();
      }
    };

    const onWheel = (evt) => {
      if (!active()) return;
      evt.preventDefault();
      const factor = evt.deltaY < 0 ? 1.1 : 1 / 1.1;
      const next = clamp((vs.targetZoom || vs.zoom || 1.0) * factor, 0.5, 2.2);
      vs.zoom = next;
      vs.targetZoom = next;
      if (typeof onRequestRender === 'function') onRequestRender();
    };

    const onDblClick = () => {
      if (!active()) return;
      setCameraPreset(vs, 'reset', onRequestRender);
    };

    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);

    return function detach() {
      cancelTransition(vs);
      vs.dragState = null;
      vs.hoverTargetCell = -1;
      canvas.removeEventListener('contextmenu', onContextMenu);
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
  global.MinotaurHyper4D = {
    WALL4_NORTH,
    WALL4_EAST,
    WALL4_SOUTH,
    WALL4_WEST,
    WALL4_UP,
    WALL4_DOWN,
    WALL4_FUTURE,
    WALL4_PAST,
    OPPOSITE_4D,
    HYPERPLANES,
    PLANE_ORDER,
    interpolateBasis4D,
    getPlaneInfo,
    getPlaneDims,
    getPlaneDirections,
    createViewState,
    cancelTransition,
    setViewMode,
    setExplodeSpacing,
    setWireOpacity,
    setMorphH,
    setMorphSweeping,
    setInnerMode,
    setPlane,
    setSliceH,
    setActiveT,
    setCameraPreset,
    resolveCameraPlanarDirection,
    getPlanarButtonOrder,
    cellToCoord,
    coordToCell,
    getOpenNeighbors4D,
    isMesh4D,
    isPoly4D,
    getOpenMeshNeighbors4D,
    getOpenPrismNeighbors4D,
    resolveScreenDirectionMove4D,
    renderMain4D,
    renderSlice2D,
    hitTest4D,
    hitTestSlice2D,
    attachCanvasInteractions,
  };
})(typeof window !== 'undefined' ? window : globalThis);
