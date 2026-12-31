(function (global) {
  'use strict';

  const STORAGE_KEY = 'minotaur.profile.v1';
  const SCHEMA_VERSION = 2;
  const MAX_RECENT_RUNS = 50;

  const POLY_2D_SET = ['square', 'hex', 'pentagon', 'triangle', 'polar'];
  const TOPO_3D_SET = new Set(['cube3d', 'hex3d', 'pentagon3d', 'triangle3d', 'polar3d']);
  const TOPO_4D_SET = new Set(['hyper4d', 'hex4d', 'pentagon4d', 'triangle4d', 'polar4d']);

  const MEDAL_RANK = {
    timeout: 0,
    completed: 1,
    bronze: 2,
    silver: 3,
    gold: 4,
  };

  const MILESTONE_DEFS = [
    {
      id: 'first_solve',
      title: 'First Step Out',
      description: 'Complete your first labyrinth.',
      icon: '◈',
    },
    {
      id: 'flawless_first',
      title: "Ariadne's Thread",
      description: 'Clear a maze with 100% optimal moves, 0 hints, and 0 undos.',
      icon: '✦',
    },
    {
      id: 'flawless_five',
      title: 'Master Weaver',
      description: 'Earn 5 flawless clears across any labyrinths.',
      icon: '✧',
    },
    {
      id: 'gold_first',
      title: 'Golden Flow',
      description: 'Earn your first Gold medal in a Time Trial.',
      icon: '🥇',
    },
    {
      id: 'gold_five',
      title: 'Chrono Artisan',
      description: 'Earn 5 Gold medals in Time Trials.',
      icon: '♛',
    },
    {
      id: 'waystone_opt',
      title: 'Waystone Architect',
      description: 'Collect 2 or more Waystones with at least 98% efficiency.',
      icon: '◆',
    },
    {
      id: 'fog_no_hint',
      title: 'Lantern Cartographer',
      description: 'Clear a Fog-of-War labyrinth without using a hint.',
      icon: '◉',
    },
    {
      id: 'poly_explorer',
      title: 'Tessellation Explorer',
      description: 'Clear all 5 2D shapes: square, hex, pentagon, triangle, polar.',
      icon: '⬡',
    },
    {
      id: 'third_dimension',
      title: 'Architect of Depth',
      description: 'Clear any 3D labyrinth topology.',
      icon: '◩',
    },
    {
      id: 'fourth_dimension',
      title: 'Tesseract Walker',
      description: 'Clear any 4D labyrinth topology.',
      icon: '❖',
    },
    {
      id: 'algo_five',
      title: 'Algorithm Student',
      description: 'Clear mazes built by 5 distinct algorithms.',
      icon: '◎',
    },
    {
      id: 'algo_ten',
      title: 'Algorithm Connoisseur',
      description: 'Clear mazes built by 10 distinct algorithms.',
      icon: '✪',
    },
    {
      id: 'daily_first',
      title: 'Daily Ritual',
      description: 'Complete a Daily Labyrinth.',
      icon: '☼',
    },
    {
      id: 'series_first',
      title: 'Flow State',
      description: 'Complete any 3-Stage Flow Series.',
      icon: '∞',
    },
    {
      id: 'first_slayer',
      title: 'Labyrinth Hunter',
      description: 'Defeat 10 enemies in Action mode.',
      icon: '⚔',
    },
    {
      id: 'streak_five',
      title: 'Unbroken Thread',
      description: 'Win 5 runs in a row.',
      icon: '🔥',
    },
    {
      id: 'grand_architect',
      title: 'Grand Explorer',
      description: 'Clear a maze with 1,000 or more cells.',
      icon: '⬢',
    },
    {
      id: 'guardian_slain',
      title: 'Bane of the Minotaur',
      description: 'Defeat the wandering Minotaur Guardian.',
      icon: '♛',
    },
    {
      id: 'codex_half',
      title: 'Keeper of Lore',
      description: 'Unlock 12 entries in the Algorithm Codex.',
      icon: '📜',
    },
    {
      id: 'codex_all',
      title: 'Grand Archivist',
      description: 'Unlock all 24 entries in the Algorithm Codex.',
      icon: '🏛',
    },
  ];

  const MILESTONE_MAP = new Map(MILESTONE_DEFS.map((m) => [m.id, m]));

  // ── Internal helpers ──────────────────────────────────────────────────────

  function createEmptyTotals() {
    return {
      attempts: 0,
      solves: 0,
      defeats: 0,
      timeouts: 0,
      flawless: 0,
      totalMoves: 0,
      totalOptimalMoves: 0,
      efficiencySum: 0,
      efficiencySamples: 0,
      totalPlayTimeMs: 0,
      fastestSolveMs: 0,
      longestSolveMs: 0,
      totalHintsUsed: 0,
      totalUndosUsed: 0,
      totalWaystonesCollected: 0,
      totalBacktracks: 0,
      goldMedals: 0,
      silverMedals: 0,
      bronzeMedals: 0,
      timeTrials: 0,
      exploreSolves: 0,
      timeTrialSolves: 0,
      actionSolves: 0,
      actionDefeats: 0,
      enemiesDefeated: 0,
      guardiansSlain: 0,
      potionsCollected: 0,
      highestRpgLevel: 0,
      currentWinStreak: 0,
      bestWinStreak: 0,
      waystoneOpt: 0,
      fogNoHint: 0,
      dailies: 0,
      seriesCompleted: 0,
    };
  }

  function createEmptyBucket() {
    return {
      attempts: 0,
      solves: 0,
      defeats: 0,
      timeouts: 0,
      flawless: 0,
      totalMs: 0,
      bestMs: 0,
      efficiencySum: 0,
      efficiencySamples: 0,
      bestEfficiency: 0,
      lastAt: 0,
    };
  }

  function createEmptyByDimension() {
    return {
      '2': createEmptyBucket(),
      '3': createEmptyBucket(),
      '4': createEmptyBucket(),
    };
  }

  function createEmptyProfile() {
    return {
      version: SCHEMA_VERSION,
      personalBests: {},
      dailies: {},
      studies: {},
      series: {},
      atlas: {},
      totals: createEmptyTotals(),
      byDimension: createEmptyByDimension(),
      byTopology: {},
      byAlgorithm: {},
      recentRuns: [],
      unlockedMilestones: {},
      codexUnlocked: {},
      hunt: {
        bestFloor: 0,
        bestScore: 0,
        runs: 0,
      },
    };
  }

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function toFiniteNumber(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function topologyDimension(topoId) {
    if (TOPO_4D_SET.has(topoId)) return '4';
    if (TOPO_3D_SET.has(topoId)) return '3';
    return '2';
  }

  function safeStorageGet(key) {
    try {
      if (typeof global.localStorage === 'undefined' || !global.localStorage) return null;
      return global.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      if (typeof global.localStorage === 'undefined' || !global.localStorage) return false;
      global.localStorage.setItem(key, val);
      return true;
    } catch (_) {
      return false;
    }
  }

  function safeStorageRemove(key) {
    try {
      if (typeof global.localStorage === 'undefined' || !global.localStorage) return false;
      global.localStorage.removeItem(key);
      return true;
    } catch (_) {
      return false;
    }
  }

  function sanitizeTrail(trail) {
    if (!Array.isArray(trail) || trail.length === 0) return [];
    const maxSamples = 1200;
    const step = trail.length > maxSamples ? trail.length / maxSamples : 1;
    const out = [];
    for (let i = 0; i < trail.length; i++) {
      if (step > 1 && i > 0 && i < trail.length - 1) {
        if (Math.floor(i / step) === Math.floor((i - 1) / step)) continue;
      }
      const p = trail[i];
      if (!isPlainObject(p)) continue;
      const sample = { t: Math.max(0, Math.round(toFiniteNumber(p.t, 0))) };
      if (p.x !== null && p.x !== undefined && p.x !== '' && Number.isFinite(Number(p.x))) sample.x = Number(p.x);
      if (p.y !== null && p.y !== undefined && p.y !== '' && Number.isFinite(Number(p.y))) sample.y = Number(p.y);
      if (p.cell !== null && p.cell !== undefined && p.cell !== '' && Number.isFinite(Number(p.cell))) sample.cell = Number(p.cell);
      out.push(sample);
    }
    return out;
  }

  function normalizeBucket(v) {
    const b = createEmptyBucket();
    if (!isPlainObject(v)) return b;
    b.attempts = Math.max(0, Math.round(toFiniteNumber(v.attempts, 0)));
    b.solves = Math.max(0, Math.round(toFiniteNumber(v.solves, 0)));
    b.defeats = Math.max(0, Math.round(toFiniteNumber(v.defeats, 0)));
    b.timeouts = Math.max(0, Math.round(toFiniteNumber(v.timeouts, 0)));
    b.flawless = Math.max(0, Math.round(toFiniteNumber(v.flawless, 0)));
    b.totalMs = Math.max(0, Math.round(toFiniteNumber(v.totalMs, 0)));
    b.bestMs = Math.max(0, Math.round(toFiniteNumber(v.bestMs, 0)));
    b.efficiencySum = Math.max(0, toFiniteNumber(v.efficiencySum, 0));
    b.efficiencySamples = Math.max(0, Math.round(toFiniteNumber(v.efficiencySamples, 0)));
    b.bestEfficiency = Math.min(100, Math.max(0, toFiniteNumber(v.bestEfficiency, 0)));
    b.lastAt = Math.max(0, Math.round(toFiniteNumber(v.lastAt, 0)));
    if (b.attempts < b.solves + b.defeats + b.timeouts) {
      b.attempts = b.solves + b.defeats + b.timeouts;
    }
    return b;
  }

  function normalizeRecentRun(v) {
    if (!isPlainObject(v)) return null;
    const outcome = v.outcome === 'defeated' || v.outcome === 'timeout' ? v.outcome : 'solved';
    const topo = typeof v.topology === 'string' && v.topology ? v.topology : 'square';
    const dimNum = Number(v.dimension);
    const dimension = dimNum === 3 || dimNum === 4 ? dimNum : Number(topologyDimension(topo));
    return {
      ts: Math.max(0, Math.round(toFiniteNumber(v.ts, 0))),
      outcome,
      playMode: typeof v.playMode === 'string' && v.playMode ? v.playMode : 'explore',
      topology: topo,
      dimension,
      algorithm: typeof v.algorithm === 'string' && v.algorithm ? v.algorithm : 'unknown',
      algorithmName: typeof v.algorithmName === 'string' && v.algorithmName ? v.algorithmName : (v.algorithm || 'Unknown'),
      dims: typeof v.dims === 'string' && v.dims ? v.dims : '',
      seed: v.seed !== undefined && v.seed !== null ? v.seed : 0,
      width: Math.max(0, Math.round(toFiniteNumber(v.width, 0))),
      height: Math.max(0, Math.round(toFiniteNumber(v.height, 0))),
      depth: Math.max(0, Math.round(toFiniteNumber(v.depth, 0))),
      sizeT: Math.max(0, Math.round(toFiniteNumber(v.sizeT, 0))),
      elapsedMs: Math.max(0, Math.round(toFiniteNumber(v.elapsedMs, 0))),
      moves: Math.max(0, Math.round(toFiniteNumber(v.moves, 0))),
      optimalMoves: Math.max(0, Math.round(toFiniteNumber(v.optimalMoves, 0))),
      efficiencyPct: Math.min(100, Math.max(0, toFiniteNumber(v.efficiencyPct, 0))),
      medal: typeof v.medal === 'string' && v.medal ? v.medal : (outcome === 'solved' ? 'completed' : outcome),
      flawless: Boolean(v.flawless),
      enemiesDefeated: Math.max(0, Math.round(toFiniteNumber(v.enemiesDefeated, 0))),
      level: Math.max(0, Math.round(toFiniteNumber(v.level, 0))),
      potionsCollected: Math.max(0, Math.round(toFiniteNumber(v.potionsCollected, 0))),
      hintsUsed: Math.max(0, Math.round(toFiniteNumber(v.hintsUsed, 0))),
      undoCount: Math.max(0, Math.round(toFiniteNumber(v.undoCount, 0))),
      waystonesFound: Math.max(0, Math.round(toFiniteNumber(v.waystonesFound, 0))),
      waystonesTotal: Math.max(0, Math.round(toFiniteNumber(v.waystonesTotal, 0))),
      cellCount: Math.max(0, Math.round(toFiniteNumber(v.cellCount, 0))),
    };
  }

  function mergeAtlasIntoBucket(bucket, entry) {
    bucket.attempts += entry.solves;
    bucket.solves += entry.solves;
    bucket.flawless += entry.flawless;
    if (entry.bestMs > 0) {
      bucket.bestMs = bucket.bestMs === 0 ? entry.bestMs : Math.min(bucket.bestMs, entry.bestMs);
    }
    if (entry.bestEfficiency > 0) {
      bucket.bestEfficiency = Math.max(bucket.bestEfficiency, entry.bestEfficiency);
      bucket.efficiencySum += entry.bestEfficiency * entry.solves;
      bucket.efficiencySamples += entry.solves;
    }
    if (entry.lastAt > bucket.lastAt) bucket.lastAt = entry.lastAt;
  }

  function backfillFromV1(base, rawTotals) {
    // Backfill byTopology, byAlgorithm, byDimension from existing atlas entries
    const hasByTopo = Object.keys(base.byTopology).length > 0;
    const hasByAlgo = Object.keys(base.byAlgorithm).length > 0;
    const hasByDim = ['2', '3', '4'].some((d) => base.byDimension[d] && base.byDimension[d].attempts > 0);

    if (!hasByTopo || !hasByAlgo || !hasByDim) {
      for (const [key, entry] of Object.entries(base.atlas)) {
        if (!entry || entry.solves <= 0) continue;
        const sep = key.indexOf('::');
        if (sep < 0) continue;
        const topo = key.slice(0, sep);
        const algo = key.slice(sep + 2);
        const dim = topologyDimension(topo);

        if (!hasByTopo) {
          if (!base.byTopology[topo]) base.byTopology[topo] = createEmptyBucket();
          mergeAtlasIntoBucket(base.byTopology[topo], entry);
        }
        if (!hasByAlgo) {
          if (!base.byAlgorithm[algo]) base.byAlgorithm[algo] = createEmptyBucket();
          mergeAtlasIntoBucket(base.byAlgorithm[algo], entry);
        }
        if (!hasByDim) {
          mergeAtlasIntoBucket(base.byDimension[dim], entry);
        }
      }
    }

    // Backfill fastest/longest/play-mode/efficiency hints from personalBests when missing
    const pbEntries = Object.entries(base.personalBests);
    if (pbEntries.length > 0) {
      let fastest = base.totals.fastestSolveMs;
      let longest = base.totals.longestSolveMs;
      let sumEff = 0;
      let effCount = 0;
      let pbMoves = 0;
      let pbOptMoves = 0;
      let pbHints = 0;
      let pbUndos = 0;
      let exploreCount = 0;
      let trialCount = 0;
      let actionCount = 0;

      for (const [pbKey, pb] of pbEntries) {
        if (!pb) continue;
        if (pb.bestMs > 0) {
          fastest = fastest === 0 ? pb.bestMs : Math.min(fastest, pb.bestMs);
          longest = Math.max(longest, pb.bestMs);
        }
        if (pb.efficiencyPct > 0) {
          sumEff += pb.efficiencyPct;
          effCount += 1;
        }
        pbMoves += pb.bestMoves || 0;
        pbOptMoves += pb.optimalMoves || 0;
        pbHints += pb.hintsUsed || 0;
        pbUndos += pb.undoCount || 0;

        const parts = pbKey.split('|');
        const mode = parts[4] || 'explore';
        if (mode === 'time_trial') trialCount += 1;
        else if (mode === 'action') actionCount += 1;
        else exploreCount += 1;
      }

      if (base.totals.fastestSolveMs === 0 && fastest > 0) base.totals.fastestSolveMs = fastest;
      if (base.totals.longestSolveMs === 0 && longest > 0) base.totals.longestSolveMs = longest;
      if (base.totals.efficiencySamples === 0 && effCount > 0) {
        base.totals.efficiencySum = round1(sumEff);
        base.totals.efficiencySamples = effCount;
      }
      if (base.totals.totalMoves === 0 && pbMoves > 0) base.totals.totalMoves = pbMoves;
      if (base.totals.totalOptimalMoves === 0 && pbOptMoves > 0) base.totals.totalOptimalMoves = pbOptMoves;
      if (base.totals.totalHintsUsed === 0 && pbHints > 0) base.totals.totalHintsUsed = pbHints;
      if (base.totals.totalUndosUsed === 0 && pbUndos > 0) base.totals.totalUndosUsed = pbUndos;
      if (
        base.totals.exploreSolves === 0 &&
        base.totals.timeTrialSolves === 0 &&
        base.totals.actionSolves === 0
      ) {
        base.totals.timeTrialSolves = Math.max(base.totals.timeTrials, trialCount);
        base.totals.actionSolves = actionCount;
        const accounted = base.totals.timeTrialSolves + base.totals.actionSolves;
        base.totals.exploreSolves = Math.max(exploreCount, Math.max(0, base.totals.solves - accounted));
      }
    } else if (
      base.totals.solves > 0 &&
      base.totals.exploreSolves === 0 &&
      base.totals.timeTrialSolves === 0 &&
      base.totals.actionSolves === 0
    ) {
      base.totals.timeTrialSolves = base.totals.timeTrials;
      base.totals.exploreSolves = Math.max(0, base.totals.solves - base.totals.timeTrials);
    }

    // Ensure attempts covers known solves + defeats + timeouts
    const minAttempts = base.totals.solves + base.totals.defeats + base.totals.timeouts;
    if (!isPlainObject(rawTotals) || !('attempts' in rawTotals) || base.totals.attempts < minAttempts) {
      base.totals.attempts = Math.max(base.totals.attempts, minAttempts);
    }
  }

  function normalizeProfile(raw) {
    const base = createEmptyProfile();
    if (!isPlainObject(raw)) return base;

    const rawVersion = raw.version !== undefined ? Number(raw.version) : 1;
    const isV1 = rawVersion === 1 || !isPlainObject(raw.byTopology) || !isPlainObject(raw.byAlgorithm) || !isPlainObject(raw.byDimension);

    if (isPlainObject(raw.personalBests)) {
      for (const [k, v] of Object.entries(raw.personalBests)) {
        if (!isPlainObject(v)) continue;
        base.personalBests[k] = {
          bestMs: Math.max(0, Math.round(toFiniteNumber(v.bestMs, 0))),
          bestMoves: Math.max(0, Math.round(toFiniteNumber(v.bestMoves, 0))),
          optimalMoves: Math.max(0, Math.round(toFiniteNumber(v.optimalMoves, 0))),
          efficiencyPct: Math.min(100, Math.max(0, toFiniteNumber(v.efficiencyPct, 0))),
          medal: typeof v.medal === 'string' ? v.medal : 'completed',
          flawless: Boolean(v.flawless),
          hintsUsed: Math.max(0, Math.round(toFiniteNumber(v.hintsUsed, 0))),
          undoCount: Math.max(0, Math.round(toFiniteNumber(v.undoCount, 0))),
          waystonesTotal: Math.max(0, Math.round(toFiniteNumber(v.waystonesTotal, 0))),
          updatedAt: Math.max(0, Math.round(toFiniteNumber(v.updatedAt, 0))),
          ghostTrail: sanitizeTrail(v.ghostTrail),
        };
      }
    }

    if (isPlainObject(raw.dailies)) {
      for (const [k, v] of Object.entries(raw.dailies)) {
        if (!isPlainObject(v)) continue;
        base.dailies[k] = {
          solved: Boolean(v.solved),
          bestMs: Math.max(0, Math.round(toFiniteNumber(v.bestMs, 0))),
          medal: typeof v.medal === 'string' ? v.medal : 'completed',
          flawless: Boolean(v.flawless),
          efficiencyPct: Math.min(100, Math.max(0, toFiniteNumber(v.efficiencyPct, 0))),
          attempts: Math.max(0, Math.round(toFiniteNumber(v.attempts, 0))),
          updatedAt: Math.max(0, Math.round(toFiniteNumber(v.updatedAt, 0))),
        };
      }
    }

    if (isPlainObject(raw.studies)) {
      for (const [k, v] of Object.entries(raw.studies)) {
        if (!isPlainObject(v)) continue;
        base.studies[k] = {
          solved: Boolean(v.solved),
          bestMs: Math.max(0, Math.round(toFiniteNumber(v.bestMs, 0))),
          medal: typeof v.medal === 'string' ? v.medal : 'completed',
          flawless: Boolean(v.flawless),
          efficiencyPct: Math.min(100, Math.max(0, toFiniteNumber(v.efficiencyPct, 0))),
          updatedAt: Math.max(0, Math.round(toFiniteNumber(v.updatedAt, 0))),
        };
      }
    }

    if (isPlainObject(raw.series)) {
      for (const [k, v] of Object.entries(raw.series)) {
        if (!isPlainObject(v)) continue;
        base.series[k] = {
          solved: Boolean(v.solved),
          bestTotalMs: Math.max(0, Math.round(toFiniteNumber(v.bestTotalMs, 0))),
          avgEfficiency: Math.min(100, Math.max(0, toFiniteNumber(v.avgEfficiency, 0))),
          medal: typeof v.medal === 'string' ? v.medal : 'completed',
          updatedAt: Math.max(0, Math.round(toFiniteNumber(v.updatedAt, 0))),
        };
      }
    }

    if (isPlainObject(raw.atlas)) {
      for (const [k, v] of Object.entries(raw.atlas)) {
        if (!isPlainObject(v)) continue;
        base.atlas[k] = {
          solves: Math.max(0, Math.round(toFiniteNumber(v.solves, 0))),
          flawless: Math.max(0, Math.round(toFiniteNumber(v.flawless, 0))),
          bestEfficiency: Math.min(100, Math.max(0, toFiniteNumber(v.bestEfficiency, 0))),
          bestMs: Math.max(0, Math.round(toFiniteNumber(v.bestMs, 0))),
          lastAt: Math.max(0, Math.round(toFiniteNumber(v.lastAt, 0))),
        };
      }
    }

    if (isPlainObject(raw.totals)) {
      for (const key of Object.keys(base.totals)) {
        if (key === 'efficiencySum') {
          base.totals[key] = Math.max(0, toFiniteNumber(raw.totals[key], 0));
        } else {
          base.totals[key] = Math.max(0, Math.round(toFiniteNumber(raw.totals[key], 0)));
        }
      }
    }

    if (isPlainObject(raw.byDimension)) {
      for (const dim of ['2', '3', '4']) {
        base.byDimension[dim] = normalizeBucket(raw.byDimension[dim]);
      }
    }

    if (isPlainObject(raw.byTopology)) {
      for (const [k, v] of Object.entries(raw.byTopology)) {
        if (!k || !isPlainObject(v)) continue;
        base.byTopology[k] = normalizeBucket(v);
      }
    }

    if (isPlainObject(raw.byAlgorithm)) {
      for (const [k, v] of Object.entries(raw.byAlgorithm)) {
        if (!k || !isPlainObject(v)) continue;
        base.byAlgorithm[k] = normalizeBucket(v);
      }
    }

    if (Array.isArray(raw.recentRuns)) {
      const normalized = [];
      for (const item of raw.recentRuns) {
        const entry = normalizeRecentRun(item);
        if (entry) normalized.push(entry);
        if (normalized.length >= MAX_RECENT_RUNS) break;
      }
      base.recentRuns = normalized;
    }

    if (isPlainObject(raw.unlockedMilestones)) {
      for (const [id, ts] of Object.entries(raw.unlockedMilestones)) {
        if (!MILESTONE_MAP.has(id)) continue;
        const n = Math.round(toFiniteNumber(ts, 0));
        if (n > 0) base.unlockedMilestones[id] = n;
      }
    }

    if (isPlainObject(raw.codexUnlocked)) {
      for (const [algoId, val] of Object.entries(raw.codexUnlocked)) {
        if (!algoId || !val) continue;
        const ts = typeof val === 'number' && Number.isFinite(val) && val > 0 ? Math.round(val) : 1;
        base.codexUnlocked[algoId] = ts;
      }
    }

    // Automatic backfill of codexUnlocked from existing byAlgorithm[id].solves > 0
    for (const [algoId, bucket] of Object.entries(base.byAlgorithm)) {
      if (!algoId || algoId === 'unknown') continue;
      if (bucket && bucket.solves > 0 && !base.codexUnlocked[algoId]) {
        base.codexUnlocked[algoId] = bucket.lastAt > 0 ? bucket.lastAt : 1;
      }
    }

    if (isPlainObject(raw.hunt)) {
      base.hunt = {
        bestFloor: Math.max(0, Math.round(toFiniteNumber(raw.hunt.bestFloor, 0))),
        bestScore: Math.max(0, Math.round(toFiniteNumber(raw.hunt.bestScore, 0))),
        runs: Math.max(0, Math.round(toFiniteNumber(raw.hunt.runs, 0))),
      };
    }

    if (isV1) {
      backfillFromV1(base, raw.totals);
    }

    // Re-check codex backfill in case V1 migration populated byAlgorithm
    for (const [algoId, bucket] of Object.entries(base.byAlgorithm)) {
      if (!algoId || algoId === 'unknown') continue;
      if (bucket && bucket.solves > 0 && !base.codexUnlocked[algoId]) {
        base.codexUnlocked[algoId] = bucket.lastAt > 0 ? bucket.lastAt : 1;
      }
    }

    base.version = SCHEMA_VERSION;
    return base;
  }

  function getAlgoId(maze) {
    if (!maze) return 'unknown';
    if (typeof maze.algorithm === 'string') return maze.algorithm || 'unknown';
    if (isPlainObject(maze.algorithm)) {
      return maze.algorithm.id || maze.algorithm.name || 'unknown';
    }
    return 'unknown';
  }

  function getAlgoName(maze) {
    if (!maze) return 'Unknown';
    if (isPlainObject(maze.algorithm) && maze.algorithm.name) return String(maze.algorithm.name);
    if (typeof maze.algorithm === 'string' && maze.algorithm) return maze.algorithm;
    return 'Unknown';
  }

  function getTopologyId(maze, player) {
    if (maze && typeof maze.topology === 'string' && maze.topology) return maze.topology;
    if (player && typeof player.topology === 'string' && player.topology) return player.topology;
    return 'square';
  }

  function getMazeDimensions(maze) {
    if (!maze) return { width: 0, height: 0, depth: 0, sizeT: 0 };
    if (isPlainObject(maze.hyper4d)) {
      const h = maze.hyper4d;
      return {
        width: Math.max(0, Math.round(toFiniteNumber(h.width, 0))),
        height: Math.max(0, Math.round(toFiniteNumber(h.height, 0))),
        depth: Math.max(0, Math.round(toFiniteNumber(h.depth, 0))),
        sizeT: Math.max(0, Math.round(toFiniteNumber(h.sizeT, 0))),
      };
    }
    if (isPlainObject(maze.cube3d)) {
      const c = maze.cube3d;
      return {
        width: Math.max(0, Math.round(toFiniteNumber(c.width, 0))),
        height: Math.max(0, Math.round(toFiniteNumber(c.height, 0))),
        depth: Math.max(0, Math.round(toFiniteNumber(c.depth, 0))),
        sizeT: 0,
      };
    }
    return {
      width: Math.max(0, Math.round(toFiniteNumber(maze.width, 0))),
      height: Math.max(0, Math.round(toFiniteNumber(maze.height, 0))),
      depth: 0,
      sizeT: 0,
    };
  }

  function computeCellCount(maze) {
    if (!maze) return 0;
    if (isPlainObject(maze.hyper4d)) {
      if (Array.isArray(maze.hyper4d.cells) && maze.hyper4d.cells.length > 0) {
        return maze.hyper4d.cells.length;
      }
      const h = maze.hyper4d;
      return Math.max(0, (Number(h.width) || 0) * (Number(h.height) || 0) * (Number(h.depth) || 0) * (Number(h.sizeT) || 0));
    }
    if (isPlainObject(maze.cube3d)) {
      if (Array.isArray(maze.cube3d.cells) && maze.cube3d.cells.length > 0) {
        return maze.cube3d.cells.length;
      }
      const c = maze.cube3d;
      return Math.max(0, (Number(c.width) || 0) * (Number(c.height) || 0) * (Number(c.depth) || 0));
    }
    if (isPlainObject(maze.poly) && Array.isArray(maze.poly.cells) && maze.poly.cells.length > 0) {
      return maze.poly.cells.length;
    }
    if (Array.isArray(maze.polyCells) && maze.polyCells.length > 0) {
      return maze.polyCells.length;
    }
    if (Number.isFinite(Number(maze.cellCount)) && Number(maze.cellCount) > 0) {
      return Math.round(Number(maze.cellCount));
    }
    const w = Math.max(0, Number(maze.width) || 0);
    const h = Math.max(0, Number(maze.height) || 0);
    if (maze.topology === 'polar' && w > 0) {
      // Polar rings without explicit poly cells fallback approximation
      return Math.max(1, w * w * 4);
    }
    return Math.round(w * h);
  }

  function getDimsString(maze) {
    if (!maze) return '0×0';
    if (isPlainObject(maze.hyper4d)) {
      const h = maze.hyper4d;
      return `${h.width || 0}×${h.height || 0}×${h.depth || 0}×${h.sizeT || 0}`;
    }
    if (isPlainObject(maze.cube3d)) {
      const c = maze.cube3d;
      return `${c.width || 0}×${c.height || 0}×${c.depth || 0}`;
    }
    if (maze.topology === 'polar' && maze.width) {
      return `${maze.width}rings`;
    }
    return `${maze.width || 0}×${maze.height || 0}`;
  }

  function getDimsDisplay(maze) {
    if (!maze) return '0×0';
    if (isPlainObject(maze.hyper4d)) {
      const h = maze.hyper4d;
      return `${h.width || 0}×${h.height || 0}×${h.depth || 0}×${h.sizeT || 0}`;
    }
    if (isPlainObject(maze.cube3d)) {
      const c = maze.cube3d;
      return `${c.width || 0}×${c.height || 0}×${c.depth || 0}`;
    }
    if (maze.topology === 'polar' && maze.width) {
      return `${maze.width} rings`;
    }
    return `${maze.width || 0}×${maze.height || 0}`;
  }

  function getWaystoneTotal(player, summary) {
    if (summary && Number.isFinite(Number(summary.waystonesTotal))) {
      return Math.max(0, Math.round(Number(summary.waystonesTotal)));
    }
    if (player && Array.isArray(player.waystones)) {
      return player.waystones.length;
    }
    return 0;
  }

  function getWaystoneFound(player, summary) {
    if (summary && Number.isFinite(Number(summary.waystonesFound))) {
      return Math.max(0, Math.round(Number(summary.waystonesFound)));
    }
    if (player && Array.isArray(player.waystones)) {
      return player.waystones.filter((w) => w && w.collected).length;
    }
    return 0;
  }

  function getEnemiesDefeated(player, summary) {
    if (summary && Number.isFinite(Number(summary.enemiesDefeated))) {
      return Math.max(0, Math.round(Number(summary.enemiesDefeated)));
    }
    if (player && Number.isFinite(Number(player.enemiesDefeated))) {
      return Math.max(0, Math.round(Number(player.enemiesDefeated)));
    }
    if (player && Array.isArray(player.enemies)) {
      return player.enemies.filter((e) => e && (e.defeated || e.dead || (Number.isFinite(Number(e.hp)) && Number(e.hp) <= 0))).length;
    }
    return 0;
  }

  function getPotionsCollected(player, summary) {
    if (player && Number.isFinite(Number(player.potionsCollected))) {
      return Math.max(0, Math.round(Number(player.potionsCollected)));
    }
    if (summary && Number.isFinite(Number(summary.potionsCollected))) {
      return Math.max(0, Math.round(Number(summary.potionsCollected)));
    }
    if (player && Array.isArray(player.potions)) {
      return player.potions.filter((p) => p && (p.collected || p.used)).length;
    }
    return 0;
  }

  function getPlayerLevel(player, summary) {
    if (summary && Number.isFinite(Number(summary.level))) {
      return Math.max(0, Math.round(Number(summary.level)));
    }
    if (player && Number.isFinite(Number(player.level))) {
      return Math.max(0, Math.round(Number(player.level)));
    }
    return 0;
  }

  function getFogRadius(player) {
    if (!player) return 0;
    const f = Math.round(toFiniteNumber(player.fogRadius, 0));
    return f > 0 ? f : 0;
  }

  function getPlayMode(player) {
    if (!player) return 'explore';
    if (typeof player.playMode === 'string' && player.playMode) return player.playMode;
    if (player.enemiesEnabled) return 'action';
    return 'explore';
  }

  function getTrialRule(player) {
    if (!player) return '';
    return typeof player.trialRule === 'string' ? player.trialRule : '';
  }

  function betterMedal(a, b) {
    const ra = MEDAL_RANK[a] !== undefined ? MEDAL_RANK[a] : 1;
    const rb = MEDAL_RANK[b] !== undefined ? MEDAL_RANK[b] : 1;
    return ra >= rb ? (a || 'completed') : (b || 'completed');
  }

  function formatDuration(ms) {
    const safe = Math.max(0, Math.round(toFiniteNumber(ms, 0)));
    const totalSec = Math.floor(safe / 1000);
    const tenths = Math.floor((safe % 1000) / 100);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (mins > 0) {
      return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
    }
    return `${secs}.${tenths}s`;
  }

  function medalEmoji(medal) {
    switch (medal) {
      case 'gold': return '🥇';
      case 'silver': return '🥈';
      case 'bronze': return '🥉';
      case 'timeout': return '⌛';
      case 'defeated': return '☠';
      default: return '◈';
    }
  }

  function medalLabel(medal) {
    switch (medal) {
      case 'gold': return 'Gold';
      case 'silver': return 'Silver';
      case 'bronze': return 'Bronze';
      case 'timeout': return 'Timed Out';
      case 'defeated': return 'Defeated';
      default: return 'Cleared';
    }
  }

  function parseISODate(dateStr) {
    if (typeof dateStr !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
      return null;
    }
    return dt;
  }

  function formatUTCDate(dt) {
    const y = dt.getUTCFullYear();
    const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }

  function localTodayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }

  function extractRunMetrics(maze, player) {
    const summary = (player && isPlainObject(player.summary)) ? player.summary : null;
    const topology = getTopologyId(maze, player);
    const dimParts = getMazeDimensions(maze);
    const cellCount = computeCellCount(maze);
    const optimalMoves = summary
      ? Math.max(0, Math.round(toFiniteNumber(summary.optimalMoves, 0)))
      : Math.max(0, Math.round(toFiniteNumber(player && player.optimalMoves, 0)));
    const actualMoves = summary
      ? Math.max(0, Math.round(toFiniteNumber(summary.actualMoves, 0)))
      : Math.max(0, Math.round(toFiniteNumber(player && player.moves, 0)));
    const efficiencyPct = summary && Number.isFinite(Number(summary.efficiencyPct))
      ? Math.min(100, Math.max(0, Number(summary.efficiencyPct)))
      : (optimalMoves > 0 && actualMoves > 0 ? Math.min(100, Math.round((1000 * optimalMoves) / Math.max(1, actualMoves)) / 10) : (player && player.solved ? 100 : 0));
    const elapsedMs = summary && Number.isFinite(Number(summary.elapsedMs))
      ? Math.max(0, Math.round(Number(summary.elapsedMs)))
      : Math.max(0, Math.round(toFiniteNumber(player && player.elapsedMs, 0)));
    const hintsUsed = summary && Number.isFinite(Number(summary.hintsUsed))
      ? Math.max(0, Math.round(Number(summary.hintsUsed)))
      : Math.max(0, Math.round(toFiniteNumber(player && player.hintsUsed, 0)));
    const undoCount = summary && Number.isFinite(Number(summary.undoCount))
      ? Math.max(0, Math.round(Number(summary.undoCount)))
      : Math.max(0, Math.round(toFiniteNumber(player && player.undoCount, 0)));
    const backtracks = summary && Number.isFinite(Number(summary.backtracks))
      ? Math.max(0, Math.round(Number(summary.backtracks)))
      : Math.max(0, Math.round(toFiniteNumber(player && player.backtracks, 0)));
    const waystonesTotal = getWaystoneTotal(player, summary);
    const waystonesFound = getWaystoneFound(player, summary);
    const enemiesDefeated = getEnemiesDefeated(player, summary);
    const guardianSlain = Boolean((summary && summary.guardianSlain) || (player && player.guardianSlain));
    const potionsCollected = getPotionsCollected(player, summary);
    const level = getPlayerLevel(player, summary);
    const fogRadius = getFogRadius(player);
    const defeated = Boolean(player && player.defeated);
    const medal = defeated
      ? 'defeated'
      : (summary && typeof summary.medal === 'string' && summary.medal
        ? summary.medal
        : (player && player.timedOut ? 'timeout' : 'completed'));
    const timeout = !defeated && Boolean((player && player.timedOut) || medal === 'timeout');
    const solved = !defeated && !timeout && Boolean(player && player.solved);
    const outcome = defeated ? 'defeated' : (timeout ? 'timeout' : (solved ? 'solved' : 'incomplete'));
    const flawless = summary && typeof summary.flawless === 'boolean'
      ? (solved && summary.flawless)
      : (solved && optimalMoves > 0 && actualMoves <= optimalMoves && hintsUsed === 0 && undoCount === 0);

    return {
      topology,
      dimension: Number(topologyDimension(topology)),
      algorithm: getAlgoId(maze),
      algorithmName: getAlgoName(maze),
      dims: getDimsDisplay(maze),
      width: dimParts.width,
      height: dimParts.height,
      depth: dimParts.depth,
      sizeT: dimParts.sizeT,
      cellCount,
      seed: maze ? maze.seed : 0,
      playMode: getPlayMode(player),
      trialRule: getTrialRule(player),
      optimalMoves,
      actualMoves,
      efficiencyPct,
      elapsedMs,
      hintsUsed,
      undoCount,
      backtracks,
      waystonesTotal,
      waystonesFound,
      enemiesDefeated,
      guardianSlain,
      potionsCollected,
      level,
      fogRadius,
      medal,
      defeated,
      timeout,
      solved,
      outcome,
      flawless,
      par: (summary && isPlainObject(summary.par)) ? summary.par : (player && isPlainObject(player.par) ? player.par : null),
    };
  }

  // ── Profile state & persistence ───────────────────────────────────────────

  let profile = createEmptyProfile();
  let loaded = false;

  function load() {
    const raw = safeStorageGet(STORAGE_KEY);
    if (!raw) {
      profile = createEmptyProfile();
      loaded = true;
      return profile;
    }
    try {
      const parsed = JSON.parse(raw);
      profile = normalizeProfile(parsed);
    } catch (_) {
      profile = createEmptyProfile();
    }
    loaded = true;
    return profile;
  }

  function ensureLoaded() {
    if (!loaded) load();
  }

  function save() {
    ensureLoaded();
    try {
      profile.version = SCHEMA_VERSION;
      if (safeStorageSet(STORAGE_KEY, JSON.stringify(profile))) return true;
      // Quota recovery 1: progressively drop ghost trails from oldest personal bests and retry.
      const entries = Object.values(profile.personalBests)
        .filter((e) => e && Array.isArray(e.ghostTrail) && e.ghostTrail.length > 0)
        .sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
      for (const entry of entries) {
        entry.ghostTrail = [];
        if (safeStorageSet(STORAGE_KEY, JSON.stringify(profile))) return true;
      }
      // Quota recovery 2: trim oldest recentRuns entries and retry.
      while (profile.recentRuns.length > 0) {
        profile.recentRuns.pop();
        if (safeStorageSet(STORAGE_KEY, JSON.stringify(profile))) return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  function reset() {
    profile = createEmptyProfile();
    loaded = true;
    safeStorageRemove(STORAGE_KEY);
    save();
    return profile;
  }

  function exportJSON() {
    ensureLoaded();
    return JSON.stringify(profile, null, 2);
  }

  function importJSON(str) {
    ensureLoaded();
    if (typeof str !== 'string' || !str.trim()) {
      return { ok: false, error: 'Import data is empty.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(str);
    } catch (_) {
      return { ok: false, error: 'Invalid JSON format.' };
    }
    if (!isPlainObject(parsed)) {
      return { ok: false, error: 'Profile root must be a JSON object.' };
    }
    if (parsed.version !== undefined) {
      const ver = Number(parsed.version);
      if (ver !== 1 && ver !== SCHEMA_VERSION) {
        return { ok: false, error: `Unsupported profile version: ${parsed.version}.` };
      }
    }
    const hasKnownKey = (
      'personalBests' in parsed ||
      'dailies' in parsed ||
      'studies' in parsed ||
      'series' in parsed ||
      'atlas' in parsed ||
      'totals' in parsed ||
      'byDimension' in parsed ||
      'byTopology' in parsed ||
      'byAlgorithm' in parsed ||
      'recentRuns' in parsed ||
      'unlockedMilestones' in parsed ||
      'codexUnlocked' in parsed ||
      'hunt' in parsed
    );
    if (!hasKnownKey) {
      return { ok: false, error: 'JSON does not contain recognizable Minotaur profile fields.' };
    }
    profile = normalizeProfile(parsed);
    save();
    return { ok: true };
  }

  // ── Record keys & lookups ─────────────────────────────────────────────────

  function makeRecordKey(maze, player) {
    const topo = getTopologyId(maze, player);
    const algo = getAlgoId(maze);
    const dims = getDimsString(maze);
    const seed = maze && maze.seed !== undefined && maze.seed !== null ? String(maze.seed) : '0';
    const mode = getPlayMode(player);
    const rule = getTrialRule(player) || 'std';
    const summary = (player && isPlainObject(player.summary)) ? player.summary : null;
    const waystones = getWaystoneTotal(player, summary);
    const fog = getFogRadius(player);
    const wide = (player && player.wideCorridors) ? 1 : 0;
    return `${topo}|${algo}|${dims}|s${seed}|${mode}|${rule}|w${waystones}|f${fog}|wd${wide}`;
  }

  function getPersonalBest(key) {
    ensureLoaded();
    if (!key) return null;
    const entry = profile.personalBests[key];
    if (!entry) return null;
    return Object.assign({}, entry, {
      ghostTrail: Array.isArray(entry.ghostTrail) ? entry.ghostTrail.slice() : [],
    });
  }

  function getDailyStatus(dateStr) {
    ensureLoaded();
    if (!dateStr) return null;
    return profile.dailies[dateStr] || null;
  }

  function getDailyStats(referenceDateStr) {
    ensureLoaded();
    const solvedDates = Object.entries(profile.dailies)
      .filter(([d, entry]) => entry && entry.solved && Boolean(parseISODate(d)))
      .map(([d]) => d)
      .sort();

    const totalSolved = solvedDates.length;
    if (totalSolved === 0) {
      return { totalSolved: 0, currentStreak: 0, bestStreak: 0, solvedDates: [] };
    }

    const solvedSet = new Set(solvedDates);
    let bestStreak = 0;
    let run = 0;
    let prevMs = null;
    const dayMs = 86400000;

    for (const d of solvedDates) {
      const dt = parseISODate(d);
      const ms = dt.getTime();
      if (prevMs !== null && ms - prevMs === dayMs) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > bestStreak) bestStreak = run;
      prevMs = ms;
    }

    const refDt = (referenceDateStr && parseISODate(referenceDateStr))
      || parseISODate(formatUTCDate(new Date()))
      || parseISODate(localTodayStr());
    let currentStreak = 0;
    if (refDt) {
      let cursor = new Date(refDt.getTime());
      if (!solvedSet.has(formatUTCDate(cursor))) {
        const yesterday = new Date(cursor.getTime() - dayMs);
        const localToday = parseISODate(localTodayStr());
        if (solvedSet.has(formatUTCDate(yesterday))) {
          cursor = yesterday;
        } else if (localToday && solvedSet.has(formatUTCDate(localToday))) {
          cursor = localToday;
        } else {
          cursor = yesterday;
        }
      }
      while (solvedSet.has(formatUTCDate(cursor))) {
        currentStreak += 1;
        cursor = new Date(cursor.getTime() - dayMs);
      }
    }

    return { totalSolved, currentStreak, bestStreak, solvedDates };
  }

  function getStudyStatus(studyId) {
    ensureLoaded();
    if (!studyId) return null;
    return profile.studies[studyId] || null;
  }

  function getSeriesStatus(seriesId) {
    ensureLoaded();
    if (!seriesId) return null;
    return profile.series[seriesId] || null;
  }

  function getAtlasEntry(topology, algorithm) {
    ensureLoaded();
    if (!topology || !algorithm) return null;
    return profile.atlas[`${topology}::${algorithm}`] || null;
  }

  function getAtlasSummary(topologies, algorithms) {
    ensureLoaded();
    const topos = Array.isArray(topologies) ? topologies : [];
    const algos = Array.isArray(algorithms) ? algorithms : [];
    let solvedCount = 0;
    let flawlessCount = 0;
    let totalPairs = 0;
    const grid = [];

    for (const topo of topos) {
      const topoId = typeof topo === 'string' ? topo : topo.id;
      const topoName = typeof topo === 'string' ? topo : (topo.name || topo.id);
      const dim = (typeof topo === 'object' && topo && topo.dimension) ? topo.dimension : Number(topologyDimension(topoId));
      const isSquare = topoId === 'square';
      const cells = [];

      for (const algo of algos) {
        const algoId = typeof algo === 'string' ? algo : algo.id;
        const algoName = typeof algo === 'string' ? algo : (algo.name || algo.id);
        const gridOnly = typeof algo === 'object' && algo ? Boolean(algo.gridOnly) : false;
        const minDimension = typeof algo === 'object' && algo && Number.isFinite(Number(algo.minDimension)) ? Number(algo.minDimension) : 0;
        const allowedTopologies = typeof algo === 'object' && algo && Array.isArray(algo.allowedTopologies) ? algo.allowedTopologies : null;

        let compatible = true;
        let incompatibleReason = '';
        if (gridOnly && !isSquare) {
          compatible = false;
          incompatibleReason = 'Square grid only';
        } else if (allowedTopologies && allowedTopologies.length > 0 && !allowedTopologies.includes(topoId)) {
          compatible = false;
          if (allowedTopologies.length === 1 && allowedTopologies[0] === 'hyper4d') {
            incompatibleReason = '4D Hypercube only';
          } else {
            const allowedNames = allowedTopologies.map((id) => {
              const found = topos.find((t) => (typeof t === 'string' ? t : t.id) === id);
              return (found && typeof found === 'object' && found.name) ? found.name : id;
            });
            incompatibleReason = `${allowedNames.join(', ')} only`;
          }
        } else if (minDimension > 0 && dim < minDimension) {
          compatible = false;
          if (minDimension === 4) incompatibleReason = '4D only';
          else if (minDimension === 3) incompatibleReason = '3D & 4D only';
          else incompatibleReason = `${minDimension}D+ only`;
        }

        const entry = compatible ? (profile.atlas[`${topoId}::${algoId}`] || null) : null;

        if (compatible) {
          totalPairs += 1;
          if (entry && entry.solves > 0) solvedCount += 1;
          if (entry && entry.flawless > 0) flawlessCount += 1;
        }

        cells.push({
          topology: topoId,
          algorithm: algoId,
          algorithmName: algoName,
          compatible,
          incompatibleReason,
          entry,
        });
      }

      grid.push({
        topology: topoId,
        topologyName: topoName,
        dimension: dim,
        cells,
      });
    }

    return { solvedCount, flawlessCount, totalPairs, grid };
  }

  function listMilestones() {
    ensureLoaded();
    return MILESTONE_DEFS.map((m) => {
      const ts = profile.unlockedMilestones[m.id] || 0;
      return {
        id: m.id,
        title: m.title,
        description: m.description,
        icon: m.icon,
        unlocked: ts > 0,
        unlockedAt: ts || null,
      };
    });
  }

  function unlockMilestone(id, now, newlyUnlocked) {
    if (!MILESTONE_MAP.has(id)) return;
    if (profile.unlockedMilestones[id]) return;
    profile.unlockedMilestones[id] = now;
    const def = MILESTONE_MAP.get(id);
    newlyUnlocked.push({
      id: def.id,
      title: def.title,
      description: def.description,
      icon: def.icon,
      unlocked: true,
      unlockedAt: now,
    });
  }

  function evaluateMilestones(now, newlyUnlocked, runMetrics) {
    const t = profile.totals;
    const atlasEntries = Object.entries(profile.atlas);
    const clearedTopos = new Set();
    const clearedAlgos = new Set();

    for (const [key, entry] of atlasEntries) {
      if (!entry || entry.solves <= 0) continue;
      const sep = key.indexOf('::');
      if (sep < 0) continue;
      const topo = key.slice(0, sep);
      const algo = key.slice(sep + 2);
      clearedTopos.add(topo);
      clearedAlgos.add(algo);
    }

    if (t.solves >= 1) unlockMilestone('first_solve', now, newlyUnlocked);
    if (t.flawless >= 1) unlockMilestone('flawless_first', now, newlyUnlocked);
    if (t.flawless >= 5) unlockMilestone('flawless_five', now, newlyUnlocked);
    if (t.goldMedals >= 1) unlockMilestone('gold_first', now, newlyUnlocked);
    if (t.goldMedals >= 5) unlockMilestone('gold_five', now, newlyUnlocked);
    if (t.waystoneOpt >= 1) unlockMilestone('waystone_opt', now, newlyUnlocked);
    if (t.fogNoHint >= 1) unlockMilestone('fog_no_hint', now, newlyUnlocked);
    if (POLY_2D_SET.every((id) => clearedTopos.has(id))) {
      unlockMilestone('poly_explorer', now, newlyUnlocked);
    }
    for (const topo of clearedTopos) {
      if (TOPO_3D_SET.has(topo)) {
        unlockMilestone('third_dimension', now, newlyUnlocked);
        break;
      }
    }
    for (const topo of clearedTopos) {
      if (TOPO_4D_SET.has(topo)) {
        unlockMilestone('fourth_dimension', now, newlyUnlocked);
        break;
      }
    }
    if (clearedAlgos.size >= 5) unlockMilestone('algo_five', now, newlyUnlocked);
    if (clearedAlgos.size >= 10) unlockMilestone('algo_ten', now, newlyUnlocked);
    if (t.dailies >= 1) unlockMilestone('daily_first', now, newlyUnlocked);
    if (t.seriesCompleted >= 1) unlockMilestone('series_first', now, newlyUnlocked);
    if (t.enemiesDefeated >= 10) unlockMilestone('first_slayer', now, newlyUnlocked);
    if (t.bestWinStreak >= 5 || t.currentWinStreak >= 5) unlockMilestone('streak_five', now, newlyUnlocked);
    if (runMetrics && runMetrics.solved && runMetrics.cellCount >= 1000) {
      unlockMilestone('grand_architect', now, newlyUnlocked);
    } else if (profile.recentRuns.some((r) => r && r.outcome === 'solved' && r.cellCount >= 1000)) {
      unlockMilestone('grand_architect', now, newlyUnlocked);
    }
    if ((runMetrics && runMetrics.guardianSlain) || t.guardiansSlain >= 1) {
      unlockMilestone('guardian_slain', now, newlyUnlocked);
    }
    const codexCount = Object.keys(profile.codexUnlocked).length;
    if (codexCount >= 12) unlockMilestone('codex_half', now, newlyUnlocked);
    if (codexCount >= 24) unlockMilestone('codex_all', now, newlyUnlocked);
  }

  function updateBucketForRun(bucket, m, now) {
    bucket.attempts += 1;
    bucket.totalMs += m.elapsedMs;
    bucket.lastAt = now;
    if (m.solved) {
      bucket.solves += 1;
      if (m.flawless) bucket.flawless += 1;
      if (m.elapsedMs >= 0) {
        bucket.bestMs = bucket.bestMs === 0 ? m.elapsedMs : Math.min(bucket.bestMs, m.elapsedMs);
      }
      if (m.efficiencyPct > 0) {
        bucket.efficiencySum = round1(bucket.efficiencySum + m.efficiencyPct);
        bucket.efficiencySamples += 1;
        bucket.bestEfficiency = Math.max(bucket.bestEfficiency, m.efficiencyPct);
      }
    } else if (m.defeated) {
      bucket.defeats += 1;
    } else if (m.timeout) {
      bucket.timeouts += 1;
    }
  }

  // ── Recording runs ────────────────────────────────────────────────────────

  function recordRun(args) {
    ensureLoaded();
    const { maze, player, ghostTrail, dailyDate, studyId } = args || {};
    const m = extractRunMetrics(maze, player);
    const now = Date.now();
    const key = makeRecordKey(maze, player);
    const newlyUnlocked = [];

    if (m.outcome === 'incomplete') {
      return {
        isNewBest: false,
        prevBestMs: profile.personalBests[key] ? profile.personalBests[key].bestMs : null,
        newMilestones: [],
        newlyUnlockedCodex: null,
        entry: profile.personalBests[key] || null,
      };
    }

    const t = profile.totals;
    const dimKey = String(m.dimension);

    // Ensure buckets exist
    if (!profile.byDimension[dimKey]) profile.byDimension[dimKey] = createEmptyBucket();
    if (!profile.byTopology[m.topology]) profile.byTopology[m.topology] = createEmptyBucket();
    if (!profile.byAlgorithm[m.algorithm]) profile.byAlgorithm[m.algorithm] = createEmptyBucket();

    // Update totals shared by all outcomes (solved, defeated, timeout)
    t.attempts += 1;
    t.totalPlayTimeMs += m.elapsedMs;
    t.totalMoves += m.actualMoves;
    t.totalHintsUsed += m.hintsUsed;
    t.totalUndosUsed += m.undoCount;
    t.totalWaystonesCollected += m.waystonesFound;
    t.totalBacktracks += m.backtracks;
    t.enemiesDefeated += m.enemiesDefeated;
    if (m.guardianSlain) t.guardiansSlain += 1;
    t.potionsCollected += m.potionsCollected;
    if (m.level > t.highestRpgLevel) t.highestRpgLevel = m.level;

    updateBucketForRun(profile.byDimension[dimKey], m, now);
    updateBucketForRun(profile.byTopology[m.topology], m, now);
    updateBucketForRun(profile.byAlgorithm[m.algorithm], m, now);

    // Push newest-first recent run (capped at 50)
    const runEntry = {
      ts: now,
      outcome: m.outcome,
      playMode: m.playMode,
      topology: m.topology,
      dimension: m.dimension,
      algorithm: m.algorithm,
      algorithmName: m.algorithmName,
      dims: m.dims,
      seed: m.seed,
      width: m.width,
      height: m.height,
      depth: m.depth,
      sizeT: m.sizeT,
      elapsedMs: m.elapsedMs,
      moves: m.actualMoves,
      optimalMoves: m.optimalMoves,
      efficiencyPct: m.efficiencyPct,
      medal: m.medal,
      flawless: m.flawless,
      enemiesDefeated: m.enemiesDefeated,
      level: m.level,
      potionsCollected: m.potionsCollected,
      hintsUsed: m.hintsUsed,
      undoCount: m.undoCount,
      waystonesFound: m.waystonesFound,
      waystonesTotal: m.waystonesTotal,
      cellCount: m.cellCount,
    };
    profile.recentRuns.unshift(runEntry);
    if (profile.recentRuns.length > MAX_RECENT_RUNS) {
      profile.recentRuns.length = MAX_RECENT_RUNS;
    }

    if (!m.solved) {
      if (m.defeated) {
        t.defeats += 1;
        if (m.playMode === 'action') t.actionDefeats += 1;
      } else if (m.timeout) {
        t.timeouts += 1;
      }
      t.currentWinStreak = 0;

      if (dailyDate) {
        const prev = profile.dailies[dailyDate] || {
          solved: false,
          bestMs: 0,
          medal: m.timeout ? 'timeout' : 'completed',
          flawless: false,
          efficiencyPct: 0,
          attempts: 0,
          updatedAt: now,
        };
        prev.attempts += 1;
        prev.updatedAt = now;
        profile.dailies[dailyDate] = prev;
      }

      evaluateMilestones(now, newlyUnlocked, m);
      save();
      return {
        isNewBest: false,
        prevBestMs: profile.personalBests[key] ? profile.personalBests[key].bestMs : null,
        newMilestones: newlyUnlocked,
        newlyUnlockedCodex: null,
        entry: profile.personalBests[key] || null,
        key,
      };
    }

    // ── Solved run ──────────────────────────────────────────────────────────
    const prevPB = profile.personalBests[key] || null;
    const prevBestMs = prevPB ? prevPB.bestMs : null;
    const isNewBest = !prevPB || m.elapsedMs < prevPB.bestMs || (prevPB.bestMs === 0 && m.elapsedMs >= 0);
    const isFirstFlawless = m.flawless && (!prevPB || !prevPB.flawless);
    const cleanTrail = sanitizeTrail(ghostTrail);

    const pbEntry = prevPB ? Object.assign({}, prevPB) : {
      bestMs: m.elapsedMs,
      bestMoves: m.actualMoves,
      optimalMoves: m.optimalMoves,
      efficiencyPct: m.efficiencyPct,
      medal: m.medal,
      flawless: m.flawless,
      hintsUsed: m.hintsUsed,
      undoCount: m.undoCount,
      waystonesTotal: m.waystonesTotal,
      updatedAt: now,
      ghostTrail: [],
    };

    if (isNewBest) {
      pbEntry.bestMs = m.elapsedMs;
      pbEntry.bestMoves = m.actualMoves;
      pbEntry.optimalMoves = m.optimalMoves;
      pbEntry.efficiencyPct = Math.max(pbEntry.efficiencyPct || 0, m.efficiencyPct);
      pbEntry.hintsUsed = m.hintsUsed;
      pbEntry.undoCount = m.undoCount;
      pbEntry.waystonesTotal = m.waystonesTotal;
      if (cleanTrail.length > 0) pbEntry.ghostTrail = cleanTrail;
    } else {
      pbEntry.efficiencyPct = Math.max(pbEntry.efficiencyPct || 0, m.efficiencyPct);
      if (m.actualMoves < pbEntry.bestMoves || pbEntry.bestMoves === 0) {
        pbEntry.bestMoves = m.actualMoves;
        if (m.optimalMoves > 0) pbEntry.optimalMoves = m.optimalMoves;
      }
      if (isFirstFlawless && cleanTrail.length > 0) {
        pbEntry.ghostTrail = cleanTrail;
      }
    }
    pbEntry.medal = betterMedal(pbEntry.medal, m.medal);
    pbEntry.flawless = Boolean(pbEntry.flawless || m.flawless);
    pbEntry.updatedAt = now;
    profile.personalBests[key] = pbEntry;

    // Atlas entry
    const atlasKey = `${m.topology}::${m.algorithm}`;
    const prevAtlas = profile.atlas[atlasKey] || {
      solves: 0,
      flawless: 0,
      bestEfficiency: 0,
      bestMs: 0,
      lastAt: now,
    };
    prevAtlas.solves += 1;
    if (m.flawless) prevAtlas.flawless += 1;
    prevAtlas.bestEfficiency = Math.max(prevAtlas.bestEfficiency, m.efficiencyPct);
    prevAtlas.bestMs = prevAtlas.bestMs === 0 ? m.elapsedMs : Math.min(prevAtlas.bestMs, m.elapsedMs);
    prevAtlas.lastAt = now;
    profile.atlas[atlasKey] = prevAtlas;

    // Daily entry
    if (dailyDate) {
      const prevDaily = profile.dailies[dailyDate] || {
        solved: false,
        bestMs: 0,
        medal: 'completed',
        flawless: false,
        efficiencyPct: 0,
        attempts: 0,
        updatedAt: now,
      };
      const wasSolved = prevDaily.solved;
      prevDaily.solved = true;
      prevDaily.attempts += 1;
      prevDaily.bestMs = prevDaily.bestMs === 0 ? m.elapsedMs : Math.min(prevDaily.bestMs, m.elapsedMs);
      prevDaily.medal = betterMedal(prevDaily.medal, m.medal);
      prevDaily.flawless = Boolean(prevDaily.flawless || m.flawless);
      prevDaily.efficiencyPct = Math.max(prevDaily.efficiencyPct, m.efficiencyPct);
      prevDaily.updatedAt = now;
      profile.dailies[dailyDate] = prevDaily;
      if (!wasSolved) {
        t.dailies += 1;
      }
    }

    // Study entry
    if (studyId) {
      const prevStudy = profile.studies[studyId] || {
        solved: false,
        bestMs: 0,
        medal: 'completed',
        flawless: false,
        efficiencyPct: 0,
        updatedAt: now,
      };
      prevStudy.solved = true;
      prevStudy.bestMs = prevStudy.bestMs === 0 ? m.elapsedMs : Math.min(prevStudy.bestMs, m.elapsedMs);
      prevStudy.medal = betterMedal(prevStudy.medal, m.medal);
      prevStudy.flawless = Boolean(prevStudy.flawless || m.flawless);
      prevStudy.efficiencyPct = Math.max(prevStudy.efficiencyPct, m.efficiencyPct);
      prevStudy.updatedAt = now;
      profile.studies[studyId] = prevStudy;
    }

    // Solved totals
    t.solves += 1;
    t.currentWinStreak += 1;
    if (t.currentWinStreak > t.bestWinStreak) t.bestWinStreak = t.currentWinStreak;
    t.totalOptimalMoves += m.optimalMoves;
    if (m.efficiencyPct > 0) {
      t.efficiencySum = round1(t.efficiencySum + m.efficiencyPct);
      t.efficiencySamples += 1;
    }
    if (m.elapsedMs >= 0) {
      if (t.fastestSolveMs === 0 || m.elapsedMs < t.fastestSolveMs) {
        t.fastestSolveMs = m.elapsedMs;
      }
      if (m.elapsedMs > t.longestSolveMs) {
        t.longestSolveMs = m.elapsedMs;
      }
    }
    if (m.flawless) t.flawless += 1;
    if (m.playMode === 'time_trial') {
      t.timeTrials += 1;
      t.timeTrialSolves += 1;
    } else if (m.playMode === 'action') {
      t.actionSolves += 1;
    } else {
      t.exploreSolves += 1;
    }
    if (m.medal === 'gold') t.goldMedals += 1;
    else if (m.medal === 'silver') t.silverMedals += 1;
    else if (m.medal === 'bronze') t.bronzeMedals += 1;
    if (m.waystonesFound >= 2 && m.efficiencyPct >= 98) t.waystoneOpt += 1;
    if (m.fogRadius > 0 && m.hintsUsed === 0) t.fogNoHint += 1;

    // Codex unlock on first solve of an algorithm
    let newlyUnlockedCodex = null;
    if (m.algorithm && m.algorithm !== 'unknown' && !profile.codexUnlocked[m.algorithm]) {
      profile.codexUnlocked[m.algorithm] = now;
      newlyUnlockedCodex = m.algorithm;
    }

    evaluateMilestones(now, newlyUnlocked, m);
    save();

    return {
      isNewBest,
      prevBestMs,
      newMilestones: newlyUnlocked,
      newlyUnlockedCodex,
      entry: pbEntry,
      key,
    };
  }

  function recordSeriesRun(args) {
    ensureLoaded();
    const { seriesId, totalMs, avgEfficiency, medal } = args || {};
    if (!seriesId) return { isNewBest: false, newMilestones: [] };
    const now = Date.now();
    const safeMs = Math.max(0, Math.round(toFiniteNumber(totalMs, 0)));
    const safeEff = Math.min(100, Math.max(0, toFiniteNumber(avgEfficiency, 0)));
    const safeMedal = typeof medal === 'string' && medal ? medal : 'completed';

    const prev = profile.series[seriesId] || null;
    const isNewBest = !prev || prev.bestTotalMs === 0 || safeMs < prev.bestTotalMs;
    const entry = prev ? Object.assign({}, prev) : {
      solved: true,
      bestTotalMs: safeMs,
      avgEfficiency: safeEff,
      medal: safeMedal,
      updatedAt: now,
    };
    entry.solved = true;
    if (isNewBest) {
      entry.bestTotalMs = safeMs;
    }
    entry.avgEfficiency = Math.max(entry.avgEfficiency || 0, safeEff);
    entry.medal = betterMedal(entry.medal, safeMedal);
    entry.updatedAt = now;
    profile.series[seriesId] = entry;

    profile.totals.seriesCompleted += 1;
    const newlyUnlocked = [];
    evaluateMilestones(now, newlyUnlocked, null);
    save();

    return { isNewBest, newMilestones: newlyUnlocked, entry };
  }

  // ── Career stats summary ──────────────────────────────────────────────────

  function getStatsSummary(topologies, algorithms) {
    ensureLoaded();
    const t = Object.assign({}, profile.totals);
    const topoList = Array.isArray(topologies) ? topologies : [];
    const algoList = Array.isArray(algorithms) ? algorithms : [];
    const topoNameMap = new Map();
    const topoDimMap = new Map();
    for (const item of topoList) {
      if (!item) continue;
      const id = typeof item === 'string' ? item : item.id;
      if (!id) continue;
      topoNameMap.set(id, typeof item === 'string' ? item : (item.name || item.id));
      topoDimMap.set(id, (typeof item === 'object' && item.dimension) ? Number(item.dimension) : Number(topologyDimension(id)));
    }
    const algoNameMap = new Map();
    for (const item of algoList) {
      if (!item) continue;
      const id = typeof item === 'string' ? item : item.id;
      if (!id) continue;
      algoNameMap.set(id, typeof item === 'string' ? item : (item.name || item.id));
    }

    const winRate = t.attempts > 0 ? round1((t.solves * 100) / t.attempts) : 0;
    const avgEfficiency = t.efficiencySamples > 0 ? round1(t.efficiencySum / t.efficiencySamples) : 0;
    const weightedEfficiency = (t.totalMoves > 0 && t.totalOptimalMoves > 0)
      ? Math.min(100, round1((t.totalOptimalMoves * 100) / t.totalMoves))
      : avgEfficiency;

    const solvedRecent = profile.recentRuns.filter((r) => r && r.outcome === 'solved');
    let avgSolveMs = 0;
    if (solvedRecent.length > 0) {
      const sumMs = solvedRecent.reduce((acc, r) => acc + (r.elapsedMs || 0), 0);
      avgSolveMs = Math.round(sumMs / solvedRecent.length);
    } else if (t.solves > 0) {
      avgSolveMs = Math.round(t.totalPlayTimeMs / t.solves);
    }

    const topologyRows = Object.entries(profile.byTopology)
      .map(([id, b]) => ({
        id,
        name: topoNameMap.get(id) || id,
        dimension: topoDimMap.get(id) || Number(topologyDimension(id)),
        attempts: b.attempts,
        solves: b.solves,
        defeats: b.defeats,
        timeouts: b.timeouts,
        flawless: b.flawless,
        totalMs: b.totalMs,
        bestMs: b.bestMs,
        avgEfficiency: b.efficiencySamples > 0 ? round1(b.efficiencySum / b.efficiencySamples) : 0,
        bestEfficiency: b.bestEfficiency,
        lastAt: b.lastAt,
      }))
      .sort((a, b) => (b.solves - a.solves) || (b.attempts - a.attempts) || a.name.localeCompare(b.name));

    const algorithmRows = Object.entries(profile.byAlgorithm)
      .map(([id, b]) => ({
        id,
        name: algoNameMap.get(id) || id,
        attempts: b.attempts,
        solves: b.solves,
        defeats: b.defeats,
        timeouts: b.timeouts,
        flawless: b.flawless,
        totalMs: b.totalMs,
        bestMs: b.bestMs,
        avgEfficiency: b.efficiencySamples > 0 ? round1(b.efficiencySum / b.efficiencySamples) : 0,
        bestEfficiency: b.bestEfficiency,
        lastAt: b.lastAt,
      }))
      .sort((a, b) => (b.solves - a.solves) || (b.attempts - a.attempts) || a.name.localeCompare(b.name));

    const favoriteTopology = topologyRows.length > 0 && topologyRows[0].attempts > 0 ? topologyRows[0] : null;
    const favoriteAlgorithm = algorithmRows.length > 0 && algorithmRows[0].attempts > 0 ? algorithmRows[0] : null;

    const modeTotal = Math.max(0, t.exploreSolves + t.timeTrialSolves + t.actionSolves);
    const playStyleBreakdown = [
      {
        id: 'explore',
        label: 'Explore',
        count: t.exploreSolves,
        pct: modeTotal > 0 ? round1((t.exploreSolves * 100) / modeTotal) : 0,
      },
      {
        id: 'time_trial',
        label: 'Time Trial',
        count: t.timeTrialSolves,
        pct: modeTotal > 0 ? round1((t.timeTrialSolves * 100) / modeTotal) : 0,
      },
      {
        id: 'action',
        label: 'Action',
        count: t.actionSolves,
        pct: modeTotal > 0 ? round1((t.actionSolves * 100) / modeTotal) : 0,
      },
    ];

    const dimTotalSolves = ['2', '3', '4'].reduce((acc, d) => acc + ((profile.byDimension[d] && profile.byDimension[d].solves) || 0), 0);
    const dimensionBreakdown = ['2', '3', '4'].map((d) => {
      const b = profile.byDimension[d] || createEmptyBucket();
      return {
        dimension: Number(d),
        label: `${d}D`,
        attempts: b.attempts,
        solves: b.solves,
        defeats: b.defeats,
        timeouts: b.timeouts,
        flawless: b.flawless,
        bestMs: b.bestMs,
        avgEfficiency: b.efficiencySamples > 0 ? round1(b.efficiencySum / b.efficiencySamples) : 0,
        pct: dimTotalSolves > 0 ? round1((b.solves * 100) / dimTotalSolves) : 0,
      };
    });

    const actionAttempts = t.actionSolves + t.actionDefeats;
    const combatSummary = {
      actionSolves: t.actionSolves,
      actionDefeats: t.actionDefeats,
      actionAttempts,
      actionWinRate: actionAttempts > 0 ? round1((t.actionSolves * 100) / actionAttempts) : 0,
      enemiesDefeated: t.enemiesDefeated,
      avgKillsPerRun: actionAttempts > 0 ? round1(t.enemiesDefeated / actionAttempts) : 0,
      highestRpgLevel: t.highestRpgLevel,
      potionsCollected: t.potionsCollected,
    };

    // Last 15 solves in chronological order (oldest -> newest)
    const recentEfficiencyTrend = solvedRecent
      .slice(0, 15)
      .reverse()
      .map((r) => ({
        ts: r.ts,
        topology: r.topology,
        algorithm: r.algorithm,
        algorithmName: r.algorithmName,
        dims: r.dims,
        efficiencyPct: r.efficiencyPct,
        elapsedMs: r.elapsedMs,
        medal: r.medal,
        flawless: r.flawless,
      }));

    return {
      totals: t,
      winRate,
      avgSolveMs,
      avgEfficiency,
      weightedEfficiency,
      favoriteTopology,
      favoriteAlgorithm,
      playStyleBreakdown,
      dimensionBreakdown,
      topologyRows,
      algorithmRows,
      combatSummary,
      recentEfficiencyTrend,
      recentRuns: profile.recentRuns.map((r) => Object.assign({}, r)),
      milestones: listMilestones(),
    };
  }

  // ── Share card ────────────────────────────────────────────────────────────

  function formatShareCard(args) {
    const { maze, player, dailyDate, studyTitle, seriesTitle } = args || {};
    const m = extractRunMetrics(maze, player);
    const lines = [];

    if (seriesTitle) {
      lines.push(`Minotaur • Flow Series: ${seriesTitle}`);
    } else if (dailyDate) {
      lines.push(`Minotaur • Daily Labyrinth (${dailyDate})`);
    } else if (studyTitle) {
      lines.push(`Minotaur • Study: ${studyTitle}`);
    } else {
      lines.push('Minotaur • Labyrinth Cleared');
    }

    lines.push(`${m.topology} • ${m.algorithmName} (${m.dims})`);
    lines.push(`${medalEmoji(m.medal)} ${medalLabel(m.medal)} • ${formatDuration(m.elapsedMs)} • ${m.efficiencyPct.toFixed(1)}% eff`);

    const notes = [];
    if (m.flawless) notes.push('✦ Flawless');
    else if (m.hintsUsed === 0) notes.push('Zero hints');
    if (m.waystonesTotal > 0) notes.push(`◆ ${m.waystonesFound}/${m.waystonesTotal} Waystones`);
    if (m.fogRadius > 0) notes.push('◉ Lantern Fog');
    if (m.undoCount > 0) notes.push(`${m.undoCount} undo`);
    if (notes.length > 0) {
      lines.push(notes.join(' • '));
    }

    return lines.join('\n');
  }

  // ── Ghost interpolation ───────────────────────────────────────────────────

  function interpolateGhost(ghostTrail, elapsedMs) {
    if (!Array.isArray(ghostTrail) || ghostTrail.length === 0) return null;
    const t = Math.max(0, toFiniteNumber(elapsedMs, 0));
    const first = ghostTrail[0];
    const last = ghostTrail[ghostTrail.length - 1];
    const totalDuration = Math.max(1, toFiniteNumber(last.t, 0) - toFiniteNumber(first.t, 0));

    if (ghostTrail.length === 1 || t <= toFiniteNumber(first.t, 0)) {
      return {
        x: first.x !== undefined ? Number(first.x) : undefined,
        y: first.y !== undefined ? Number(first.y) : undefined,
        cell: first.cell !== undefined ? Number(first.cell) : undefined,
        progress: 0,
      };
    }

    if (t >= toFiniteNumber(last.t, 0)) {
      return {
        x: last.x !== undefined ? Number(last.x) : undefined,
        y: last.y !== undefined ? Number(last.y) : undefined,
        cell: last.cell !== undefined ? Number(last.cell) : undefined,
        progress: 1,
      };
    }

    let lo = 0;
    let hi = ghostTrail.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (toFiniteNumber(ghostTrail[mid].t, 0) <= t) lo = mid;
      else hi = mid;
    }

    const a = ghostTrail[lo];
    const b = ghostTrail[hi];
    const ta = toFiniteNumber(a.t, 0);
    const tb = toFiniteNumber(b.t, 0);
    const alpha = tb > ta ? (t - ta) / (tb - ta) : 0;
    const progress = Math.min(1, Math.max(0, (t - toFiniteNumber(first.t, 0)) / totalDuration));

    const out = { progress };
    if (a.x !== undefined && b.x !== undefined) {
      out.x = Number(a.x) + (Number(b.x) - Number(a.x)) * alpha;
    } else if (a.x !== undefined) {
      out.x = Number(a.x);
    }
    if (a.y !== undefined && b.y !== undefined) {
      out.y = Number(a.y) + (Number(b.y) - Number(a.y)) * alpha;
    } else if (a.y !== undefined) {
      out.y = Number(a.y);
    }
    if (a.cell !== undefined) {
      out.cell = Number(a.cell);
    } else if (b.cell !== undefined) {
      out.cell = Number(b.cell);
    }
    return out;
  }

  function interpolateParGhost(maze, player, elapsedMs) {
    if (!maze && !player) return null;
    const summary = (player && isPlainObject(player.summary)) ? player.summary : null;
    const par = (player && isPlainObject(player.par))
      ? player.par
      : (summary && isPlainObject(summary.par) ? summary.par : null);
    const goldMs = par ? toFiniteNumber(par.goldMs, 0) : 0;
    if (goldMs <= 0) return null;

    const progress = Math.min(1, Math.max(0, toFiniteNumber(elapsedMs, 0) / goldMs));

    const path2d = (summary && Array.isArray(summary.optimalTourPath) && summary.optimalTourPath.length > 0)
      ? summary.optimalTourPath
      : (player && Array.isArray(player.optimalTourPath) && player.optimalTourPath.length > 0)
        ? player.optimalTourPath
        : (maze && Array.isArray(maze.optimalPath) && maze.optimalPath.length > 0 ? maze.optimalPath : null);

    if (path2d) {
      if (path2d.length === 1) {
        return { x: Number(path2d[0].x), y: Number(path2d[0].y), progress };
      }
      const fIdx = progress * (path2d.length - 1);
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(path2d.length - 1, i0 + 1);
      const alpha = fIdx - i0;
      const a = path2d[i0];
      const b = path2d[i1];
      return {
        x: Number(a.x) + (Number(b.x) - Number(a.x)) * alpha,
        y: Number(a.y) + (Number(b.y) - Number(a.y)) * alpha,
        progress,
      };
    }

    const cells = (summary && Array.isArray(summary.optimalTourCells) && summary.optimalTourCells.length > 0)
      ? summary.optimalTourCells
      : (player && Array.isArray(player.optimalTourCells) && player.optimalTourCells.length > 0)
        ? player.optimalTourCells
        : (maze && Array.isArray(maze.optimalCells) && maze.optimalCells.length > 0 ? maze.optimalCells : null);

    if (cells) {
      const idx = Math.min(cells.length - 1, Math.max(0, Math.round(progress * (cells.length - 1))));
      return { cell: Number(cells[idx]), progress };
    }

    return null;
  }

  function isCodexUnlocked(id) {
    ensureLoaded();
    if (!id) return false;
    return Boolean(profile.codexUnlocked[id]);
  }

  function getCodexUnlockedMap() {
    ensureLoaded();
    return Object.assign({}, profile.codexUnlocked);
  }

  function getCodexCount() {
    ensureLoaded();
    return Object.keys(profile.codexUnlocked).length;
  }

  function recordHuntRun(floor, score) {
    ensureLoaded();
    const safeFloor = Math.max(0, Math.round(toFiniteNumber(floor, 0)));
    const safeScore = Math.max(0, Math.round(toFiniteNumber(score, 0)));
    if (!isPlainObject(profile.hunt)) {
      profile.hunt = { bestFloor: 0, bestScore: 0, runs: 0 };
    }
    const prevBestFloor = profile.hunt.bestFloor;
    const prevBestScore = profile.hunt.bestScore;
    profile.hunt.runs += 1;
    if (safeFloor > profile.hunt.bestFloor) profile.hunt.bestFloor = safeFloor;
    if (safeScore > profile.hunt.bestScore) profile.hunt.bestScore = safeScore;
    save();
    return {
      bestFloor: profile.hunt.bestFloor,
      bestScore: profile.hunt.bestScore,
      runs: profile.hunt.runs,
      isNewBestFloor: safeFloor > prevBestFloor,
      isNewBestScore: safeScore > prevBestScore,
    };
  }

  function getHuntStats() {
    ensureLoaded();
    if (!isPlainObject(profile.hunt)) {
      profile.hunt = { bestFloor: 0, bestScore: 0, runs: 0 };
    }
    return {
      bestFloor: profile.hunt.bestFloor,
      bestScore: profile.hunt.bestScore,
      runs: profile.hunt.runs,
    };
  }

  // Initialize on script load
  load();

  global.MinotaurProfile = {
    STORAGE_KEY,
    SCHEMA_VERSION,
    load,
    save,
    reset,
    exportJSON,
    importJSON,
    makeRecordKey,
    getPersonalBest,
    recordRun,
    recordSeriesRun,
    getDailyStatus,
    getDailyStats,
    getStudyStatus,
    getSeriesStatus,
    getAtlasEntry,
    getAtlasSummary,
    getStatsSummary,
    listMilestones,
    isCodexUnlocked,
    getCodexUnlockedMap,
    getCodexCount,
    recordHuntRun,
    getHuntStats,
    formatShareCard,
    interpolateGhost,
    interpolateParGhost,
    getTotals: function () {
      ensureLoaded();
      return Object.assign({}, profile.totals);
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
