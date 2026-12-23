(() => {
  'use strict';

  // Wall bitmask flags matching internal/maze/grid.go
  const WALL_NORTH = 1 << 0;
  const WALL_EAST  = 1 << 1;
  const WALL_SOUTH = 1 << 2;
  const WALL_WEST  = 1 << 3;

  // CellState numeric codes matching internal/maze/step.go
  const STATE_UNVISITED = 0;
  const STATE_VISITED   = 1;
  const STATE_FRONTIER  = 2;
  const STATE_WALK      = 3;
  const STATE_ACTIVESET = 4;
  const STATE_HUNT      = 5;
  const STATE_FINALIZED = 6;

  const THEME_STORAGE_KEY = 'minotaur.theme';
  const DEFAULT_THEME = 'amber';

  const THEMES = [
    {
      id: 'amber',
      name: 'Obsidian Amber',
      description: 'Charcoal surfaces with warm gold accents and ivory walls',
      swatches: ['#111113', '#222227', '#f59e0b', '#ece6d8'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#141417',
        [STATE_VISITED]:   '#262420',
        [STATE_FRONTIER]:  'rgba(56, 189, 248, 0.50)',
        [STATE_WALK]:      'rgba(251, 191, 36, 0.54)',
        [STATE_ACTIVESET]: 'rgba(45, 212, 191, 0.34)',
        [STATE_HUNT]:      'rgba(45, 212, 191, 0.58)',
        [STATE_FINALIZED]: '#1e1d1a',
      },
      wall: '#ece6d8',
      weaveUnder: '#09090b',
      weaveOver: '#333029',
      laneLine: 'rgba(212, 212, 216, 0.08)',
      active: '#f59e0b',
      erase: '#fb7185',
      highlightDefault: 'rgba(245, 158, 11, 0.24)',
      highlightHunt: 'rgba(45, 212, 191, 0.20)',
      highlightErase: 'rgba(251, 113, 133, 0.55)',
      highlightPolyHunt: 'rgba(45, 212, 191, 0.45)',
      highlightPolyErase: 'rgba(251, 113, 133, 0.65)',
      hoverFill: 'rgba(245, 158, 11, 0.24)',
      hoverStroke: 'rgba(245, 158, 11, 0.85)',
      chevronDefault: '#fcd34d',
      hpBarBg: 'rgba(17, 17, 19, 0.94)',
      hpBarBorder: 'rgba(228, 228, 231, 0.72)',
      playerLevelText: '#111113',
    },
    {
      id: 'forest',
      name: 'Forest Canopy',
      description: 'Deep pine tones with emerald highlights and sage walls',
      swatches: ['#0b1410', '#182b23', '#34d399', '#d6eee1'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#0d1813',
        [STATE_VISITED]:   '#1b3429',
        [STATE_FRONTIER]:  'rgba(245, 158, 11, 0.55)',
        [STATE_WALK]:      'rgba(163, 230, 53, 0.52)',
        [STATE_ACTIVESET]: 'rgba(45, 212, 191, 0.34)',
        [STATE_HUNT]:      'rgba(45, 212, 191, 0.58)',
        [STATE_FINALIZED]: '#152a21',
      },
      wall: '#d6eee1',
      weaveUnder: '#060d0a',
      weaveOver: '#244537',
      laneLine: 'rgba(197, 224, 210, 0.09)',
      active: '#34d399',
      erase: '#fb7185',
      highlightDefault: 'rgba(52, 211, 153, 0.24)',
      highlightHunt: 'rgba(45, 212, 191, 0.20)',
      highlightErase: 'rgba(251, 113, 133, 0.55)',
      highlightPolyHunt: 'rgba(45, 212, 191, 0.45)',
      highlightPolyErase: 'rgba(251, 113, 133, 0.65)',
      hoverFill: 'rgba(52, 211, 153, 0.24)',
      hoverStroke: 'rgba(52, 211, 153, 0.85)',
      chevronDefault: '#6ee7b7',
      hpBarBg: 'rgba(11, 20, 16, 0.94)',
      hpBarBorder: 'rgba(214, 238, 225, 0.72)',
      playerLevelText: '#0b1410',
    },
    {
      id: 'parchment',
      name: 'Warm Parchment',
      description: 'Light editorial paper palette with terracotta accents and ink walls',
      swatches: ['#efe9dc', '#fffdf8', '#c2410c', '#2c241b'],
      isLight: true,
      stateColors: {
        [STATE_UNVISITED]: '#e2d9c8',
        [STATE_VISITED]:   '#fbf8f1',
        [STATE_FRONTIER]:  'rgba(14, 165, 233, 0.38)',
        [STATE_WALK]:      'rgba(217, 119, 6, 0.40)',
        [STATE_ACTIVESET]: 'rgba(13, 148, 136, 0.22)',
        [STATE_HUNT]:      'rgba(13, 148, 136, 0.38)',
        [STATE_FINALIZED]: '#f5efe2',
      },
      wall: '#2c241b',
      weaveUnder: '#cfc3ae',
      weaveOver: '#fffdf8',
      laneLine: 'rgba(44, 36, 27, 0.10)',
      active: '#c2410c',
      erase: '#e11d48',
      highlightDefault: 'rgba(194, 65, 12, 0.20)',
      highlightHunt: 'rgba(13, 148, 136, 0.18)',
      highlightErase: 'rgba(225, 29, 72, 0.42)',
      highlightPolyHunt: 'rgba(13, 148, 136, 0.34)',
      highlightPolyErase: 'rgba(225, 29, 72, 0.50)',
      hoverFill: 'rgba(194, 65, 12, 0.18)',
      hoverStroke: 'rgba(194, 65, 12, 0.85)',
      chevronDefault: '#c2410c',
      hpBarBg: 'rgba(35, 30, 24, 0.88)',
      hpBarBorder: 'rgba(255, 253, 248, 0.85)',
      playerLevelText: '#ffffff',
    },
    {
      id: 'crimson',
      name: 'Crimson Forge',
      description: 'Volcanic charcoal with ember-crimson highlights and warm walls',
      swatches: ['#130d0f', '#261a1e', '#f43f5e', '#f3dfe3'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#170f12',
        [STATE_VISITED]:   '#2f1d22',
        [STATE_FRONTIER]:  'rgba(250, 204, 21, 0.52)',
        [STATE_WALK]:      'rgba(251, 146, 60, 0.56)',
        [STATE_ACTIVESET]: 'rgba(45, 212, 191, 0.32)',
        [STATE_HUNT]:      'rgba(45, 212, 191, 0.56)',
        [STATE_FINALIZED]: '#26171c',
      },
      wall: '#f3dfe3',
      weaveUnder: '#0a0607',
      weaveOver: '#40272e',
      laneLine: 'rgba(243, 223, 227, 0.09)',
      active: '#fb7185',
      erase: '#f43f5e',
      highlightDefault: 'rgba(244, 63, 94, 0.24)',
      highlightHunt: 'rgba(45, 212, 191, 0.20)',
      highlightErase: 'rgba(244, 63, 94, 0.55)',
      highlightPolyHunt: 'rgba(45, 212, 191, 0.45)',
      highlightPolyErase: 'rgba(244, 63, 94, 0.65)',
      hoverFill: 'rgba(244, 63, 94, 0.24)',
      hoverStroke: 'rgba(244, 63, 94, 0.85)',
      chevronDefault: '#fda4af',
      hpBarBg: 'rgba(19, 13, 15, 0.94)',
      hpBarBorder: 'rgba(243, 223, 227, 0.72)',
      playerLevelText: '#130d0f',
    },
    {
      id: 'slate',
      name: 'Midnight Slate',
      description: 'Original Minotaur deep navy palette with sky-blue highlights',
      swatches: ['#0c111b', '#1a2438', '#38bdf8', '#dbe7f7'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#101726',
        [STATE_VISITED]:   '#1c3048',
        [STATE_FRONTIER]:  'rgba(245, 158, 11, 0.55)',
        [STATE_WALK]:      'rgba(167, 139, 250, 0.62)',
        [STATE_ACTIVESET]: 'rgba(45, 212, 191, 0.36)',
        [STATE_HUNT]:      'rgba(45, 212, 191, 0.60)',
        [STATE_FINALIZED]: '#17273c',
      },
      wall: '#dbe7f7',
      weaveUnder: '#070b12',
      weaveOver: '#253c59',
      laneLine: 'rgba(148, 163, 184, 0.09)',
      active: '#38bdf8',
      erase: '#fb7185',
      highlightDefault: 'rgba(56, 189, 248, 0.24)',
      highlightHunt: 'rgba(45, 212, 191, 0.20)',
      highlightErase: 'rgba(251, 113, 133, 0.55)',
      highlightPolyHunt: 'rgba(45, 212, 191, 0.45)',
      highlightPolyErase: 'rgba(251, 113, 133, 0.65)',
      hoverFill: 'rgba(56, 189, 248, 0.24)',
      hoverStroke: 'rgba(56, 189, 248, 0.85)',
      chevronDefault: '#7dd3fc',
      hpBarBg: 'rgba(12, 17, 27, 0.94)',
      hpBarBorder: 'rgba(226, 232, 240, 0.72)',
      playerLevelText: '#0c111b',
    },
  ];

  const THEME_MAP = Object.fromEntries(THEMES.map((t) => [t.id, t]));

  const OPPOSITE = {
    [WALL_NORTH]: WALL_SOUTH,
    [WALL_EAST]:  WALL_WEST,
    [WALL_SOUTH]: WALL_NORTH,
    [WALL_WEST]:  WALL_EAST,
  };

  const KEY_TO_DIR = {
    ArrowUp: 'north',
    ArrowDown: 'south',
    ArrowLeft: 'west',
    ArrowRight: 'east',
    KeyW: 'north',
    KeyS: 'south',
    KeyA: 'west',
    KeyD: 'east',
  };

  // Application state
  const state = {
    topologies: [],
    algorithms: [],
    topology: 'square',
    mode: 'timed', // 'timed' | 'stepwise' | 'instant'
    durationSec: 3.0,
    sessionId: null,
    maze: null,
    stepIndex: 0,       // Number of steps applied (0..steps.length)
    walls: null,        // Square grid: Uint8Array wall bitmasks
    weave: null,        // Square grid: Uint8Array weave bridge modes (0, 1=NS over, 2=EW over)
    edgeOpen: null,     // Poly graph: Uint8Array open flags per edgeId
    cellStates: null,   // Current Uint8Array visual cell states
    activeCell: null,   // Square: {x,y} | Poly: integer cellId
    highlightCells: [], // Square: [{x,y}] | Poly: [cellId]
    polyTransform: null,// { scale, offX, offY } for click-to-move hit testing
    polyAdj: null,      // Adjacency list built once per polygonal maze
    polyOpenExits: [],  // Clockwise-sorted open exits for current poly cell
    hoverTargetCell: -1,// Polygon cell highlighted while hovering a compass button
    compassSig: '',     // Change key to avoid rebuilding compass DOM on timer ticks
    lastStepKind: null,
    isPlaying: false,
    rafId: null,
    animStartMs: 0,
    animStartStep: 0,
    showSolution: false,
    showHeatmap: false,
    player: { active: false, topology: 'square', pos: { x: 0, y: 0 }, posCell: 0, startCell: 0, goalCell: 0, visitedCells: [], moves: 0, visited: [], enemies: [], potions: [], solved: false, defeated: false, enemiesEnabled: false, rpgEnabled: false, wideCorridors: false, playScale: 1, optimalMoves: 0, hp: 0, maxHp: 0, level: 0, xp: 0, xpToNext: 0, attack: 0, lastEvent: '', elapsedMs: 0 },
    bump: null,         // { dir, untilMs }
    combatFlash: null,  // { kind: 'combat'|'levelup', untilMs }
    moveQueue: [],
    moving: false,
    hudTimerId: null,
    theme: DEFAULT_THEME,
    settingsOpen: false,
  };

  // DOM references
  const el = {
    topologySelect:  document.getElementById('topology-select'),
    topologyDesc:    document.getElementById('topology-desc'),
    algoSelect:      document.getElementById('algo-select'),
    algoCategory:    document.getElementById('algo-category'),
    algoTime:        document.getElementById('algo-time'),
    algoSpace:       document.getElementById('algo-space'),
    algoHow:         document.getElementById('algo-how'),
    algoBias:        document.getElementById('algo-bias'),
    widthLabel:      document.getElementById('width-label'),
    widthInput:      document.getElementById('width-input'),
    widthVal:        document.getElementById('width-val'),
    heightGroup:     document.getElementById('height-group'),
    heightInput:     document.getElementById('height-input'),
    heightVal:       document.getElementById('height-val'),
    seedInput:       document.getElementById('seed-input'),
    randomSeedBtn:   document.getElementById('random-seed-btn'),
    modeButtons:     Array.from(document.querySelectorAll('.seg-btn')),
    timedControls:   document.getElementById('timed-controls'),
    stepControls:    document.getElementById('step-controls'),
    durationInput:   document.getElementById('duration-input'),
    durationVal:     document.getElementById('duration-val'),
    presetButtons:   Array.from(document.querySelectorAll('.preset-btn')),
    stepStartBtn:    document.getElementById('step-start-btn'),
    stepPrevBtn:     document.getElementById('step-prev-btn'),
    stepNextBtn:     document.getElementById('step-next-btn'),
    stepEndBtn:      document.getElementById('step-end-btn'),
    stepSizeSelect:  document.getElementById('step-size-select'),
    generateBtn:     document.getElementById('generate-btn'),
    playPauseBtn:    document.getElementById('play-pause-btn'),
    scrubber:        document.getElementById('step-scrubber'),
    stepCounter:     document.getElementById('step-counter'),
    deadendCounter:  document.getElementById('deadend-counter'),
    overlaySolution: document.getElementById('overlay-solution'),
    overlayHeatmap:  document.getElementById('overlay-heatmap'),
    optWideRow:      document.getElementById('opt-wide-row'),
    optWide:         document.getElementById('opt-wide'),
    optEnemies:      document.getElementById('opt-enemies'),
    optRpgRow:       document.getElementById('opt-rpg-row'),
    optRpg:          document.getElementById('opt-rpg'),
    spawnBtn:        document.getElementById('spawn-btn'),
    despawnBtn:      document.getElementById('despawn-btn'),
    playerHud:       document.getElementById('player-hud'),
    hudPos:          document.getElementById('hud-pos'),
    hudMoves:        document.getElementById('hud-moves'),
    hudOptimal:      document.getElementById('hud-optimal'),
    hudTime:         document.getElementById('hud-time'),
    rpgHud:          document.getElementById('rpg-hud'),
    hudHpText:       document.getElementById('hud-hp-text'),
    hudHpFill:       document.getElementById('hud-hp-fill'),
    hudLevelText:    document.getElementById('hud-level-text'),
    hudXpText:       document.getElementById('hud-xp-text'),
    hudXpFill:       document.getElementById('hud-xp-fill'),
    victoryBanner:   document.getElementById('victory-banner'),
    defeatBanner:    document.getElementById('defeat-banner'),
    playerKeyHint:   document.getElementById('player-key-hint'),
    polyCompassPanel: document.getElementById('poly-compass-panel'),
    compassCellBadge: document.getElementById('compass-cell-badge'),
    compassDial:     document.getElementById('compass-dial'),
    compassExitList: document.getElementById('compass-exit-list'),
    statusPill:      document.getElementById('status-pill'),
    statusTitle:     document.getElementById('status-title'),
    viewportVitals:  document.getElementById('viewport-vitals'),
    vitalsLevel:     document.getElementById('vitals-level'),
    vitalsHpFill:    document.getElementById('vitals-hp-fill'),
    vitalsHpText:    document.getElementById('vitals-hp-text'),
    vitalsXpFill:    document.getElementById('vitals-xp-fill'),
    vitalsXpText:    document.getElementById('vitals-xp-text'),
    vitalsPotions:   document.getElementById('vitals-potions'),
    narrationText:   document.getElementById('narration-text'),
    canvasContainer: document.getElementById('canvas-container'),
    canvas:          document.getElementById('maze-canvas'),
    settingsBtn:     document.getElementById('settings-btn'),
    settingsModal:   document.getElementById('settings-modal'),
    settingsCloseBtn: document.getElementById('settings-close-btn'),
    themeList:       document.getElementById('theme-list'),
  };

  const ctx = el.canvas.getContext('2d');

  // --- Theme & Settings Management ---

  function getTheme() {
    return THEME_MAP[state.theme] || THEME_MAP[DEFAULT_THEME];
  }

  function loadSavedTheme() {
    let saved = DEFAULT_THEME;
    try {
      const val = localStorage.getItem(THEME_STORAGE_KEY);
      if (val && THEME_MAP[val]) saved = val;
    } catch {
      // Ignore storage errors (e.g. restricted browsing contexts).
    }
    applyTheme(saved, false);
  }

  function applyTheme(themeId, persist = true) {
    const chosen = THEME_MAP[themeId] ? themeId : DEFAULT_THEME;
    state.theme = chosen;
    document.documentElement.dataset.theme = chosen;

    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, chosen);
      } catch {
        // Ignore storage write errors.
      }
    }

    if (el.themeList) {
      for (const card of el.themeList.querySelectorAll('.theme-card')) {
        const active = card.dataset.themeId === chosen;
        card.classList.toggle('active', active);
        card.setAttribute('aria-checked', String(active));
      }
    }

    if (state.maze) {
      render();
    }
  }

  function renderThemeOptions() {
    if (!el.themeList) return;
    el.themeList.innerHTML = '';
    for (const t of THEMES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-card';
      btn.dataset.themeId = t.id;
      btn.setAttribute('role', 'radio');
      const isActive = t.id === state.theme;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-checked', String(isActive));

      const swatchesHtml = t.swatches
        .map((hex) => `<span class="theme-swatch-dot" style="background:${hex}"></span>`)
        .join('');

      btn.innerHTML = `
        <span class="theme-swatches" aria-hidden="true">${swatchesHtml}</span>
        <span class="theme-meta">
          <span class="theme-name">${t.name}</span>
          <span class="theme-desc">${t.description}</span>
        </span>
        <span class="theme-check">Active</span>
      `;
      btn.addEventListener('click', () => applyTheme(t.id, true));
      el.themeList.appendChild(btn);
    }
  }

  function openSettings() {
    state.settingsOpen = true;
    el.settingsModal.classList.remove('hidden');
    el.settingsBtn.setAttribute('aria-expanded', 'true');
    const activeCard = el.themeList.querySelector('.theme-card.active') || el.settingsCloseBtn;
    if (activeCard) activeCard.focus();
  }

  function closeSettings() {
    state.settingsOpen = false;
    el.settingsModal.classList.add('hidden');
    el.settingsBtn.setAttribute('aria-expanded', 'false');
    el.settingsBtn.focus();
  }

  // --- Initialization ---

  async function init() {
    loadSavedTheme();
    renderThemeOptions();
    bindEvents();
    try {
      const [topoResp, algoResp] = await Promise.all([
        fetch('/api/topologies'),
        fetch('/api/algorithms'),
      ]);
      if (!topoResp.ok) throw new Error(`topologies HTTP ${topoResp.status}`);
      if (!algoResp.ok) throw new Error(`algorithms HTTP ${algoResp.status}`);
      state.topologies = await topoResp.json();
      state.algorithms = await algoResp.json();
      populateTopologies();
      populateAlgorithms();
      applyTopologyControls();
      await generateMaze();
    } catch (err) {
      el.narrationText.textContent = `Failed to load data: ${err.message}`;
    }
  }

  function populateTopologies() {
    el.topologySelect.innerHTML = '';
    for (const topo of state.topologies) {
      const opt = document.createElement('option');
      opt.value = topo.id;
      opt.textContent = topo.name;
      el.topologySelect.appendChild(opt);
    }
    el.topologySelect.value = state.topology;
  }

  function currentTopologyInfo() {
    return state.topologies.find((t) => t.id === state.topology) || null;
  }

  function applyTopologyControls() {
    const topo = currentTopologyInfo();
    if (!topo) return;
    el.topologyDesc.textContent = topo.description;

    el.widthInput.min = String(topo.minWidth);
    el.widthInput.max = String(topo.maxWidth);
    el.widthInput.value = String(topo.defaultWidth);
    el.widthVal.textContent = String(topo.defaultWidth);

    if (topo.singleDim) {
      el.widthLabel.textContent = 'Rings';
      el.heightGroup.classList.add('hidden');
    } else {
      el.widthLabel.textContent = 'Width';
      el.heightGroup.classList.remove('hidden');
      el.heightInput.min = String(topo.minHeight);
      el.heightInput.max = String(topo.maxHeight);
      el.heightInput.value = String(topo.defaultHeight);
      el.heightVal.textContent = String(topo.defaultHeight);
    }

    const isSquare = state.topology === 'square';
    for (const opt of el.algoSelect.options) {
      const algo = state.algorithms.find((a) => a.id === opt.value);
      opt.disabled = !isSquare && Boolean(algo && algo.gridOnly);
    }
    const selectedAlgo = state.algorithms.find((a) => a.id === el.algoSelect.value);
    if (!isSquare && selectedAlgo && selectedAlgo.gridOnly) {
      el.algoSelect.value = 'dfs';
    }
    updateAlgoCard();

    const activeAlgo = state.algorithms.find((a) => a.id === el.algoSelect.value);
    const disableWide = !isSquare || Boolean(activeAlgo && activeAlgo.weave);
    el.optWide.disabled = disableWide;
    el.optWideRow.classList.toggle('disabled', disableWide);
  }

  function populateAlgorithms() {
    el.algoSelect.innerHTML = '';
    for (const algo of state.algorithms) {
      const opt = document.createElement('option');
      opt.value = algo.id;
      opt.textContent = algo.name;
      el.algoSelect.appendChild(opt);
    }
    updateAlgoCard();
  }

  function updateAlgoCard() {
    const algo = state.algorithms.find((a) => a.id === el.algoSelect.value);
    if (!algo) return;
    el.algoCategory.textContent = algo.category;
    el.algoTime.textContent = `Time: ${algo.timeComplexity}`;
    el.algoSpace.textContent = `Space: ${algo.spaceComplexity}`;
    el.algoHow.textContent = algo.howItWorks;
    el.algoBias.textContent = algo.biasAndTexture;
  }

  function bindEvents() {
    el.topologySelect.addEventListener('change', () => {
      state.topology = el.topologySelect.value;
      applyTopologyControls();
      generateMaze();
    });

    el.algoSelect.addEventListener('change', () => {
      applyTopologyControls();
      generateMaze();
    });

    el.canvas.addEventListener('click', handleCanvasClick);

    el.widthInput.addEventListener('input', () => {
      el.widthVal.textContent = el.widthInput.value;
    });
    el.heightInput.addEventListener('input', () => {
      el.heightVal.textContent = el.heightInput.value;
    });

    el.randomSeedBtn.addEventListener('click', () => {
      el.seedInput.value = String(Math.floor(Math.random() * 9_000_000_000) + 1);
      generateMaze();
    });

    for (const btn of el.modeButtons) {
      btn.addEventListener('click', () => setMode(btn.dataset.mode));
    }

    el.durationInput.addEventListener('input', () => {
      state.durationSec = parseFloat(el.durationInput.value);
      el.durationVal.textContent = `${state.durationSec.toFixed(1)}s`;
      syncPresetButtons();
    });

    for (const btn of el.presetButtons) {
      btn.addEventListener('click', () => {
        const dur = parseFloat(btn.dataset.dur);
        state.durationSec = dur;
        el.durationInput.value = String(dur);
        el.durationVal.textContent = `${dur.toFixed(1)}s`;
        syncPresetButtons();
      });
    }

    el.generateBtn.addEventListener('click', () => generateMaze());
    el.playPauseBtn.addEventListener('click', () => togglePlayPause());

    el.stepStartBtn.addEventListener('click', () => jumpToStep(0));
    el.stepPrevBtn.addEventListener('click', () => stepBy(-getStepSize()));
    el.stepNextBtn.addEventListener('click', () => stepBy(getStepSize()));
    el.stepEndBtn.addEventListener('click', () => jumpToStep(totalSteps()));

    el.scrubber.addEventListener('input', () => {
      stopAnimation();
      applyStepsUpTo(parseInt(el.scrubber.value, 10));
      updateUI();
      render();
    });

    el.overlaySolution.addEventListener('change', () => {
      state.showSolution = el.overlaySolution.checked;
      render();
    });
    el.overlayHeatmap.addEventListener('change', () => {
      state.showHeatmap = el.overlayHeatmap.checked;
      render();
    });

    el.spawnBtn.addEventListener('click', () => spawnPlayer());
    el.despawnBtn.addEventListener('click', () => despawnPlayer());
    el.optWide.addEventListener('change', () => {
      if (state.player.active) spawnPlayer();
    });
    el.optEnemies.addEventListener('change', () => {
      syncEnemyOptionControls();
      if (state.player.active) spawnPlayer();
    });
    el.optRpg.addEventListener('change', () => {
      if (state.player.active) spawnPlayer();
    });
    syncEnemyOptionControls();

    window.addEventListener('resize', () => {
      resizeCanvas();
      render();
    });

    window.addEventListener('keydown', handleKeyDown);

    el.settingsBtn.addEventListener('click', () => openSettings());
    el.settingsCloseBtn.addEventListener('click', () => closeSettings());
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) closeSettings();
    });
  }

  function syncPresetButtons() {
    for (const btn of el.presetButtons) {
      const val = parseFloat(btn.dataset.dur);
      btn.classList.toggle('active', Math.abs(val - state.durationSec) < 0.01);
    }
  }

  function setMode(mode) {
    state.mode = mode;
    for (const btn of el.modeButtons) {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    }
    el.timedControls.classList.toggle('hidden', mode !== 'timed');
    el.stepControls.classList.toggle('hidden', mode !== 'stepwise');

    if (state.maze) {
      if (mode === 'instant') {
        stopAnimation();
        applyStepsUpTo(totalSteps());
      } else if (mode === 'stepwise') {
        stopAnimation();
      }
      updateUI();
      render();
    }
  }

  function getStepSize() {
    return parseInt(el.stepSizeSelect.value, 10) || 1;
  }

  function totalSteps() {
    return state.maze ? state.maze.steps.length : 0;
  }

  function isComplete() {
    return state.maze != null && state.stepIndex >= state.maze.steps.length;
  }

  // --- API & Maze Lifecycle ---

  async function generateMaze() {
    stopAnimation();
    stopHudTimer();
    state.moveQueue = [];
    state.hoverTargetCell = -1;
    state.compassSig = '';
    state.moving = false;

    const topology = state.topology || 'square';
    const algorithm = el.algoSelect.value || 'dfs';
    const width = parseInt(el.widthInput.value, 10);
    const height = parseInt(el.heightInput.value, 10);
    const seedRaw = el.seedInput.value.trim();
    const seed = seedRaw && /^\d+$/.test(seedRaw) ? Number(seedRaw) : 0;

    el.narrationText.textContent = `Generating ${topology} maze with ${algorithm}…`;
    el.generateBtn.disabled = true;

    try {
      const resp = await fetch('/api/mazes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topology, algorithm, width, height, seed }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `HTTP ${resp.status}`);
      }

      state.sessionId = data.sessionId;
      state.maze = data.maze;
      state.player = data.player;
      state.walls = null;
      state.weave = null;
      state.edgeOpen = null;
      state.cellStates = null;
      state.stepIndex = 0;
      state.activeCell = null;
      state.highlightCells = [];
      state.lastStepKind = null;
      state.polyAdj = data.maze.poly ? buildPolyAdjacency(data.maze.poly) : null;
      state.polyOpenExits = [];
      state.hoverTargetCell = -1;
      state.compassSig = '';
      state.bump = null;
      el.seedInput.value = String(data.maze.seed);
      el.scrubber.max = String(data.maze.steps.length);
      el.spawnBtn.disabled = false;
      el.despawnBtn.disabled = true;

      resizeCanvas();

      if (state.mode === 'instant') {
        applyStepsUpTo(totalSteps());
      } else if (state.mode === 'stepwise') {
        applyStepsUpTo(0);
      } else {
        applyStepsUpTo(0);
        startAnimation();
      }

      updateUI();
      render();
    } catch (err) {
      el.narrationText.textContent = `Error: ${err.message}`;
    } finally {
      el.generateBtn.disabled = false;
    }
  }

  function syncEnemyOptionControls() {
    const enabled = el.optEnemies.checked;
    el.optRpg.disabled = !enabled;
    el.optRpgRow.classList.toggle('disabled', !enabled);
  }

  async function spawnPlayer() {
    if (!state.sessionId || !state.maze) return;

    // Blur focused buttons/inputs so arrow keys control the player immediately.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    // Complete any running generation animation before spawning the player.
    if (!isComplete()) {
      stopAnimation();
      applyStepsUpTo(totalSteps());
    }

    state.moveQueue = [];
    state.hoverTargetCell = -1;
    state.compassSig = '';
    state.bump = null;
    state.combatFlash = null;

    const enemies = el.optEnemies.checked;
    const rpg = enemies && el.optRpg.checked;
    const wideCorridors = el.optWide.checked;

    try {
      const resp = await fetch(`/api/sessions/${state.sessionId}/spawn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enemies, rpg, wideCorridors }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);

      state.player = data.player;
      el.despawnBtn.disabled = false;
      startHudTimer();
      updateUI();
      render();
    } catch (err) {
      el.narrationText.textContent = `Could not spawn player: ${err.message}`;
    }
  }

  async function despawnPlayer() {
    if (!state.sessionId) return;
    stopHudTimer();
    state.moveQueue = [];
    state.hoverTargetCell = -1;
    state.compassSig = '';

    try {
      const resp = await fetch(`/api/sessions/${state.sessionId}/player`, { method: 'DELETE' });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);

      state.player = data.player;
      el.despawnBtn.disabled = true;
      updateUI();
      render();
    } catch (err) {
      el.narrationText.textContent = `Could not clear player: ${err.message}`;
    }
  }

  function enqueueMove(dir) {
    if (!state.player.active || state.player.solved || state.player.defeated || !state.sessionId) return;
    if (state.moveQueue.length > 6) return;
    state.moveQueue.push({ type: 'dir', dir });
    drainMoveQueue();
  }

  function enqueueMoveCell(cell) {
    if (!state.player.active || state.player.solved || state.player.defeated || !state.sessionId) return;
    if (state.moveQueue.length > 6) return;
    state.hoverTargetCell = -1;
    state.moveQueue.push({ type: 'cell', cell });
    drainMoveQueue();
  }

  async function drainMoveQueue() {
    if (state.moving) return;
    state.moving = true;

    while (state.moveQueue.length > 0 && state.player.active && !state.player.solved && !state.player.defeated) {
      const action = state.moveQueue.shift();
      try {
        const url = action.type === 'cell'
          ? `/api/sessions/${state.sessionId}/move-cell`
          : `/api/sessions/${state.sessionId}/move`;
        const payload = action.type === 'cell'
          ? { cell: action.cell }
          : { direction: action.dir };

        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok) break;

        state.player = data.player;
        if (data.blocked && action.type === 'dir') {
          state.bump = { dir: action.dir, untilMs: performance.now() + 140 };
          scheduleBumpClear();
        }
        if (data.leveledUp || data.combat || data.healed) {
          let flashKind = 'combat';
          if (data.leveledUp) flashKind = 'levelup';
          else if (data.healed) flashKind = 'heal';
          state.combatFlash = {
            kind: flashKind,
            untilMs: performance.now() + 260,
          };
          scheduleCombatFlashClear();
        }
        if (state.player.solved || state.player.defeated) {
          stopHudTimer();
        }
        updateUI();
        render();
      } catch {
        break;
      }
    }

    state.moving = false;
  }

  function scheduleCombatFlashClear() {
    setTimeout(() => {
      if (state.combatFlash && performance.now() >= state.combatFlash.untilMs) {
        state.combatFlash = null;
        render();
      }
    }, 230);
  }

  function scheduleBumpClear() {
    setTimeout(() => {
      if (state.bump && performance.now() >= state.bump.untilMs) {
        state.bump = null;
        render();
      }
    }, 150);
  }

  function startHudTimer() {
    stopHudTimer();
    const startWall = performance.now();
    state.hudTimerId = setInterval(() => {
      if (!state.player.active || state.player.solved || state.player.defeated) {
        stopHudTimer();
        return;
      }
      const sec = (performance.now() - startWall) / 1000;
      el.hudTime.textContent = `${sec.toFixed(1)}s`;
    }, 100);
  }

  function stopHudTimer() {
    if (state.hudTimerId != null) {
      clearInterval(state.hudTimerId);
      state.hudTimerId = null;
    }
  }

  // --- Step Replay & Animation ---

  // Go JSON-encodes []uint8 slices (walls & cellStates) as base64 strings.
  function decodeBytes(value) {
    if (Array.isArray(value)) {
      return new Uint8Array(value);
    }
    if (typeof value === 'string') {
      const bin = atob(value);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        out[i] = bin.charCodeAt(i);
      }
      return out;
    }
    return new Uint8Array(0);
  }

  function applyStepsUpTo(target) {
    if (!state.maze) return;
    const steps = state.maze.steps;
    const clamped = Math.max(0, Math.min(target, steps.length));

    const isPoly = Boolean(state.maze && state.maze.poly);
    if (isPoly) {
      if (!state.edgeOpen || clamped < state.stepIndex) {
        state.edgeOpen = new Uint8Array(state.maze.poly.initialOpen.map((v) => (v ? 1 : 0)));
        if (state.maze.poly.initialStates) {
          state.cellStates = decodeBytes(state.maze.poly.initialStates);
        } else {
          state.cellStates = new Uint8Array(state.maze.poly.cells.length);
        }
        state.stepIndex = 0;
        state.activeCell = null;
        state.highlightCells = [];
        state.lastStepKind = null;
      }
      while (state.stepIndex < clamped) {
        applySinglePolyStep(steps[state.stepIndex]);
        state.stepIndex++;
      }
      return;
    }

    // Square grid: rebuild from InitialWalls/InitialStates if scrubbing backward.
    if (!state.walls || clamped < state.stepIndex) {
      state.walls = decodeBytes(state.maze.initialWalls);
      state.weave = new Uint8Array(state.maze.width * state.maze.height);
      state.cellStates = decodeBytes(state.maze.initialStates);
      state.stepIndex = 0;
      state.activeCell = null;
      state.highlightCells = [];
      state.lastStepKind = null;
    }

    while (state.stepIndex < clamped) {
      const step = steps[state.stepIndex];
      applySingleStep(step);
      state.stepIndex++;
    }
  }

  function applySinglePolyStep(step) {
    if (step.edgeOp) {
      state.edgeOpen[step.edgeOp.edgeId] = step.edgeOp.open ? 1 : 0;
    }
    if (step.edgeOps) {
      for (const op of step.edgeOps) {
        state.edgeOpen[op.edgeId] = op.open ? 1 : 0;
      }
    }
    if (step.cellMarks) {
      for (const m of step.cellMarks) {
        state.cellStates[m.cell] = m.state;
      }
    }
    state.activeCell = step.activeCell != null ? step.activeCell : null;
    state.highlightCells = step.highlightCells || [];
    state.lastStepKind = step.kind;
  }

  function applySingleStep(step) {
    const w = state.maze.width;
    const applyWallOp = (op) => {
      const idxA = op.a.y * w + op.a.x;
      const idxB = op.b.y * w + op.b.x;
      const opp = OPPOSITE[op.dir];
      if (op.action === 'carve') {
        state.walls[idxA] &= ~op.dir;
        state.walls[idxB] &= ~opp;
      } else if (op.action === 'add') {
        state.walls[idxA] |= op.dir;
        state.walls[idxB] |= opp;
      }
    };
    if (step.wallOp) applyWallOp(step.wallOp);
    if (step.wallOps) {
      for (const op of step.wallOps) applyWallOp(op);
    }
    if (step.weaveOp && state.weave) {
      state.weave[step.weaveOp.y * w + step.weaveOp.x] = step.weaveOp.mode;
    }

    if (step.marks) {
      for (const m of step.marks) {
        state.cellStates[m.y * w + m.x] = m.state;
      }
    }

    state.activeCell = step.active || null;
    state.highlightCells = step.highlight || [];
    state.lastStepKind = step.kind;
  }

  function stepBy(delta) {
    if (!state.maze) return;
    stopAnimation();
    applyStepsUpTo(state.stepIndex + delta);
    updateUI();
    render();
  }

  function jumpToStep(target) {
    if (!state.maze) return;
    stopAnimation();
    applyStepsUpTo(target);
    updateUI();
    render();
  }

  function startAnimation() {
    if (!state.maze || state.maze.steps.length === 0) return;
    if (isComplete()) {
      applyStepsUpTo(0);
    }

    stopAnimation();
    state.isPlaying = true;
    state.animStartMs = performance.now();
    state.animStartStep = state.stepIndex;

    const remainingSteps = Math.max(1, state.maze.steps.length - state.animStartStep);
    const totalMs = Math.max(150, state.durationSec * 1000);
    const fractionRemaining = remainingSteps / Math.max(1, state.maze.steps.length);
    const effectiveMs = Math.max(120, totalMs * fractionRemaining);

    const tick = (now) => {
      if (!state.isPlaying) return;
      const progress = Math.min(1, (now - state.animStartMs) / effectiveMs);
      const target = Math.floor(state.animStartStep + progress * remainingSteps);

      if (target > state.stepIndex) {
        applyStepsUpTo(target);
        updateUI();
        render();
      }

      if (progress < 1) {
        state.rafId = requestAnimationFrame(tick);
      } else {
        applyStepsUpTo(state.maze.steps.length);
        state.isPlaying = false;
        state.rafId = null;
        updateUI();
        render();
      }
    };

    state.rafId = requestAnimationFrame(tick);
    updateUI();
  }

  function stopAnimation() {
    state.isPlaying = false;
    if (state.rafId != null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function togglePlayPause() {
    if (!state.maze) return;
    if (state.isPlaying) {
      stopAnimation();
      updateUI();
    } else {
      startAnimation();
    }
  }

  // --- Keyboard Controls ---

  function handleKeyDown(e) {
    if (state.settingsOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
      }
      return;
    }

    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    const typingInField = tag === 'input' || tag === 'textarea' || tag === 'select';

    // When the player is spawned, Arrow keys (and WASD) always drive movement,
    // and number keys 1-9 activate dynamic compass exits on non-grid mazes.
    if (state.player.active) {
      if (!typingInField && state.maze && state.maze.poly && e.key >= '1' && e.key <= '9') {
        const idx = parseInt(e.key, 10) - 1;
        const exit = state.polyOpenExits[idx];
        if (exit) {
          e.preventDefault();
          enqueueMoveCell(exit.neighbor);
          return;
        }
      }
      const dir = KEY_TO_DIR[e.code] || KEY_TO_DIR[e.key];
      if (dir) {
        e.preventDefault();
        enqueueMove(dir);
        return;
      }
      if (!typingInField && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        spawnPlayer();
      }
      return;
    }

    // Outside player mode, ignore keys when typing or interacting with form widgets.
    if (typingInField) return;

    if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      spawnPlayer();
      return;
    }

    if (state.mode === 'stepwise' && state.maze) {
      if (e.key === 'ArrowRight' || e.key === '.' || e.key === ' ') {
        e.preventDefault();
        stepBy(getStepSize());
      } else if (e.key === 'ArrowLeft' || e.key === ',') {
        e.preventDefault();
        stepBy(-getStepSize());
      }
    } else if (state.mode === 'timed' && state.maze && e.key === ' ') {
      e.preventDefault();
      togglePlayPause();
    }
  }

  // --- Dynamic Compass & Click-Adjacent Movement for Non-Grid Mazes ---

  function buildPolyAdjacency(pm) {
    const adj = Array.from({ length: pm.cells.length }, () => []);
    for (const e of pm.edges) {
      if (e.b === -1) continue;
      const midX = (e.p1.x + e.p2.x) / 2;
      const midY = (e.p1.y + e.p2.y) / 2;
      adj[e.a].push({ neighbor: e.b, edgeId: e.id, midX, midY });
      adj[e.b].push({ neighbor: e.a, edgeId: e.id, midX, midY });
    }
    return adj;
  }

  function findLivingPolyEnemy(cellId) {
    if (!state.player.enemies) return null;
    for (const e of state.player.enemies) {
      if (e.alive && e.cell === cellId) return e;
    }
    return null;
  }

  function findUncollectedPolyPotion(cellId) {
    if (!state.player.potions) return null;
    for (const p of state.player.potions) {
      if (!p.collected && p.cell === cellId) return p;
    }
    return null;
  }

  function hpBandClass(ratio) {
    if (ratio <= 0.30) return 'hp-low';
    if (ratio <= 0.60) return 'hp-mid';
    return 'hp-high';
  }

  function updateCompass() {
    const isPoly = Boolean(state.maze && state.maze.poly);
    const shouldShow = isPoly && Boolean(state.player.active);
    const wasHidden = el.polyCompassPanel.classList.contains('hidden');

    el.playerKeyHint.textContent = isPoly ? 'Compass / 1–6' : 'Arrow Keys';
    el.polyCompassPanel.classList.toggle('hidden', !shouldShow);

    // Recalculate HiDPI canvas dimensions whenever the compass docks or hides.
    if (wasHidden === shouldShow) {
      resizeCanvas();
    }

    if (!shouldShow) {
      state.polyOpenExits = [];
      state.compassSig = '';
      return;
    }

    const posCell = state.player.posCell;
    const enemySig = (state.player.enemies || [])
      .filter((e) => e.alive)
      .map((e) => `${e.id}@${e.cell}:${e.hp}`)
      .join(',');
    const potionSig = (state.player.potions || [])
      .filter((p) => !p.collected)
      .map((p) => `${p.id}@${p.cell}`)
      .join(',');
    const sig = `${state.sessionId}|${posCell}|${state.player.moves}|${state.player.solved}|${state.player.defeated}|${enemySig}|${potionSig}`;
    if (sig === state.compassSig) return;
    state.compassSig = sig;

    el.compassCellBadge.textContent = `#${posCell}`;

    const pm = state.maze.poly;
    if (!state.polyAdj) {
      state.polyAdj = buildPolyAdjacency(pm);
    }

    const curCenter = pm.cells[posCell].center;
    const neighbors = (state.polyAdj[posCell] || []).map((entry) => {
      const nc = pm.cells[entry.neighbor].center;
      const theta = Math.atan2(nc.y - curCenter.y, nc.x - curCenter.x);
      // Sort clockwise starting from 12 o'clock (-π/2).
      const sortAngle = ((theta + Math.PI / 2) + Math.PI * 2) % (Math.PI * 2);
      const isOpen = state.edgeOpen ? Boolean(state.edgeOpen[entry.edgeId]) : Boolean(pm.edges[entry.edgeId].open);
      return { ...entry, theta, sortAngle, isOpen };
    });

    neighbors.sort((a, b) => a.sortAngle - b.sortAngle);
    state.polyOpenExits = neighbors.filter((n) => n.isOpen);

    // Rebuild radial dial buttons (preserving centered player marker).
    el.compassDial.innerHTML = '<div class="compass-center" aria-hidden="true"></div>';
    el.compassExitList.innerHTML = '';

    const cx = 78;
    const cy = 78;
    const arrowRadius = 53;
    const tickRadius = 58;
    const disabled = Boolean(state.player.solved || state.player.defeated);

    for (const n of neighbors) {
      if (n.isOpen) continue;
      const tick = document.createElement('div');
      tick.className = 'compass-tick';
      tick.style.left = `${cx + tickRadius * Math.cos(n.theta)}px`;
      tick.style.top = `${cy + tickRadius * Math.sin(n.theta)}px`;
      el.compassDial.appendChild(tick);
    }

    const arrowSvg = (deg) =>
      `<svg viewBox="0 0 24 24" style="transform: rotate(${deg.toFixed(1)}deg)" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>`;

    state.polyOpenExits.forEach((exit, idx) => {
      const hotkey = idx + 1;
      const enemy = findLivingPolyEnemy(exit.neighbor);
      const potion = findUncollectedPolyPotion(exit.neighbor);
      const isGoal = exit.neighbor === state.player.goalCell;
      const deg = (exit.theta * 180) / Math.PI;

      let variant = '';
      let labelText = `Cell #${exit.neighbor}`;
      if (isGoal) {
        variant = 'goal';
        labelText = 'Goal!';
      } else if (enemy) {
        variant = 'enemy';
        const kindName = enemy.kind.charAt(0).toUpperCase() + enemy.kind.slice(1);
        labelText = state.player.rpgEnabled
          ? `${kindName} (${enemy.hp}/${enemy.maxHp})`
          : `${kindName}!`;
      } else if (potion) {
        variant = 'potion';
        labelText = `Potion (+${potion.heal} HP)`;
      }

      const attachHandlers = (btn) => {
        btn.disabled = disabled;
        btn.title = `${hotkey}: ${labelText}`;
        btn.addEventListener('click', () => enqueueMoveCell(exit.neighbor));
        btn.addEventListener('mouseenter', () => {
          state.hoverTargetCell = exit.neighbor;
          render();
        });
        btn.addEventListener('focus', () => {
          state.hoverTargetCell = exit.neighbor;
          render();
        });
        btn.addEventListener('mouseleave', () => {
          if (state.hoverTargetCell === exit.neighbor) {
            state.hoverTargetCell = -1;
            render();
          }
        });
        btn.addEventListener('blur', () => {
          if (state.hoverTargetCell === exit.neighbor) {
            state.hoverTargetCell = -1;
            render();
          }
        });
      };

      const dialBtn = document.createElement('button');
      dialBtn.type = 'button';
      dialBtn.className = `compass-arrow-btn ${variant}`.trim();
      dialBtn.style.left = `${cx + arrowRadius * Math.cos(exit.theta)}px`;
      dialBtn.style.top = `${cy + arrowRadius * Math.sin(exit.theta)}px`;
      dialBtn.innerHTML = `${arrowSvg(deg)}<span class="compass-hotkey">${hotkey}</span>`;
      attachHandlers(dialBtn);
      el.compassDial.appendChild(dialBtn);

      const rowBtn = document.createElement('button');
      rowBtn.type = 'button';
      rowBtn.className = `compass-exit-row ${variant}`.trim();
      rowBtn.innerHTML = `<span class="compass-exit-num">${hotkey}</span><span>${labelText}</span>`;
      attachHandlers(rowBtn);
      el.compassExitList.appendChild(rowBtn);
    });
  }

  function pointInPolygon(px, py, verts) {
    let inside = false;
    for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
      const xi = verts[i].x, yi = verts[i].y;
      const xj = verts[j].x, yj = verts[j].y;
      const intersect = ((yi > py) !== (yj > py)) &&
        (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function handleCanvasClick(e) {
    if (!state.maze || !state.maze.poly || !state.player.active || state.player.solved || state.player.defeated) {
      return;
    }
    if (!state.polyTransform || !state.sessionId) return;

    const rect = el.canvas.getBoundingClientRect();
    const { scale, offX, offY } = state.polyTransform;
    const gx = (e.clientX - rect.left - offX) / scale;
    const gy = (e.clientY - rect.top - offY) / scale;

    let hitCell = -1;
    for (const c of state.maze.poly.cells) {
      if (pointInPolygon(gx, gy, c.vertices)) {
        hitCell = c.id;
        break;
      }
    }
    if (hitCell === -1 || hitCell === state.player.posCell) return;

    enqueueMoveCell(hitCell);
  }

  // --- UI Synchronization ---

  function updateUI() {
    if (!state.maze) return;
    const total = state.maze.steps.length;
    const done = isComplete();

    el.scrubber.value = String(state.stepIndex);
    el.stepCounter.textContent = `Step ${state.stepIndex} / ${total}`;
    el.deadendCounter.textContent = `${state.maze.deadEnds} dead ends`;

    el.playPauseBtn.disabled = state.mode === 'instant';
    if (state.isPlaying) {
      el.playPauseBtn.textContent = 'Pause';
    } else if (done) {
      el.playPauseBtn.textContent = 'Replay';
    } else {
      el.playPauseBtn.textContent = 'Play';
    }

    const isPoly = Boolean(state.maze.poly);
    const dimLabel = isPoly && state.maze.topology === 'polar'
      ? `${state.maze.width} rings`
      : `${state.maze.width}×${state.maze.height}`;
    const topoLabel = isPoly ? ` • ${state.maze.topology}` : '';
    el.statusTitle.textContent = `${state.maze.algorithm.name} (${dimLabel}${topoLabel} • Seed ${state.maze.seed})`;

    if (state.player.active) {
      if (state.player.solved) {
        el.statusPill.textContent = 'Solved!';
        el.statusPill.className = 'status-pill done';
      } else if (state.player.defeated) {
        el.statusPill.textContent = 'Defeated';
        el.statusPill.className = 'status-pill defeated';
      } else {
        el.statusPill.textContent = 'Player Active';
        el.statusPill.className = 'status-pill playing';
      }
      el.spawnBtn.textContent = 'Respawn';
      el.playerHud.classList.remove('hidden');
      el.hudPos.textContent = isPoly
        ? `#${state.player.posCell}`
        : `(${state.player.pos.x}, ${state.player.pos.y})`;
      el.hudMoves.textContent = String(state.player.moves);
      const optimalSteps = state.player.optimalMoves != null
        ? state.player.optimalMoves
        : Math.max(0, (state.maze.optimalPath?.length || 1) - 1);
      el.hudOptimal.textContent = String(optimalSteps);
      el.hudTime.textContent = `${(state.player.elapsedMs / 1000).toFixed(1)}s`;

      const showRpg = Boolean(state.player.rpgEnabled);
      const vitalsWasHidden = el.viewportVitals.classList.contains('hidden');
      el.viewportVitals.classList.toggle('hidden', !showRpg);
      el.rpgHud.classList.toggle('hidden', !showRpg);
      if (vitalsWasHidden === showRpg) {
        resizeCanvas();
      }
      if (showRpg) {
        const hp = Math.max(0, state.player.hp || 0);
        const maxHp = Math.max(1, state.player.maxHp || 1);
        const hpRatio = hp / maxHp;
        const hpPct = `${Math.min(100, hpRatio * 100)}%`;
        const band = hpBandClass(hpRatio);

        const xp = Math.max(0, state.player.xp || 0);
        const xpNext = Math.max(1, state.player.xpToNext || 1);
        const xpPct = `${Math.min(100, (xp / xpNext) * 100)}%`;

        const activePotions = (state.player.potions || []).filter((p) => !p.collected).length;

        el.hudHpText.textContent = `${hp} / ${maxHp}`;
        el.hudHpFill.style.width = hpPct;
        el.hudHpFill.className = `stat-bar-fill ${band}`;
        el.hudLevelText.textContent = `Lv. ${state.player.level || 1} • ATK ${state.player.attack || 1}`;
        el.hudXpText.textContent = `XP ${xp} / ${xpNext}`;
        el.hudXpFill.style.width = xpPct;

        el.vitalsLevel.textContent = `LV ${state.player.level || 1} • ATK ${state.player.attack || 1}`;
        el.vitalsHpFill.style.width = hpPct;
        el.vitalsHpFill.className = `vitals-bar-fill ${band}`;
        el.vitalsHpText.textContent = hpRatio <= 0.30 && !state.player.defeated
          ? `LOW • ${hp} / ${maxHp}`
          : `${hp} / ${maxHp}`;
        el.vitalsXpFill.style.width = xpPct;
        el.vitalsXpText.textContent = `${xp} / ${xpNext}`;
        el.vitalsPotions.textContent = `+ ${activePotions} ${activePotions === 1 ? 'Potion' : 'Potions'}`;
      }

      el.victoryBanner.classList.toggle('hidden', !state.player.solved);
      el.defeatBanner.classList.toggle('hidden', !state.player.defeated);
    } else if (done) {
      const vitalsWasHidden = el.viewportVitals.classList.contains('hidden');
      el.viewportVitals.classList.add('hidden');
      if (!vitalsWasHidden) resizeCanvas();
      el.statusPill.textContent = 'Completed Maze';
      el.statusPill.className = 'status-pill done';
      el.spawnBtn.textContent = 'Spawn Player';
      el.playerHud.classList.add('hidden');
    } else if (state.isPlaying) {
      const vitalsWasHidden = el.viewportVitals.classList.contains('hidden');
      el.viewportVitals.classList.add('hidden');
      if (!vitalsWasHidden) resizeCanvas();
      el.statusPill.textContent = 'Generating…';
      el.statusPill.className = 'status-pill';
      el.spawnBtn.textContent = 'Spawn Player';
      el.playerHud.classList.add('hidden');
    } else {
      const vitalsWasHidden = el.viewportVitals.classList.contains('hidden');
      el.viewportVitals.classList.add('hidden');
      if (!vitalsWasHidden) resizeCanvas();
      el.statusPill.textContent = 'Stepwise Paused';
      el.statusPill.className = 'status-pill';
      el.spawnBtn.textContent = 'Spawn Player';
      el.playerHud.classList.add('hidden');
    }

    if (state.player.active) {
      if (state.player.lastEvent) {
        el.narrationText.textContent = state.player.lastEvent;
      } else if (state.player.solved) {
        el.narrationText.textContent = `Reached goal (${state.player.goal.x}, ${state.player.goal.y}) in ${state.player.moves} moves!`;
      } else if (state.player.enemiesEnabled && state.player.rpgEnabled) {
        el.narrationText.textContent = state.player.wideCorridors
          ? 'Scout (red), Brute (purple), Stalker (rose/gold) pursue when alerted! Use 2× lanes to outmaneuver or fight.'
          : 'Scout (red), Brute (purple), Stalker (rose/gold) pursue when alerted! Bump to attack or evade.';
      } else if (state.player.enemiesEnabled) {
        el.narrationText.textContent = state.player.wideCorridors
          ? 'Dodge alerted Scout, Brute & Stalker squares to reach Goal — wide lanes let you slip past!'
          : 'Dodge alerted Scout, Brute & Stalker squares to reach Goal!';
      } else {
        el.narrationText.textContent = 'Use keyboard Arrow keys (or WASD) to guide the orange square from Start to Goal.';
      }
    } else if (state.stepIndex === 0) {
      el.narrationText.textContent = state.maze.algorithm.startsOpen
        ? 'Initial state: open chamber ready for Recursive Division.'
        : 'Initial state: all interior walls closed. Step forward or press Play.';
    } else {
      const step = state.maze.steps[Math.min(state.stepIndex - 1, total - 1)];
      el.narrationText.textContent = step ? step.message : '';
    }

    updateCompass();
  }

  // --- HiDPI Canvas Rendering ---

  function resizeCanvas() {
    if (!state.maze) return;
    const rect = el.canvasContainer.getBoundingClientRect();
    const availW = Math.max(200, rect.width - 28);
    const availH = Math.max(200, rect.height - 28);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let cssW;
    let cssH;
    if (state.maze.poly) {
      const bw = Math.max(1, state.maze.poly.boundsWidth);
      const bh = Math.max(1, state.maze.poly.boundsHeight);
      const s = Math.min(availW / bw, availH / bh);
      cssW = Math.max(120, Math.floor(bw * s));
      cssH = Math.max(120, Math.floor(bh * s));
    } else {
      const cellSize = Math.floor(Math.min(availW / state.maze.width, availH / state.maze.height));
      cssW = Math.max(100, cellSize * state.maze.width);
      cssH = Math.max(100, cellSize * state.maze.height);
    }

    el.canvas.style.width = `${cssW}px`;
    el.canvas.style.height = `${cssH}px`;
    el.canvas.width = Math.round(cssW * dpr);
    el.canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function render() {
    if (!state.maze) return;
    if (state.maze.poly) {
      renderPoly();
      return;
    }
    if (!state.walls) return;
    const w = state.maze.width;
    const h = state.maze.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = el.canvas.width / dpr;
    const cssH = el.canvas.height / dpr;
    const cell = cssW / w;
    const playScale = (state.player.active && state.player.playScale) ? state.player.playScale : 1;
    const playCell = cell / playScale;
    const done = isComplete();

    const theme = getTheme();
    const stateColors = theme.stateColors;

    ctx.clearRect(0, 0, cssW, cssH);

    // 1. Cell fills (algorithm states or optional distance heatmap)
    const maxDist = Math.max(1, state.maze.maxDistance || 1);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (done && state.showHeatmap) {
          const dist = state.maze.distances[idx];
          const t = dist >= 0 ? dist / maxDist : 0;
          const hue = 215 - t * 185; // Cool blue near Start -> warm amber/coral near Goal
          const light = theme.isLight ? (78 - t * 22) : (22 + t * 24);
          ctx.fillStyle = `hsl(${hue}, 72%, ${light}%)`;
        } else {
          ctx.fillStyle = stateColors[state.cellStates[idx]] || stateColors[STATE_UNVISITED];
        }
        ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
      }
    }

    // 1b. Faint lane subdivision lines when playing in widened 2× corridor mode.
    if (state.player.active && playScale > 1) {
      ctx.save();
      ctx.strokeStyle = theme.laneLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const pwCount = w * playScale;
      const phCount = h * playScale;
      for (let x = 1; x < pwCount; x++) {
        if (x % playScale === 0) continue;
        const px = Math.round(x * playCell) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, cssH);
      }
      for (let y = 1; y < phCount; y++) {
        if (y % playScale === 0) continue;
        const py = Math.round(y * playCell) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(cssW, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Highlight overlay (loop erase flash, hunt row scan, division line)
    if (!done && state.highlightCells && state.highlightCells.length > 0) {
      if (state.lastStepKind === 'erase_loop') {
        ctx.fillStyle = theme.highlightErase;
      } else if (state.lastStepKind === 'hunt') {
        ctx.fillStyle = theme.highlightHunt;
      } else {
        ctx.fillStyle = theme.highlightDefault;
      }
      for (const c of state.highlightCells) {
        ctx.fillRect(c.x * cell, c.y * cell, cell, cell);
      }
    }

    // 3. Active cursor cell during generation
    if (!done && state.activeCell) {
      ctx.fillStyle = state.lastStepKind === 'erase_loop' ? theme.erase : theme.active;
      const pad = Math.max(1, cell * 0.14);
      ctx.fillRect(
        state.activeCell.x * cell + pad,
        state.activeCell.y * cell + pad,
        cell - pad * 2,
        cell - pad * 2
      );
    }

    // 4. Optional BFS solution path (completed maze)
    if (done && state.showSolution && state.maze.optimalPath && state.maze.optimalPath.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.lineWidth = Math.max(2, cell * 0.22);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.maze.optimalPath.forEach((p, i) => {
        const px = (p.x + 0.5) * cell;
        const py = (p.y + 0.5) * cell;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 5. Player breadcrumb trail
    if (state.player.active && state.player.visited && state.player.visited.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.48)';
      ctx.lineWidth = Math.max(1.5, playCell * 0.22);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.player.visited.forEach((p, i) => {
        const px = (p.x + 0.5) * playCell;
        const py = (p.y + 0.5) * playCell;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 6. Start & Goal markers (playCell coords while player active, cell coords otherwise)
    if (done || state.player.active) {
      const s = state.player.active ? state.player.start : state.maze.start;
      const g = state.player.active ? state.player.goal : state.maze.goal;
      const mCell = state.player.active ? playCell : cell;
      const mPad = Math.max(2, mCell * 0.22);

      // Start marker (emerald square)
      ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
      ctx.fillRect(s.x * mCell + mPad * 0.5, s.y * mCell + mPad * 0.5, mCell - mPad, mCell - mPad);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = Math.max(1.2, mCell * 0.09);
      ctx.strokeRect(s.x * mCell + mPad * 0.5, s.y * mCell + mPad * 0.5, mCell - mPad, mCell - mPad);

      // Goal marker (gold diamond)
      const gx = (g.x + 0.5) * mCell;
      const gy = (g.y + 0.5) * mCell;
      const r = mCell * 0.34;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(gx, gy - r);
      ctx.lineTo(gx + r, gy);
      ctx.lineTo(gx, gy + r);
      ctx.lineTo(gx - r, gy);
      ctx.closePath();
      ctx.fill();
    }

    // 7. Crisp maze walls
    ctx.strokeStyle = theme.wall;
    ctx.lineWidth = Math.max(1.4, Math.min(3.0, cell * 0.095));
    ctx.lineCap = 'square';
    ctx.beginPath();

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const mask = state.walls[y * w + x];
        const x0 = x * cell;
        const y0 = y * cell;
        const x1 = x0 + cell;
        const y1 = y0 + cell;

        if (mask & WALL_NORTH) {
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y0);
        }
        if (mask & WALL_WEST) {
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0, y1);
        }
        if (x === w - 1 && (mask & WALL_EAST)) {
          ctx.moveTo(x1, y0);
          ctx.lineTo(x1, y1);
        }
        if (y === h - 1 && (mask & WALL_SOUTH)) {
          ctx.moveTo(x0, y1);
          ctx.lineTo(x1, y1);
        }
      }
    }
    ctx.stroke();

    // 7b. 2.5D Weave Over/Under Bridges
    if (state.weave) {
      const wallW = Math.max(1.4, Math.min(3.0, cell * 0.095));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const mode = state.weave[y * w + x];
          if (!mode) continue;
          const x0 = x * cell;
          const y0 = y * cell;
          const inset = Math.max(2, cell * 0.14);

          if (mode === 1) {
            // WeaveOverNS: North-South overpass, East-West underpass tunnel
            ctx.fillStyle = theme.weaveUnder;
            ctx.fillRect(x0 + inset * 0.2, y0 + 1, inset * 0.9, cell - 2);
            ctx.fillRect(x0 + cell - inset * 1.1, y0 + 1, inset * 0.9, cell - 2);

            ctx.fillStyle = theme.weaveOver;
            ctx.fillRect(x0 + inset, y0 - 0.5, cell - inset * 2, cell + 1);

            ctx.strokeStyle = theme.wall;
            ctx.lineWidth = wallW;
            ctx.beginPath();
            ctx.moveTo(x0 + inset, y0);
            ctx.lineTo(x0 + inset, y0 + cell);
            ctx.moveTo(x0 + cell - inset, y0);
            ctx.lineTo(x0 + cell - inset, y0 + cell);
            ctx.stroke();
          } else if (mode === 2) {
            // WeaveOverEW: East-West overpass, North-South underpass tunnel
            ctx.fillStyle = theme.weaveUnder;
            ctx.fillRect(x0 + 1, y0 + inset * 0.2, cell - 2, inset * 0.9);
            ctx.fillRect(x0 + 1, y0 + cell - inset * 1.1, cell - 2, inset * 0.9);

            ctx.fillStyle = theme.weaveOver;
            ctx.fillRect(x0 - 0.5, y0 + inset, cell + 1, cell - inset * 2);

            ctx.strokeStyle = theme.wall;
            ctx.lineWidth = wallW;
            ctx.beginPath();
            ctx.moveTo(x0, y0 + inset);
            ctx.lineTo(x0 + cell, y0 + inset);
            ctx.moveTo(x0, y0 + cell - inset);
            ctx.lineTo(x0 + cell, y0 + cell - inset);
            ctx.stroke();
          }
        }
      }
    }

    // 7c. Health potions (emerald square with crisp white "+" cross)
    if (state.player.active && state.player.rpgEnabled && state.player.potions) {
      for (const pot of state.player.potions) {
        if (pot.collected) continue;
        const pSize = Math.max(6, playCell * 0.62);
        drawPotionSquare((pot.pos.x + 0.5) * playCell, (pot.pos.y + 0.5) * playCell, pSize);
      }
    }

    // 8. Tiered pursuit enemies (distinct crisp squares: Scout, Brute, Stalker)
    if (state.player.active && state.player.enemies && state.player.enemies.length > 0) {
      for (const enemy of state.player.enemies) {
        if (!enemy.alive) continue;

        let fill = '#ef4444';
        let stroke = '#fecaca';
        let padFactor = 0.18;
        let lineFactor = 0.08;

        if (enemy.kind === 'brute') {
          fill = '#c026d3';
          stroke = '#f5d0fe';
          padFactor = 0.10;
          lineFactor = 0.11;
        } else if (enemy.kind === 'stalker') {
          fill = '#f43f5e';
          stroke = '#fbbf24';
          padFactor = 0.15;
          lineFactor = 0.11;
        }

        const ePad = Math.max(1.5, playCell * padFactor);
        const ex = enemy.pos.x * playCell + ePad;
        const ey = enemy.pos.y * playCell + ePad;
        const ew = Math.max(4, playCell - ePad * 2);

        // Alert highlight frame when enemy has spotted the player and is pursuing.
        if (enemy.alert) {
          const ring = Math.max(1.5, playCell * 0.10);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
          ctx.lineWidth = Math.max(1.2, playCell * 0.07);
          ctx.strokeRect(ex - ring, ey - ring, ew + ring * 2, ew + ring * 2);
        }

        ctx.fillStyle = fill;
        ctx.fillRect(ex, ey, ew, ew);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = Math.max(1.2, playCell * lineFactor);
        ctx.strokeRect(ex, ey, ew, ew);

        // Mini HP bar shown once an enemy has taken damage in RPG mode.
        if (state.player.rpgEnabled && enemy.hp < enemy.maxHp) {
          const barW = Math.max(8, playCell - 2);
          const barH = Math.max(2.5, Math.min(4, playCell * 0.18));
          const bx = enemy.pos.x * playCell + (playCell - barW) / 2;
          const by = Math.max(1, ey - barH - 2);
          const ratio = Math.max(0, enemy.hp / Math.max(1, enemy.maxHp));
          ctx.fillStyle = 'rgba(12, 17, 27, 0.92)';
          ctx.fillRect(bx, by, barW, barH);
          ctx.fillStyle = ratio > 0.5 ? '#22c55e' : '#f87171';
          ctx.fillRect(bx, by, barW * ratio, barH);
        }
      }
    }

    // 9. Player character (simple vivid square with crisp outline)
    if (state.player.active) {
      let ox = 0;
      let oy = 0;
      if (state.bump && performance.now() < state.bump.untilMs) {
        const mag = Math.max(2, playCell * 0.18);
        if (state.bump.dir === 'north') oy = -mag;
        if (state.bump.dir === 'south') oy = mag;
        if (state.bump.dir === 'west') ox = -mag;
        if (state.bump.dir === 'east') ox = mag;
      }

      const pPad = Math.max(1.5, playCell * 0.18);
      const px = state.player.pos.x * playCell + pPad + ox;
      const py = state.player.pos.y * playCell + pPad + oy;
      const pw = Math.max(4, playCell - pPad * 2);

      const flashActive = state.combatFlash && performance.now() < state.combatFlash.untilMs;
      if (state.player.solved) {
        ctx.fillStyle = '#34d399';
      } else if (state.player.defeated) {
        ctx.fillStyle = '#7f1d1d';
      } else if (flashActive && state.combatFlash.kind === 'levelup') {
        ctx.fillStyle = '#fbbf24';
      } else if (flashActive && state.combatFlash.kind === 'heal') {
        ctx.fillStyle = '#10b981';
      } else {
        ctx.fillStyle = '#f97316';
      }
      ctx.fillRect(px, py, pw, pw);
      ctx.strokeStyle = flashActive && state.combatFlash.kind === 'levelup'
        ? '#fef08a'
        : (flashActive && state.combatFlash.kind === 'heal' ? '#a7f3d0' : '#fff7ed');
      ctx.lineWidth = Math.max(1.2, playCell * 0.09);
      ctx.strokeRect(px, py, pw, pw);

      drawPlayerHealthAndLevel(px, py, pw, state.player);
    }
  }

  function drawPotionSquare(cx, cy, size) {
    const x = cx - size / 2;
    const y = cy - size / 2;
    ctx.fillStyle = '#10b981';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = Math.max(1.1, size * 0.12);
    ctx.strokeRect(x, y, size, size);

    const arm = size * 0.28;
    const thick = Math.max(1.6, size * 0.22);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - thick / 2, cy - arm, thick, arm * 2);
    ctx.fillRect(cx - arm, cy - thick / 2, arm * 2, thick);
  }

  function drawPlayerHealthAndLevel(px, py, size, player) {
    if (!player.rpgEnabled) return;
    const theme = getTheme();

    // Centered bold Level digit inside the player square when large enough to read.
    if (size >= 11) {
      ctx.save();
      ctx.fillStyle = player.defeated ? '#fecaca' : theme.playerLevelText;
      ctx.font = `800 ${Math.max(8, Math.floor(size * 0.68))}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.level || 1), px + size / 2, py + size / 2 + 0.5);
      ctx.restore();
    }

    // Crisp overhead HP bar (flips below the square if near the top border).
    const barW = Math.max(14, size * 1.45);
    const barH = Math.max(4, Math.min(6, size * 0.28));
    const bx = px + size / 2 - barW / 2;
    const by = py >= barH + 5 ? py - barH - 3 : py + size + 3;
    const ratio = Math.max(0, Math.min(1, (player.hp || 0) / Math.max(1, player.maxHp || 1)));

    ctx.fillStyle = theme.hpBarBg;
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = ratio <= 0.30 ? '#ef4444' : (ratio <= 0.60 ? '#f59e0b' : '#22c55e');
    ctx.fillRect(bx, by, barW * ratio, barH);
    ctx.strokeStyle = theme.hpBarBorder;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(bx - 1, by - 1, barW + 2, barH + 2);
  }

  // --- Polygonal Canvas Renderer (Hex, Cairo Pentagon, Triangle, Polar) ---

  function renderPoly() {
    const pm = state.maze.poly;
    if (!pm || !state.edgeOpen) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = el.canvas.width / dpr;
    const cssH = el.canvas.height / dpr;
    const done = isComplete();

    const pad = 10;
    const scale = Math.min(
      (cssW - pad * 2) / Math.max(1, pm.boundsWidth),
      (cssH - pad * 2) / Math.max(1, pm.boundsHeight)
    );
    const offX = (cssW - pm.boundsWidth * scale) / 2;
    const offY = (cssH - pm.boundsHeight * scale) / 2;
    state.polyTransform = { scale, offX, offY };

    const tx = (x) => offX + x * scale;
    const ty = (y) => offY + y * scale;

    const theme = getTheme();
    const stateColors = theme.stateColors;

    ctx.clearRect(0, 0, cssW, cssH);

    // 1. Fill polygon cells with algorithm state or optional BFS distance heatmap.
    const maxDist = Math.max(1, state.maze.maxDistance || 1);
    const hlSet = (!done && state.highlightCells && state.highlightCells.length > 0)
      ? new Set(state.highlightCells)
      : null;

    for (const c of pm.cells) {
      ctx.beginPath();
      c.vertices.forEach((v, i) => {
        if (i === 0) ctx.moveTo(tx(v.x), ty(v.y));
        else ctx.lineTo(tx(v.x), ty(v.y));
      });
      ctx.closePath();

      if (done && state.showHeatmap) {
        const dist = pm.cellDistances[c.id];
        const t = dist >= 0 ? dist / maxDist : 0;
        const light = theme.isLight ? (78 - t * 22) : (22 + t * 24);
        ctx.fillStyle = `hsl(${215 - t * 185}, 72%, ${light}%)`;
      } else if (hlSet && hlSet.has(c.id)) {
        ctx.fillStyle = state.lastStepKind === 'erase_loop'
          ? theme.highlightPolyErase
          : theme.highlightPolyHunt;
      } else if (!done && state.activeCell === c.id) {
        ctx.fillStyle = state.lastStepKind === 'erase_loop' ? theme.erase : theme.active;
      } else {
        ctx.fillStyle = stateColors[state.cellStates[c.id]] || stateColors[STATE_UNVISITED];
      }
      ctx.fill();
    }

    // 1b. Highlight target polygon cell while hovering a dynamic compass arrow.
    if (state.player.active && state.hoverTargetCell >= 0 && state.hoverTargetCell < pm.cells.length) {
      const hc = pm.cells[state.hoverTargetCell];
      const hoverEnemy = findLivingPolyEnemy(state.hoverTargetCell);
      const hoverGoal = state.hoverTargetCell === state.player.goalCell;
      ctx.beginPath();
      hc.vertices.forEach((v, i) => {
        if (i === 0) ctx.moveTo(tx(v.x), ty(v.y));
        else ctx.lineTo(tx(v.x), ty(v.y));
      });
      ctx.closePath();
      if (hoverGoal) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
      } else if (hoverEnemy) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
      } else {
        ctx.fillStyle = theme.hoverFill;
        ctx.strokeStyle = theme.hoverStroke;
      }
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 2. Optional BFS solution path (centroid polyline)
    if (done && state.showSolution && pm.optimalCells && pm.optimalCells.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.lineWidth = Math.max(2, scale * 0.16);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pm.optimalCells.forEach((cid, i) => {
        const p = pm.cells[cid].center;
        if (i === 0) ctx.moveTo(tx(p.x), ty(p.y));
        else ctx.lineTo(tx(p.x), ty(p.y));
      });
      ctx.stroke();
      ctx.restore();
    }

    // 3. Player breadcrumb trail
    if (state.player.active && state.player.visitedCells && state.player.visitedCells.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.52)';
      ctx.lineWidth = Math.max(1.8, scale * 0.14);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.player.visitedCells.forEach((cid, i) => {
        const p = pm.cells[cid].center;
        if (i === 0) ctx.moveTo(tx(p.x), ty(p.y));
        else ctx.lineTo(tx(p.x), ty(p.y));
      });
      ctx.stroke();
      ctx.restore();
    }

    // 4. Start & Goal markers
    const unit = Math.max(7, Math.min(20, scale * 0.42));
    if (done || state.player.active) {
      const sc = pm.cells[pm.startCell].center;
      const gc = pm.cells[pm.goalCell].center;
      const half = unit * 0.62;
      ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
      ctx.fillRect(tx(sc.x) - half, ty(sc.y) - half, half * 2, half * 2);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = Math.max(1.4, unit * 0.11);
      ctx.strokeRect(tx(sc.x) - half, ty(sc.y) - half, half * 2, half * 2);

      const gx = tx(gc.x);
      const gy = ty(gc.y);
      const r = unit * 0.56;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(gx, gy - r);
      ctx.lineTo(gx + r, gy);
      ctx.lineTo(gx, gy + r);
      ctx.lineTo(gx - r, gy);
      ctx.closePath();
      ctx.fill();
    }

    // 5. Crisp polygonal walls (lineCap='round' joins angled corners smoothly)
    ctx.strokeStyle = theme.wall;
    ctx.lineWidth = Math.max(1.4, Math.min(2.8, scale * 0.085));
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const e of pm.edges) {
      if (state.edgeOpen[e.id]) continue;
      ctx.moveTo(tx(e.p1.x), ty(e.p1.y));
      ctx.lineTo(tx(e.p2.x), ty(e.p2.y));
    }
    ctx.stroke();

    // 5b. Health potions (emerald square with crisp white "+" cross)
    if (state.player.active && state.player.rpgEnabled && state.player.potions) {
      for (const pot of state.player.potions) {
        if (pot.collected) continue;
        const pc = pm.cells[pot.cell].center;
        drawPotionSquare(tx(pc.x), ty(pc.y), unit * 0.78);
      }
    }

    // 6. Tiered enemies (distinct crisp squares centered in polygon cells)
    if (state.player.active && state.player.enemies) {
      for (const enemy of state.player.enemies) {
        if (!enemy.alive) continue;
        const ec = pm.cells[enemy.cell].center;
        let fill = '#ef4444';
        let stroke = '#fecaca';
        let size = unit * 0.84;

        if (enemy.kind === 'brute') {
          fill = '#c026d3';
          stroke = '#f5d0fe';
          size = unit * 1.0;
        } else if (enemy.kind === 'stalker') {
          fill = '#f43f5e';
          stroke = '#fbbf24';
          size = unit * 0.9;
        }

        const ex = tx(ec.x) - size / 2;
        const ey = ty(ec.y) - size / 2;

        if (enemy.alert) {
          const ring = Math.max(2, unit * 0.16);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(ex - ring, ey - ring, size + ring * 2, size + ring * 2);
        }

        ctx.fillStyle = fill;
        ctx.fillRect(ex, ey, size, size);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = Math.max(1.2, size * 0.12);
        ctx.strokeRect(ex, ey, size, size);

        if (state.player.rpgEnabled && enemy.hp < enemy.maxHp) {
          const barW = Math.max(10, unit * 1.15);
          const barH = 3.5;
          const bx = tx(ec.x) - barW / 2;
          const by = ey - barH - 3;
          const ratio = Math.max(0, enemy.hp / Math.max(1, enemy.maxHp));
          ctx.fillStyle = 'rgba(12, 17, 27, 0.92)';
          ctx.fillRect(bx, by, barW, barH);
          ctx.fillStyle = ratio > 0.5 ? '#22c55e' : '#f87171';
          ctx.fillRect(bx, by, barW * ratio, barH);
        }
      }
    }

    // 7. Player square centered in current polygon cell + subtle doorway chevrons
    if (state.player.active) {
      if (!state.player.solved && !state.player.defeated && state.polyOpenExits && state.polyOpenExits.length > 0) {
        const chevSize = Math.max(4, Math.min(7, unit * 0.34));
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(1.5, unit * 0.11);
        for (const exit of state.polyOpenExits) {
          const isGoal = exit.neighbor === state.player.goalCell;
          const enemy = findLivingPolyEnemy(exit.neighbor);
          ctx.strokeStyle = isGoal ? '#fbbf24' : (enemy ? '#f87171' : theme.chevronDefault);
          ctx.save();
          ctx.translate(tx(exit.midX), ty(exit.midY));
          ctx.rotate(exit.theta);
          ctx.beginPath();
          ctx.moveTo(-chevSize * 0.5, -chevSize * 0.65);
          ctx.lineTo(chevSize * 0.5, 0);
          ctx.lineTo(-chevSize * 0.5, chevSize * 0.65);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      const pc = pm.cells[state.player.posCell].center;
      const size = unit * 0.88;
      const px = tx(pc.x) - size / 2;
      const py = ty(pc.y) - size / 2;
      const flashActive = state.combatFlash && performance.now() < state.combatFlash.untilMs;
      if (state.player.solved) {
        ctx.fillStyle = '#34d399';
      } else if (state.player.defeated) {
        ctx.fillStyle = '#7f1d1d';
      } else if (flashActive && state.combatFlash.kind === 'levelup') {
        ctx.fillStyle = '#fbbf24';
      } else if (flashActive && state.combatFlash.kind === 'heal') {
        ctx.fillStyle = '#10b981';
      } else {
        ctx.fillStyle = '#f97316';
      }
      ctx.fillRect(px, py, size, size);
      ctx.strokeStyle = flashActive && state.combatFlash.kind === 'levelup'
        ? '#fef08a'
        : (flashActive && state.combatFlash.kind === 'heal' ? '#a7f3d0' : '#fff7ed');
      ctx.lineWidth = Math.max(1.4, size * 0.12);
      ctx.strokeRect(px, py, size, size);

      drawPlayerHealthAndLevel(px, py, size, state.player);
    }
  }

  init();
})();
