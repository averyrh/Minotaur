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
  const UI_STORAGE_KEY = 'minotaur.ui.v1';
  const CUBE3D_CONTRAST_STORAGE_KEY = 'minotaur.cube3d.wireContrast';
  const CUBE3D_EXPLODE_STORAGE_KEY = 'minotaur.cube3d.explodeSpacing';
  const HYPER4D_EXPLODE_STORAGE_KEY = 'minotaur.hyper4d.explodeSpacing';
  const HINTS_STORAGE_KEY = 'minotaur.hints.seen.v1';
  const DEFAULT_THEME = 'amber';
  const VALID_SS_IDLE_MINUTES = [0, 1, 2, 5, 10];
  const UI_DEFAULTS = {
    genOpen: true,
    navOpen: false,
    legendOpen: false,
    algoInfoOpen: false,
    focusMode: false,
    autoCollapseGenOnPlay: true,
    autoOpenNavOnSpatial: true,
    compactHud: false,
    galleryHighContrast: false,
    screensaverIdleMinutes: 0,
    screensaverCaption: true,
  };

  const THEMES = [
    {
      id: 'amber',
      category: 'dark',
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
      cubeFrame: 'rgba(236, 230, 216, 0.30)',
      cubeFloor: 'rgba(38, 36, 32, 0.56)',
      cubeWallPane: 'rgba(236, 230, 216, 0.16)',
      cubeShaftUp: '#38bdf8',
      cubeShaftDown: '#f59e0b',
      cubeText: '#f4f4f5',
      cubeCorridorOutline: 'rgba(236, 230, 216, 0.55)',
      hyperFuture: '#22d3ee',
      hyperPast: '#c084fc',
      hyperBridge: '#a78bfa',
    },
    {
      id: 'forest',
      category: 'dark',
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
      cubeFrame: 'rgba(214, 238, 225, 0.30)',
      cubeFloor: 'rgba(27, 52, 41, 0.56)',
      cubeWallPane: 'rgba(214, 238, 225, 0.16)',
      cubeShaftUp: '#38bdf8',
      cubeShaftDown: '#f59e0b',
      cubeText: '#e7f5ee',
      cubeCorridorOutline: 'rgba(214, 238, 225, 0.55)',
      hyperFuture: '#38bdf8',
      hyperPast: '#e879f9',
      hyperBridge: '#a78bfa',
    },
    {
      id: 'parchment',
      category: 'light',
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
      cubeFrame: 'rgba(44, 36, 27, 0.42)',
      cubeFloor: 'rgba(226, 217, 200, 0.68)',
      cubeWallPane: 'rgba(44, 36, 27, 0.18)',
      cubeShaftUp: '#0284c7',
      cubeShaftDown: '#c2410c',
      cubeText: '#231e18',
      cubeCorridorOutline: 'rgba(44, 36, 27, 0.62)',
      hyperFuture: '#0284c7',
      hyperPast: '#7e22ce',
      hyperBridge: '#6d28d9',
    },
    {
      id: 'crimson',
      category: 'dark',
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
      cubeFrame: 'rgba(243, 223, 227, 0.30)',
      cubeFloor: 'rgba(47, 29, 34, 0.56)',
      cubeWallPane: 'rgba(243, 223, 227, 0.16)',
      cubeShaftUp: '#38bdf8',
      cubeShaftDown: '#fb923c',
      cubeText: '#f7ecee',
      cubeCorridorOutline: 'rgba(243, 223, 227, 0.55)',
      hyperFuture: '#22d3ee',
      hyperPast: '#c084fc',
      hyperBridge: '#a78bfa',
    },
    {
      id: 'slate',
      category: 'dark',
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
      cubeFrame: 'rgba(219, 231, 247, 0.30)',
      cubeFloor: 'rgba(28, 48, 72, 0.56)',
      cubeWallPane: 'rgba(219, 231, 247, 0.16)',
      cubeShaftUp: '#38bdf8',
      cubeShaftDown: '#f59e0b',
      cubeText: '#e6edf7',
      cubeCorridorOutline: 'rgba(219, 231, 247, 0.55)',
      hyperFuture: '#2dd4bf',
      hyperPast: '#e879f9',
      hyperBridge: '#c084fc',
    },
    {
      id: 'dungeon',
      category: 'dark',
      name: 'Stone Crypt',
      description: 'Weathered torchlit stone with burnished brass accents',
      swatches: ['#121110', '#25221f', '#e09f52', '#f3ede4'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#141311',
        [STATE_VISITED]:   '#2b2723',
        [STATE_FRONTIER]:  'rgba(96, 165, 250, 0.50)',
        [STATE_WALK]:      'rgba(251, 191, 36, 0.54)',
        [STATE_ACTIVESET]: 'rgba(94, 234, 212, 0.34)',
        [STATE_HUNT]:      'rgba(94, 234, 212, 0.56)',
        [STATE_FINALIZED]: '#23201c',
      },
      wall: '#e2dacc',
      weaveUnder: '#0a0908',
      weaveOver: '#3a342e',
      laneLine: 'rgba(226, 218, 204, 0.09)',
      active: '#e09f52',
      erase: '#f87171',
      highlightDefault: 'rgba(224, 159, 82, 0.24)',
      highlightHunt: 'rgba(94, 234, 212, 0.20)',
      highlightErase: 'rgba(248, 113, 113, 0.55)',
      highlightPolyHunt: 'rgba(94, 234, 212, 0.45)',
      highlightPolyErase: 'rgba(248, 113, 113, 0.65)',
      hoverFill: 'rgba(224, 159, 82, 0.24)',
      hoverStroke: 'rgba(224, 159, 82, 0.85)',
      chevronDefault: '#f3c88e',
      hpBarBg: 'rgba(18, 17, 16, 0.94)',
      hpBarBorder: 'rgba(226, 218, 204, 0.72)',
      playerLevelText: '#140c04',
      cubeFrame: 'rgba(226, 218, 204, 0.30)',
      cubeFloor: 'rgba(42, 38, 34, 0.58)',
      cubeWallPane: 'rgba(226, 218, 204, 0.17)',
      cubeShaftUp: '#7dd3fc',
      cubeShaftDown: '#e09f52',
      cubeText: '#f3ede4',
      cubeCorridorOutline: 'rgba(226, 218, 204, 0.58)',
      hyperFuture: '#5eead4',
      hyperPast: '#d8b4fe',
      hyperBridge: '#c084fc',
    },
    {
      id: 'amethyst',
      category: 'dark',
      name: 'Astral Amethyst',
      description: 'Deep twilight violet with luminous lavender walls',
      swatches: ['#0f0b18', '#211a36', '#c084fc', '#f2edff'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#120d1d',
        [STATE_VISITED]:   '#261d40',
        [STATE_FRONTIER]:  'rgba(103, 232, 249, 0.50)',
        [STATE_WALK]:      'rgba(244, 114, 182, 0.54)',
        [STATE_ACTIVESET]: 'rgba(129, 140, 248, 0.36)',
        [STATE_HUNT]:      'rgba(129, 140, 248, 0.58)',
        [STATE_FINALIZED]: '#1d1633',
      },
      wall: '#e8deff',
      weaveUnder: '#080510',
      weaveOver: '#362a57',
      laneLine: 'rgba(232, 222, 255, 0.09)',
      active: '#c084fc',
      erase: '#fb7185',
      highlightDefault: 'rgba(192, 132, 252, 0.24)',
      highlightHunt: 'rgba(129, 140, 248, 0.22)',
      highlightErase: 'rgba(251, 113, 133, 0.55)',
      highlightPolyHunt: 'rgba(129, 140, 248, 0.45)',
      highlightPolyErase: 'rgba(251, 113, 133, 0.65)',
      hoverFill: 'rgba(192, 132, 252, 0.24)',
      hoverStroke: 'rgba(192, 132, 252, 0.85)',
      chevronDefault: '#e9d5ff',
      hpBarBg: 'rgba(15, 11, 24, 0.94)',
      hpBarBorder: 'rgba(232, 222, 255, 0.72)',
      playerLevelText: '#0f0b18',
      cubeFrame: 'rgba(232, 222, 255, 0.28)',
      cubeFloor: 'rgba(38, 28, 62, 0.56)',
      cubeWallPane: 'rgba(232, 222, 255, 0.16)',
      cubeShaftUp: '#38bdf8',
      cubeShaftDown: '#f472b6',
      cubeText: '#f2edff',
      cubeCorridorOutline: 'rgba(232, 222, 255, 0.56)',
      hyperFuture: '#67e8f9',
      hyperPast: '#f0abfc',
      hyperBridge: '#c084fc',
    },
    {
      id: 'oceanic',
      category: 'dark',
      name: 'Abyssal Trench',
      description: 'Deep sea teal with bioluminescent cyan accents',
      swatches: ['#071318', '#142c36', '#22d3ee', '#e6f7fb'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#09181e',
        [STATE_VISITED]:   '#143642',
        [STATE_FRONTIER]:  'rgba(52, 211, 153, 0.52)',
        [STATE_WALK]:      'rgba(253, 224, 71, 0.50)',
        [STATE_ACTIVESET]: 'rgba(45, 212, 191, 0.36)',
        [STATE_HUNT]:      'rgba(45, 212, 191, 0.58)',
        [STATE_FINALIZED]: '#102b36',
      },
      wall: '#c6f2f8',
      weaveUnder: '#040c10',
      weaveOver: '#1f4554',
      laneLine: 'rgba(198, 242, 248, 0.09)',
      active: '#22d3ee',
      erase: '#fb7185',
      highlightDefault: 'rgba(34, 211, 238, 0.24)',
      highlightHunt: 'rgba(45, 212, 191, 0.20)',
      highlightErase: 'rgba(251, 113, 133, 0.55)',
      highlightPolyHunt: 'rgba(45, 212, 191, 0.45)',
      highlightPolyErase: 'rgba(251, 113, 133, 0.65)',
      hoverFill: 'rgba(34, 211, 238, 0.24)',
      hoverStroke: 'rgba(34, 211, 238, 0.85)',
      chevronDefault: '#a5f3fc',
      hpBarBg: 'rgba(7, 19, 24, 0.94)',
      hpBarBorder: 'rgba(198, 242, 248, 0.72)',
      playerLevelText: '#04151c',
      cubeFrame: 'rgba(198, 242, 248, 0.28)',
      cubeFloor: 'rgba(20, 52, 64, 0.56)',
      cubeWallPane: 'rgba(198, 242, 248, 0.16)',
      cubeShaftUp: '#22d3ee',
      cubeShaftDown: '#fbbf24',
      cubeText: '#e6f7fb',
      cubeCorridorOutline: 'rgba(198, 242, 248, 0.56)',
      hyperFuture: '#5eead4',
      hyperPast: '#a78bfa',
      hyperBridge: '#38bdf8',
    },
    {
      id: 'cyberpunk',
      category: 'arcade',
      name: 'Neon Grid',
      description: 'Electric magenta & cyan synthwave arcade grid',
      swatches: ['#070511', '#191233', '#f43f8e', '#00f5ff'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#090616',
        [STATE_VISITED]:   '#1e133b',
        [STATE_FRONTIER]:  'rgba(0, 245, 255, 0.52)',
        [STATE_WALK]:      'rgba(250, 204, 21, 0.54)',
        [STATE_ACTIVESET]: 'rgba(192, 132, 252, 0.36)',
        [STATE_HUNT]:      'rgba(192, 132, 252, 0.58)',
        [STATE_FINALIZED]: '#160d2c',
      },
      wall: '#00f5ff',
      weaveUnder: '#04020a',
      weaveOver: '#3a1f5c',
      laneLine: 'rgba(0, 245, 255, 0.11)',
      active: '#f43f8e',
      erase: '#fb7185',
      highlightDefault: 'rgba(244, 63, 142, 0.26)',
      highlightHunt: 'rgba(192, 132, 252, 0.24)',
      highlightErase: 'rgba(251, 113, 133, 0.58)',
      highlightPolyHunt: 'rgba(192, 132, 252, 0.48)',
      highlightPolyErase: 'rgba(251, 113, 133, 0.68)',
      hoverFill: 'rgba(0, 245, 255, 0.22)',
      hoverStroke: 'rgba(0, 245, 255, 0.90)',
      chevronDefault: '#7ef9ff',
      hpBarBg: 'rgba(7, 5, 17, 0.95)',
      hpBarBorder: 'rgba(0, 245, 255, 0.78)',
      playerLevelText: '#ffffff',
      cubeFrame: 'rgba(0, 245, 255, 0.34)',
      cubeFloor: 'rgba(26, 16, 52, 0.60)',
      cubeWallPane: 'rgba(244, 63, 142, 0.20)',
      cubeShaftUp: '#00f5ff',
      cubeShaftDown: '#f43f8e',
      cubeText: '#f7f0ff',
      cubeCorridorOutline: 'rgba(0, 245, 255, 0.62)',
      hyperFuture: '#00f5ff',
      hyperPast: '#ff4fd8',
      hyperBridge: '#a78bfa',
    },
    {
      id: 'terminal',
      category: 'arcade',
      name: 'Phosphor CRT',
      description: 'Retro green phosphor monochrome vector monitor',
      swatches: ['#040d06', '#0d2413', '#34ff6d', '#c8ffcf'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#051108',
        [STATE_VISITED]:   '#0f2c16',
        [STATE_FRONTIER]:  'rgba(253, 224, 71, 0.50)',
        [STATE_WALK]:      'rgba(103, 232, 249, 0.50)',
        [STATE_ACTIVESET]: 'rgba(134, 239, 172, 0.32)',
        [STATE_HUNT]:      'rgba(134, 239, 172, 0.56)',
        [STATE_FINALIZED]: '#0b2110',
      },
      wall: '#34ff6d',
      weaveUnder: '#020703',
      weaveOver: '#1c4d28',
      laneLine: 'rgba(52, 255, 109, 0.11)',
      active: '#86ff9f',
      erase: '#fb7185',
      highlightDefault: 'rgba(52, 255, 109, 0.24)',
      highlightHunt: 'rgba(134, 239, 172, 0.22)',
      highlightErase: 'rgba(251, 113, 133, 0.55)',
      highlightPolyHunt: 'rgba(134, 239, 172, 0.45)',
      highlightPolyErase: 'rgba(251, 113, 133, 0.65)',
      hoverFill: 'rgba(52, 255, 109, 0.24)',
      hoverStroke: 'rgba(52, 255, 109, 0.90)',
      chevronDefault: '#86ff9f',
      hpBarBg: 'rgba(4, 13, 6, 0.95)',
      hpBarBorder: 'rgba(52, 255, 109, 0.78)',
      playerLevelText: '#031206',
      cubeFrame: 'rgba(134, 255, 159, 0.32)',
      cubeFloor: 'rgba(14, 40, 20, 0.60)',
      cubeWallPane: 'rgba(52, 255, 109, 0.16)',
      cubeShaftUp: '#67e8f9',
      cubeShaftDown: '#fde047',
      cubeText: '#c8ffcf',
      cubeCorridorOutline: 'rgba(52, 255, 109, 0.60)',
      hyperFuture: '#67e8f9',
      hyperPast: '#fde047',
      hyperBridge: '#34ff6d',
    },
    {
      id: 'blueprint',
      category: 'arcade',
      name: 'Architect Blueprint',
      description: 'Drafting table cobalt with crisp chalk-white lines',
      swatches: ['#0b2242', '#163b6e', '#7dd3fc', '#f0f6ff'],
      isLight: false,
      stateColors: {
        [STATE_UNVISITED]: '#0d274c',
        [STATE_VISITED]:   '#1a447d',
        [STATE_FRONTIER]:  'rgba(252, 211, 77, 0.50)',
        [STATE_WALK]:      'rgba(125, 211, 252, 0.50)',
        [STATE_ACTIVESET]: 'rgba(110, 231, 183, 0.32)',
        [STATE_HUNT]:      'rgba(110, 231, 183, 0.54)',
        [STATE_FINALIZED]: '#153969',
      },
      wall: '#f0f6ff',
      weaveUnder: '#06152b',
      weaveOver: '#2c5b99',
      laneLine: 'rgba(240, 246, 255, 0.12)',
      active: '#ffffff',
      erase: '#fb7185',
      highlightDefault: 'rgba(125, 211, 252, 0.26)',
      highlightHunt: 'rgba(110, 231, 183, 0.22)',
      highlightErase: 'rgba(251, 113, 133, 0.55)',
      highlightPolyHunt: 'rgba(110, 231, 183, 0.45)',
      highlightPolyErase: 'rgba(251, 113, 133, 0.65)',
      hoverFill: 'rgba(125, 211, 252, 0.24)',
      hoverStroke: 'rgba(240, 246, 255, 0.90)',
      chevronDefault: '#bae6fd',
      hpBarBg: 'rgba(11, 34, 66, 0.95)',
      hpBarBorder: 'rgba(240, 246, 255, 0.80)',
      playerLevelText: '#0b2242',
      cubeFrame: 'rgba(240, 246, 255, 0.44)',
      cubeFloor: 'rgba(22, 59, 110, 0.58)',
      cubeWallPane: 'rgba(240, 246, 255, 0.20)',
      cubeShaftUp: '#7dd3fc',
      cubeShaftDown: '#fcd34d',
      cubeText: '#f0f6ff',
      cubeCorridorOutline: 'rgba(240, 246, 255, 0.74)',
      hyperFuture: '#67e8f9',
      hyperPast: '#f9a8d4',
      hyperBridge: '#bae6fd',
    },
    {
      id: 'alabaster',
      category: 'light',
      name: 'Nordic Frost',
      description: 'Crisp minimalist daylight palette with cobalt ink walls',
      swatches: ['#eef2f6', '#ffffff', '#1d4ed8', '#0f172a'],
      isLight: true,
      stateColors: {
        [STATE_UNVISITED]: '#e2e8f0',
        [STATE_VISITED]:   '#ffffff',
        [STATE_FRONTIER]:  'rgba(2, 132, 199, 0.34)',
        [STATE_WALK]:      'rgba(217, 119, 6, 0.36)',
        [STATE_ACTIVESET]: 'rgba(13, 148, 136, 0.22)',
        [STATE_HUNT]:      'rgba(13, 148, 136, 0.36)',
        [STATE_FINALIZED]: '#f1f5f9',
      },
      wall: '#0f172a',
      weaveUnder: '#cbd5e1',
      weaveOver: '#ffffff',
      laneLine: 'rgba(15, 23, 42, 0.10)',
      active: '#1d4ed8',
      erase: '#dc2626',
      highlightDefault: 'rgba(29, 78, 216, 0.18)',
      highlightHunt: 'rgba(13, 148, 136, 0.18)',
      highlightErase: 'rgba(220, 38, 38, 0.40)',
      highlightPolyHunt: 'rgba(13, 148, 136, 0.34)',
      highlightPolyErase: 'rgba(220, 38, 38, 0.48)',
      hoverFill: 'rgba(29, 78, 216, 0.16)',
      hoverStroke: 'rgba(29, 78, 216, 0.85)',
      chevronDefault: '#1d4ed8',
      hpBarBg: 'rgba(15, 23, 42, 0.90)',
      hpBarBorder: 'rgba(255, 255, 255, 0.88)',
      playerLevelText: '#ffffff',
      cubeFrame: 'rgba(15, 23, 42, 0.38)',
      cubeFloor: 'rgba(226, 232, 240, 0.72)',
      cubeWallPane: 'rgba(15, 23, 42, 0.16)',
      cubeShaftUp: '#0284c7',
      cubeShaftDown: '#ea580c',
      cubeText: '#0f172a',
      cubeCorridorOutline: 'rgba(15, 23, 42, 0.58)',
      hyperFuture: '#0284c7',
      hyperPast: '#7c3aed',
      hyperBridge: '#4f46e5',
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

  const CHAOS_SHORT_NAMES = {
    dfs: 'DFS',
    kruskal: 'Kruskal',
    prim: 'Prim',
    wilson: 'Wilson',
    aldous_broder: 'Aldous-Broder',
    hunt_and_kill: 'Hunt & Kill',
    growing_tree: 'Growing Tree',
    origin_shift: 'Origin Shift',
    noise_mst: 'Noise MST',
    houston: 'Houston',
    recursive_division: 'Rec. Division',
    eller: 'Eller',
    sidewinder: 'Sidewinder',
    binary_tree: 'Binary Tree',
    backbite: 'Backbite',
  };

  // Curated 12-color vivid palette for Algorithm Zones overlay (legible on dark & light themes).
  const ZONE_PALETTE = [
    [56, 189, 248],  // Sky
    [245, 158, 11],  // Amber
    [16, 185, 129],  // Emerald
    [167, 139, 250], // Violet
    [251, 113, 133], // Rose
    [45, 212, 191],  // Teal
    [251, 146, 60],  // Orange
    [129, 140, 248], // Indigo
    [163, 230, 53],  // Lime
    [232, 121, 249], // Fuchsia
    [250, 204, 21],  // Yellow
    [248, 113, 113], // Coral
  ];

  const CUBE3D_MODES = ['nowalls', 'walls', 'exploded'];
  const HYPER4D_MODES = ['morph', 'gallery', 'tesseract'];
  const HYPER4D_INNER_MODES = ['nowalls', 'walls', 'exploded'];
  const HYPER4D_PLANES = ['xyz', 'tyz', 'xtz', 'xyt'];

  function createFallbackHyper4DViewState() {
    return {
      yaw: -0.62,
      pitch: 0.48,
      zoom: 1.0,
      targetYaw: -0.62,
      targetPitch: 0.48,
      targetZoom: 1.0,
      zSpread: 1.0,
      targetZSpread: 1.0,
      viewMode: 'tesseract',
      innerMode: 'nowalls',
      wireOpacity: 0.75,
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
      sliceZ: 0,
      autoFollowT: true,
      autoFollowZ: true,
      ghostTemporal: false,
      showAllRifts: false,
      peekT: null,
      hoverTargetCell: -1,
      hitTargets4D: [],
      sliceTransform: null,
      dragState: null,
      rafId: null,
    };
  }

  function createFallbackCubeViewState() {
    return {
      yaw: -0.62,
      pitch: 0.48,
      zoom: 1.0,
      targetYaw: -0.62,
      targetPitch: 0.48,
      targetZoom: 1.0,
      zSpread: 1.0,
      targetZSpread: 1.0,
      viewMode: 'nowalls',
      wireOpacity: 0.75,
      wireContrast: 1.0,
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
    };
  }

  // Application state
  const state = {
    topologies: [],
    algorithms: [],
    dimension: 2,
    topology: 'square',
    savedDimsByTopology: {},
    mode: 'timed', // 'timed' | 'stepwise' | 'instant'
    durationSec: 3.0,
    sessionId: null,
    maze: null,
    stepIndex: 0,       // Number of steps applied (0..steps.length)
    walls: null,        // Square grid: Uint8Array wall bitmasks
    weave: null,        // Square grid: Uint8Array weave bridge modes (0, 1=NS over, 2=EW over)
    edgeOpen: null,     // Poly graph: Uint8Array open flags per edgeId
    walls3d: null,      // Cube3D lattice: Uint8Array 6-bit wall bitmasks
    cubeEdges: null,    // Cube3D lattice: edge descriptors from backend
    cube3dView: window.MinotaurCube3D ? window.MinotaurCube3D.createViewState() : createFallbackCubeViewState(),
    cubeLock: true,     // Lock W=H=D when on cube3d
    cubePanelSig: '',   // Change key to avoid rebuilding 3D side panel DOM on timer ticks
    cubeOpenExits: [],  // Open 6-way exits for current cube3d cell (for 1-6 hotkeys)
    walls4d: null,      // Hyper4D lattice: Uint8Array 8-bit wall bitmasks
    hyperEdges: null,   // Hyper4D lattice: edge descriptors from backend
    hyper4dView: window.MinotaurHyper4D ? window.MinotaurHyper4D.createViewState() : createFallbackHyper4DViewState(),
    hyperPanelSig: '',  // Change key to avoid rebuilding 4D side panel DOM on timer ticks
    hyperOpenExits: [], // Open 8-way exits for current hyper4d cell (for 1-8 hotkeys)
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
    screensaverActive: false,
    showHeatmap: false,
    showZones: true,
    hoverZoneAlgo: null,
    pinnedZoneAlgo: null,
    zoneVisuals: null,
    chaos: {
      layout: 'voronoi',
      zones: 0,
      allMode: true,
      selectedAlgos: new Set(),
    },
    player: { active: false, topology: 'square', pos: { x: 0, y: 0 }, posCell: 0, startCell: 0, goalCell: 0, visitedCells: [], moves: 0, visited: [], enemies: [], potions: [], solved: false, defeated: false, enemiesEnabled: false, rpgEnabled: false, wideCorridors: false, playScale: 1, optimalMoves: 0, hp: 0, maxHp: 0, level: 0, xp: 0, xpToNext: 0, attack: 0, lastEvent: '', elapsedMs: 0 },
    bump: null,         // { dir, untilMs }
    combatFlash: null,  // { kind: 'combat'|'levelup', untilMs }
    moveQueue: [],
    moving: false,
    hudTimerId: null,
    puzzleRafId: null,
    resizeRafId: null,
    bumpTimerId: null,
    combatFlashTimerId: null,
    echoHintTimerId: null,
    timerAnchorMs: 0,
    theme: DEFAULT_THEME,
    themeAuto: false,
    themeFilter: 'all',
    settingsOpen: false,
    settingsOpener: null,
    hotkeysOpen: false,
    hotkeysOpener: null,
    ui: { ...UI_DEFAULTS },
    codexEntries: [],
    codexUnread: false,
    selectedMutators: new Set(),
    cubeExplodeSpacing: 2.15,
    hyperExplodeSpacing: 2.05,
    lastMutationCount: 0,
    fxRafId: null,
    hintsSeen: new Set(),
    onboardingHintTimerId: null,
    undoPreviewCell: null,
    resizeObserver: null,
    stagePulseTimerId: null,
    // Async race-condition guards
    genAbortController: null,
    genSeq: 0,
    playerRunSeq: 0,
    // Relaxing puzzle gamification state
    playStyle: 'explore',      // 'explore' | 'time_trial' | 'action'
    trialRule: 'zen_pace',     // 'zen_pace' | 'countdown'
    waystoneCount: 0,
    fogRadius: 0,
    showGhost: true,
    ghostTrail: [],
    pbGhostTrail: null,
    ghostPos: null,
    chalkCells: new Set(),
    echoHint: null,
    compareRoute: false,
    activeDailyDate: null,
    activeStudy: null,
    dailySpec: null,
    studiesCatalog: null,
    timeoutInFlight: false,
    preservePuzzleContext: false,
    lastRunRecordedKey: null,
  };

  // DOM references
  const el = {
    dimButtons:      Array.from(document.querySelectorAll('.dim-btn')),
    topologySelect:  document.getElementById('topology-select'),
    topologyDesc:    document.getElementById('topology-desc'),
    algoSelect:      document.getElementById('algo-select'),
    algoCategory:    document.getElementById('algo-category'),
    algoTime:        document.getElementById('algo-time'),
    algoSpace:       document.getElementById('algo-space'),
    algoHow:         document.getElementById('algo-how'),
    algoBias:        document.getElementById('algo-bias'),
    chaosPanel:      document.getElementById('chaos-panel'),
    chaosSummaryBadge: document.getElementById('chaos-summary-badge'),
    chaosLayoutButtons: Array.from(document.querySelectorAll('.chaos-layout-btn')),
    chaosLayoutHint: document.getElementById('chaos-layout-hint'),
    chaosZonesInput: document.getElementById('chaos-zones-input'),
    chaosZonesVal:   document.getElementById('chaos-zones-val'),
    chaosZonePresets: Array.from(document.querySelectorAll('.chaos-zone-preset')),
    chaosPoolAll:    document.getElementById('chaos-pool-all'),
    chaosPoolShuffle: document.getElementById('chaos-pool-shuffle'),
    chaosPoolClear:  document.getElementById('chaos-pool-clear'),
    chaosAlgoPool:   document.getElementById('chaos-algo-pool'),
    chaosPoolHint:   document.getElementById('chaos-pool-hint'),
    widthLabel:      document.getElementById('width-label'),
    widthInput:      document.getElementById('width-input'),
    widthVal:        document.getElementById('width-val'),
    heightGroup:     document.getElementById('height-group'),
    heightInput:     document.getElementById('height-input'),
    heightVal:       document.getElementById('height-val'),
    cubeLockRow:     document.getElementById('cube-lock-row'),
    cubeLockInput:   document.getElementById('cube-lock-input'),
    cubeLockLabel:   document.getElementById('cube-lock-label'),
    depthGroup:      document.getElementById('depth-group'),
    depthInput:      document.getElementById('depth-input'),
    depthVal:        document.getElementById('depth-val'),
    sizetGroup:      document.getElementById('sizet-group'),
    sizetInput:      document.getElementById('sizet-input'),
    sizetVal:        document.getElementById('sizet-val'),
    seedInput:       document.getElementById('seed-input'),
    randomSeedBtn:   document.getElementById('random-seed-btn'),
    modeButtons:     Array.from(document.querySelectorAll('.seg-btn')),
    timedControls:   document.getElementById('timed-controls'),
    stepControls:    document.getElementById('step-controls'),
    durationInput:   document.getElementById('duration-input'),
    durationVal:     document.getElementById('duration-val'),
    presetButtons:   Array.from(document.querySelectorAll('.preset-btn[data-dur]')),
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
    overlayZonesRow: document.getElementById('overlay-zones-row'),
    overlayZones:    document.getElementById('overlay-zones'),
    zoneLegend:      document.getElementById('zone-legend'),
    optWideRow:      document.getElementById('opt-wide-row'),
    optWide:         document.getElementById('opt-wide'),
    optEnemies:      document.getElementById('opt-enemies'),
    optRpgRow:       document.getElementById('opt-rpg-row'),
    optRpg:          document.getElementById('opt-rpg'),
    codexBtn:        document.getElementById('codex-btn'),
    codexUnreadDot:  document.getElementById('codex-unread-dot'),
    copyLinkBtn:     document.getElementById('copy-link-btn'),
    algoPersonalityTag: document.getElementById('algo-personality-tag'),
    algoCodexBadge:  document.getElementById('algo-codex-badge'),
    algoRecommendedBtn: document.getElementById('algo-recommended-btn'),
    chaosRecipeBtns: Array.from(document.querySelectorAll('.chaos-recipe-btn')),
    zoneHoverTooltip: document.getElementById('zone-hover-tooltip'),
    mutatorRow:      document.getElementById('mutator-row'),
    mutatorChips:    Array.from(document.querySelectorAll('.mutator-chip')),
    openHuntBtn:     document.getElementById('open-hunt-btn'),
    cube3dExplodeBar: document.getElementById('cube3d-explode-bar'),
    cube3dExplodeSlider: document.getElementById('cube3d-explode-slider'),
    cube3dExplodeVal: document.getElementById('cube3d-explode-val'),
    hyper4dExplodeBar: document.getElementById('hyper4d-explode-bar'),
    hyper4dExplodeSlider: document.getElementById('hyper4d-explode-slider'),
    hyper4dExplodeVal: document.getElementById('hyper4d-explode-val'),
    themeAutoBtn:    document.getElementById('theme-auto-btn'),
    prefSfxVolume:   document.getElementById('pref-sfx-volume'),
    prefSfxVolumeVal: document.getElementById('pref-sfx-volume-val'),
    prefGalleryContrast: document.getElementById('pref-gallery-contrast'),
    onboardingHint:  document.getElementById('onboarding-hint'),
    touchSpatialPad: document.getElementById('touch-spatial-pad'),
    touchSpatialBtns: Array.from(document.querySelectorAll('.touch-spatial-btn')),
    playStyleBtns:   Array.from(document.querySelectorAll('.play-style-btn')),
    puzzleOptions:   document.getElementById('puzzle-options'),
    optWaystones:    document.getElementById('opt-waystones'),
    optFog:          document.getElementById('opt-fog'),
    trialOptions:    document.getElementById('trial-options'),
    trialRuleBtns:   Array.from(document.querySelectorAll('.trial-rule-btn')),
    optGhost:        document.getElementById('opt-ghost'),
    openSeriesBtn:   document.getElementById('open-series-btn'),
    actionOptions:   document.getElementById('action-options'),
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
    cube3dToolbar:   document.getElementById('cube3d-toolbar'),
    cube3dModeBtns:  Array.from(document.querySelectorAll('.cube3d-mode-btn')),
    cube3dWireBar:   document.getElementById('cube3d-wire-bar'),
    cube3dWireOpacity: document.getElementById('cube3d-wire-opacity'),
    cube3dWireVal:   document.getElementById('cube3d-wire-val'),
    cube3dWireContrast: document.getElementById('cube3d-wire-contrast'),
    cube3dContrastVal:  document.getElementById('cube3d-contrast-val'),
    cube3dSliceBar:  document.getElementById('cube3d-slice-bar'),
    cube3dAxisGroup: document.getElementById('cube3d-axis-group'),
    cube3dAxisBtns:  Array.from(document.querySelectorAll('.cube3d-axis-btn')),
    cube3dSlicePrev: document.getElementById('cube3d-slice-prev'),
    cube3dSliceLabel: document.getElementById('cube3d-slice-label'),
    cube3dSliceNext: document.getElementById('cube3d-slice-next'),
    cube3dFollowBtn: document.getElementById('cube3d-follow-btn'),
    cube3dCamBtns:   Array.from(document.querySelectorAll('.cube3d-cam-btn')),
    cube3dPanel:     document.getElementById('cube3d-panel'),
    cube3dCoordBadge: document.getElementById('cube3d-coord-badge'),
    cube3dSliceCanvas: document.getElementById('cube3d-slice-canvas'),
    cube3dLayerStrip: document.getElementById('cube3d-layer-strip'),
    cube3dMovePad:   document.getElementById('cube3d-move-pad'),
    cube3dExitList:  document.getElementById('cube3d-exit-list'),
    hyper4dToolbar:  document.getElementById('hyper4d-toolbar'),
    hyper4dModeBtns: Array.from(document.querySelectorAll('.hyper4d-mode-btn')),
    hyper4dPlaneBar: document.getElementById('hyper4d-plane-bar'),
    hyper4dPlaneBtns: Array.from(document.querySelectorAll('.hyper4d-plane-btn')),
    hyper4dInnerBar: document.getElementById('hyper4d-inner-bar'),
    hyper4dInnerBtns: Array.from(document.querySelectorAll('.hyper4d-inner-btn')),
    hyper4dWStepper: document.getElementById('hyper4d-w-stepper'),
    hyper4dWPrev:    document.getElementById('hyper4d-w-prev'),
    hyper4dWLabel:   document.getElementById('hyper4d-w-label'),
    hyper4dWNext:    document.getElementById('hyper4d-w-next'),
    hyper4dGhostBtn: document.getElementById('hyper4d-ghost-btn'),
    hyper4dWireBar:  document.getElementById('hyper4d-wire-bar'),
    hyper4dWireOpacity: document.getElementById('hyper4d-wire-opacity'),
    hyper4dWireVal:  document.getElementById('hyper4d-wire-val'),
    hyper4dGalleryBar: document.getElementById('hyper4d-gallery-bar'),
    hyper4dRiftsBtn: document.getElementById('hyper4d-rifts-btn'),
    hyper4dTimeBar:  document.getElementById('hyper4d-time-bar'),
    hyper4dTPrev:    document.getElementById('hyper4d-t-prev'),
    hyper4dTLabel:   document.getElementById('hyper4d-t-label'),
    hyper4dTNext:    document.getElementById('hyper4d-t-next'),
    hyper4dTFollowBtn: document.getElementById('hyper4d-t-follow-btn'),
    hyper4dCamBtns:  Array.from(document.querySelectorAll('.hyper4d-cam-btn')),
    hyper4dMorphBar: document.getElementById('hyper4d-morph-bar'),
    hyper4dMorphPast: document.getElementById('hyper4d-morph-past'),
    hyper4dMorphSlider: document.getElementById('hyper4d-morph-slider'),
    hyper4dMorphTicks: document.getElementById('hyper4d-morph-ticks'),
    hyper4dMorphFuture: document.getElementById('hyper4d-morph-future'),
    hyper4dMorphVal: document.getElementById('hyper4d-morph-val'),
    hyper4dMorphPlay: document.getElementById('hyper4d-morph-play'),
    hyper4dPanel:    document.getElementById('hyper4d-panel'),
    hyper4dCoordBadge: document.getElementById('hyper4d-coord-badge'),
    hyper4dTimeStrip: document.getElementById('hyper4d-time-strip'),
    hyper4dSliceCanvas: document.getElementById('hyper4d-slice-canvas'),
    hyper4dLayerStrip: document.getElementById('hyper4d-layer-strip'),
    hyper4dMovePad:  document.getElementById('hyper4d-move-pad'),
    hyper4dExitList: document.getElementById('hyper4d-exit-list'),
    statusPill:      document.getElementById('status-pill'),
    statusTitle:     document.getElementById('status-title'),
    viewportVitals:  document.getElementById('viewport-vitals'),
    viewportPuzzleHud: document.getElementById('viewport-puzzle-hud'),
    completionCard:  document.getElementById('completion-card'),
    vitalsLevel:     document.getElementById('vitals-level'),
    vitalsHpFill:    document.getElementById('vitals-hp-fill'),
    vitalsHpText:    document.getElementById('vitals-hp-text'),
    vitalsXpFill:    document.getElementById('vitals-xp-fill'),
    vitalsXpText:    document.getElementById('vitals-xp-text'),
    vitalsPotions:   document.getElementById('vitals-potions'),
    narrationText:   document.getElementById('narration-text'),
    canvasContainer: document.getElementById('canvas-container'),
    canvas:          document.getElementById('maze-canvas'),
    dailyBtn:        document.getElementById('daily-btn'),
    journalBtn:      document.getElementById('journal-btn'),
    settingsBtn:     document.getElementById('settings-btn'),
    settingsModal:   document.getElementById('settings-modal'),
    settingsCloseBtn: document.getElementById('settings-close-btn'),
    themeList:       document.getElementById('theme-list'),
    themeFilterBtns: Array.from(document.querySelectorAll('[data-theme-filter]')),
    sizePresetBtns:  Array.from(document.querySelectorAll('[data-size-preset]')),
    gameStage:       document.querySelector('.game-stage'),
    genDrawer:       document.getElementById('gen-drawer'),
    navDrawer:       document.getElementById('nav-drawer'),
    toggleGenBtn:    document.getElementById('toggle-gen-btn'),
    closeGenBtn:     document.getElementById('close-gen-btn'),
    quickRegenBtn:   document.getElementById('quick-regen-btn'),
    toggleNavBtn:    document.getElementById('toggle-nav-btn'),
    closeNavBtn:     document.getElementById('close-nav-btn'),
    toggleLegendBtn: document.getElementById('toggle-legend-btn'),
    legendPopover:   document.getElementById('legend-popover'),
    algoInfoToggle:  document.getElementById('algo-info-toggle'),
    algoInfoBody:    document.getElementById('algo-info-body'),
    focusBtn:        document.getElementById('focus-btn'),
    screensaverBtn:  document.getElementById('screensaver-btn'),
    sfxBtn:          document.getElementById('sfx-btn'),
    statsBtn:        document.getElementById('stats-btn'),
    copySeedBtn:     document.getElementById('copy-seed-btn'),
    hudPlayStrip:    document.getElementById('hud-play-strip'),
    hudLiveTelemetry: document.getElementById('hud-live-telemetry'),
    quickPlaybackBar: document.getElementById('quick-playback-bar'),
    qbGenerateBtn:   document.getElementById('qb-generate-btn'),
    qbPlayBtn:       document.getElementById('qb-play-btn'),
    qbPrevBtn:       document.getElementById('qb-prev-btn'),
    qbNextBtn:       document.getElementById('qb-next-btn'),
    qbStepCounter:   document.getElementById('qb-step-counter'),
    quickPlayBtn:    document.getElementById('quick-play-btn'),
    hotkeysBtn:      document.getElementById('hotkeys-btn'),
    hotkeysModal:    document.getElementById('hotkeys-modal'),
    hotkeysCloseBtn: document.getElementById('hotkeys-close-btn'),
    openHotkeysFromSettings: document.getElementById('open-hotkeys-from-settings'),
    prefAutoCollapseGen: document.getElementById('pref-auto-collapse-gen'),
    prefAutoOpenNav: document.getElementById('pref-auto-open-nav'),
    prefSfxEnabled:  document.getElementById('pref-sfx-enabled'),
    prefShowLegend:  document.getElementById('pref-show-legend'),
    prefCompactHud:  document.getElementById('pref-compact-hud'),
    prefScreensaverIdle: document.getElementById('pref-screensaver-idle'),
    prefScreensaverCaption: document.getElementById('pref-screensaver-caption'),
    launchScreensaverFromSettings: document.getElementById('launch-screensaver-from-settings'),
    toastStack:      document.getElementById('toast-stack'),
  };

  const ctx = el.canvas.getContext('2d');
  const sliceCtx = el.cube3dSliceCanvas ? el.cube3dSliceCanvas.getContext('2d') : null;
  const hyperSliceCtx = el.hyper4dSliceCanvas ? el.hyper4dSliceCanvas.getContext('2d') : null;

  function isCube3D() {
    return Boolean(state.maze && state.maze.cube3d);
  }

  function isHyper4D() {
    return Boolean(state.maze && state.maze.hyper4d);
  }

  function isPoly3D() {
    return Boolean(state.maze && state.maze.cube3d && state.maze.cube3d.basePoly);
  }
  const isMesh3D = isPoly3D;

  function isPoly4D() {
    return Boolean(state.maze && state.maze.hyper4d && state.maze.hyper4d.basePoly);
  }
  const isMesh4D = isPoly4D;

  function topologyForDimAndShape(dim, baseShape) {
    const match = state.topologies.find(
      (t) => (t.dimension || 2) === dim && (t.baseShape || 'square') === baseShape
    );
    if (match) return match.id;
    const fallback = state.topologies.find((t) => (t.dimension || 2) === dim);
    return fallback ? fallback.id : state.topology;
  }

  function cubeSliceLimit() {
    if (!isCube3D()) return 1;
    if (isPoly3D()) return state.maze.cube3d.depth;
    if (state.cube3dView.viewMode === 'exploded') return state.maze.cube3d.depth;
    const axis = state.cube3dView.sliceAxis || 'z';
    if (axis === 'x') return state.maze.cube3d.width;
    if (axis === 'y') return state.maze.cube3d.height;
    return state.maze.cube3d.depth;
  }

  function cubePlayerSliceCoord() {
    if (!isCube3D() || !state.player.active) return 0;
    if (isPoly3D()) {
      const c3 = state.maze.cube3d;
      if (state.player.pos3d) return state.player.pos3d.z;
      const layerCells = c3.layerCells || (c3.basePoly && c3.basePoly.cells && c3.basePoly.cells.length) || 1;
      return Math.floor((state.player.posCell || 0) / layerCells);
    }
    const pos3d = state.player.pos3d || (window.MinotaurCube3D
      ? window.MinotaurCube3D.cellToCoord(state.player.posCell || 0, state.maze.cube3d.width, state.maze.cube3d.height)
      : { x: 0, y: 0, z: 0 });
    if (state.cube3dView.viewMode === 'exploded') return pos3d.z;
    const axis = state.cube3dView.sliceAxis || 'z';
    if (axis === 'x') return pos3d.x;
    if (axis === 'y') return pos3d.y;
    return pos3d.z;
  }

  function clampCubeSliceIndex() {
    const maxIdx = Math.max(0, cubeSliceLimit() - 1);
    const cur = state.cube3dView.sliceIndex || 0;
    state.cube3dView.sliceIndex = Math.max(0, Math.min(maxIdx, cur));
  }

  function setCubeViewMode(mode, userInitiated = true) {
    if (!CUBE3D_MODES.includes(mode)) return;
    if (window.MinotaurCube3D && typeof window.MinotaurCube3D.setViewMode === 'function') {
      window.MinotaurCube3D.setViewMode(state.cube3dView, mode, renderCubeViews, userInitiated);
    } else {
      state.cube3dView.viewMode = mode;
      if (userInitiated) state.cube3dView.userPickedMode = true;
      renderCubeViews();
    }
    updateCube3DToolbar();
  }

  function cycleCubeViewMode() {
    const idx = CUBE3D_MODES.indexOf(state.cube3dView.viewMode);
    const next = CUBE3D_MODES[(idx + 1) % CUBE3D_MODES.length];
    setCubeViewMode(next, true);
  }

  function setCubeWireOpacity(val) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(Number(val)) ? Number(val) : 0.75));
    if (window.MinotaurCube3D && typeof window.MinotaurCube3D.setWireOpacity === 'function') {
      window.MinotaurCube3D.setWireOpacity(state.cube3dView, clamped, renderCubeViews);
    } else {
      state.cube3dView.wireOpacity = clamped;
      renderCubeViews();
    }
    if (el.cube3dWireVal) {
      el.cube3dWireVal.textContent = `${Math.round(clamped * 100)}%`;
    }
  }

  function setCubeWireContrast(val, persist = true) {
    const num = Number(val);
    const clamped = Math.max(1.0, Math.min(2.0, Number.isFinite(num) ? num : 1.0));
    if (window.MinotaurCube3D && typeof window.MinotaurCube3D.setWireContrast === 'function') {
      window.MinotaurCube3D.setWireContrast(state.cube3dView, clamped, renderCubeViews);
    } else {
      state.cube3dView.wireContrast = clamped;
      renderCubeViews();
    }
    const pct = Math.round(clamped * 100);
    if (el.cube3dWireContrast && document.activeElement !== el.cube3dWireContrast) {
      el.cube3dWireContrast.value = String(pct);
    }
    if (el.cube3dContrastVal) {
      el.cube3dContrastVal.textContent = `${pct}%`;
    }
    if (persist) {
      try {
        localStorage.setItem(CUBE3D_CONTRAST_STORAGE_KEY, clamped.toFixed(2));
      } catch {
        // Ignore storage errors.
      }
    }
  }

  function loadSavedCubeWireContrast() {
    try {
      const raw = localStorage.getItem(CUBE3D_CONTRAST_STORAGE_KEY);
      if (raw != null) {
        const parsed = parseFloat(raw);
        if (Number.isFinite(parsed) && parsed >= 1.0 && parsed <= 2.0) {
          setCubeWireContrast(parsed, false);
        }
      }
    } catch {
      // Ignore storage errors.
    }
  }

  function scrubCubeSlice(delta) {
    if (!isCube3D()) return;
    if (state.cube3dView.viewMode !== 'walls' && state.cube3dView.viewMode !== 'exploded') {
      setCubeViewMode('walls', true);
    }
    state.cube3dView.autoFollowSlice = false;
    const maxIdx = Math.max(0, cubeSliceLimit() - 1);
    const next = Math.max(0, Math.min(maxIdx, (state.cube3dView.sliceIndex || 0) + delta));
    state.cube3dView.sliceIndex = next;
    state.cubePanelSig = '';
    updateCube3DToolbar();
    updateCube3DPanel();
    renderCubeViews();
  }

  function setCubeSliceIndex(idx, turnOffFollow = true) {
    if (!isCube3D()) return;
    if (turnOffFollow) state.cube3dView.autoFollowSlice = false;
    const maxIdx = Math.max(0, cubeSliceLimit() - 1);
    state.cube3dView.sliceIndex = Math.max(0, Math.min(maxIdx, idx));
    state.cubePanelSig = '';
    updateCube3DToolbar();
    updateCube3DPanel();
    renderCubeViews();
  }

  function resetCubeCamera(preset = 'reset') {
    if (!isCube3D()) return;
    if (window.MinotaurCube3D && typeof window.MinotaurCube3D.setCameraPreset === 'function') {
      window.MinotaurCube3D.setCameraPreset(state.cube3dView, preset, () => {
        state.cubePanelSig = '';
        updateCube3DPanel();
        renderCubeViews();
      });
    } else {
      renderCubeViews();
    }
  }

  function renderCubeViews() {
    if (!isCube3D()) return;
    render();
    renderCube3DSlice();
  }

  function hyperPlayerCoord() {
    if (!isHyper4D() || !state.player.active) return { x: 0, y: 0, z: 0, t: 0 };
    const h4 = state.maze.hyper4d;
    if (state.player.pos4d) return state.player.pos4d;
    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function') {
      return window.MinotaurHyper4D.cellToCoord(state.player.posCell || 0, h4.width, h4.height, h4.depth);
    }
    return { x: 0, y: 0, z: 0, t: 0 };
  }

  function renderHyperViews() {
    if (!isHyper4D()) return;
    syncHyperMorphBar();
    render();
    renderHyper4DSlice();
  }

  let hyperMorphTicksSig = '';

  function syncHyperMorphBar() {
    if (!el.hyper4dMorphBar) return;
    const vs = state.hyper4dView;
    const show = isHyper4D() && vs.viewMode === 'morph';
    el.hyper4dMorphBar.classList.toggle('hidden', !show);
    if (!show) return;

    const { dimH, plane } = hyperPlaneDims();
    const maxH = Math.max(0, dimH - 1);
    const val = Math.max(0, Math.min(maxH, Number(vs.morphH != null ? vs.morphH : (vs.sliceH || 0)) || 0));

    if (el.hyper4dMorphSlider) {
      el.hyper4dMorphSlider.max = String(maxH);
      el.hyper4dMorphSlider.value = val.toFixed(2);
    }
    if (el.hyper4dMorphVal) {
      el.hyper4dMorphVal.textContent = `${plane.hName} ${val.toFixed(2)}`;
    }
    if (el.hyper4dMorphPast) {
      el.hyper4dMorphPast.textContent = plane.id === 'xyz' ? '⏪ Past' : (plane.id === 'xyt' ? '▼ Down' : `⊖ ${plane.hNegLabel}`);
    }
    if (el.hyper4dMorphFuture) {
      el.hyper4dMorphFuture.textContent = plane.id === 'xyz' ? 'Future ⏩' : (plane.id === 'xyt' ? 'Up ▲' : `${plane.hPosLabel} ⊕`);
    }
    if (el.hyper4dMorphPlay) {
      el.hyper4dMorphPlay.textContent = vs.morphSweeping ? '⏸ Stop' : '▶ Sweep';
      el.hyper4dMorphPlay.classList.toggle('active', Boolean(vs.morphSweeping));
    }

    if (el.hyper4dMorphTicks) {
      const h4 = state.maze.hyper4d;
      const pos4d = state.player.active ? hyperPlayerCoord() : null;
      const pH = pos4d ? [pos4d.x, pos4d.y, pos4d.z, pos4d.t][plane.hAxis] : -1;
      const goal4d = state.player.goal4d || (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function'
        ? window.MinotaurHyper4D.cellToCoord(state.player.goalCell || h4.goalCell, h4.width, h4.height, h4.depth)
        : { x: 0, y: 0, z: 0, t: 0 });
      const gH = [goal4d.x, goal4d.y, goal4d.z, goal4d.t][plane.hAxis];
      const sig = `${state.sessionId}|${plane.id}|${dimH}|${pH}|${gH}`;
      if (sig !== hyperMorphTicksSig) {
        hyperMorphTicksSig = sig;
        el.hyper4dMorphTicks.innerHTML = '';
        for (let hv = 0; hv < dimH; hv++) {
          const tick = document.createElement('span');
          tick.className = 'hyper4d-morph-tick';
          tick.textContent = `${plane.hName}${hv}`;
          if (hv === pH) {
            const dot = document.createElement('span');
            dot.className = 'cube3d-pip player';
            tick.appendChild(dot);
          }
          if (hv === gH) {
            const dot = document.createElement('span');
            dot.className = 'cube3d-pip goal';
            tick.appendChild(dot);
          }
          el.hyper4dMorphTicks.appendChild(tick);
        }
      }
    }
  }

  function setHyperViewMode(mode, userInitiated = true) {
    if (!HYPER4D_MODES.includes(mode)) return;
    const vs = state.hyper4dView;
    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setViewMode === 'function') {
      window.MinotaurHyper4D.setViewMode(vs, mode, renderHyperViews, userInitiated);
    } else {
      vs.viewMode = mode;
      if (userInitiated) vs.userPickedMode = true;
      renderHyperViews();
    }
    updateHyper4DToolbar();
  }

  function cycleHyperViewMode() {
    const idx = HYPER4D_MODES.indexOf(state.hyper4dView.viewMode);
    const next = HYPER4D_MODES[(idx + 1) % HYPER4D_MODES.length];
    setHyperViewMode(next, true);
  }

  function setHyperInnerMode(innerMode) {
    if (!HYPER4D_INNER_MODES.includes(innerMode)) return;
    const vs = state.hyper4dView;
    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setInnerMode === 'function') {
      window.MinotaurHyper4D.setInnerMode(vs, innerMode, renderHyperViews);
    } else {
      vs.innerMode = innerMode;
      renderHyperViews();
    }
    updateHyper4DToolbar();
  }

  function setHyperWireOpacity(val) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(Number(val)) ? Number(val) : 0.75));
    const vs = state.hyper4dView;
    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setWireOpacity === 'function') {
      window.MinotaurHyper4D.setWireOpacity(vs, clamped, renderHyperViews);
    } else {
      vs.wireOpacity = clamped;
      renderHyperViews();
    }
    if (el.hyper4dWireVal) {
      el.hyper4dWireVal.textContent = `${Math.round(clamped * 100)}%`;
    }
  }

  function hyperPlaneInfo() {
    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.getPlaneInfo === 'function') {
      return window.MinotaurHyper4D.getPlaneInfo(state.hyper4dView);
    }
    return {
      id: 'xyz', label: 'XYZ',
      uAxis: 0, vAxis: 1, wAxis: 2, hAxis: 3,
      uName: 'X', vName: 'Y', wName: 'Z', hName: 'T',
      uPosDir: 'east', uNegDir: 'west', vPosDir: 'south', vNegDir: 'north',
      wPosDir: 'up', wNegDir: 'down', hPosDir: 'future', hNegDir: 'past',
      hPosLabel: 'Future', hNegLabel: 'Past',
    };
  }

  function hyperPlaneDims() {
    const h4 = state.maze.hyper4d;
    const p = hyperPlaneInfo();
    if (isPoly4D()) {
      const depth = h4.depth || 1;
      const sizeT = h4.sizeT || 1;
      const layerCells = h4.layerCells || (h4.basePoly && h4.basePoly.cells && h4.basePoly.cells.length) || 1;
      const dimW = p.id === 'xyt' ? sizeT : depth;
      const dimH = p.id === 'xyt' ? depth : sizeT;
      return { dimU: layerCells, dimV: 1, dimW, dimH, dims4: [layerCells, 1, depth, sizeT], plane: p };
    }
    const dims4 = [h4.width || 1, h4.height || 1, h4.depth || 1, h4.sizeT || 1];
    return { dimU: dims4[p.uAxis], dimV: dims4[p.vAxis], dimW: dims4[p.wAxis], dimH: dims4[p.hAxis], dims4, plane: p };
  }

  function setHyperPlane(planeId) {
    if (!isHyper4D() || !HYPER4D_PLANES.includes(planeId)) return;
    const nextPlane = (isPoly4D() && (planeId === 'tyz' || planeId === 'xtz')) ? 'xyz' : planeId;
    const vs = state.hyper4dView;
    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setPlane === 'function') {
      window.MinotaurHyper4D.setPlane(vs, nextPlane, state, renderHyperViews);
    } else {
      vs.plane = nextPlane;
      renderHyperViews();
    }
    state.hyperPanelSig = '';
    updateHyper4DToolbar();
    updateHyper4DPanel();
  }

  function cycleHyperPlane(delta = 1) {
    if (!isHyper4D()) return;
    const planes = isPoly4D() ? ['xyz', 'xyt'] : HYPER4D_PLANES;
    const cur = state.hyper4dView.plane || 'xyz';
    const idx = planes.indexOf(cur);
    const nextIdx = (Math.max(0, idx) + delta + planes.length) % planes.length;
    setHyperPlane(planes[nextIdx]);
  }

  function setHyperActiveT(nextH, turnOffFollow = true) {
    if (!isHyper4D()) return;
    const { dimH, plane } = hyperPlaneDims();
    const maxH = Math.max(0, dimH - 1);
    const clamped = Math.max(0, Math.min(maxH, nextH));
    const vs = state.hyper4dView;
    if (turnOffFollow) {
      vs.autoFollowH = false;
      vs.autoFollowT = false;
    }
    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setSliceH === 'function') {
      window.MinotaurHyper4D.setSliceH(vs, clamped, renderHyperViews);
    } else if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setActiveT === 'function') {
      window.MinotaurHyper4D.setActiveT(vs, clamped, renderHyperViews);
    } else {
      vs.sliceH = clamped;
      if (plane.id === 'xyz') vs.activeT = clamped;
      renderHyperViews();
    }
    state.hyperPanelSig = '';
    updateHyper4DToolbar();
    updateHyper4DPanel();
  }

  function scrubHyperT(delta) {
    if (!isHyper4D()) return;
    const vs = state.hyper4dView;
    const cur = vs.sliceH != null ? vs.sliceH : vs.activeT;
    setHyperActiveT((cur || 0) + delta, true);
  }

  function setHyperSliceZ(nextW, turnOffFollow = true) {
    if (!isHyper4D()) return;
    const { dimW, plane } = hyperPlaneDims();
    const maxW = Math.max(0, dimW - 1);
    const vs = state.hyper4dView;
    if (turnOffFollow) {
      vs.autoFollowW = false;
      vs.autoFollowZ = false;
    }
    const clamped = Math.max(0, Math.min(maxW, nextW));
    vs.sliceW = clamped;
    if (plane.wAxis === 2) vs.sliceZ = clamped;
    state.hyperPanelSig = '';
    updateHyper4DToolbar();
    updateHyper4DPanel();
    renderHyperViews();
  }

  function scrubHyperZ(delta) {
    if (!isHyper4D()) return;
    const vs = state.hyper4dView;
    const cur = vs.sliceW != null ? vs.sliceW : vs.sliceZ;
    setHyperSliceZ((cur || 0) + delta, true);
  }

  function resetHyperCamera(preset = 'reset') {
    if (!isHyper4D()) return;
    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setCameraPreset === 'function') {
      window.MinotaurHyper4D.setCameraPreset(state.hyper4dView, preset, () => {
        state.hyperPanelSig = '';
        updateHyper4DPanel();
        renderHyperViews();
      });
    } else {
      renderHyperViews();
    }
  }

  // --- Theme & Settings Management ---

  function getTheme() {
    const domTheme = document.documentElement && document.documentElement.dataset ? document.documentElement.dataset.theme : '';
    if (domTheme && THEME_MAP[domTheme] && domTheme !== state.theme) {
      state.theme = domTheme;
    }
    return THEME_MAP[state.theme] || THEME_MAP[DEFAULT_THEME];
  }

  function loadSavedTheme() {
    let saved = DEFAULT_THEME;
    let isAuto = false;
    try {
      const val = localStorage.getItem(THEME_STORAGE_KEY);
      if (val === 'auto') {
        isAuto = true;
      } else if (val && THEME_MAP[val]) {
        saved = val;
      }
    } catch {
      // Ignore storage errors (e.g. restricted browsing contexts).
    }
    state.themeAuto = isAuto;
    if (isAuto) {
      const prefersLight = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches;
      applyTheme(prefersLight ? 'parchment' : 'amber', false);
    } else {
      applyTheme(saved, false);
    }
    if (typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      const onChange = (ev) => {
        if (state.themeAuto) {
          applyTheme(ev.matches ? 'parchment' : 'amber', false);
        }
      };
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
    }
  }

  function applyTheme(themeId, persist = true) {
    if (themeId === 'auto') {
      state.themeAuto = true;
      const prefersLight = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches;
      themeId = prefersLight ? 'parchment' : 'amber';
      if (persist) {
        try { localStorage.setItem(THEME_STORAGE_KEY, 'auto'); } catch {}
      }
      persist = false;
    } else if (persist) {
      state.themeAuto = false;
    }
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
    if (el.themeAutoBtn) {
      el.themeAutoBtn.setAttribute('aria-pressed', String(Boolean(state.themeAuto)));
    }

    if (el.themeList) {
      for (const card of el.themeList.querySelectorAll('.theme-card')) {
        const active = card.dataset.themeId === chosen;
        card.classList.toggle('active', active);
        card.setAttribute('aria-checked', String(active));
      }
    }

    if (state.maze) {
      if (isHyper4D()) {
        renderHyperViews();
      } else if (isCube3D()) {
        renderCubeViews();
      } else {
        render();
      }
    }
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function prefersReducedMotion() {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function getFocusableElements(container) {
    if (!container) return [];
    const selector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector)).filter((node) => {
      if (node.hidden) return false;
      const st = typeof getComputedStyle === 'function' ? getComputedStyle(node) : null;
      return !st || (st.display !== 'none' && st.visibility !== 'hidden');
    });
  }

  function trapFocusKey(e, container) {
    if (e.key !== 'Tab' || !container) return;
    const focusables = getFocusableElements(container);
    if (focusables.length === 0) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !container.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (active === last || !container.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  // --- Floating UI State, Toasts, Pulses, Hotkeys & SFX ---

  function loadUiState() {
    const merged = { ...UI_DEFAULTS };
    try {
      const raw = localStorage.getItem(UI_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const key of Object.keys(UI_DEFAULTS)) {
            if (key === 'screensaverIdleMinutes') {
              const num = Number(parsed[key]);
              if (Number.isFinite(num) && VALID_SS_IDLE_MINUTES.includes(num)) {
                merged[key] = num;
              }
            } else if (typeof parsed[key] === 'boolean') {
              merged[key] = parsed[key];
            }
          }
        }
      }
    } catch {
      // Ignore storage errors.
    }
    state.ui = merged;
  }

  function saveUiState() {
    try {
      localStorage.setItem(UI_STORAGE_KEY, JSON.stringify(state.ui));
    } catch {
      // Ignore storage errors.
    }
  }

  function setUiValue(key, value, persist = true) {
    if (key === 'screensaverIdleMinutes') {
      const num = Number(value);
      state.ui[key] = VALID_SS_IDLE_MINUTES.includes(num) ? num : 0;
    } else {
      state.ui[key] = Boolean(value);
    }
    if (persist) saveUiState();
    applyUiState();
    if (state.maze) {
      if (state.resizeRafId != null) cancelAnimationFrame(state.resizeRafId);
      state.resizeRafId = requestAnimationFrame(() => {
        state.resizeRafId = null;
        resizeCanvas();
        render();
      });
    }
  }

  function setUiFlag(key, value, persist = true) {
    setUiValue(key, Boolean(value), persist);
  }

  function applyUiState() {
    const ui = state.ui;
    const focus = Boolean(ui.focusMode);

    if (el.genDrawer) el.genDrawer.classList.toggle('is-collapsed', focus || !ui.genOpen);
    if (el.navDrawer) el.navDrawer.classList.toggle('is-collapsed', focus || !ui.navOpen);

    if (el.toggleGenBtn) {
      const active = !focus && ui.genOpen;
      el.toggleGenBtn.classList.toggle('is-active', active);
      el.toggleGenBtn.classList.toggle('active', active);
      el.toggleGenBtn.setAttribute('aria-expanded', String(active));
    }
    if (el.toggleNavBtn) {
      const active = !focus && ui.navOpen;
      el.toggleNavBtn.classList.toggle('is-active', active);
      el.toggleNavBtn.classList.toggle('active', active);
      el.toggleNavBtn.setAttribute('aria-expanded', String(active));
    }
    if (el.legendPopover) {
      const showLegend = !focus && Boolean(ui.legendOpen);
      el.legendPopover.hidden = !showLegend;
      el.legendPopover.classList.toggle('hidden', !showLegend);
    }
    if (el.toggleLegendBtn) {
      const showLegend = !focus && Boolean(ui.legendOpen);
      el.toggleLegendBtn.classList.toggle('is-active', showLegend);
      el.toggleLegendBtn.classList.toggle('active', showLegend);
      el.toggleLegendBtn.setAttribute('aria-expanded', String(showLegend));
    }
    if (el.algoInfoBody && el.algoInfoToggle) {
      el.algoInfoBody.classList.toggle('hidden', !ui.algoInfoOpen);
      el.algoInfoToggle.setAttribute('aria-expanded', String(Boolean(ui.algoInfoOpen)));
    }
    if (el.focusBtn) {
      el.focusBtn.classList.toggle('is-active', focus);
      el.focusBtn.classList.toggle('active', focus);
      el.focusBtn.setAttribute('aria-pressed', String(focus));
    }
    document.body.classList.toggle('focus-mode', focus);
    if (el.gameStage) el.gameStage.classList.toggle('focus-mode', focus);
    document.body.classList.toggle('compact-hud', Boolean(ui.compactHud));
    document.body.classList.toggle('gallery-high-contrast', Boolean(ui.galleryHighContrast));

    if (el.prefAutoCollapseGen) el.prefAutoCollapseGen.checked = Boolean(ui.autoCollapseGenOnPlay);
    if (el.prefAutoOpenNav) el.prefAutoOpenNav.checked = Boolean(ui.autoOpenNavOnSpatial);
    if (el.prefShowLegend) el.prefShowLegend.checked = Boolean(ui.legendOpen);
    if (el.prefCompactHud) el.prefCompactHud.checked = Boolean(ui.compactHud);
    if (el.prefGalleryContrast) el.prefGalleryContrast.checked = Boolean(ui.galleryHighContrast);
    if (el.prefSfxVolume && window.MinotaurSFX && typeof window.MinotaurSFX.getVolume === 'function') {
      const volPct = Math.round(window.MinotaurSFX.getVolume() * 100);
      if (document.activeElement !== el.prefSfxVolume) el.prefSfxVolume.value = String(volPct);
      if (el.prefSfxVolumeVal) el.prefSfxVolumeVal.textContent = `${volPct}%`;
    }
    if (el.prefScreensaverIdle) {
      const mins = VALID_SS_IDLE_MINUTES.includes(Number(ui.screensaverIdleMinutes))
        ? Number(ui.screensaverIdleMinutes)
        : 0;
      el.prefScreensaverIdle.value = String(mins);
    }
    if (el.prefScreensaverCaption) {
      el.prefScreensaverCaption.checked = ui.screensaverCaption !== false;
    }
    syncSfxUI();
    updateQuickBars();
  }

  function playSfx(kind) {
    if (window.MinotaurSFX && typeof window.MinotaurSFX.play === 'function') {
      window.MinotaurSFX.play(kind);
    }
  }

  function syncSfxUI() {
    const enabled = Boolean(window.MinotaurSFX && typeof window.MinotaurSFX.isEnabled === 'function' && window.MinotaurSFX.isEnabled());
    if (el.sfxBtn) {
      el.sfxBtn.classList.toggle('is-active', enabled);
      el.sfxBtn.classList.toggle('active', enabled);
      el.sfxBtn.setAttribute('aria-pressed', String(enabled));
      el.sfxBtn.title = enabled ? 'Mute Audio Feedback' : 'Enable Audio Feedback';
      const icon = el.sfxBtn.querySelector('.hud-icon, [aria-hidden]');
      if (icon && (icon.textContent === '🔇' || icon.textContent === '🔊')) {
        icon.textContent = enabled ? '🔊' : '🔇';
      }
    }
    if (el.prefSfxEnabled) el.prefSfxEnabled.checked = enabled;
  }

  function showToast(title, detail = '', kind = 'info') {
    if (!el.toastStack) return;
    while (el.toastStack.children.length >= 4) {
      el.toastStack.removeChild(el.toastStack.firstChild);
    }
    const toast = document.createElement('div');
    const kindClass = kind === 'gold' || kind === 'warning'
      ? 'is-gold'
      : (kind === 'success'
        ? 'is-success'
        : (kind === 'danger' || kind === 'error' ? 'is-danger' : ''));
    toast.className = `toast${kindClass ? ` ${kindClass}` : ''}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `<div class="toast-title">${escapeHtml(title)}</div>${detail ? `<div class="toast-detail">${escapeHtml(detail)}</div>` : ''}`;
    el.toastStack.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 260);
    }, 3200);
  }

  function pulseStage(kind) {
    if (!el.gameStage || prefersReducedMotion()) return;
    const classes = ['pulse-damage', 'pulse-heal', 'pulse-levelup', 'pulse-victory'];
    for (const c of classes) el.gameStage.classList.remove(c);
    const cls = `pulse-${kind}`;
    if (!classes.includes(cls)) return;
    // Force reflow so rapid consecutive pulses replay cleanly.
    void el.gameStage.offsetWidth;
    el.gameStage.classList.add(cls);
    if (state.stagePulseTimerId != null) clearTimeout(state.stagePulseTimerId);
    state.stagePulseTimerId = setTimeout(() => {
      state.stagePulseTimerId = null;
      if (el.gameStage) el.gameStage.classList.remove(cls);
    }, 520);
  }

  function openHotkeys() {
    if (!el.hotkeysModal) return;
    if (!state.hotkeysOpen && document.activeElement instanceof HTMLElement) {
      state.hotkeysOpener = document.activeElement;
    }
    state.hotkeysOpen = true;
    el.hotkeysModal.hidden = false;
    el.hotkeysModal.classList.remove('hidden');
    el.hotkeysModal.setAttribute('aria-hidden', 'false');
    if (el.hotkeysBtn) el.hotkeysBtn.setAttribute('aria-expanded', 'true');
    if (window.MinotaurModals && typeof window.MinotaurModals.push === 'function') {
      window.MinotaurModals.push('hotkeys', {
        el: el.hotkeysModal.querySelector('[role="dialog"]') || el.hotkeysModal,
        opener: state.hotkeysOpener,
        onClose: () => {
          state.hotkeysOpen = false;
          el.hotkeysModal.classList.add('hidden');
          el.hotkeysModal.hidden = true;
          el.hotkeysModal.setAttribute('aria-hidden', 'true');
          if (el.hotkeysBtn) el.hotkeysBtn.setAttribute('aria-expanded', 'false');
          state.hotkeysOpener = null;
        },
      });
    }
    if (el.hotkeysCloseBtn) el.hotkeysCloseBtn.focus();
  }

  function closeHotkeys() {
    if (!el.hotkeysModal) return;
    state.hotkeysOpen = false;
    el.hotkeysModal.classList.add('hidden');
    el.hotkeysModal.hidden = true;
    el.hotkeysModal.setAttribute('aria-hidden', 'true');
    if (el.hotkeysBtn) el.hotkeysBtn.setAttribute('aria-expanded', 'false');
    if (window.MinotaurModals && typeof window.MinotaurModals.pop === 'function') {
      window.MinotaurModals.pop('hotkeys');
    }
    const restore = (state.hotkeysOpener && state.hotkeysOpener.isConnected) ? state.hotkeysOpener : el.hotkeysBtn;
    state.hotkeysOpener = null;
    if (restore) restore.focus();
  }

  // --- Exploded Floor Spread Persistence ---
  function loadSavedExplodeSpacing() {
    try {
      const c3 = parseFloat(localStorage.getItem(CUBE3D_EXPLODE_STORAGE_KEY));
      if (Number.isFinite(c3) && c3 >= 1.15 && c3 <= 3.60) state.cubeExplodeSpacing = c3;
      const h4 = parseFloat(localStorage.getItem(HYPER4D_EXPLODE_STORAGE_KEY));
      if (Number.isFinite(h4) && h4 >= 1.15 && h4 <= 3.60) state.hyperExplodeSpacing = h4;
    } catch {}
  }

  function setCubeExplodeSpacing(spacing, persist = true) {
    const clamped = Math.max(1.15, Math.min(3.60, Number.isFinite(Number(spacing)) ? Number(spacing) : 2.15));
    state.cubeExplodeSpacing = clamped;
    if (persist) {
      try { localStorage.setItem(CUBE3D_EXPLODE_STORAGE_KEY, String(clamped.toFixed(2))); } catch {}
    }
    if (el.cube3dExplodeSlider && document.activeElement !== el.cube3dExplodeSlider) {
      el.cube3dExplodeSlider.value = String(Math.round(clamped * 100));
    }
    if (el.cube3dExplodeVal) {
      el.cube3dExplodeVal.textContent = `${clamped.toFixed(2)}×`;
    }
    if (window.MinotaurCube3D && typeof window.MinotaurCube3D.setExplodeSpacing === 'function') {
      window.MinotaurCube3D.setExplodeSpacing(state.cube3dView, clamped, renderCubeViews);
    } else if (state.cube3dView && state.cube3dView.viewMode === 'exploded') {
      state.cube3dView.zSpread = clamped;
      state.cube3dView.targetZSpread = clamped;
      renderCubeViews();
    }
  }

  function setHyperExplodeSpacing(spacing, persist = true) {
    const clamped = Math.max(1.15, Math.min(3.60, Number.isFinite(Number(spacing)) ? Number(spacing) : 2.05));
    state.hyperExplodeSpacing = clamped;
    if (persist) {
      try { localStorage.setItem(HYPER4D_EXPLODE_STORAGE_KEY, String(clamped.toFixed(2))); } catch {}
    }
    if (el.hyper4dExplodeSlider && document.activeElement !== el.hyper4dExplodeSlider) {
      el.hyper4dExplodeSlider.value = String(Math.round(clamped * 100));
    }
    if (el.hyper4dExplodeVal) {
      el.hyper4dExplodeVal.textContent = `${clamped.toFixed(2)}×`;
    }
    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setExplodeSpacing === 'function') {
      window.MinotaurHyper4D.setExplodeSpacing(state.hyper4dView, clamped, renderHyperViews);
    } else if (state.hyper4dView && state.hyper4dView.innerMode === 'exploded') {
      state.hyper4dView.zSpread = clamped;
      state.hyper4dView.targetZSpread = clamped;
      renderHyperViews();
    }
  }

  // --- Shareable URL Hash (Seed + Topology + Algorithm + Dims) ---
  function encodeShareHash() {
    if (!state.maze) return '';
    const params = new URLSearchParams();
    params.set('t', state.topology || 'square');
    params.set('a', (el.algoSelect && el.algoSelect.value) || 'dfs');
    params.set('s', String(state.maze.seed || 0));
    if (el.widthInput) params.set('w', el.widthInput.value);
    if (el.heightInput) params.set('h', el.heightInput.value);
    const dim = state.dimension || 2;
    if (dim >= 3 && el.depthInput) params.set('d', el.depthInput.value);
    if (dim >= 4 && el.sizetInput) params.set('st', el.sizetInput.value);
    if ((el.algoSelect && el.algoSelect.value) === 'chaos') {
      params.set('cl', state.chaos.layout || 'voronoi');
      if (state.chaos.zones > 0) params.set('cz', String(state.chaos.zones));
      if (!state.chaos.allMode && state.chaos.selectedAlgos.size > 0) {
        params.set('ca', Array.from(state.chaos.selectedAlgos).join(','));
      }
    }
    return `#${params.toString()}`;
  }

  function applyUrlHashOnInit() {
    const raw = (window.location.hash || '').replace(/^#/, '').trim();
    if (!raw) return false;
    try {
      const params = new URLSearchParams(raw);
      const topoId = params.get('t');
      const algoId = params.get('a');
      const seedStr = params.get('s');
      if (!topoId && !algoId && !seedStr) return false;
      const topoInfo = topoId ? state.topologies.find((t) => t.id === topoId) : null;
      if (topoInfo) {
        state.dimension = topoInfo.dimension || 2;
        state.topology = topoId;
        populateTopologies();
        applyTopologyControls(false);
        const w = parseInt(params.get('w'), 10);
        if (Number.isFinite(w) && el.widthInput) {
          const cw = Math.max(topoInfo.minWidth, Math.min(topoInfo.maxWidth, w));
          el.widthInput.value = String(cw);
          if (el.widthVal) el.widthVal.textContent = String(cw);
        }
        const h = parseInt(params.get('h'), 10);
        if (!topoInfo.singleDim && Number.isFinite(h) && el.heightInput) {
          const ch = Math.max(topoInfo.minHeight, Math.min(topoInfo.maxHeight, h));
          el.heightInput.value = String(ch);
          if (el.heightVal) el.heightVal.textContent = String(ch);
        }
        const d = parseInt(params.get('d'), 10);
        if (Number.isFinite(d) && el.depthInput) {
          const cd = Math.max(parseInt(el.depthInput.min, 10) || 2, Math.min(parseInt(el.depthInput.max, 10) || 11, d));
          el.depthInput.value = String(cd);
          if (el.depthVal) el.depthVal.textContent = String(cd);
        }
        const st = parseInt(params.get('st'), 10);
        if (Number.isFinite(st) && el.sizetInput) {
          const cst = Math.max(parseInt(el.sizetInput.min, 10) || 2, Math.min(parseInt(el.sizetInput.max, 10) || 6, st));
          el.sizetInput.value = String(cst);
          if (el.sizetVal) el.sizetVal.textContent = String(cst);
        }
      }
      if (algoId && el.algoSelect && state.algorithms.some((a) => a.id === algoId)) {
        el.algoSelect.value = algoId;
        updateAlgoCard();
      }
      if (params.get('cl')) state.chaos.layout = params.get('cl') === 'patchwork' ? 'patchwork' : 'voronoi';
      const cz = parseInt(params.get('cz'), 10);
      if (Number.isFinite(cz) && cz >= 0) state.chaos.zones = cz;
      const ca = params.get('ca');
      if (ca) {
        state.chaos.allMode = false;
        state.chaos.selectedAlgos = new Set(ca.split(',').filter(Boolean));
      }
      if (seedStr && /^\d+$/.test(seedStr) && el.seedInput) {
        el.seedInput.value = seedStr;
      }
      return true;
    } catch {
      return false;
    }
  }

  async function copyShareLink() {
    if (!state.maze) return;
    const hash = encodeShareHash();
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
      }
      playSfx('click');
      showToast('Link Copied', 'Shareable maze link copied to clipboard.', 'success');
    } catch {
      showToast('Share Link', url, 'info');
    }
  }

  function remixSeed() {
    const base = state.maze && Number.isFinite(Number(state.maze.seed)) ? Number(state.maze.seed) : Date.now();
    if (el.seedInput) el.seedInput.value = String((base + Math.floor(Math.random() * 997) + 1) >>> 0);
    generateMaze();
  }

  // --- First-time Onboarding Micro-Tooltips ---
  function loadHintsSeen() {
    try {
      const raw = localStorage.getItem(HINTS_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) state.hintsSeen = new Set(arr.map(String));
      }
    } catch {}
  }

  function showOnboardingHint(hintKey, text, durationMs = 5200) {
    if (!el.onboardingHint || !hintKey || state.hintsSeen.has(hintKey)) return;
    if (window.MinotaurScreensaver && window.MinotaurScreensaver.isActive && window.MinotaurScreensaver.isActive()) return;
    state.hintsSeen.add(hintKey);
    try {
      localStorage.setItem(HINTS_STORAGE_KEY, JSON.stringify(Array.from(state.hintsSeen)));
    } catch {}
    if (state.onboardingHintTimerId != null) {
      clearTimeout(state.onboardingHintTimerId);
      state.onboardingHintTimerId = null;
    }
    el.onboardingHint.textContent = text;
    el.onboardingHint.classList.remove('hidden');
    state.onboardingHintTimerId = setTimeout(() => {
      state.onboardingHintTimerId = null;
      if (el.onboardingHint) el.onboardingHint.classList.add('hidden');
    }, durationMs);
  }

  // --- Algorithm Codex Integration ---
  function updateCodexUnreadDot() {
    if (!el.codexUnreadDot) return;
    el.codexUnreadDot.classList.toggle('hidden', !state.codexUnread);
  }

  function openCodex(algoId) {
    if (!window.MinotaurCodex || typeof window.MinotaurCodex.open !== 'function') return;
    state.codexUnread = false;
    updateCodexUnreadDot();
    window.MinotaurCodex.open(algoId);
    if (el.codexBtn) el.codexBtn.setAttribute('aria-expanded', 'true');
  }

  function initCodexUI() {
    if (!window.MinotaurCodex || typeof window.MinotaurCodex.init !== 'function') return;
    window.MinotaurCodex.init({
      getEntries: () => state.codexEntries,
      playSfx: (kind) => playSfx(kind),
      launchAlgorithm: (algoId, topoId) => {
        if (topoId) {
          const topoInfo = state.topologies.find((t) => t.id === topoId);
          if (topoInfo) {
            state.dimension = topoInfo.dimension || 2;
            state.topology = topoId;
            populateTopologies();
            applyTopologyControls(true);
          }
        }
        if (algoId && el.algoSelect) {
          el.algoSelect.value = algoId;
          updateAlgoCard();
        }
        generateMaze();
      },
    });
  }

  // --- FX Particle Loop ---
  function scheduleFxLoop() {
    if (state.fxRafId != null) return;
    if (!window.MinotaurFX || typeof window.MinotaurFX.hasActive !== 'function' || !window.MinotaurFX.hasActive()) return;
    const tick = () => {
      state.fxRafId = null;
      if (isHyper4D()) renderHyperViews();
      else if (isCube3D()) renderCubeViews();
      else render();
      if (window.MinotaurFX && window.MinotaurFX.hasActive()) {
        state.fxRafId = requestAnimationFrame(tick);
      }
    };
    state.fxRafId = requestAnimationFrame(tick);
  }

  function triggerFxBurst(kind, x, y, opts) {
    if (!window.MinotaurFX || typeof window.MinotaurFX.burst !== 'function') return;
    window.MinotaurFX.burst(kind, x, y, opts);
    scheduleFxLoop();
  }

  function triggerFxShake(intensity, durationMs) {
    if (!window.MinotaurFX || typeof window.MinotaurFX.shake !== 'function') return;
    window.MinotaurFX.shake(intensity, durationMs);
    scheduleFxLoop();
  }

  function playerCanvasCenter() {
    if (!el.canvas) return { x: 0, y: 0 };
    if (!state.maze || !state.player || !state.player.active) {
      return { x: el.canvas.width / 2, y: el.canvas.height / 2 };
    }
    const dpr = window.devicePixelRatio || 1;
    const cw = el.canvas.width / dpr;
    const ch = el.canvas.height / dpr;
    if (state.maze.poly && state.polyTransform) {
      const pm = state.maze.poly;
      const c = pm.cells && pm.cells[state.player.posCell] ? pm.cells[state.player.posCell].center : null;
      if (c) {
        return {
          x: state.polyTransform.offX + c.x * state.polyTransform.scale,
          y: state.polyTransform.offY + c.y * state.polyTransform.scale,
        };
      }
    }
    if (state.maze.width && state.maze.height && state.player.pos) {
      const playW = state.player.playWidth || state.maze.width;
      const playH = state.player.playHeight || state.maze.height;
      return {
        x: ((state.player.pos.x + 0.5) / playW) * cw,
        y: ((state.player.pos.y + 0.5) / playH) * ch,
      };
    }
    return { x: cw / 2, y: ch / 2 };
  }

  async function copyCurrentSeed() {
    if (!state.maze || state.maze.seed == null) return;
    const text = String(state.maze.seed);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      playSfx('click');
      showToast('Seed Copied', `Seed ${text} copied to clipboard.`, 'success');
    } catch {
      showToast('Copy Failed', `Seed: ${text}`, 'warning');
    }
  }

  function applySizePreset(preset) {
    const topo = currentTopologyInfo();
    if (!topo) return;
    const pick = (min, max, def) => {
      if (preset === 'sm') return min;
      if (preset === 'md') return def;
      if (preset === 'max') return max;
      // 'lg': ~72% between min and max
      return Math.max(min, Math.min(max, Math.round(min + (max - min) * 0.72)));
    };
    const w = pick(topo.minWidth, topo.maxWidth, topo.defaultWidth);
    el.widthInput.value = String(w);
    el.widthVal.textContent = String(w);

    if (!topo.singleDim) {
      const h = (state.cubeLock && (topo.dimension || 2) >= 3 && (topo.baseShape || 'square') === 'square')
        ? Math.max(topo.minHeight, Math.min(topo.maxHeight, w))
        : pick(topo.minHeight, topo.maxHeight, topo.defaultHeight);
      el.heightInput.value = String(h);
      el.heightVal.textContent = String(h);
    }
    const dim = topo.dimension || 2;
    if ((dim === 3 || dim === 4) && el.depthInput) {
      const dMin = parseInt(el.depthInput.min, 10) || 2;
      const dMax = parseInt(el.depthInput.max, 10) || topo.maxDepth || 11;
      const dDef = topo.defaultDepth || 4;
      const d = (state.cubeLock && (topo.baseShape || 'square') === 'square')
        ? Math.max(dMin, Math.min(dMax, w))
        : pick(dMin, dMax, dDef);
      el.depthInput.value = String(d);
      if (el.depthVal) el.depthVal.textContent = String(d);
    }
    if (dim === 4 && el.sizetInput) {
      const tMin = parseInt(el.sizetInput.min, 10) || 2;
      const tMax = parseInt(el.sizetInput.max, 10) || topo.maxSizeT || 6;
      const tDef = topo.defaultSizeT || 3;
      const t = (state.cubeLock && (topo.baseShape || 'square') === 'square')
        ? Math.max(tMin, Math.min(tMax, w))
        : pick(tMin, tMax, tDef);
      el.sizetInput.value = String(t);
      if (el.sizetVal) el.sizetVal.textContent = String(t);
    }
    saveCurrentTopologyDims();
    playSfx('click');
    generateMaze();
  }

  function syncPlayStripVisibility() {
    if (!el.hudPlayStrip) return;
    const anyVisible = Boolean(state.player.active) && (
      (el.hudLiveTelemetry && !el.hudLiveTelemetry.classList.contains('hidden')) ||
      (el.viewportVitals && !el.viewportVitals.classList.contains('hidden')) ||
      (el.viewportPuzzleHud && !el.viewportPuzzleHud.classList.contains('hidden'))
    );
    const wasHidden = el.hudPlayStrip.classList.contains('hidden');
    el.hudPlayStrip.classList.toggle('hidden', !anyVisible);
    if (wasHidden === anyVisible && state.maze) {
      resizeCanvas();
    }
  }

  function updateHudTelemetry(liveMs) {
    if (!el.hudLiveTelemetry) return;
    if (!state.player.active || !state.maze) {
      el.hudLiveTelemetry.classList.add('hidden');
      syncPlayStripVisibility();
      return;
    }
    el.hudLiveTelemetry.classList.remove('hidden');
    let coord = '';
    if (isHyper4D()) {
      const p4 = hyperPlayerCoord();
      coord = `(${p4.x},${p4.y},${p4.z},T${p4.t})`;
    } else if (isCube3D()) {
      const p3 = state.player.pos3d || (window.MinotaurCube3D
        ? window.MinotaurCube3D.cellToCoord(state.player.posCell || 0, state.maze.cube3d.width, state.maze.cube3d.height)
        : { x: 0, y: 0, z: 0 });
      coord = `(${p3.x},${p3.y},${p3.z})`;
    } else if (state.maze.poly) {
      coord = `#${state.player.posCell}`;
    } else {
      coord = `(${state.player.pos.x},${state.player.pos.y})`;
    }
    const opt = state.player.optimalMoves != null
      ? state.player.optimalMoves
      : Math.max(0, (state.maze.optimalPath?.length || 1) - 1);
    const ms = liveMs != null ? liveMs : currentLiveElapsedMs();
    const tText = (state.player.firstMoveClock && !state.player.timerStarted)
      ? 'Ready'
      : `${(ms / 1000).toFixed(1)}s`;
    el.hudLiveTelemetry.textContent = `${coord} · ${state.player.moves}/${opt} · ${tText}`;
    syncPlayStripVisibility();
  }

  function updateQuickBars() {
    const focus = Boolean(state.ui.focusMode);
    const genCollapsed = focus || !state.ui.genOpen;
    const navCollapsed = focus || !state.ui.navOpen;

    if (el.quickPlaybackBar) {
      const showQb = Boolean(state.maze) && genCollapsed && !state.player.active;
      el.quickPlaybackBar.classList.toggle('hidden', !showQb);
      if (showQb) {
        const total = state.maze.steps.length;
        const done = isComplete();
        if (el.qbPlayBtn) {
          el.qbPlayBtn.disabled = state.mode === 'instant';
          el.qbPlayBtn.textContent = state.isPlaying ? 'Pause' : (done ? 'Replay' : 'Play');
        }
        if (el.qbStepCounter) {
          el.qbStepCounter.textContent = `${state.stepIndex}/${total}`;
        }
      }
    }
    if (el.quickPlayBtn) {
      el.quickPlayBtn.disabled = el.spawnBtn ? el.spawnBtn.disabled : !state.maze;
      el.quickPlayBtn.classList.toggle('hidden', !state.maze || (!navCollapsed && state.player.active));
      if (state.player.active) {
        el.quickPlayBtn.textContent = 'Respawn';
      } else {
        el.quickPlayBtn.textContent = state.playStyle === 'action' ? 'Play' : 'Spawn';
      }
    }
    if (el.copySeedBtn) {
      el.copySeedBtn.classList.toggle('hidden', !(state.maze && state.maze.seed != null));
      if (state.maze && state.maze.seed != null) {
        const seedLabel = el.copySeedBtn.querySelector('.hud-seed-label');
        if (seedLabel) {
          seedLabel.textContent = `Seed ${state.maze.seed}`;
        } else {
          el.copySeedBtn.textContent = `Seed ${state.maze.seed}`;
        }
      }
    }
  }

  function renderThemeOptions() {
    if (!el.themeList) return;
    el.themeList.innerHTML = '';
    const filter = state.themeFilter || 'all';
    for (const btn of el.themeFilterBtns) {
      const isAct = btn.dataset.themeFilter === filter;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
    const list = filter === 'all' ? THEMES : THEMES.filter((t) => t.category === filter);
    for (const t of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-card';
      btn.dataset.themeId = t.id;
      btn.setAttribute('role', 'radio');
      const isActive = t.id === state.theme;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-checked', String(isActive));

      const swatchesHtml = t.swatches
        .map((hex) => `<span class="theme-swatch-dot" style="background:${escapeHtml(hex)}"></span>`)
        .join('');

      btn.innerHTML = `
        <span class="theme-swatches" aria-hidden="true">${swatchesHtml}</span>
        <span class="theme-meta">
          <span class="theme-name">${escapeHtml(t.name)}</span>
          <span class="theme-desc">${escapeHtml(t.description)}</span>
        </span>
        <span class="theme-check">Active</span>
      `;
      btn.addEventListener('click', () => {
        applyTheme(t.id, true);
        playSfx('click');
      });
      el.themeList.appendChild(btn);
    }
  }

  function openSettings() {
    if (window.innerWidth <= 900 && state.ui.navOpen) {
      setUiFlag('navOpen', false, false);
    }
    if (!state.settingsOpen && document.activeElement instanceof HTMLElement) {
      state.settingsOpener = document.activeElement;
    }
    state.settingsOpen = true;
    el.settingsModal.hidden = false;
    el.settingsModal.classList.remove('hidden');
    el.settingsModal.setAttribute('aria-hidden', 'false');
    el.settingsBtn.setAttribute('aria-expanded', 'true');
    if (window.MinotaurModals && typeof window.MinotaurModals.push === 'function') {
      window.MinotaurModals.push('settings', {
        el: el.settingsModal.querySelector('[role="dialog"]') || el.settingsModal,
        opener: state.settingsOpener,
        onClose: () => {
          state.settingsOpen = false;
          el.settingsModal.classList.add('hidden');
          el.settingsModal.hidden = true;
          el.settingsModal.setAttribute('aria-hidden', 'true');
          el.settingsBtn.setAttribute('aria-expanded', 'false');
          state.settingsOpener = null;
        },
      });
    }
    const activeCard = el.themeList.querySelector('.theme-card.active') || el.settingsCloseBtn;
    if (activeCard) activeCard.focus();
  }

  function closeSettings() {
    state.settingsOpen = false;
    el.settingsModal.classList.add('hidden');
    el.settingsModal.hidden = true;
    el.settingsModal.setAttribute('aria-hidden', 'true');
    el.settingsBtn.setAttribute('aria-expanded', 'false');
    if (window.MinotaurModals && typeof window.MinotaurModals.pop === 'function') {
      window.MinotaurModals.pop('settings');
    }
    const restore = (state.settingsOpener && state.settingsOpener.isConnected) ? state.settingsOpener : el.settingsBtn;
    state.settingsOpener = null;
    if (restore) restore.focus();
  }

  function initStatsUI() {
    if (!window.MinotaurStatsUI || typeof window.MinotaurStatsUI.init !== 'function') return;
    window.MinotaurStatsUI.init({
      getTopologies: () => state.topologies,
      getAlgorithms: () => state.algorithms,
      launchConfig: (topoId, algoId) => {
        if (window.MinotaurStatsUI) window.MinotaurStatsUI.close();
        const topoInfo = state.topologies.find((t) => t.id === topoId);
        if (topoInfo) {
          state.dimension = topoInfo.dimension || 2;
          state.topology = topoId;
          populateTopologies();
          populateAlgorithms();
          applyTopologyControls(true);
        }
        if (algoId && el.algoSelect) {
          el.algoSelect.value = algoId;
          el.algoSelect.dispatchEvent(new Event('change'));
        }
        generateMaze();
      },
      replayRun: async (run) => {
        if (!run) return;
        if (window.MinotaurStatsUI) window.MinotaurStatsUI.close();
        const topoId = run.topology || 'square';
        const topoInfo = state.topologies.find((t) => t.id === topoId);
        if (topoInfo) {
          state.dimension = topoInfo.dimension || 2;
          state.topology = topoId;
          populateTopologies();
          populateAlgorithms();
          applyTopologyControls(false);
          const clampVal = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || min)));
          if (run.width != null) {
            const w = clampVal(run.width, topoInfo.minWidth, topoInfo.maxWidth);
            el.widthInput.value = String(w);
            el.widthVal.textContent = String(w);
          }
          if (!topoInfo.singleDim && run.height != null) {
            const h = clampVal(run.height, topoInfo.minHeight, topoInfo.maxHeight);
            el.heightInput.value = String(h);
            el.heightVal.textContent = String(h);
          }
          if (run.depth != null && el.depthInput) {
            const dMin = parseInt(el.depthInput.min, 10) || 2;
            const dMax = parseInt(el.depthInput.max, 10) || topoInfo.maxDepth || 11;
            const d = clampVal(run.depth, dMin, dMax);
            el.depthInput.value = String(d);
            if (el.depthVal) el.depthVal.textContent = String(d);
          }
          if (run.sizeT != null && el.sizetInput) {
            const tMin = parseInt(el.sizetInput.min, 10) || 2;
            const tMax = parseInt(el.sizetInput.max, 10) || topoInfo.maxSizeT || 6;
            const t = clampVal(run.sizeT, tMin, tMax);
            el.sizetInput.value = String(t);
            if (el.sizetVal) el.sizetVal.textContent = String(t);
          }
          saveCurrentTopologyDims();
        }
        if (run.algorithmId && el.algoSelect) {
          el.algoSelect.value = run.algorithmId;
          el.algoSelect.dispatchEvent(new Event('change'));
        }
        if (run.seed != null && el.seedInput) {
          el.seedInput.value = String(run.seed);
        }
        if (run.playStyle) {
          state.playStyle = run.playStyle;
          syncPlayStyleUI();
        }
        await generateMaze();
        await spawnPlayer();
      },
      onToggle: (isOpen) => {
        if (el.statsBtn) el.statsBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
      },
      onNotice: (msg) => {
        if (msg) showToast('Stats', msg, 'info');
      },
    });
  }

  function cloneViewState(vs) {
    if (!vs || typeof vs !== 'object') return null;
    const copy = {};
    for (const key of Object.keys(vs)) {
      if (key === 'hitTargets3D' || key === 'hitTargets4D') continue;
      const val = vs[key];
      if (val === null || val === undefined || typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
        copy[key] = val;
      }
    }
    return copy;
  }

  function applyClonedViewState(target, snap) {
    if (!target || !snap) return;
    for (const key of Object.keys(snap)) {
      target[key] = snap[key];
    }
    if ('hoverTargetCell' in target) target.hoverTargetCell = -1;
    if ('hitTargets3D' in target) target.hitTargets3D = [];
    if ('hitTargets4D' in target) target.hitTargets4D = [];
  }

  function resetMazeDerivedState(maze) {
    state.walls = null;
    state.weave = null;
    state.edgeOpen = null;
    state.walls3d = null;
    state.cubeEdges = maze && maze.cube3d ? (maze.cube3d.edges || []) : null;
    state.cubePanelSig = '';
    state.cubeOpenExits = [];
    state.walls4d = null;
    state.hyperEdges = maze && maze.hyper4d ? (maze.hyper4d.edges || []) : null;
    state.hyperPanelSig = '';
    state.hyperOpenExits = [];
    state.cellStates = null;
    state.stepIndex = 0;
    state.activeCell = null;
    state.highlightCells = [];
    state.lastStepKind = null;
    state.polyAdj = maze && maze.poly ? buildPolyAdjacency(maze.poly) : null;
    state.polyOpenExits = [];
    state.hoverTargetCell = -1;
    state.hoverZoneAlgo = null;
    state.pinnedZoneAlgo = null;
    state.zoneVisuals = maze ? buildZoneVisuals(maze) : null;
    state.compassSig = '';
    state.bump = null;
  }

  function initScreensaver() {
    if (!window.MinotaurScreensaver || typeof window.MinotaurScreensaver.init !== 'function') return;

    window.MinotaurScreensaver.init({
      getTopologies: () => state.topologies,
      getAlgorithms: () => state.algorithms,
      getState: () => state,

      isBusyForIdle: () => {
        if (document.hidden) return true;
        if (state.player && state.player.active) return true;
        if (state.settingsOpen || state.hotkeysOpen) return true;
        if (window.MinotaurCodex && typeof window.MinotaurCodex.isOpen === 'function' && window.MinotaurCodex.isOpen()) return true;
        if (window.MinotaurStatsUI && typeof window.MinotaurStatsUI.isOpen === 'function' && window.MinotaurStatsUI.isOpen()) return true;
        if (window.MinotaurGameUI && window.MinotaurGameUI.isJournalOpen && window.MinotaurGameUI.isJournalOpen()) return true;
        if (window.MinotaurGameUI && window.MinotaurGameUI.isCompletionOpen && window.MinotaurGameUI.isCompletionOpen()) return true;
        return false;
      },

      playCurrentScene: async (scene, seed) => {
        if (!scene) return;
        const topoInfo = state.topologies.find((t) => t.id === scene.topology);
        if (topoInfo) {
          state.dimension = topoInfo.dimension || 2;
          state.topology = topoInfo.id;
          populateTopologies();
          applyTopologyControls(false);
          if (scene.width && el.widthInput) {
            el.widthInput.value = String(Math.max(topoInfo.minWidth, Math.min(topoInfo.maxWidth, scene.width)));
            if (el.widthVal) el.widthVal.textContent = el.widthInput.value;
          }
          if (!topoInfo.singleDim && scene.height && el.heightInput) {
            el.heightInput.value = String(Math.max(topoInfo.minHeight, Math.min(topoInfo.maxHeight, scene.height)));
            if (el.heightVal) el.heightVal.textContent = el.heightInput.value;
          }
          if (scene.depth && el.depthInput) {
            el.depthInput.value = String(scene.depth);
            if (el.depthVal) el.depthVal.textContent = el.depthInput.value;
          }
          if (scene.sizeT && el.sizetInput) {
            el.sizetInput.value = String(scene.sizeT);
            if (el.sizetVal) el.sizetVal.textContent = el.sizetInput.value;
          }
          saveCurrentTopologyDims();
        }
        if (scene.algorithm && el.algoSelect) {
          el.algoSelect.value = scene.algorithm;
          updateAlgoCard();
        }
        if (scene.chaos) {
          state.chaos.layout = scene.chaos.layout || 'voronoi';
          state.chaos.zones = scene.chaos.zones || 0;
          state.chaos.allMode = !Array.isArray(scene.chaos.algorithms) || scene.chaos.algorithms.length === 0;
          state.chaos.selectedAlgos = new Set(Array.isArray(scene.chaos.algorithms) ? scene.chaos.algorithms : []);
        }
        if (seed != null && el.seedInput) {
          el.seedInput.value = String(seed);
        }
        const ok = await generateMaze();
        if (ok) {
          setUiFlag('focusMode', false);
          await spawnPlayer();
        }
      },

      captureSnapshot: () => ({
        openerEl: document.activeElement instanceof HTMLElement ? document.activeElement : el.screensaverBtn,
        dimension: state.dimension,
        topology: state.topology,
        algorithm: el.algoSelect ? el.algoSelect.value : '',
        width: el.widthInput ? parseInt(el.widthInput.value, 10) : 0,
        height: el.heightInput ? parseInt(el.heightInput.value, 10) : 0,
        depth: el.depthInput ? parseInt(el.depthInput.value, 10) : 0,
        sizeT: el.sizetInput ? parseInt(el.sizetInput.value, 10) : 0,
        cubeLock: state.cubeLock,
        seed: el.seedInput ? el.seedInput.value : '',
        mode: state.mode,
        durationSec: state.durationSec,
        chaos: {
          layout: state.chaos.layout,
          zones: state.chaos.zones,
          allMode: state.chaos.allMode,
          selectedAlgos: Array.from(state.chaos.selectedAlgos),
        },
        showSolution: state.showSolution,
        showHeatmap: state.showHeatmap,
        showZones: state.showZones,
        ui: { ...state.ui },
        cube3dView: cloneViewState(state.cube3dView),
        hyper4dView: cloneViewState(state.hyper4dView),
        sessionId: state.sessionId,
        maze: state.maze,
        player: state.player ? { ...state.player } : null,
        stepIndex: state.stepIndex,
        isPlaying: state.isPlaying,
        activeDailyDate: state.activeDailyDate,
        activeStudy: state.activeStudy,
      }),

      restoreSnapshot: (snap) => {
        if (!snap) return;
        stopAnimation();
        state.genSeq++;
        if (state.genAbortController) {
          state.genAbortController.abort();
          state.genAbortController = null;
        }

        state.dimension = snap.dimension || 2;
        state.topology = snap.topology || 'square';
        state.cubeLock = Boolean(snap.cubeLock);
        state.mode = snap.mode || 'timed';
        state.durationSec = Number.isFinite(snap.durationSec) ? snap.durationSec : 3.0;
        if (snap.chaos) {
          state.chaos.layout = snap.chaos.layout || 'voronoi';
          state.chaos.zones = snap.chaos.zones || 0;
          state.chaos.allMode = Boolean(snap.chaos.allMode);
          state.chaos.selectedAlgos = new Set(Array.isArray(snap.chaos.selectedAlgos) ? snap.chaos.selectedAlgos : []);
        }
        state.showSolution = Boolean(snap.showSolution);
        state.showHeatmap = Boolean(snap.showHeatmap);
        state.showZones = snap.showZones !== false;
        if (el.overlaySolution) el.overlaySolution.checked = state.showSolution;
        if (el.overlayHeatmap) el.overlayHeatmap.checked = state.showHeatmap;
        if (el.overlayZones) el.overlayZones.checked = state.showZones;

        if (snap.ui) {
          state.ui = { ...UI_DEFAULTS, ...snap.ui };
        }
        state.activeDailyDate = snap.activeDailyDate || null;
        state.activeStudy = snap.activeStudy || null;

        populateTopologies();
        populateAlgorithms();
        applyTopologyControls(false);
        if (snap.algorithm && el.algoSelect) el.algoSelect.value = snap.algorithm;
        if (el.widthInput && snap.width > 0) {
          el.widthInput.value = String(snap.width);
          if (el.widthVal) el.widthVal.textContent = String(snap.width);
        }
        if (el.heightInput && snap.height > 0) {
          el.heightInput.value = String(snap.height);
          if (el.heightVal) el.heightVal.textContent = String(snap.height);
        }
        if (el.depthInput && snap.depth > 0) {
          el.depthInput.value = String(snap.depth);
          if (el.depthVal) el.depthVal.textContent = String(snap.depth);
        }
        if (el.sizetInput && snap.sizeT > 0) {
          el.sizetInput.value = String(snap.sizeT);
          if (el.sizetVal) el.sizetVal.textContent = String(snap.sizeT);
        }
        if (el.seedInput) el.seedInput.value = snap.seed != null ? String(snap.seed) : '';
        syncChaosControls();

        state.sessionId = snap.sessionId || null;
        state.maze = snap.maze || null;
        if (snap.player) state.player = { ...snap.player };
        resetMazeDerivedState(state.maze);
        applyClonedViewState(state.cube3dView, snap.cube3dView);
        applyClonedViewState(state.hyper4dView, snap.hyper4dView);

        if (state.maze) {
          if (el.scrubber) el.scrubber.max = String(state.maze.steps ? state.maze.steps.length : 0);
          if (el.spawnBtn) el.spawnBtn.disabled = false;
          if (el.quickPlayBtn) el.quickPlayBtn.disabled = false;
          if (el.despawnBtn) el.despawnBtn.disabled = !(state.player && state.player.active);
          applyStepsUpTo(Number.isFinite(snap.stepIndex) ? snap.stepIndex : 0);
        }

        applyUiState();
        updateZoneLegend();
        resizeCanvas();
        updateUI();
        render();

        const restoreEl = snap.openerEl && snap.openerEl.isConnected ? snap.openerEl : el.screensaverBtn;
        if (restoreEl && typeof restoreEl.focus === 'function') {
          try { restoreEl.focus(); } catch {}
        }
      },

      closeAllOverlays: () => {
        stopAnimation();
        if (state.hotkeysOpen) closeHotkeys();
        if (state.settingsOpen) closeSettings();
        if (window.MinotaurStatsUI && typeof window.MinotaurStatsUI.isOpen === 'function' && window.MinotaurStatsUI.isOpen()) {
          window.MinotaurStatsUI.close();
        }
        if (window.MinotaurGameUI && window.MinotaurGameUI.isJournalOpen && window.MinotaurGameUI.isJournalOpen()) {
          window.MinotaurGameUI.closeJournal();
        }
        if (window.MinotaurGameUI && typeof window.MinotaurGameUI.hideCompletionCard === 'function') {
          window.MinotaurGameUI.hideCompletionCard();
        }
        if (state.ui.legendOpen) {
          state.ui.legendOpen = false;
          applyUiState();
        }
        if (state.player && state.player.active) {
          const sid = state.sessionId;
          clearTransientTimers();
          stopHudTimer();
          state.moveQueue = [];
          state.player.active = false;
          state.player.solved = false;
          state.player.defeated = false;
          if (sid) {
            fetch(`/api/sessions/${sid}/player`, { method: 'DELETE' }).catch(() => {});
          }
        }
      },

      loadScene: async (sceneSpec, abortSignal) => {
        if (!sceneSpec || (abortSignal && abortSignal.aborted)) {
          return { ok: false, totalSteps: 0, maze: null };
        }
        stopAnimation();
        const myGenSeq = ++state.genSeq;
        if (state.genAbortController) {
          state.genAbortController.abort();
          state.genAbortController = null;
        }

        const reqBody = {
          topology: sceneSpec.topology,
          algorithm: sceneSpec.algorithm,
          width: sceneSpec.width,
          height: sceneSpec.height,
          seed: sceneSpec.seed || 0,
        };
        if (sceneSpec.depth != null) reqBody.depth = sceneSpec.depth;
        if (sceneSpec.sizeT != null) reqBody.sizeT = sceneSpec.sizeT;
        if (sceneSpec.chaos) reqBody.chaos = sceneSpec.chaos;

        try {
          const resp = await fetch('/api/mazes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(reqBody),
            signal: abortSignal,
          });
          if ((abortSignal && abortSignal.aborted) || myGenSeq !== state.genSeq) {
            return { ok: false, totalSteps: 0, maze: null };
          }
          const data = await resp.json();
          if ((abortSignal && abortSignal.aborted) || myGenSeq !== state.genSeq) {
            return { ok: false, totalSteps: 0, maze: null };
          }
          if (!resp.ok || !data || !data.maze) {
            return { ok: false, totalSteps: 0, maze: null };
          }

          state.sessionId = data.sessionId;
          state.maze = data.maze;
          state.player = data.player;
          resetMazeDerivedState(data.maze);

          const ov = sceneSpec.overlays || sceneSpec.overlay || {};
          state.showSolution = Boolean(ov.showSolution);
          state.showHeatmap = Boolean(ov.showHeatmap);
          state.showZones = Boolean(ov.showZones);

          if (data.maze.cube3d) {
            const cv = state.cube3dView;
            const iv = sceneSpec.view || sceneSpec.initialView || {};
            const mode = CUBE3D_MODES.includes(iv.viewMode) ? iv.viewMode : 'nowalls';
            cv.viewMode = mode;
            const spread = mode === 'exploded' ? 2.15 : 1.0;
            cv.zSpread = spread;
            cv.targetZSpread = spread;
            cv.sliceAxis = iv.sliceAxis || 'z';
            cv.sliceIndex = Number.isFinite(iv.sliceIndex) ? iv.sliceIndex : Math.floor((data.maze.cube3d.depth || 1) / 2);
            cv.wireOpacity = Number.isFinite(iv.wireOpacity) ? iv.wireOpacity : 0.82;
            cv.wireContrast = Number.isFinite(iv.wireContrast) ? iv.wireContrast : 1.25;
            cv.hoverTargetCell = -1;
            cv.hitTargets3D = [];
            clampCubeSliceIndex();
          }

          if (data.maze.hyper4d) {
            const hv = state.hyper4dView;
            const h4 = data.maze.hyper4d;
            const iv = sceneSpec.view || sceneSpec.initialView || {};
            hv.viewMode = HYPER4D_MODES.includes(iv.viewMode) ? iv.viewMode : 'tesseract';
            hv.innerMode = HYPER4D_INNER_MODES.includes(iv.innerMode) ? iv.innerMode : 'nowalls';
            let plane = iv.plane || 'xyz';
            if (h4.basePoly && plane !== 'xyz' && plane !== 'xyt') {
              plane = 'xyz';
            }
            hv.plane = plane;
            hv.fromPlane = plane;
            hv.planeSwapProgress = 1.0;
            hv.swapAnchor = null;
            hv.ghostTemporal = Boolean(iv.ghostTemporal);
            hv.showAllRifts = Boolean(iv.showAllRifts);
            hv.morphSweeping = Boolean(iv.morphSweeping);
            hv.wireOpacity = Number.isFinite(iv.wireOpacity) ? iv.wireOpacity : 0.80;
            hv.peekH = null;
            hv.peekT = null;
            hv.hoverTargetCell = -1;
            hv.hitTargets4D = [];
            const spread = ((hv.viewMode === 'morph' || hv.viewMode === 'gallery') && hv.innerMode === 'exploded') ? 2.05 : 1.0;
            hv.zSpread = spread;
            hv.targetZSpread = spread;
            const maxH = Math.max(0, (h4.sizeT || 1) - 1);
            hv.morphH = 0;
            hv.targetMorphH = 0;
            hv.sliceH = 0;
            hv.prevH = 0;
            hv.activeT = Math.min(maxH, Math.max(0, hv.activeT || 0));
          }

          resizeCanvas();
          applyStepsUpTo(0);
          return {
            ok: true,
            totalSteps: Array.isArray(data.maze.steps) ? data.maze.steps.length : 0,
            maze: data.maze,
          };
        } catch (err) {
          if (err && err.name === 'AbortError') {
            return { ok: false, totalSteps: 0, maze: null };
          }
          return { ok: false, totalSteps: 0, maze: null };
        }
      },

      applyStepIndex: (idx) => {
        applyStepsUpTo(idx);
      },

      setOverlays: (ov) => {
        if (!ov) return;
        if (typeof ov.showSolution === 'boolean') state.showSolution = ov.showSolution;
        if (typeof ov.showHeatmap === 'boolean') state.showHeatmap = ov.showHeatmap;
        if (typeof ov.showZones === 'boolean') state.showZones = ov.showZones;
      },

      applyViewShift: (shiftSpec) => {
        if (!shiftSpec || !state.maze) return;
        if (isCube3D()) {
          const cv = state.cube3dView;
          if (shiftSpec.viewMode && CUBE3D_MODES.includes(shiftSpec.viewMode)) {
            if (window.MinotaurCube3D && typeof window.MinotaurCube3D.setViewMode === 'function') {
              window.MinotaurCube3D.setViewMode(cv, shiftSpec.viewMode, render, false);
            } else {
              cv.viewMode = shiftSpec.viewMode;
              cv.targetZSpread = shiftSpec.viewMode === 'exploded' ? 2.15 : 1.0;
            }
          }
          if (shiftSpec.sliceAxis && (shiftSpec.sliceAxis === 'x' || shiftSpec.sliceAxis === 'y' || shiftSpec.sliceAxis === 'z')) {
            cv.sliceAxis = isPoly3D() ? 'z' : shiftSpec.sliceAxis;
          }
          if (Number.isFinite(shiftSpec.sliceIndex)) {
            cv.sliceIndex = shiftSpec.sliceIndex;
            clampCubeSliceIndex();
          }
          return;
        }
        if (isHyper4D()) {
          const hv = state.hyper4dView;
          if (shiftSpec.viewMode && HYPER4D_MODES.includes(shiftSpec.viewMode)) {
            if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setViewMode === 'function') {
              window.MinotaurHyper4D.setViewMode(hv, shiftSpec.viewMode, render, false);
            } else {
              hv.viewMode = shiftSpec.viewMode;
              hv.targetZSpread = ((hv.viewMode === 'morph' || hv.viewMode === 'gallery') && hv.innerMode === 'exploded') ? 2.05 : 1.0;
            }
          }
          if (shiftSpec.innerMode && HYPER4D_INNER_MODES.includes(shiftSpec.innerMode)) {
            if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setInnerMode === 'function') {
              window.MinotaurHyper4D.setInnerMode(hv, shiftSpec.innerMode, render);
            } else {
              hv.innerMode = shiftSpec.innerMode;
              hv.targetZSpread = ((hv.viewMode === 'morph' || hv.viewMode === 'gallery') && hv.innerMode === 'exploded') ? 2.05 : 1.0;
            }
          }
          if (typeof shiftSpec.plane === 'string') {
            let nextPlane = shiftSpec.plane;
            if (isPoly4D() && nextPlane !== 'xyz' && nextPlane !== 'xyt') {
              nextPlane = 'xyz';
            }
            if (['xyz', 'tyz', 'xtz', 'xyt'].includes(nextPlane) && nextPlane !== hv.plane) {
              hv.fromPlane = hv.plane;
              hv.plane = nextPlane;
              hv.planeSwapProgress = 1.0;
            }
          }
          if (typeof shiftSpec.ghostTemporal === 'boolean') hv.ghostTemporal = shiftSpec.ghostTemporal;
          if (typeof shiftSpec.showAllRifts === 'boolean') hv.showAllRifts = shiftSpec.showAllRifts;
          if (typeof shiftSpec.morphSweeping === 'boolean') hv.morphSweeping = shiftSpec.morphSweeping;
        }
      },

      render: () => render(),
      resizeCanvas: () => resizeCanvas(),

      onActiveChange: (active) => {
        const isOn = Boolean(active);
        state.screensaverActive = isOn;
        document.documentElement.classList.toggle('screensaver-mode', isOn);
        document.body.classList.toggle('screensaver-mode', isOn);
        if (el.gameStage) el.gameStage.classList.toggle('screensaver-mode', isOn);
        if (el.screensaverBtn) {
          el.screensaverBtn.classList.toggle('is-active', isOn);
          el.screensaverBtn.classList.toggle('active', isOn);
          el.screensaverBtn.setAttribute('aria-pressed', String(isOn));
        }
        if (state.maze) {
          resizeCanvas();
          render();
        }
        if (!isOn && el.screensaverBtn && typeof el.screensaverBtn.focus === 'function') {
          const activeTag = document.activeElement && document.activeElement.tagName;
          if (!activeTag || activeTag === 'BODY') {
            try { el.screensaverBtn.focus(); } catch {}
          }
        }
      },

      playSfx: (kind) => playSfx(kind),
    });

    if (typeof window.MinotaurScreensaver.setIdleTimeoutMinutes === 'function') {
      const mins = VALID_SS_IDLE_MINUTES.includes(Number(state.ui.screensaverIdleMinutes))
        ? Number(state.ui.screensaverIdleMinutes)
        : 0;
      window.MinotaurScreensaver.setIdleTimeoutMinutes(mins);
    }
    if (typeof window.MinotaurScreensaver.setCaptionEnabled === 'function') {
      window.MinotaurScreensaver.setCaptionEnabled(state.ui.screensaverCaption !== false);
    }
  }

  // --- Initialization ---

  function isDesktopFrameless() {
    return Boolean(
      window.__MINOTAUR_DESKTOP__ &&
      window.__MINOTAUR_DESKTOP__.frameless &&
      window.chrome &&
      window.chrome.webview
    );
  }

  function canUseBrowserFullscreen() {
    const docEl = document.documentElement;
    if (!docEl) return false;
    const enabled = Boolean(
      document.fullscreenEnabled !== false &&
      (document.fullscreenEnabled || document.webkitFullscreenEnabled)
    );
    const hasReq = typeof docEl.requestFullscreen === 'function' || typeof docEl.webkitRequestFullscreen === 'function';
    return enabled && hasReq;
  }

  function isFullscreenActive() {
    if (isDesktopFrameless()) {
      return Boolean(window.__MINOTAUR_DESKTOP__ && window.__MINOTAUR_DESKTOP__.fullscreen);
    }
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function applyFullscreenUI(isFs) {
    const active = Boolean(isFs);
    document.documentElement.classList.toggle('is-fullscreen', active);
    if (window.__MINOTAUR_DESKTOP__) {
      window.__MINOTAUR_DESKTOP__.fullscreen = active;
    }
    const fsBtn = document.getElementById('win-fullscreen-btn');
    if (fsBtn) {
      fsBtn.title = active
        ? 'Exit Exclusive Full Screen (F11 / Alt+Enter / Esc)'
        : 'Exclusive Full Screen (F11 / Alt+Enter)';
      fsBtn.setAttribute('aria-label', active ? 'Exit exclusive full screen' : 'Enter exclusive full screen');
      fsBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    requestAnimationFrame(() => {
      resizeCanvas();
      render();
    });
  }

  function toggleExclusiveFullscreen(desired) {
    const current = isFullscreenActive();
    const target = typeof desired === 'boolean' ? desired : !current;

    if (isDesktopFrameless()) {
      const wv = window.chrome.webview;
      if (typeof desired === 'boolean') {
        wv.postMessage(target ? 'window:enter-fullscreen' : 'window:exit-fullscreen');
      } else {
        wv.postMessage('window:toggle-fullscreen');
      }
      return true;
    }

    if (!canUseBrowserFullscreen()) return false;
    if (target === current) {
      applyFullscreenUI(current);
      return true;
    }

    if (target) {
      const docEl = document.documentElement;
      if (typeof docEl.requestFullscreen === 'function') {
        try {
          const result = docEl.requestFullscreen({ navigationUI: 'hide' });
          if (result && typeof result.catch === 'function') {
            result.catch(() => {
              try {
                const retry = docEl.requestFullscreen();
                if (retry && typeof retry.catch === 'function') retry.catch(() => {});
              } catch {}
            });
          }
        } catch {
          try {
            const retry = docEl.requestFullscreen();
            if (retry && typeof retry.catch === 'function') retry.catch(() => {});
          } catch {}
        }
        return true;
      }
      if (typeof docEl.webkitRequestFullscreen === 'function') {
        try {
          docEl.webkitRequestFullscreen();
        } catch {}
        return true;
      }
      return false;
    }

    if (typeof document.exitFullscreen === 'function') {
      try {
        const result = document.exitFullscreen();
        if (result && typeof result.catch === 'function') result.catch(() => {});
      } catch {}
      return true;
    }
    if (typeof document.webkitExitFullscreen === 'function') {
      try {
        document.webkitExitFullscreen();
      } catch {}
      return true;
    }
    return false;
  }

  function initDesktopWindowControls() {
    const fsBtn = document.getElementById('win-fullscreen-btn');
    if (fsBtn) {
      fsBtn.addEventListener('click', () => {
        toggleExclusiveFullscreen();
        playSfx('click');
      });
    }

    if (!isDesktopFrameless()) {
      if (canUseBrowserFullscreen()) {
        document.documentElement.classList.add('has-fullscreen-api');
        const onFsChange = () => applyFullscreenUI(isFullscreenActive());
        document.addEventListener('fullscreenchange', onFsChange);
        document.addEventListener('webkitfullscreenchange', onFsChange);
        applyFullscreenUI(isFullscreenActive());
      }
      return;
    }

    const wv = window.chrome.webview;
    document.documentElement.classList.add('is-desktop');

    const minBtn = document.getElementById('win-min-btn');
    const maxBtn = document.getElementById('win-max-btn');
    const closeBtn = document.getElementById('win-close-btn');
    const dragStrip = document.getElementById('window-drag-strip');
    const leftPill = document.querySelector('.hud-left');

    if (minBtn) minBtn.addEventListener('click', () => wv.postMessage('window:minimize'));
    if (maxBtn) maxBtn.addEventListener('click', () => wv.postMessage('window:toggle-maximize'));
    if (closeBtn) closeBtn.addEventListener('click', () => wv.postMessage('window:close'));

    const isInteractive = (target) => Boolean(
      target && target.closest('button, a, input, select, textarea, label, [role="button"], .no-drag')
    );

    const attachDragZone = (zone) => {
      if (!zone) return;
      zone.addEventListener('mousedown', (e) => {
        if (window.__MINOTAUR_DESKTOP__ && window.__MINOTAUR_DESKTOP__.fullscreen) return;
        if (e.button !== 0 || isInteractive(e.target)) return;
        const startX = e.screenX;
        const startY = e.screenY;

        const onMove = (ev) => {
          if ((ev.buttons & 1) === 0) {
            cleanup();
            return;
          }
          if (Math.abs(ev.screenX - startX) >= 3 || Math.abs(ev.screenY - startY) >= 3) {
            cleanup();
            wv.postMessage('window:drag');
          }
        };
        const cleanup = () => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', cleanup);
          window.removeEventListener('blur', cleanup);
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', cleanup);
        window.addEventListener('blur', cleanup);
      });

      zone.addEventListener('dblclick', (e) => {
        if (window.__MINOTAUR_DESKTOP__ && window.__MINOTAUR_DESKTOP__.fullscreen) return;
        if (isInteractive(e.target)) return;
        e.preventDefault();
        wv.postMessage('window:toggle-maximize');
      });

      zone.addEventListener('contextmenu', (e) => {
        if (isInteractive(e.target)) return;
        e.preventDefault();
      });
    };

    attachDragZone(dragStrip);
    attachDragZone(leftPill);

    const handles = document.querySelectorAll('.win-resize-handle[data-edge]');
    for (const handle of handles) {
      handle.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        wv.postMessage(`window:resize:${handle.dataset.edge}`);
      });
    }

    wv.addEventListener('message', (ev) => {
      const data = ev && ev.data;
      if (data === 'maximized:true' || data === 'maximized:false') {
        const isMax = data === 'maximized:true';
        document.documentElement.classList.toggle('is-maximized', isMax);
        window.__MINOTAUR_DESKTOP__.maximized = isMax;
        if (maxBtn) {
          const label = isMax ? 'Restore' : 'Maximize';
          maxBtn.title = label;
          maxBtn.setAttribute('aria-label', `${label} window`);
        }
      } else if (data === 'fullscreen:true' || data === 'fullscreen:false') {
        applyFullscreenUI(data === 'fullscreen:true');
      }
    });

    wv.postMessage('window:ready');
  }

  async function init() {
    initDesktopWindowControls();
    loadSavedTheme();
    loadUiState();
    loadSavedCubeWireContrast();
    loadSavedExplodeSpacing();
    loadHintsSeen();
    if (window.MinotaurSFX && typeof window.MinotaurSFX.init === 'function') {
      window.MinotaurSFX.init();
    }
    if (typeof MutationObserver === 'function' && document.documentElement) {
      const themeObserver = new MutationObserver(() => {
        const next = document.documentElement.dataset.theme;
        if (next && THEME_MAP[next] && next !== state.theme) {
          applyTheme(next, false);
        }
      });
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }
    renderThemeOptions();
    applyUiState();
    syncPlayStyleUI();
    bindEvents();
    initGameUI();
    initStatsUI();
    initCodexUI();
    initScreensaver();
    if (typeof ResizeObserver === 'function' && el.canvasContainer) {
      state.resizeObserver = new ResizeObserver(() => {
        if (state.resizeRafId != null) return;
        state.resizeRafId = requestAnimationFrame(() => {
          state.resizeRafId = null;
          resizeCanvas();
          render();
        });
      });
      state.resizeObserver.observe(el.canvasContainer);
    }
    try {
      const [topoResp, algoResp, dailyResp, studiesResp, codexResp] = await Promise.all([
        fetch('/api/topologies'),
        fetch('/api/algorithms'),
        fetch('/api/daily').catch(() => null),
        fetch('/api/studies').catch(() => null),
        fetch('/api/codex').catch(() => null),
      ]);
      if (!topoResp.ok) throw new Error(`topologies HTTP ${topoResp.status}`);
      if (!algoResp.ok) throw new Error(`algorithms HTTP ${algoResp.status}`);
      state.topologies = await topoResp.json();
      state.algorithms = await algoResp.json();
      if (dailyResp && dailyResp.ok) {
        state.dailySpec = await dailyResp.json().catch(() => null);
      }
      if (studiesResp && studiesResp.ok) {
        state.studiesCatalog = await studiesResp.json().catch(() => null);
      }
      if (codexResp && codexResp.ok) {
        state.codexEntries = await codexResp.json().catch(() => []);
        if (window.MinotaurCodex && typeof window.MinotaurCodex.setEntries === 'function') {
          window.MinotaurCodex.setEntries(state.codexEntries);
        }
      }
      if (window.MinotaurGameUI && typeof window.MinotaurGameUI.setCatalogs === 'function') {
        window.MinotaurGameUI.setCatalogs(state.dailySpec, state.studiesCatalog);
      }
      populateTopologies();
      populateAlgorithms();
      applyTopologyControls();
      applyUrlHashOnInit();
      updateAlgoCard();
      await generateMaze();
    } catch (err) {
      el.narrationText.textContent = `Failed to load data: ${err.message}`;
    }
  }

  function initGameUI() {
    if (!window.MinotaurGameUI || typeof window.MinotaurGameUI.init !== 'function') return;
    window.MinotaurGameUI.init({
      getState: () => state,
      getTopologies: () => state.topologies,
      getAlgorithms: () => state.algorithms,
      launchPuzzleSpec: (spec, opts) => launchPuzzleSpec(spec, opts),
      startSeries: (seriesSpec) => {
        if (window.MinotaurGameUI && typeof window.MinotaurGameUI.startSeries === 'function') {
          window.MinotaurGameUI.startSeries(seriesSpec);
        }
      },
      advanceSeriesStage: (stageSpec, stageIdx, seriesSpec) => {
        launchPuzzleSpec(stageSpec, {
          studyId: stageSpec.id,
          studyTitle: `${seriesSpec.title} (${stageIdx + 1}/${seriesSpec.stages.length})`,
          keepSeries: true,
        });
      },
      triggerHint: () => triggerHint(),
      triggerUndo: () => triggerUndo(),
      retryCurrentMaze: () => {
        if (window.MinotaurGameUI) window.MinotaurGameUI.hideCompletionCard();
        spawnPlayer();
      },
      nextSameSettingsMaze: () => nextSameSettingsMaze(),
      setRouteCompare: (enabled) => {
        state.compareRoute = Boolean(enabled);
        render();
      },
      onJournalToggle: (isOpen) => {
        if (el.journalBtn) el.journalBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
      },
      openStats: (tab) => {
        if (window.MinotaurStatsUI && typeof window.MinotaurStatsUI.open === 'function') {
          window.MinotaurStatsUI.open(tab);
        }
      },
      openCodex: (algoId) => openCodex(algoId),
      launchHuntFloor: async (floorSpec) => {
        if (!floorSpec) return;
        if (window.MinotaurGameUI) window.MinotaurGameUI.hideCompletionCard();
        const topoInfo = state.topologies.find((t) => t.id === (floorSpec.topology || 'square'));
        if (topoInfo) {
          state.dimension = topoInfo.dimension || 2;
          state.topology = topoInfo.id;
          populateTopologies();
          applyTopologyControls(false);
          if (floorSpec.width && el.widthInput) {
            el.widthInput.value = String(Math.max(topoInfo.minWidth, Math.min(topoInfo.maxWidth, floorSpec.width)));
            if (el.widthVal) el.widthVal.textContent = el.widthInput.value;
          }
          if (!topoInfo.singleDim && floorSpec.height && el.heightInput) {
            el.heightInput.value = String(Math.max(topoInfo.minHeight, Math.min(topoInfo.maxHeight, floorSpec.height)));
            if (el.heightVal) el.heightVal.textContent = el.heightInput.value;
          }
          if (floorSpec.depth && el.depthInput) {
            el.depthInput.value = String(floorSpec.depth);
            if (el.depthVal) el.depthVal.textContent = el.depthInput.value;
          }
          if (floorSpec.sizeT && el.sizetInput) {
            el.sizetInput.value = String(floorSpec.sizeT);
            if (el.sizetVal) el.sizetVal.textContent = el.sizetInput.value;
          }
          saveCurrentTopologyDims();
        }
        if (floorSpec.algorithm && el.algoSelect) {
          el.algoSelect.value = floorSpec.algorithm;
          updateAlgoCard();
        }
        if (floorSpec.seed != null && el.seedInput) el.seedInput.value = String(floorSpec.seed);
        state.playStyle = 'action';
        syncPlayStyleUI();
        if (Array.isArray(floorSpec.mutators)) {
          state.selectedMutators = new Set(floorSpec.mutators);
          syncMutatorChips();
        }
        await generateMaze();
        await spawnPlayer(floorSpec.carryStats || null);
      },
      showToast: (title, detail, kind) => showToast(title, detail, kind),
    });
  }

  function populateTopologies() {
    const filtered = state.topologies.filter((t) => (t.dimension || 2) === state.dimension);
    el.topologySelect.innerHTML = '';
    for (const topo of filtered) {
      const opt = document.createElement('option');
      opt.value = topo.id;
      opt.textContent = topo.name;
      el.topologySelect.appendChild(opt);
    }
    if (!filtered.some((t) => t.id === state.topology) && filtered.length > 0) {
      state.topology = filtered[0].id;
    }
    el.topologySelect.value = state.topology;
    for (const btn of el.dimButtons) {
      const isAct = parseInt(btn.dataset.dim, 10) === state.dimension;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
  }

  function currentTopologyInfo() {
    return state.topologies.find((t) => t.id === state.topology) || null;
  }

  function saveCurrentTopologyDims() {
    if (!state.topology) return;
    state.savedDimsByTopology[state.topology] = {
      width: parseInt(el.widthInput.value, 10),
      height: parseInt(el.heightInput.value, 10),
      depth: el.depthInput ? parseInt(el.depthInput.value, 10) : undefined,
      sizeT: el.sizetInput ? parseInt(el.sizetInput.value, 10) : undefined,
      cubeLock: Boolean(state.cubeLock),
    };
  }

  function applyTopologyControls(resetDims = true) {
    const topo = currentTopologyInfo();
    if (!topo) return;
    el.topologyDesc.textContent = topo.description;

    const saved = resetDims ? state.savedDimsByTopology[state.topology] : null;

    const clamp = (val, min, max, fallback) => {
      const n = Number.isFinite(val) ? val : fallback;
      return Math.max(min, Math.min(max, n));
    };

    const dim = topo.dimension || 2;
    const isSquareBase = (topo.baseShape || 'square') === 'square';
    const hasDepth = dim === 3 || dim === 4;
    const isHyper = dim === 4;
    el.cubeLockRow.classList.toggle('hidden', !(isSquareBase && hasDepth));
    el.depthGroup.classList.toggle('hidden', !hasDepth);
    if (el.sizetGroup) el.sizetGroup.classList.toggle('hidden', !isHyper);
    if (el.cubeLockLabel) {
      el.cubeLockLabel.textContent = isHyper ? 'Hypercube (N⁴)' : 'Cube (N³)';
    }

    el.widthInput.min = String(topo.minWidth);
    el.widthInput.max = String(topo.maxWidth);
    if (resetDims) {
      const nextW = saved
        ? clamp(saved.width, topo.minWidth, topo.maxWidth, topo.defaultWidth)
        : topo.defaultWidth;
      el.widthInput.value = String(nextW);
      el.widthVal.textContent = String(nextW);
    } else {
      const clampedW = clamp(parseInt(el.widthInput.value, 10), topo.minWidth, topo.maxWidth, topo.defaultWidth);
      el.widthInput.value = String(clampedW);
      el.widthVal.textContent = String(clampedW);
    }

    if (topo.singleDim) {
      el.widthLabel.textContent = 'Rings';
      el.heightGroup.classList.add('hidden');
    } else {
      el.widthLabel.textContent = 'Width';
      el.heightGroup.classList.remove('hidden');
      el.heightInput.min = String(topo.minHeight);
      el.heightInput.max = String(topo.maxHeight);
      if (resetDims) {
        const nextH = saved
          ? clamp(saved.height, topo.minHeight, topo.maxHeight, topo.defaultHeight)
          : topo.defaultHeight;
        el.heightInput.value = String(nextH);
        el.heightVal.textContent = String(nextH);
      } else {
        const clampedH = clamp(parseInt(el.heightInput.value, 10), topo.minHeight, topo.maxHeight, topo.defaultHeight);
        el.heightInput.value = String(clampedH);
        el.heightVal.textContent = String(clampedH);
      }
    }

    if (hasDepth) {
      const minD = topo.minDepth || 3;
      const maxD = topo.maxDepth || 9;
      const defD = topo.defaultDepth || (isHyper ? 4 : 5);
      el.depthInput.min = String(minD);
      el.depthInput.max = String(maxD);
      if (resetDims && saved && typeof saved.cubeLock === 'boolean') {
        state.cubeLock = saved.cubeLock;
      }
      if (el.cubeLockInput) el.cubeLockInput.checked = state.cubeLock;
      if (isHyper && el.sizetInput) {
        const minT = topo.minSizeT || 2;
        const maxT = topo.maxSizeT || 6;
        const defT = topo.defaultSizeT || 4;
        el.sizetInput.min = String(minT);
        el.sizetInput.max = String(maxT);
        if (resetDims) {
          const nextT = saved
            ? clamp(saved.sizeT, minT, maxT, defT)
            : defT;
          el.sizetInput.value = String(nextT);
          if (el.sizetVal) el.sizetVal.textContent = String(nextT);
        } else {
          const clampedT = clamp(parseInt(el.sizetInput.value, 10), minT, maxT, defT);
          el.sizetInput.value = String(clampedT);
          if (el.sizetVal) el.sizetVal.textContent = String(clampedT);
        }
      }
      if (resetDims) {
        const nextD = saved
          ? clamp(saved.depth, minD, maxD, defD)
          : defD;
        el.depthInput.value = String(nextD);
        el.depthVal.textContent = String(nextD);
        if (isSquareBase && !saved && state.cubeLock) {
          el.widthInput.value = String(defD);
          el.widthVal.textContent = String(defD);
          el.heightInput.value = String(defD);
          el.heightVal.textContent = String(defD);
          if (isHyper && el.sizetInput) {
            const clampedLockT = clamp(defD, parseInt(el.sizetInput.min, 10) || 2, parseInt(el.sizetInput.max, 10) || 6, defD);
            el.sizetInput.value = String(clampedLockT);
            if (el.sizetVal) el.sizetVal.textContent = String(clampedLockT);
          }
        }
      } else {
        const clampedD = clamp(parseInt(el.depthInput.value, 10), minD, maxD, defD);
        el.depthInput.value = String(clampedD);
        el.depthVal.textContent = String(clampedD);
      }
    }

    const isSquare = isSquareBase && dim === 2;
    for (const opt of el.algoSelect.options) {
      const algo = state.algorithms.find((a) => a.id === opt.value);
      opt.disabled = !isAlgoCompatible(algo, topo);
      opt.title = algoScopeTooltip(algo);
    }
    const selectedAlgo = state.algorithms.find((a) => a.id === el.algoSelect.value);
    if (!isAlgoCompatible(selectedAlgo, topo)) {
      el.algoSelect.value = 'dfs';
    }
    updateAlgoCard();
    syncChaosControls();

    const activeAlgo = state.algorithms.find((a) => a.id === el.algoSelect.value);
    const disableWide = !isSquare || Boolean(activeAlgo && activeAlgo.weave);
    el.optWide.disabled = disableWide;
    el.optWideRow.classList.toggle('disabled', disableWide);
  }

  // --- Chaos Controls & Zone Visuals ---

  function getChaosEligibleAlgos() {
    return state.algorithms.filter((a) => a.chaosScope === 'all' || a.chaosScope === 'patchwork');
  }

  function isChaosAlgoCompatible(algo) {
    if (!algo) return false;
    if (algo.chaosScope === 'all') return true;
    return state.topology === 'square' && state.chaos.layout === 'patchwork' && algo.chaosScope === 'patchwork';
  }

  function getCompatibleChaosAlgos() {
    return getChaosEligibleAlgos().filter(isChaosAlgoCompatible);
  }

  function syncChaosControls() {
    const isChaos = el.algoSelect.value === 'chaos';
    const isSquare = state.topology === 'square';
    el.chaosPanel.classList.toggle('hidden', !isChaos);

    if (!isSquare && state.chaos.layout === 'patchwork') {
      state.chaos.layout = 'voronoi';
    }

    for (const btn of el.chaosLayoutButtons) {
      const isPatchwork = btn.dataset.layout === 'patchwork';
      btn.disabled = isPatchwork && !isSquare;
      btn.classList.toggle('active', btn.dataset.layout === state.chaos.layout);
    }

    if (!isSquare) {
      el.chaosLayoutHint.textContent = 'Organic territories across polygonal cells (Patchwork BSP is square-grid only).';
    } else if (state.chaos.layout === 'patchwork') {
      el.chaosLayoutHint.textContent = 'Rectangular BSP rooms unlocking Recursive Division, Sidewinder, Binary Tree, Eller & Backbite.';
    } else {
      el.chaosLayoutHint.textContent = 'Irregular organic territories carved by 10 graph algorithms and bridged into one tree.';
    }

    if (state.chaos.zones === 0) {
      el.chaosZonesVal.textContent = 'Auto';
    } else {
      el.chaosZonesVal.textContent = String(state.chaos.zones);
      el.chaosZonesInput.value = String(state.chaos.zones);
    }
    for (const btn of el.chaosZonePresets) {
      const z = parseInt(btn.dataset.zones, 10);
      const isAct = z === state.chaos.zones;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }

    // Prune incompatible selections when switching from Patchwork to Voronoi/Poly.
    const compatible = getCompatibleChaosAlgos();
    const compatIds = new Set(compatible.map((a) => a.id));
    if (!state.chaos.allMode) {
      const hadSelection = state.chaos.selectedAlgos.size > 0;
      for (const id of Array.from(state.chaos.selectedAlgos)) {
        if (!compatIds.has(id)) {
          state.chaos.selectedAlgos.delete(id);
        }
      }
      if (hadSelection && state.chaos.selectedAlgos.size === 0) {
        state.chaos.allMode = true;
      }
    }

    renderChaosAlgoPool(compatible);
  }

  function renderChaosAlgoPool(compatible) {
    if (!el.chaosAlgoPool) return;
    const eligible = getChaosEligibleAlgos();
    const compatIds = new Set(compatible.map((a) => a.id));

    el.chaosAlgoPool.innerHTML = '';
    for (const algo of eligible) {
      const compat = compatIds.has(algo.id);
      const active = compat && (state.chaos.allMode || state.chaos.selectedAlgos.has(algo.id));
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `chaos-chip${active ? ' active' : ''}`;
      chip.disabled = !compat;
      chip.textContent = CHAOS_SHORT_NAMES[algo.id] || algo.name;
      chip.title = compat
        ? `${algo.name} (${algo.category})`
        : `${algo.name} — available in Patchwork (BSP) layout on Square Grid`;
      chip.setAttribute('aria-pressed', String(active));

      chip.addEventListener('click', () => {
        if (!compat) return;
        if (state.chaos.allMode) {
          state.chaos.allMode = false;
          state.chaos.selectedAlgos = new Set(compatible.map((a) => a.id));
          state.chaos.selectedAlgos.delete(algo.id);
        } else if (state.chaos.selectedAlgos.has(algo.id)) {
          state.chaos.selectedAlgos.delete(algo.id);
        } else {
          state.chaos.selectedAlgos.add(algo.id);
        }

        if (state.chaos.selectedAlgos.size === compatible.length) {
          state.chaos.allMode = true;
          state.chaos.selectedAlgos.clear();
        }
        syncChaosControls();
        if (state.chaos.allMode || state.chaos.selectedAlgos.size > 0) {
          generateMaze();
        }
      });

      el.chaosAlgoPool.appendChild(chip);
    }

    const emptyCustom = !state.chaos.allMode && state.chaos.selectedAlgos.size === 0;
    el.chaosPoolHint.classList.toggle('hidden', !emptyCustom);
    if (emptyCustom) {
      el.chaosPoolHint.textContent = 'Select 1+ algorithms to customize the mix (or click Generate for Auto).';
    }

    const zoneText = state.chaos.zones === 0 ? 'Auto' : `${state.chaos.zones}z`;
    const algoText = state.chaos.allMode
      ? `All ${compatible.length}`
      : (emptyCustom ? 'Auto' : `${state.chaos.selectedAlgos.size}/${compatible.length}`);
    el.chaosSummaryBadge.textContent = `${zoneText} · ${algoText}`;
  }

  function zoneColorForIndex(index) {
    if (index < ZONE_PALETTE.length) {
      return ZONE_PALETTE[index];
    }
    const hue = (index * 137.508) % 360;
    return hslToRgb(hue, 76, 60);
  }

  function hslToRgb(h, s, l) {
    const sn = s / 100;
    const ln = l / 100;
    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = ln - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function buildZoneVisuals(mazeData) {
    if (!mazeData || !mazeData.zones || mazeData.zones.length === 0 || !mazeData.cellZones) {
      return null;
    }
    const colorByAlgo = {};
    const groupByAlgo = {};
    const groups = [];

    for (const z of mazeData.zones) {
      if (!colorByAlgo[z.algorithmId]) {
        const rgb = zoneColorForIndex(groups.length);
        colorByAlgo[z.algorithmId] = rgb;
        const grp = {
          algorithmId: z.algorithmId,
          algorithmName: z.algorithmName,
          shortName: CHAOS_SHORT_NAMES[z.algorithmId] || z.algorithmName,
          color: rgb,
          zoneCount: 0,
          cellCount: 0,
        };
        groupByAlgo[z.algorithmId] = grp;
        groups.push(grp);
      }
      groupByAlgo[z.algorithmId].zoneCount++;
      groupByAlgo[z.algorithmId].cellCount += z.cellCount;
    }

    return {
      colorByAlgo,
      groups,
      zoneCount: mazeData.zones.length,
      layout: mazeData.chaosLayout || 'voronoi',
    };
  }

  function updateZoneLegend() {
    const hasZones = Boolean(state.zoneVisuals);
    el.overlayZonesRow.classList.toggle('hidden', !hasZones);
    const labelSpan = el.overlayZonesRow.querySelector('span');
    if (labelSpan) {
      const isChaos = Boolean(state.maze && state.maze.algorithm && state.maze.algorithm.id === 'chaos');
      labelSpan.textContent = isChaos ? 'Show Algorithm Zones' : 'Show Structural Zones';
    }

    const shouldShow = hasZones && state.showZones;
    const wasHidden = el.zoneLegend.classList.contains('hidden');
    el.zoneLegend.classList.toggle('hidden', !shouldShow);

    if (wasHidden === shouldShow) {
      resizeCanvas();
    }

    if (!shouldShow) {
      el.zoneLegend.innerHTML = '';
      return;
    }

    const zv = state.zoneVisuals;
    el.zoneLegend.innerHTML = '';

    const meta = document.createElement('span');
    meta.className = 'zone-legend-meta';
    const layoutTag = !zv.layout || zv.layout === 'voronoi'
      ? 'Voronoi'
      : zv.layout === 'patchwork'
        ? 'Patchwork'
        : zv.layout;
    meta.textContent = `${layoutTag} · ${zv.zoneCount} Zones`;
    el.zoneLegend.appendChild(meta);

    for (const grp of zv.groups) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `zone-legend-chip${state.pinnedZoneAlgo === grp.algorithmId ? ' active' : ''}`;
      chip.title = `${grp.algorithmName} — ${grp.zoneCount} ${grp.zoneCount === 1 ? 'zone' : 'zones'}, ${grp.cellCount} cells (hover or click to spotlight)`;

      const [r, g, b] = grp.color;
      const swatch = document.createElement('span');
      swatch.className = 'zone-legend-swatch';
      swatch.style.background = `rgb(${r}, ${g}, ${b})`;

      const label = document.createElement('span');
      label.textContent = grp.zoneCount > 1 ? `${grp.shortName} ×${grp.zoneCount}` : grp.shortName;

      const count = document.createElement('span');
      count.className = 'zone-legend-count';
      count.textContent = `${grp.cellCount}`;

      chip.appendChild(swatch);
      chip.appendChild(label);
      chip.appendChild(count);

      chip.addEventListener('mouseenter', () => {
        state.hoverZoneAlgo = grp.algorithmId;
        render();
      });
      chip.addEventListener('focus', () => {
        state.hoverZoneAlgo = grp.algorithmId;
        render();
      });
      chip.addEventListener('mouseleave', () => {
        if (state.hoverZoneAlgo === grp.algorithmId) {
          state.hoverZoneAlgo = null;
          render();
        }
      });
      chip.addEventListener('blur', () => {
        if (state.hoverZoneAlgo === grp.algorithmId) {
          state.hoverZoneAlgo = null;
          render();
        }
      });
      chip.addEventListener('click', () => {
        state.pinnedZoneAlgo = state.pinnedZoneAlgo === grp.algorithmId ? null : grp.algorithmId;
        updateZoneLegend();
        render();
      });

      el.zoneLegend.appendChild(chip);
    }
  }

  function isAlgoCompatible(algo, topo) {
    if (!algo || !topo) return true;
    const topoId = typeof topo === 'string' ? topo : (topo.id || 'square');
    const dim = typeof topo === 'object' && topo.dimension ? topo.dimension : 2;
    const isSquareBase = typeof topo === 'object' ? (topo.baseShape || 'square') === 'square' : topoId === 'square';
    const isSquare = isSquareBase && dim === 2;
    if (algo.gridOnly && !isSquare) return false;
    if (algo.minDimension && dim < algo.minDimension) return false;
    if (Array.isArray(algo.allowedTopologies) && algo.allowedTopologies.length > 0) {
      if (!algo.allowedTopologies.includes(topoId)) return false;
    }
    return true;
  }

  function algoScopeTooltip(algo) {
    if (!algo) return '';
    if (Array.isArray(algo.allowedTopologies) && algo.allowedTopologies.length > 0) {
      if (algo.allowedTopologies.length === 1 && algo.allowedTopologies[0] === 'hyper4d') {
        return '4D Hypercube only';
      }
      const names = algo.allowedTopologies.map((id) => {
        const info = state.topologies.find((t) => t.id === id);
        return info ? info.name : id;
      });
      return `${names.join(', ')} only`;
    }
    if (algo.minDimension === 4) return '4D only';
    if (algo.minDimension === 3) return '3D & 4D only';
    if (algo.gridOnly) return '2D Square only';
    return '';
  }

  function populateAlgorithms() {
    el.algoSelect.innerHTML = '';
    for (const algo of state.algorithms) {
      const opt = document.createElement('option');
      opt.value = algo.id;
      opt.textContent = algo.name;
      opt.title = algoScopeTooltip(algo);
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
    const codexEntry = state.codexEntries.find((e) => e.id === algo.id);
    if (el.algoPersonalityTag) {
      const tag = codexEntry && codexEntry.personalityTag ? codexEntry.personalityTag : '';
      el.algoPersonalityTag.textContent = tag;
      el.algoPersonalityTag.classList.toggle('hidden', !tag);
    }
    if (el.algoCodexBadge) {
      const unlocked = Boolean(window.MinotaurProfile && typeof window.MinotaurProfile.isCodexUnlocked === 'function' && window.MinotaurProfile.isCodexUnlocked(algo.id));
      el.algoCodexBadge.textContent = unlocked ? '◈ Codex' : '🔒 Codex';
      el.algoCodexBadge.classList.remove('hidden');
      el.algoCodexBadge.dataset.algoId = algo.id;
    }
    if (el.algoRecommendedBtn) {
      const recTopo = codexEntry && codexEntry.recommendedTopology ? codexEntry.recommendedTopology : '';
      const showRec = Boolean(recTopo && recTopo !== state.topology);
      el.algoRecommendedBtn.classList.toggle('hidden', !showRec);
      el.algoRecommendedBtn.dataset.recTopo = recTopo;
      el.algoRecommendedBtn.dataset.recAlgo = algo.id;
    }
  }

  function syncMutatorChips() {
    for (const chip of el.mutatorChips) {
      const id = chip.dataset.mutator;
      const active = state.selectedMutators.has(id);
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    }
  }

  function applyChaosRecipe(recipeId) {
    const allowed = new Set(
      state.algorithms
        .filter((a) => a.id !== 'chaos' && isAlgoCompatible(a, currentTopologyInfo()))
        .map((a) => a.id)
    );
    const recipes = {
      classic_vs_modern: ['dfs', 'kruskal', 'wilson', 'origin_shift', 'noise_mst', 'voronoi_crystal'],
      organic_vs_grid: ['cellular_automata', 'voronoi_crystal', 'recursive_division', 'binary_tree', 'sidewinder', 'eller'],
      high_branch: ['prim', 'kruskal', 'houston', 'aldous_broder', 'growing_tree'],
      long_rivers: ['dfs', 'hunt_and_kill', 'backbite', 'knotted_corridor', 'hopf_fibration', 'klein_bottle'],
    };
    const pool = (recipes[recipeId] || []).filter((id) => allowed.has(id));
    if (pool.length < 2) {
      const fallback = Array.from(allowed).slice(0, 4);
      state.chaos.allMode = false;
      state.chaos.selectedAlgos = new Set(fallback);
    } else {
      state.chaos.allMode = false;
      state.chaos.selectedAlgos = new Set(pool);
    }
    if (typeof updateChaosPanel === 'function') updateChaosPanel();
    playSfx('click');
  }

  function bindEvents() {
    for (const btn of el.dimButtons) {
      btn.addEventListener('click', () => {
        const newDim = parseInt(btn.dataset.dim, 10);
        if (!newDim || newDim === state.dimension) return;
        saveCurrentTopologyDims();
        const curTopo = currentTopologyInfo();
        const baseShape = (curTopo && curTopo.baseShape) || 'square';
        state.dimension = newDim;
        state.topology = topologyForDimAndShape(newDim, baseShape);
        populateTopologies();
        applyTopologyControls(true);
        generateMaze();
      });
    }

    el.topologySelect.addEventListener('change', () => {
      saveCurrentTopologyDims();
      state.topology = el.topologySelect.value;
      applyTopologyControls(true);
      generateMaze();
    });

    el.algoSelect.addEventListener('change', () => {
      applyTopologyControls(false);
      generateMaze();
    });

    for (const btn of el.chaosLayoutButtons) {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const nextLayout = btn.dataset.layout;
        if (nextLayout === state.chaos.layout) return;
        state.chaos.layout = nextLayout;
        syncChaosControls();
        generateMaze();
      });
    }

    el.chaosZonesInput.addEventListener('input', () => {
      const z = parseInt(el.chaosZonesInput.value, 10);
      state.chaos.zones = z;
      el.chaosZonesVal.textContent = String(z);
      for (const btn of el.chaosZonePresets) {
        btn.classList.toggle('active', parseInt(btn.dataset.zones, 10) === z);
      }
      const compatible = getCompatibleChaosAlgos();
      const emptyCustom = !state.chaos.allMode && state.chaos.selectedAlgos.size === 0;
      const algoText = state.chaos.allMode
        ? `All ${compatible.length}`
        : (emptyCustom ? 'Auto' : `${state.chaos.selectedAlgos.size}/${compatible.length}`);
      el.chaosSummaryBadge.textContent = `${z}z · ${algoText}`;
    });

    el.chaosZonesInput.addEventListener('change', () => {
      generateMaze();
    });

    for (const btn of el.chaosZonePresets) {
      btn.addEventListener('click', () => {
        state.chaos.zones = parseInt(btn.dataset.zones, 10);
        syncChaosControls();
        generateMaze();
      });
    }

    el.chaosPoolAll.addEventListener('click', () => {
      state.chaos.allMode = true;
      state.chaos.selectedAlgos.clear();
      syncChaosControls();
      generateMaze();
    });

    el.chaosPoolShuffle.addEventListener('click', () => {
      const compatible = getCompatibleChaosAlgos();
      const shuffled = compatible.slice();
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const count = Math.min(4, shuffled.length);
      state.chaos.allMode = false;
      state.chaos.selectedAlgos = new Set(shuffled.slice(0, count).map((a) => a.id));
      syncChaosControls();
      generateMaze();
    });

    el.chaosPoolClear.addEventListener('click', () => {
      state.chaos.allMode = false;
      state.chaos.selectedAlgos.clear();
      syncChaosControls();
    });

    el.canvas.addEventListener('click', handleCanvasClick);
    el.canvas.addEventListener('contextmenu', handleCanvasContextMenu);

    if (window.MinotaurCube3D && typeof window.MinotaurCube3D.attachCanvasInteractions === 'function') {
      window.MinotaurCube3D.attachCanvasInteractions(
        el.canvas,
        () => isCube3D() && !(window.MinotaurScreensaver && window.MinotaurScreensaver.isActive()),
        state.cube3dView,
        () => {
          if (state.player.active) {
            state.cubePanelSig = '';
            updateCube3DPanel();
          }
          renderCubeViews();
        },
        (cellId) => {
          if (!isCube3D() || !state.player.active || state.player.solved || state.player.defeated) return;
          if (cellId >= 0 && cellId !== state.player.posCell) {
            enqueueMoveCell(cellId);
          }
        }
      );
    }

    if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.attachCanvasInteractions === 'function') {
      window.MinotaurHyper4D.attachCanvasInteractions(
        el.canvas,
        () => isHyper4D() && !(window.MinotaurScreensaver && window.MinotaurScreensaver.isActive()),
        state.hyper4dView,
        () => {
          if (state.player.active) {
            state.hyperPanelSig = '';
            updateHyper4DPanel();
          }
          renderHyperViews();
        },
        (cellId) => {
          if (!isHyper4D() || !state.player.active || state.player.solved || state.player.defeated) return;
          if (cellId >= 0 && cellId !== state.player.posCell) {
            enqueueMoveCell(cellId);
          }
        }
      );
    }

    if (el.cube3dSliceCanvas) {
      el.cube3dSliceCanvas.addEventListener('click', handleCubeSliceClick);
    }
    if (el.hyper4dSliceCanvas) {
      el.hyper4dSliceCanvas.addEventListener('click', handleHyperSliceClick);
    }

    for (const btn of el.hyper4dModeBtns) {
      btn.addEventListener('click', () => setHyperViewMode(btn.dataset.h4Mode, true));
    }
    for (const btn of el.hyper4dPlaneBtns) {
      btn.addEventListener('click', () => setHyperPlane(btn.dataset.h4Plane));
    }
    for (const btn of el.hyper4dInnerBtns) {
      btn.addEventListener('click', () => setHyperInnerMode(btn.dataset.h4Inner));
    }
    if (el.hyper4dWPrev) {
      el.hyper4dWPrev.addEventListener('click', () => scrubHyperZ(-1));
    }
    if (el.hyper4dWNext) {
      el.hyper4dWNext.addEventListener('click', () => scrubHyperZ(1));
    }
    if (el.hyper4dGhostBtn) {
      el.hyper4dGhostBtn.addEventListener('click', () => {
        if (!isHyper4D()) return;
        state.hyper4dView.ghostTemporal = !state.hyper4dView.ghostTemporal;
        updateHyper4DToolbar();
        renderHyperViews();
      });
    }
    if (el.hyper4dWireOpacity) {
      el.hyper4dWireOpacity.addEventListener('input', () => {
        setHyperWireOpacity((parseFloat(el.hyper4dWireOpacity.value) || 0) / 100);
      });
      el.hyper4dWireOpacity.addEventListener('pointerup', () => {
        el.hyper4dWireOpacity.blur();
      });
    }
    if (el.hyper4dRiftsBtn) {
      el.hyper4dRiftsBtn.addEventListener('click', () => {
        if (!isHyper4D()) return;
        state.hyper4dView.showAllRifts = !state.hyper4dView.showAllRifts;
        updateHyper4DToolbar();
        renderHyperViews();
      });
    }
    if (el.hyper4dTPrev) {
      el.hyper4dTPrev.addEventListener('click', () => scrubHyperT(-1));
    }
    if (el.hyper4dTNext) {
      el.hyper4dTNext.addEventListener('click', () => scrubHyperT(1));
    }
    if (el.hyper4dTFollowBtn) {
      el.hyper4dTFollowBtn.addEventListener('click', () => {
        if (!isHyper4D()) return;
        const hv = state.hyper4dView;
        hv.autoFollowH = !hv.autoFollowH;
        hv.autoFollowT = hv.autoFollowH;
        hv.autoFollowW = hv.autoFollowH;
        hv.autoFollowZ = hv.autoFollowH;
        if (hv.autoFollowH && state.player.active) {
          const p4 = hyperPlayerCoord();
          const pv = [p4.x, p4.y, p4.z, p4.t];
          const p = hyperPlaneInfo();
          hv.sliceH = pv[p.hAxis];
          hv.sliceW = pv[p.wAxis];
          hv.morphH = hv.sliceH;
          hv.targetMorphH = hv.sliceH;
          hv.morphSweeping = false;
          hv.activeT = p4.t;
          hv.sliceZ = p4.z;
        }
        state.hyperPanelSig = '';
        updateHyper4DToolbar();
        updateHyper4DPanel();
        renderHyperViews();
      });
    }
    for (const btn of el.hyper4dCamBtns) {
      btn.addEventListener('click', () => resetHyperCamera(btn.dataset.h4Cam || 'reset'));
    }

    if (el.hyper4dMorphSlider) {
      el.hyper4dMorphSlider.addEventListener('input', () => {
        if (!isHyper4D()) return;
        const vs = state.hyper4dView;
        const { dimH } = hyperPlaneDims();
        const maxH = Math.max(0, dimH - 1);
        const val = parseFloat(el.hyper4dMorphSlider.value) || 0;
        const prevRound = vs.sliceH;
        vs.morphSweeping = false;
        vs.autoFollowH = false;
        vs.autoFollowT = false;
        if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setMorphH === 'function') {
          window.MinotaurHyper4D.setMorphH(vs, val, maxH, true, renderHyperViews);
        } else {
          vs.morphH = val;
          vs.targetMorphH = val;
          vs.sliceH = Math.round(val);
          renderHyperViews();
        }
        syncHyperMorphBar();
        if (vs.sliceH !== prevRound) {
          state.hyperPanelSig = '';
          updateHyper4DToolbar();
          updateHyper4DPanel();
        }
      });
    }
    if (el.hyper4dMorphPast) {
      el.hyper4dMorphPast.addEventListener('click', () => {
        if (!isHyper4D()) return;
        const vs = state.hyper4dView;
        const { dimH } = hyperPlaneDims();
        const maxH = Math.max(0, dimH - 1);
        const target = Math.max(0, Math.floor((vs.morphH || 0) - 0.001));
        vs.morphSweeping = false;
        vs.autoFollowH = false;
        vs.autoFollowT = false;
        if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setMorphH === 'function') {
          window.MinotaurHyper4D.setMorphH(vs, target, maxH, false, renderHyperViews);
        }
        state.hyperPanelSig = '';
        updateHyper4DToolbar();
        updateHyper4DPanel();
      });
    }
    if (el.hyper4dMorphFuture) {
      el.hyper4dMorphFuture.addEventListener('click', () => {
        if (!isHyper4D()) return;
        const vs = state.hyper4dView;
        const { dimH } = hyperPlaneDims();
        const maxH = Math.max(0, dimH - 1);
        const target = Math.min(maxH, Math.ceil((vs.morphH || 0) + 0.001));
        vs.morphSweeping = false;
        vs.autoFollowH = false;
        vs.autoFollowT = false;
        if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setMorphH === 'function') {
          window.MinotaurHyper4D.setMorphH(vs, target, maxH, false, renderHyperViews);
        }
        state.hyperPanelSig = '';
        updateHyper4DToolbar();
        updateHyper4DPanel();
      });
    }
    if (el.hyper4dMorphPlay) {
      el.hyper4dMorphPlay.addEventListener('click', () => {
        if (!isHyper4D()) return;
        const vs = state.hyper4dView;
        const { dimH } = hyperPlaneDims();
        const maxH = Math.max(0, dimH - 1);
        const next = !vs.morphSweeping;
        if (next) {
          vs.autoFollowH = false;
          vs.autoFollowT = false;
        }
        if (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setMorphSweeping === 'function') {
          window.MinotaurHyper4D.setMorphSweeping(vs, next, maxH, renderHyperViews);
        } else {
          vs.morphSweeping = next;
        }
        syncHyperMorphBar();
        updateHyper4DToolbar();
      });
    }

    for (const btn of el.cube3dModeBtns) {
      btn.addEventListener('click', () => {
        setCubeViewMode(btn.dataset.viewMode, true);
      });
    }
    if (el.cube3dWireOpacity) {
      el.cube3dWireOpacity.addEventListener('input', () => {
        setCubeWireOpacity((parseFloat(el.cube3dWireOpacity.value) || 0) / 100);
      });
      el.cube3dWireOpacity.addEventListener('pointerup', () => {
        el.cube3dWireOpacity.blur();
      });
    }
    if (el.cube3dWireContrast) {
      el.cube3dWireContrast.addEventListener('input', () => {
        setCubeWireContrast((parseFloat(el.cube3dWireContrast.value) || 100) / 100, true);
      });
      el.cube3dWireContrast.addEventListener('pointerup', () => {
        el.cube3dWireContrast.blur();
      });
      el.cube3dWireContrast.addEventListener('dblclick', () => {
        setCubeWireContrast(1.0, true);
        el.cube3dWireContrast.blur();
      });
    }

    for (const btn of el.cube3dAxisBtns) {
      btn.addEventListener('click', () => {
        if (!isCube3D()) return;
        const axis = btn.dataset.axis;
        if (axis !== 'x' && axis !== 'y' && axis !== 'z') return;
        state.cube3dView.sliceAxis = axis;
        if (state.cube3dView.autoFollowSlice && state.player.active) {
          state.cube3dView.sliceIndex = cubePlayerSliceCoord();
        } else {
          clampCubeSliceIndex();
        }
        state.cubePanelSig = '';
        updateCube3DToolbar();
        updateCube3DPanel();
        renderCubeViews();
      });
    }

    if (el.cube3dSlicePrev) {
      el.cube3dSlicePrev.addEventListener('click', () => scrubCubeSlice(-1));
    }
    if (el.cube3dSliceNext) {
      el.cube3dSliceNext.addEventListener('click', () => scrubCubeSlice(1));
    }
    if (el.cube3dFollowBtn) {
      el.cube3dFollowBtn.addEventListener('click', () => {
        if (!isCube3D()) return;
        state.cube3dView.autoFollowSlice = !state.cube3dView.autoFollowSlice;
        if (state.cube3dView.autoFollowSlice && state.player.active) {
          state.cube3dView.sliceIndex = cubePlayerSliceCoord();
        }
        state.cubePanelSig = '';
        updateCube3DToolbar();
        updateCube3DPanel();
        renderCubeViews();
      });
    }

    for (const btn of el.cube3dCamBtns) {
      btn.addEventListener('click', () => {
        resetCubeCamera(btn.dataset.cam || 'reset');
      });
    }

    const syncCubeDims = (val) => {
      if (!state.cubeLock || (state.topology !== 'cube3d' && state.topology !== 'hyper4d')) return;
      el.widthInput.value = val;
      el.widthVal.textContent = val;
      el.heightInput.value = val;
      el.heightVal.textContent = val;
      el.depthInput.value = val;
      el.depthVal.textContent = val;
      if (state.topology === 'hyper4d' && el.sizetInput) {
        const minT = parseInt(el.sizetInput.min, 10) || 2;
        const maxT = parseInt(el.sizetInput.max, 10) || 6;
        const ct = Math.max(minT, Math.min(maxT, parseInt(val, 10) || minT));
        el.sizetInput.value = String(ct);
        if (el.sizetVal) el.sizetVal.textContent = String(ct);
      }
    };

    if (el.cubeLockInput) {
      el.cubeLockInput.addEventListener('change', () => {
        state.cubeLock = el.cubeLockInput.checked;
        if (state.cubeLock && (state.topology === 'cube3d' || state.topology === 'hyper4d')) {
          syncCubeDims(el.widthInput.value);
        }
        saveCurrentTopologyDims();
      });
    }

    el.widthInput.addEventListener('input', () => {
      el.widthVal.textContent = el.widthInput.value;
      syncCubeDims(el.widthInput.value);
      saveCurrentTopologyDims();
    });
    el.heightInput.addEventListener('input', () => {
      el.heightVal.textContent = el.heightInput.value;
      syncCubeDims(el.heightInput.value);
      saveCurrentTopologyDims();
    });
    if (el.depthInput) {
      el.depthInput.addEventListener('input', () => {
        el.depthVal.textContent = el.depthInput.value;
        syncCubeDims(el.depthInput.value);
        saveCurrentTopologyDims();
      });
    }
    if (el.sizetInput) {
      el.sizetInput.addEventListener('input', () => {
        if (el.sizetVal) el.sizetVal.textContent = el.sizetInput.value;
        syncCubeDims(el.sizetInput.value);
        saveCurrentTopologyDims();
      });
    }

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
        if (!Number.isFinite(dur)) return;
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
      if (isHyper4D()) updateHyperControls();
      else if (isCube3D()) updateCubeControls();
      render();
    });
    el.overlayHeatmap.addEventListener('change', () => {
      state.showHeatmap = el.overlayHeatmap.checked;
      render();
    });
    el.overlayZones.addEventListener('change', () => {
      state.showZones = el.overlayZones.checked;
      if (!state.showZones) {
        state.hoverZoneAlgo = null;
        state.pinnedZoneAlgo = null;
      }
      updateZoneLegend();
      render();
    });

    el.spawnBtn.addEventListener('click', () => spawnPlayer());
    el.despawnBtn.addEventListener('click', () => despawnPlayer());

    for (const btn of el.playStyleBtns) {
      btn.addEventListener('click', () => {
        const nextStyle = btn.dataset.playStyle;
        if (!nextStyle || nextStyle === state.playStyle) return;
        state.playStyle = nextStyle;
        syncPlayStyleUI();
        if (state.player.active) spawnPlayer();
      });
    }
    if (el.optWaystones) {
      el.optWaystones.addEventListener('change', () => {
        state.waystoneCount = parseInt(el.optWaystones.value, 10) || 0;
        if (state.player.active && state.playStyle !== 'action') spawnPlayer();
      });
    }
    if (el.optFog) {
      el.optFog.addEventListener('change', () => {
        state.fogRadius = parseInt(el.optFog.value, 10) || 0;
        if (state.player.active && state.playStyle !== 'action') spawnPlayer();
      });
    }
    for (const btn of el.trialRuleBtns) {
      btn.addEventListener('click', () => {
        const nextRule = btn.dataset.trialRule;
        if (!nextRule || nextRule === state.trialRule) return;
        state.trialRule = nextRule;
        syncPlayStyleUI();
        if (state.player.active && state.playStyle === 'time_trial') spawnPlayer();
      });
    }
    if (el.optGhost) {
      el.optGhost.addEventListener('change', () => {
        state.showGhost = el.optGhost.checked;
        if (!state.showGhost) state.ghostPos = null;
        render();
      });
    }
    if (el.openSeriesBtn) {
      el.openSeriesBtn.addEventListener('click', () => {
        if (window.MinotaurGameUI && typeof window.MinotaurGameUI.openJournal === 'function') {
          window.MinotaurGameUI.openJournal('studies');
        }
      });
    }
    if (el.journalBtn) {
      el.journalBtn.addEventListener('click', () => {
        if (!window.MinotaurGameUI) return;
        if (window.MinotaurGameUI.isJournalOpen()) window.MinotaurGameUI.closeJournal();
        else window.MinotaurGameUI.openJournal('daily');
      });
    }

    el.optWide.addEventListener('change', () => {
      if (state.player.active) spawnPlayer();
    });
    el.optEnemies.addEventListener('change', () => {
      syncEnemyOptionControls();
      if (state.player.active && state.playStyle === 'action') spawnPlayer();
    });
    el.optRpg.addEventListener('change', () => {
      if (state.player.active && state.playStyle === 'action') spawnPlayer();
    });
    syncEnemyOptionControls();

    window.addEventListener('resize', () => {
      if (state.resizeRafId != null) return;
      state.resizeRafId = requestAnimationFrame(() => {
        state.resizeRafId = null;
        resizeCanvas();
        render();
      });
    });

    window.addEventListener('keydown', handleKeyDown);

    el.settingsBtn.addEventListener('click', () => {
      if (state.settingsOpen) closeSettings();
      else openSettings();
    });
    el.settingsCloseBtn.addEventListener('click', () => closeSettings());
    el.settingsModal.addEventListener('click', (e) => {
      if (e.target === el.settingsModal) closeSettings();
    });

    // Theme category filter pills
    for (const btn of el.themeFilterBtns) {
      btn.addEventListener('click', () => {
        state.themeFilter = btn.dataset.themeFilter || 'all';
        renderThemeOptions();
        playSfx('click');
      });
    }

    // Size presets (S / M / L / Max)
    for (const btn of el.sizePresetBtns) {
      btn.addEventListener('click', () => {
        applySizePreset(btn.dataset.sizePreset || 'md');
      });
    }

    // Floating drawers, focus mode, legend, algo info
    if (el.toggleGenBtn) {
      el.toggleGenBtn.addEventListener('click', () => {
        if (state.ui.focusMode) setUiFlag('focusMode', false);
        setUiFlag('genOpen', !state.ui.genOpen);
        playSfx('click');
      });
    }
    if (el.closeGenBtn) {
      el.closeGenBtn.addEventListener('click', () => {
        setUiFlag('genOpen', false);
        playSfx('click');
      });
    }
    if (el.quickRegenBtn) {
      el.quickRegenBtn.addEventListener('click', () => {
        playSfx('click');
        generateMaze();
      });
    }
    if (el.toggleNavBtn) {
      el.toggleNavBtn.addEventListener('click', () => {
        if (state.ui.focusMode) setUiFlag('focusMode', false);
        setUiFlag('navOpen', !state.ui.navOpen);
        playSfx('click');
      });
    }
    if (el.closeNavBtn) {
      el.closeNavBtn.addEventListener('click', () => {
        setUiFlag('navOpen', false);
        playSfx('click');
      });
    }
    if (el.toggleLegendBtn) {
      el.toggleLegendBtn.addEventListener('click', () => {
        if (state.ui.focusMode) setUiFlag('focusMode', false);
        setUiFlag('legendOpen', !state.ui.legendOpen);
        playSfx('click');
      });
    }
    if (el.algoInfoToggle) {
      el.algoInfoToggle.addEventListener('click', () => {
        setUiFlag('algoInfoOpen', !state.ui.algoInfoOpen);
      });
    }
    if (el.focusBtn) {
      el.focusBtn.addEventListener('click', () => {
        setUiFlag('focusMode', !state.ui.focusMode);
        playSfx('click');
      });
    }
    if (el.screensaverBtn) {
      el.screensaverBtn.addEventListener('click', () => {
        if (window.MinotaurScreensaver && typeof window.MinotaurScreensaver.toggle === 'function') {
          window.MinotaurScreensaver.toggle();
        }
      });
    }
    if (el.sfxBtn) {
      el.sfxBtn.addEventListener('click', () => {
        if (window.MinotaurSFX && typeof window.MinotaurSFX.toggle === 'function') {
          const next = window.MinotaurSFX.toggle();
          syncSfxUI();
          showToast(next ? 'Audio Enabled' : 'Audio Muted', next ? 'Subtle Web Audio SFX are on.' : 'All SFX muted.', 'info');
        }
      });
    }
    if (el.statsBtn) {
      el.statsBtn.addEventListener('click', () => {
        if (!window.MinotaurStatsUI) return;
        if (window.MinotaurStatsUI.isOpen()) window.MinotaurStatsUI.close();
        else window.MinotaurStatsUI.open('overview');
        playSfx('click');
      });
    }
    if (el.copySeedBtn) {
      el.copySeedBtn.addEventListener('click', () => copyCurrentSeed());
    }
    if (el.copyLinkBtn) {
      el.copyLinkBtn.addEventListener('click', () => copyShareLink());
    }
    if (el.codexBtn) {
      el.codexBtn.addEventListener('click', () => {
        if (window.MinotaurCodex && window.MinotaurCodex.isOpen()) window.MinotaurCodex.close();
        else openCodex();
      });
    }
    if (el.algoCodexBadge) {
      el.algoCodexBadge.addEventListener('click', () => {
        openCodex(el.algoCodexBadge.dataset.algoId || el.algoSelect.value);
      });
    }
    if (el.algoRecommendedBtn) {
      el.algoRecommendedBtn.addEventListener('click', () => {
        const recTopo = el.algoRecommendedBtn.dataset.recTopo;
        const recAlgo = el.algoRecommendedBtn.dataset.recAlgo;
        const topoInfo = state.topologies.find((t) => t.id === recTopo);
        if (topoInfo) {
          state.dimension = topoInfo.dimension || 2;
          state.topology = topoInfo.id;
          populateTopologies();
          applyTopologyControls(true);
        }
        if (recAlgo && el.algoSelect) {
          el.algoSelect.value = recAlgo;
          updateAlgoCard();
        }
        generateMaze();
      });
    }
    for (const btn of el.chaosRecipeBtns) {
      btn.addEventListener('click', () => applyChaosRecipe(btn.dataset.recipe));
    }
    for (const chip of el.mutatorChips) {
      chip.addEventListener('click', () => {
        const id = chip.dataset.mutator;
        if (!id) return;
        if (state.selectedMutators.has(id)) state.selectedMutators.delete(id);
        else state.selectedMutators.add(id);
        syncMutatorChips();
        playSfx('mutator');
      });
    }
    if (el.openHuntBtn) {
      el.openHuntBtn.addEventListener('click', () => {
        if (window.MinotaurGameUI && typeof window.MinotaurGameUI.openJournal === 'function') {
          window.MinotaurGameUI.openJournal('hunt');
        }
      });
    }
    if (el.cube3dExplodeSlider) {
      el.cube3dExplodeSlider.addEventListener('input', () => {
        setCubeExplodeSpacing(parseInt(el.cube3dExplodeSlider.value, 10) / 100, true);
      });
      el.cube3dExplodeSlider.addEventListener('dblclick', () => {
        setCubeExplodeSpacing(2.15, true);
      });
    }
    if (el.hyper4dExplodeSlider) {
      el.hyper4dExplodeSlider.addEventListener('input', () => {
        setHyperExplodeSpacing(parseInt(el.hyper4dExplodeSlider.value, 10) / 100, true);
      });
      el.hyper4dExplodeSlider.addEventListener('dblclick', () => {
        setHyperExplodeSpacing(2.05, true);
      });
    }
    if (el.themeAutoBtn) {
      el.themeAutoBtn.addEventListener('click', () => {
        applyTheme('auto', true);
        playSfx('click');
      });
    }
    if (el.prefSfxVolume) {
      el.prefSfxVolume.addEventListener('input', () => {
        const pct = Math.max(0, Math.min(100, parseInt(el.prefSfxVolume.value, 10) || 0));
        if (el.prefSfxVolumeVal) el.prefSfxVolumeVal.textContent = `${pct}%`;
        if (window.MinotaurSFX && typeof window.MinotaurSFX.setVolume === 'function') {
          window.MinotaurSFX.setVolume(pct / 100);
        }
      });
    }
    if (el.prefGalleryContrast) {
      el.prefGalleryContrast.addEventListener('change', () => {
        setUiFlag('galleryHighContrast', Boolean(el.prefGalleryContrast.checked));
      });
    }
    for (const btn of el.touchSpatialBtns) {
      btn.addEventListener('click', () => {
        const dir = btn.dataset.touchDir;
        if (dir && state.player.active) enqueueMove(dir);
      });
    }
    // 2D swipe-to-move touch gesture on the main canvas
    if (el.canvas) {
      let touchStart = null;
      el.canvas.addEventListener('touchstart', (ev) => {
        if (!state.player.active || isCube3D() || isHyper4D() || ev.touches.length !== 1) return;
        touchStart = { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
      }, { passive: true });
      el.canvas.addEventListener('touchend', (ev) => {
        if (!touchStart || !state.player.active || ev.changedTouches.length !== 1) {
          touchStart = null;
          return;
        }
        const dx = ev.changedTouches[0].clientX - touchStart.x;
        const dy = ev.changedTouches[0].clientY - touchStart.y;
        touchStart = null;
        if (Math.hypot(dx, dy) < 28) return;
        if (Math.abs(dx) > Math.abs(dy)) enqueueMove(dx > 0 ? 'east' : 'west');
        else enqueueMove(dy > 0 ? 'south' : 'north');
      }, { passive: true });
      el.canvas.addEventListener('mousemove', (ev) => {
        if (!el.zoneHoverTooltip) return;
        if (!state.showZones || !state.maze || !state.maze.zones || !state.maze.cellZones || isCube3D() || isHyper4D() || state.maze.poly) {
          el.zoneHoverTooltip.classList.add('hidden');
          return;
        }
        const rect = el.canvas.getBoundingClientRect();
        const cx = ev.clientX - rect.left;
        const cy = ev.clientY - rect.top;
        const gx = Math.floor((cx / Math.max(1, rect.width)) * state.maze.width);
        const gy = Math.floor((cy / Math.max(1, rect.height)) * state.maze.height);
        if (gx < 0 || gy < 0 || gx >= state.maze.width || gy >= state.maze.height) {
          el.zoneHoverTooltip.classList.add('hidden');
          return;
        }
        const zIdx = state.maze.cellZones[gy * state.maze.width + gx];
        const zone = state.maze.zones[zIdx];
        if (!zone) {
          el.zoneHoverTooltip.classList.add('hidden');
          return;
        }
        const algoName = zone.algorithmName || zone.algorithmId || 'Zone';
        el.zoneHoverTooltip.textContent = `${algoName}${zone.label ? ` · ${zone.label}` : ''}`;
        el.zoneHoverTooltip.style.left = `${ev.clientX}px`;
        el.zoneHoverTooltip.style.top = `${ev.clientY}px`;
        el.zoneHoverTooltip.classList.remove('hidden');
      });
      el.canvas.addEventListener('mouseleave', () => {
        if (el.zoneHoverTooltip) el.zoneHoverTooltip.classList.add('hidden');
      });
    }
    if (el.quickPlayBtn) {
      el.quickPlayBtn.addEventListener('click', () => spawnPlayer());
    }
    if (el.qbGenerateBtn) {
      el.qbGenerateBtn.addEventListener('click', () => {
        playSfx('click');
        generateMaze();
      });
    }
    if (el.qbPlayBtn) {
      el.qbPlayBtn.addEventListener('click', () => togglePlayPause());
    }
    if (el.qbPrevBtn) {
      el.qbPrevBtn.addEventListener('click', () => stepBy(-getStepSize()));
    }
    if (el.qbNextBtn) {
      el.qbNextBtn.addEventListener('click', () => stepBy(getStepSize()));
    }

    // Hotkeys modal
    if (el.hotkeysBtn) {
      el.hotkeysBtn.addEventListener('click', () => {
        if (state.hotkeysOpen) closeHotkeys();
        else openHotkeys();
      });
    }
    if (el.hotkeysCloseBtn) {
      el.hotkeysCloseBtn.addEventListener('click', () => closeHotkeys());
    }
    if (el.hotkeysModal) {
      el.hotkeysModal.addEventListener('click', (e) => {
        if (e.target === el.hotkeysModal) closeHotkeys();
      });
    }
    if (el.openHotkeysFromSettings) {
      el.openHotkeysFromSettings.addEventListener('click', () => {
        closeSettings();
        openHotkeys();
      });
    }

    // Settings preferences
    if (el.prefAutoCollapseGen) {
      el.prefAutoCollapseGen.addEventListener('change', () => setUiFlag('autoCollapseGenOnPlay', el.prefAutoCollapseGen.checked));
    }
    if (el.prefAutoOpenNav) {
      el.prefAutoOpenNav.addEventListener('change', () => setUiFlag('autoOpenNavOnSpatial', el.prefAutoOpenNav.checked));
    }
    if (el.prefSfxEnabled) {
      el.prefSfxEnabled.addEventListener('change', () => {
        if (window.MinotaurSFX && typeof window.MinotaurSFX.setEnabled === 'function') {
          window.MinotaurSFX.setEnabled(el.prefSfxEnabled.checked);
          syncSfxUI();
        }
      });
    }
    if (el.prefShowLegend) {
      el.prefShowLegend.addEventListener('change', () => setUiFlag('legendOpen', el.prefShowLegend.checked));
    }
    if (el.prefCompactHud) {
      el.prefCompactHud.addEventListener('change', () => setUiFlag('compactHud', el.prefCompactHud.checked));
    }
    if (el.prefScreensaverIdle) {
      el.prefScreensaverIdle.addEventListener('change', () => {
        const mins = parseInt(el.prefScreensaverIdle.value, 10);
        const safe = VALID_SS_IDLE_MINUTES.includes(mins) ? mins : 0;
        setUiValue('screensaverIdleMinutes', safe);
        if (window.MinotaurScreensaver && typeof window.MinotaurScreensaver.setIdleTimeoutMinutes === 'function') {
          window.MinotaurScreensaver.setIdleTimeoutMinutes(safe);
        }
      });
    }
    if (el.prefScreensaverCaption) {
      el.prefScreensaverCaption.addEventListener('change', () => {
        const enabled = Boolean(el.prefScreensaverCaption.checked);
        setUiValue('screensaverCaption', enabled);
        if (window.MinotaurScreensaver && typeof window.MinotaurScreensaver.setCaptionEnabled === 'function') {
          window.MinotaurScreensaver.setCaptionEnabled(enabled);
        }
      });
    }
    if (el.launchScreensaverFromSettings) {
      el.launchScreensaverFromSettings.addEventListener('click', () => {
        closeSettings();
        if (window.MinotaurScreensaver && typeof window.MinotaurScreensaver.start === 'function') {
          window.MinotaurScreensaver.start({ trigger: 'manual' });
        }
      });
    }
  }

  function syncPresetButtons() {
    for (const btn of el.presetButtons) {
      const val = parseFloat(btn.dataset.dur);
      const isAct = Math.abs(val - state.durationSec) < 0.01;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
  }

  function setMode(mode) {
    state.mode = mode;
    for (const btn of el.modeButtons) {
      const isAct = btn.dataset.mode === mode;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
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

  function generateMazeClearPuzzleContext() {
    if (!state.preservePuzzleContext) {
      state.activeDailyDate = null;
      state.activeStudy = null;
      if (window.MinotaurGameUI && typeof window.MinotaurGameUI.clearSeries === 'function') {
        window.MinotaurGameUI.clearSeries();
      }
    }
  }

  function syncPlayStyleUI() {
    for (const btn of el.playStyleBtns) {
      const isAct = btn.dataset.playStyle === state.playStyle;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
    const isAction = state.playStyle === 'action';
    const isTrial = state.playStyle === 'time_trial';
    if (el.puzzleOptions) el.puzzleOptions.classList.toggle('hidden', isAction);
    if (el.trialOptions) el.trialOptions.classList.toggle('hidden', !isTrial);
    if (el.actionOptions) el.actionOptions.classList.toggle('hidden', !isAction);
    if (el.optWaystones) el.optWaystones.value = String(state.waystoneCount || 0);
    if (el.optFog) el.optFog.value = String(state.fogRadius || 0);
    if (el.optGhost) el.optGhost.checked = Boolean(state.showGhost);
    for (const btn of el.trialRuleBtns) {
      const isAct = btn.dataset.trialRule === state.trialRule;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
  }

  async function launchPuzzleSpec(spec, opts = {}) {
    if (!spec) return;
    if (window.MinotaurGameUI) {
      window.MinotaurGameUI.closeJournal();
      window.MinotaurGameUI.hideCompletionCard();
    }
    const keepSeries = Boolean(opts.keepSeries || opts.seriesId);
    if (!keepSeries && window.MinotaurGameUI && typeof window.MinotaurGameUI.clearSeries === 'function') {
      window.MinotaurGameUI.clearSeries();
    }

    const topoId = spec.topology || 'square';
    const topoInfo = state.topologies.find((t) => t.id === topoId);
    const dim = (topoInfo && topoInfo.dimension) || 2;
    state.dimension = dim;
    state.topology = topoId;
    populateTopologies();

    if (spec.algorithm) {
      el.algoSelect.value = spec.algorithm;
    }
    applyTopologyControls(false);

    if (spec.width && el.widthInput) {
      el.widthInput.value = String(spec.width);
      el.widthVal.textContent = String(spec.width);
    }
    if (spec.height && el.heightInput) {
      el.heightInput.value = String(spec.height);
      el.heightVal.textContent = String(spec.height);
    }
    if (spec.depth && el.depthInput) {
      el.depthInput.value = String(spec.depth);
      el.depthVal.textContent = String(spec.depth);
    }
    if (spec.sizeT && el.sizetInput) {
      el.sizetInput.value = String(spec.sizeT);
      if (el.sizetVal) el.sizetVal.textContent = String(spec.sizeT);
    }
    if (spec.seed != null) {
      el.seedInput.value = String(spec.seed);
    }
    if (spec.playMode) {
      state.playStyle = spec.playMode;
    } else if (opts.dailyDate) {
      state.playStyle = 'time_trial';
    }
    if (spec.trialRule) state.trialRule = spec.trialRule;
    state.waystoneCount = Number(spec.waystoneCount) || 0;
    state.fogRadius = Number(spec.fogRadius) || 0;
    syncPlayStyleUI();

    state.activeDailyDate = opts.dailyDate || spec.dailyDate || null;
    state.activeStudy = opts.studyId
      ? { id: opts.studyId, title: opts.studyTitle || spec.title || opts.studyId }
      : null;

    state.preservePuzzleContext = true;
    const prevMode = state.mode;
    state.mode = 'instant';
    try {
      const ok = await generateMaze();
      state.mode = prevMode;
      if (ok) await spawnPlayer();
    } finally {
      state.preservePuzzleContext = false;
      state.mode = prevMode;
    }
  }

  async function nextSameSettingsMaze() {
    if (window.MinotaurGameUI) window.MinotaurGameUI.hideCompletionCard();
    state.activeDailyDate = null;
    state.activeStudy = null;
    el.seedInput.value = String(Math.floor(Math.random() * 9_000_000_000) + 1);
    const prevMode = state.mode;
    state.mode = 'instant';
    state.preservePuzzleContext = true;
    try {
      const ok = await generateMaze();
      state.mode = prevMode;
      if (ok) await spawnPlayer();
    } finally {
      state.preservePuzzleContext = false;
      state.mode = prevMode;
    }
  }

  async function generateMaze() {
    if (state.genAbortController) {
      state.genAbortController.abort();
      state.genAbortController = null;
    }
    const controller = new AbortController();
    state.genAbortController = controller;
    const myGenSeq = ++state.genSeq;
    state.playerRunSeq += 1;

    clearTransientTimers();
    stopAnimation();
    stopHudTimer();
    generateMazeClearPuzzleContext();
    if (window.MinotaurGameUI) window.MinotaurGameUI.hideCompletionCard();
    state.moveQueue = [];
    state.hoverTargetCell = -1;
    state.compassSig = '';
    state.moving = false;
    state.ghostTrail = [];
    state.ghostPos = null;
    state.echoHint = null;
    state.compareRoute = false;
    state.chalkCells = new Set();
    state.timeoutInFlight = false;
    state.lastRunRecordedKey = null;

    const topology = state.topology || 'square';
    const algorithm = el.algoSelect.value || 'dfs';
    const width = parseInt(el.widthInput.value, 10);
    const height = parseInt(el.heightInput.value, 10);
    const depth = el.depthInput ? parseInt(el.depthInput.value, 10) : width;
    const sizeT = el.sizetInput ? parseInt(el.sizetInput.value, 10) : width;
    const seedRaw = el.seedInput.value.trim();
    const seed = seedRaw && /^\d+$/.test(seedRaw) ? Number(seedRaw) : 0;

    const topoInfo = currentTopologyInfo();
    const dim = (topoInfo && topoInfo.dimension) || state.dimension || 2;
    const reqBody = { topology, algorithm, width, height, seed };
    if (dim === 3) {
      reqBody.depth = depth;
    } else if (dim === 4) {
      reqBody.depth = depth;
      reqBody.sizeT = sizeT;
    }
    if (algorithm === 'chaos') {
      const chaosPayload = {
        layout: state.chaos.layout,
        zones: state.chaos.zones,
      };
      if (!state.chaos.allMode && state.chaos.selectedAlgos.size > 0) {
        chaosPayload.algorithms = Array.from(state.chaos.selectedAlgos);
      }
      reqBody.chaos = chaosPayload;
    }

    el.narrationText.textContent = `Generating ${topology} maze with ${algorithm}…`;
    el.generateBtn.disabled = true;

    try {
      const resp = await fetch('/api/mazes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqBody),
        signal: controller.signal,
      });
      const data = await resp.json();
      if (myGenSeq !== state.genSeq) return false;
      if (!resp.ok) {
        throw new Error(data.error || `HTTP ${resp.status}`);
      }

      state.sessionId = data.sessionId;
      state.maze = data.maze;
      state.player = data.player;
      state.walls = null;
      state.weave = null;
      state.edgeOpen = null;
      state.walls3d = null;
      state.cubeEdges = data.maze.cube3d ? (data.maze.cube3d.edges || []) : null;
      state.cubePanelSig = '';
      state.cubeOpenExits = [];
      state.walls4d = null;
      state.hyperEdges = data.maze.hyper4d ? (data.maze.hyper4d.edges || []) : null;
      state.hyperPanelSig = '';
      state.hyperOpenExits = [];
      state.cellStates = null;
      state.stepIndex = 0;
      state.activeCell = null;
      state.highlightCells = [];
      state.lastStepKind = null;
      state.polyAdj = data.maze.poly ? buildPolyAdjacency(data.maze.poly) : null;
      state.polyOpenExits = [];
      state.hoverTargetCell = -1;
      state.hoverZoneAlgo = null;
      state.pinnedZoneAlgo = null;
      state.zoneVisuals = buildZoneVisuals(data.maze);
      state.compassSig = '';
      state.bump = null;
      if (data.maze.cube3d) {
        const cv = state.cube3dView;
        if (cv.viewMode === 'cutaway' || cv.viewMode === 'xray') {
          cv.viewMode = 'nowalls';
        } else if (cv.viewMode === 'slice') {
          cv.viewMode = 'walls';
        } else if (!CUBE3D_MODES.includes(cv.viewMode)) {
          cv.viewMode = 'nowalls';
        }
        const spread = cv.viewMode === 'exploded' ? state.cubeExplodeSpacing : 1.0;
        cv.zSpread = spread;
        cv.targetZSpread = spread;
        clampCubeSliceIndex();
        cv.hoverTargetCell = -1;
        cv.hitTargets3D = [];
      }
      if (data.maze.hyper4d) {
        const hv = state.hyper4dView;
        const h4 = data.maze.hyper4d;
        if (h4.basePoly && (hv.plane === 'tyz' || hv.plane === 'xtz')) {
          hv.plane = 'xyz';
        }
        const { dimW, dimH } = hyperPlaneDims();
        const maxH = Math.max(0, dimH - 1);
        const maxW = Math.max(0, dimW - 1);
        const maxT = Math.max(0, (h4.sizeT || 1) - 1);
        const clampH = (v) => Math.max(0, Math.min(maxH, Number.isFinite(v) ? v : 0));
        const clampW = (v) => Math.max(0, Math.min(maxW, Number.isFinite(v) ? v : 0));
        const clampT = (v) => Math.max(0, Math.min(maxT, Number.isFinite(v) ? v : 0));
        hv.fromPlane = hv.plane;
        hv.planeSwapProgress = 1.0;
        hv.swapAnchor = null;
        hv.morphSweeping = false;
        hv.peekH = null;
        hv.peekT = null;
        hv.hoverTargetCell = -1;
        hv.hitTargets4D = [];
        if (!HYPER4D_MODES.includes(hv.viewMode)) {
          hv.viewMode = 'morph';
        }
        if (hv.innerMode === 'cutaway' || hv.innerMode === 'xray') {
          hv.innerMode = 'nowalls';
        } else if (hv.innerMode === 'slice') {
          hv.innerMode = 'walls';
        } else if (!HYPER4D_INNER_MODES.includes(hv.innerMode)) {
          hv.innerMode = 'nowalls';
        }
        const spread = ((hv.viewMode === 'morph' || hv.viewMode === 'gallery') && hv.innerMode === 'exploded') ? state.hyperExplodeSpacing : 1.0;
        hv.zSpread = spread;
        hv.targetZSpread = spread;
        hv.sliceH = clampH(hv.sliceH);
        hv.prevH = clampH(hv.prevH);
        hv.morphH = clampH(hv.morphH);
        hv.targetMorphH = clampH(hv.targetMorphH);
        hv.sliceW = clampW(hv.sliceW);
        hv.sliceZ = clampW(hv.sliceZ);
        hv.activeT = clampT(hv.activeT);
      }
      el.seedInput.value = String(data.maze.seed);
      el.scrubber.max = String(data.maze.steps.length);
      el.spawnBtn.disabled = false;
      if (el.quickPlayBtn) el.quickPlayBtn.disabled = false;
      if (el.copyLinkBtn) el.copyLinkBtn.classList.remove('hidden');
      el.despawnBtn.disabled = true;
      state.lastMutationCount = 0;

      updateZoneLegend();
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
      return true;
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
      if (myGenSeq === state.genSeq) {
        el.narrationText.textContent = `Error: ${err.message}`;
      }
      return false;
    } finally {
      if (myGenSeq === state.genSeq) {
        state.genAbortController = null;
        el.generateBtn.disabled = false;
      }
    }
  }

  function syncEnemyOptionControls() {
    const enabled = el.optEnemies.checked;
    el.optRpg.disabled = !enabled;
    el.optRpgRow.classList.toggle('disabled', !enabled);
  }

  async function spawnPlayer(carryStats = null) {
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
    state.ghostTrail = [];
    state.ghostPos = null;
    state.echoHint = null;
    state.compareRoute = false;
    state.chalkCells = new Set();
    state.timeoutInFlight = false;
    state.lastRunRecordedKey = null;
    if (window.MinotaurGameUI) window.MinotaurGameUI.hideCompletionCard();

    const enemies = state.playStyle === 'action' && el.optEnemies.checked;
    const rpg = enemies && el.optRpg.checked;
    const wideCorridors = el.optWide.checked;

    const activeMutators = Array.from(state.selectedMutators);
    let spawnBody;
    if (state.playStyle === 'action') {
      spawnBody = {
        enemies,
        rpg,
        wideCorridors,
        playMode: 'action',
        mutators: activeMutators,
      };
      if (carryStats && typeof carryStats === 'object') {
        if (Number.isFinite(carryStats.hp)) spawnBody.carryHp = carryStats.hp;
        if (Number.isFinite(carryStats.maxHp)) spawnBody.carryMaxHp = carryStats.maxHp;
        if (Number.isFinite(carryStats.level)) spawnBody.carryLevel = carryStats.level;
        if (Number.isFinite(carryStats.xp)) spawnBody.carryXp = carryStats.xp;
        if (Number.isFinite(carryStats.attack)) spawnBody.carryAttack = carryStats.attack;
      }
    } else if (state.playStyle === 'time_trial') {
      spawnBody = {
        playMode: 'time_trial',
        trialRule: state.trialRule || 'zen_pace',
        firstMoveClock: true,
        waystoneCount: state.waystoneCount || 0,
        fogRadius: state.fogRadius || 0,
        allowUndo: false,
        mutators: activeMutators,
      };
    } else {
      spawnBody = {
        playMode: 'explore',
        firstMoveClock: true,
        waystoneCount: state.waystoneCount || 0,
        fogRadius: state.fogRadius || 0,
        allowUndo: true,
        wideCorridors,
        mutators: activeMutators,
      };
    }

    clearTransientTimers();
    const mySid = state.sessionId;
    const myRunSeq = ++state.playerRunSeq;

    try {
      const resp = await fetch(`/api/sessions/${mySid}/spawn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(spawnBody),
      });
      const data = await resp.json();
      if (state.sessionId !== mySid || state.playerRunSeq !== myRunSeq) return;
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);

      state.player = data.player;
      state.timerAnchorMs = 0;

      // Load PB ghost trail for current puzzle key if available.
      state.pbGhostTrail = null;
      if (window.MinotaurProfile && typeof window.MinotaurProfile.getPersonalBest === 'function') {
        try {
          const recKey = window.MinotaurProfile.makeRecordKey(state.maze, state.player);
          const pb = window.MinotaurProfile.getPersonalBest(recKey);
          if (pb && Array.isArray(pb.ghostTrail) && pb.ghostTrail.length > 0) {
            state.pbGhostTrail = pb.ghostTrail;
          }
        } catch {
          state.pbGhostTrail = null;
        }
      }

      el.despawnBtn.disabled = false;
      playSfx('click');
      let uiChanged = false;
      if (state.ui.autoCollapseGenOnPlay && state.ui.genOpen) {
        state.ui.genOpen = false;
        uiChanged = true;
      }
      const isSpatial = isHyper4D() || isCube3D() || Boolean(state.maze && state.maze.poly);
      if (state.ui.autoOpenNavOnSpatial && isSpatial && !state.ui.navOpen) {
        state.ui.navOpen = true;
        uiChanged = true;
      }
      if (uiChanged) {
        saveUiState();
        applyUiState();
      }
      if (isCube3D()) {
        if (!state.cube3dView.userPickedMode) {
          setCubeViewMode('nowalls', false);
        }
        state.cube3dView.autoFollowSlice = true;
        state.cube3dView.sliceIndex = cubePlayerSliceCoord();
        state.cube3dView.hoverTargetCell = -1;
        state.cubePanelSig = '';
      }
      if (isHyper4D()) {
        const hv = state.hyper4dView;
        if (!HYPER4D_INNER_MODES.includes(hv.innerMode)) {
          hv.innerMode = 'nowalls';
        }
        if (!hv.userPickedMode) {
          setHyperViewMode('morph', false);
        }
        hv.autoFollowH = true;
        hv.autoFollowW = true;
        hv.autoFollowT = true;
        hv.autoFollowZ = true;
        const p4 = hyperPlayerCoord();
        const pv = [p4.x, p4.y, p4.z, p4.t];
        const p = hyperPlaneInfo();
        hv.sliceH = pv[p.hAxis];
        hv.sliceW = pv[p.wAxis];
        hv.morphH = hv.sliceH;
        hv.targetMorphH = hv.sliceH;
        hv.morphSweeping = false;
        hv.activeT = p4.t;
        hv.sliceZ = p4.z;
        hv.peekH = null;
        hv.peekT = null;
        hv.hoverTargetCell = -1;
        state.hyperPanelSig = '';
      }
      startHudTimer();
      updateUI();
      if (isHyper4D()) renderHyperViews();
      else if (isCube3D()) renderCubeViews();
      else render();
    } catch (err) {
      if (state.sessionId === mySid && state.playerRunSeq === myRunSeq) {
        el.narrationText.textContent = `Could not spawn player: ${err.message}`;
      }
    }
  }

  async function despawnPlayer() {
    if (!state.sessionId) return;
    const mySid = state.sessionId;
    const myRunSeq = ++state.playerRunSeq;
    clearTransientTimers();
    stopHudTimer();
    if (window.MinotaurGameUI) window.MinotaurGameUI.hideCompletionCard();
    state.moveQueue = [];
    state.hoverTargetCell = -1;
    state.compassSig = '';
    state.ghostTrail = [];
    state.pbGhostTrail = null;
    state.ghostPos = null;
    state.echoHint = null;
    state.compareRoute = false;
    state.chalkCells = new Set();
    state.timeoutInFlight = false;

    try {
      const resp = await fetch(`/api/sessions/${mySid}/player`, { method: 'DELETE' });
      const data = await resp.json();
      if (state.sessionId !== mySid || state.playerRunSeq !== myRunSeq) return;
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);

      state.player = data.player;
      el.despawnBtn.disabled = true;
      if (isCube3D()) {
        state.cube3dView.hoverTargetCell = -1;
        state.cubePanelSig = '';
        state.cubeOpenExits = [];
      }
      if (isHyper4D()) {
        state.hyper4dView.hoverTargetCell = -1;
        state.hyper4dView.peekT = null;
        state.hyperPanelSig = '';
        state.hyperOpenExits = [];
      }
      updateUI();
      render();
    } catch (err) {
      if (state.sessionId === mySid && state.playerRunSeq === myRunSeq) {
        el.narrationText.textContent = `Could not clear player: ${err.message}`;
      }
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
    const mySid = state.sessionId;
    const myRunSeq = state.playerRunSeq;

    try {
      while (
        state.moveQueue.length > 0 &&
        state.sessionId === mySid &&
        state.playerRunSeq === myRunSeq &&
        state.player.active &&
        !state.player.solved &&
        !state.player.defeated &&
        !state.player.timedOut
      ) {
        const action = state.moveQueue.shift();
        try {
          const url = action.type === 'cell'
            ? `/api/sessions/${mySid}/move-cell`
            : `/api/sessions/${mySid}/move`;
          const payload = action.type === 'cell'
            ? { cell: action.cell }
            : { direction: action.dir };

          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await resp.json();
          if (state.sessionId !== mySid || state.playerRunSeq !== myRunSeq) break;
          if (!resp.ok) {
            el.narrationText.textContent = `Move failed: ${data.error || `HTTP ${resp.status}`}`;
            break;
          }

          const prevMoves = state.player.moves || 0;
          const prevHp = state.player.hp || 0;
          const prevWsFound = Array.isArray(state.player.waystones)
            ? state.player.waystones.filter((w) => w && w.collected).length
            : 0;
          const prevTimerStarted = Boolean(state.player.timerStarted);
          state.player = data.player;

          if (!prevTimerStarted && state.player.timerStarted) {
            state.timerAnchorMs = performance.now() - (state.player.elapsedMs || 0);
            startHudTimer();
          } else if (state.player.timerStarted && state.player.elapsedMs != null) {
            state.timerAnchorMs = performance.now() - state.player.elapsedMs;
          }

          const newWsFound = Array.isArray(state.player.waystones)
            ? state.player.waystones.filter((w) => w && w.collected).length
            : 0;
          const fxPt = playerCanvasCenter();
          if (!data.blocked) {
            recordGhostSample();
            if (newWsFound > prevWsFound) {
              playSfx('waystone');
              triggerFxBurst('waystone', fxPt.x, fxPt.y);
            } else if (action.type === 'dir' && (action.dir === 'future' || action.dir === 'past')) {
              playSfx('portal');
              showOnboardingHint('portal4d', 'Tip: Press Tab to rotate 4D hyperplanes (XYZ / TYZ / XTZ / XYT).');
            } else if (!data.leveledUp && !data.combat && !data.healed && (state.player.moves || 0) > prevMoves) {
              playSfx('step');
            }
          }
          if (state.player.mutationCount && state.player.mutationCount > (state.lastMutationCount || 0)) {
            state.lastMutationCount = state.player.mutationCount;
            playSfx('mutator');
            triggerFxBurst('mutator', fxPt.x, fxPt.y);
            triggerFxShake(3, 180);
            if (state.player.wallSnapshot && state.walls && state.player.wallSnapshot.length === state.walls.length) {
              state.walls.set(state.player.wallSnapshot);
            }
          }
          if (data.blocked && action.type === 'dir') {
            state.bump = { dir: action.dir, untilMs: performance.now() + 140 };
            scheduleBumpClear();
            playSfx('bump');
            triggerFxShake(2, 100);
          }
          if (data.leveledUp || data.combat || data.healed) {
            let flashKind = 'combat';
            if (data.leveledUp) {
              flashKind = 'levelup';
              playSfx('levelup');
              pulseStage('levelup');
              triggerFxBurst('levelup', fxPt.x, fxPt.y);
            } else if (data.healed) {
              flashKind = 'heal';
              playSfx('potion');
              pulseStage('heal');
              triggerFxBurst('potion', fxPt.x, fxPt.y);
            } else if (data.combat) {
              const hitGuardian = Boolean(data.guardianEngaged || (state.player.lastEvent || '').toLowerCase().includes('guardian'));
              const slainGuardian = Boolean(data.guardianSlain || (state.player.lastEvent || '').toLowerCase().includes('guardian slain'));
              if (slainGuardian) {
                playSfx('guardian_slain');
                triggerFxBurst('guardian', fxPt.x, fxPt.y);
                triggerFxShake(5, 260);
              } else if (hitGuardian) {
                playSfx('guardian');
                triggerFxShake(4, 200);
              } else {
                playSfx('hit');
              }
              if ((state.player.hp || 0) < prevHp) {
                pulseStage('damage');
                triggerFxBurst('defeat', fxPt.x, fxPt.y, { count: 10, scale: 0.7 });
              }
            }
            state.combatFlash = {
              kind: flashKind,
              untilMs: performance.now() + 260,
            };
            scheduleCombatFlashClear();
          }
          if (state.player.solved || state.player.defeated || state.player.timedOut) {
            stopHudTimer();
            handlePuzzleRunEnded();
          }
          updateUI();
          if (isHyper4D()) renderHyperViews();
          else if (isCube3D()) renderCubeViews();
          else render();
        } catch (err) {
          if (state.sessionId === mySid && state.playerRunSeq === myRunSeq) {
            el.narrationText.textContent = `Move error: ${err && err.message ? err.message : 'network error'}`;
          }
          break;
        }
      }
    } finally {
      state.moving = false;
    }
  }

  function clearTransientTimers() {
    if (state.bumpTimerId != null) {
      clearTimeout(state.bumpTimerId);
      state.bumpTimerId = null;
    }
    if (state.combatFlashTimerId != null) {
      clearTimeout(state.combatFlashTimerId);
      state.combatFlashTimerId = null;
    }
    if (state.echoHintTimerId != null) {
      clearTimeout(state.echoHintTimerId);
      state.echoHintTimerId = null;
    }
  }

  function scheduleCombatFlashClear() {
    if (state.combatFlashTimerId != null) clearTimeout(state.combatFlashTimerId);
    state.combatFlashTimerId = setTimeout(() => {
      state.combatFlashTimerId = null;
      if (state.combatFlash && performance.now() >= state.combatFlash.untilMs) {
        state.combatFlash = null;
        render();
      }
    }, 230);
  }

  function scheduleBumpClear() {
    if (state.bumpTimerId != null) clearTimeout(state.bumpTimerId);
    state.bumpTimerId = setTimeout(() => {
      state.bumpTimerId = null;
      if (state.bump && performance.now() >= state.bump.untilMs) {
        state.bump = null;
        render();
      }
    }, 150);
  }

  function recordGhostSample() {
    if (!state.player.active) return;
    const t = Math.max(0, Math.round(state.player.elapsedMs || 0));
    if (isCube3D() || isHyper4D() || (state.maze && state.maze.poly)) {
      state.ghostTrail.push({ t, cell: state.player.posCell || 0 });
    } else if (state.player.pos) {
      state.ghostTrail.push({ t, x: state.player.pos.x, y: state.player.pos.y });
    }
  }

  function currentLiveElapsedMs() {
    if (!state.player.active) return 0;
    if (state.player.firstMoveClock && !state.player.timerStarted) return 0;
    if (state.player.solved || state.player.defeated || state.player.timedOut) {
      return state.player.elapsedMs || 0;
    }
    if (state.timerAnchorMs > 0) {
      return Math.max(0, performance.now() - state.timerAnchorMs);
    }
    return state.player.elapsedMs || 0;
  }

  async function triggerHint() {
    if (!state.sessionId || !state.player.active || state.player.solved || state.player.defeated || state.player.timedOut) return;
    const mySid = state.sessionId;
    const myRunSeq = state.playerRunSeq;
    try {
      const resp = await fetch(`/api/sessions/${mySid}/hint`, { method: 'POST' });
      const data = await resp.json();
      if (state.sessionId !== mySid || state.playerRunSeq !== myRunSeq) return;
      if (!resp.ok) {
        el.narrationText.textContent = `Hint unavailable: ${data.error || `HTTP ${resp.status}`}`;
        return;
      }
      state.echoHint = { ...data, untilMs: performance.now() + 2600 };
      if (data.player) state.player = data.player;
      updateUI();
      if (isHyper4D()) renderHyperViews();
      else if (isCube3D()) renderCubeViews();
      else render();
      if (state.echoHintTimerId != null) clearTimeout(state.echoHintTimerId);
      state.echoHintTimerId = setTimeout(() => {
        state.echoHintTimerId = null;
        if (state.echoHint && performance.now() >= state.echoHint.untilMs) {
          state.echoHint = null;
          if (isHyper4D()) renderHyperViews();
          else if (isCube3D()) renderCubeViews();
          else render();
        }
      }, 2650);
    } catch (err) {
      if (state.sessionId === mySid && state.playerRunSeq === myRunSeq) {
        el.narrationText.textContent = `Hint error: ${err && err.message ? err.message : 'network error'}`;
      }
    }
  }

  async function triggerUndo() {
    if (!state.sessionId || !state.player.active || !state.player.allowUndo || state.player.solved || state.player.defeated || state.player.timedOut) return;
    const mySid = state.sessionId;
    const myRunSeq = state.playerRunSeq;
    try {
      const resp = await fetch(`/api/sessions/${mySid}/undo`, { method: 'POST' });
      const data = await resp.json();
      if (state.sessionId !== mySid || state.playerRunSeq !== myRunSeq) return;
      if (!resp.ok) {
        el.narrationText.textContent = `Undo unavailable: ${data.error || `HTTP ${resp.status}`}`;
        return;
      }
      if (data.player) state.player = data.player;
      if (state.ghostTrail.length > 1) state.ghostTrail.pop();
      updateUI();
      if (isHyper4D()) renderHyperViews();
      else if (isCube3D()) renderCubeViews();
      else render();
    } catch (err) {
      if (state.sessionId === mySid && state.playerRunSeq === myRunSeq) {
        el.narrationText.textContent = `Undo error: ${err && err.message ? err.message : 'network error'}`;
      }
    }
  }

  async function triggerTimeout() {
    if (state.timeoutInFlight || !state.sessionId || !state.player.active || state.player.solved || state.player.timedOut) return;
    const mySid = state.sessionId;
    const myRunSeq = state.playerRunSeq;
    state.timeoutInFlight = true;
    try {
      const resp = await fetch(`/api/sessions/${mySid}/timeout`, { method: 'POST' });
      const data = await resp.json();
      if (state.sessionId !== mySid || state.playerRunSeq !== myRunSeq) return;
      if (!resp.ok) {
        el.narrationText.textContent = `Timeout sync failed: ${data.error || `HTTP ${resp.status}`}`;
        return;
      }
      if (data.player) state.player = data.player;
      stopHudTimer();
      handlePuzzleRunEnded();
      updateUI();
      if (isHyper4D()) renderHyperViews();
      else if (isCube3D()) renderCubeViews();
      else render();
    } catch (err) {
      if (state.sessionId === mySid && state.playerRunSeq === myRunSeq) {
        el.narrationText.textContent = `Timeout sync error: ${err && err.message ? err.message : 'network error'}`;
      }
    } finally {
      if (state.sessionId === mySid && state.playerRunSeq === myRunSeq) {
        state.timeoutInFlight = false;
      }
    }
  }

  function handlePuzzleRunEnded() {
    if (!state.maze || !state.player) return;
    const outcomeTag = state.player.solved ? 's' : (state.player.defeated ? 'd' : 't');
    const recId = `${state.sessionId}:${outcomeTag}:${state.player.moves}`;
    if (state.lastRunRecordedKey === recId) return;
    state.lastRunRecordedKey = recId;

    const endFxPt = playerCanvasCenter();
    if (state.player.solved) {
      playSfx('victory');
      pulseStage('victory');
      triggerFxBurst('victory', endFxPt.x, endFxPt.y);
    } else {
      playSfx('defeat');
      pulseStage('damage');
      triggerFxBurst('defeat', endFxPt.x, endFxPt.y);
      triggerFxShake(5, 280);
    }

    let runRecord = null;
    if (window.MinotaurProfile && typeof window.MinotaurProfile.recordRun === 'function') {
      runRecord = window.MinotaurProfile.recordRun({
        maze: state.maze,
        player: state.player,
        ghostTrail: state.ghostTrail,
        dailyDate: state.activeDailyDate,
        studyId: state.activeStudy ? state.activeStudy.id : null,
      });
    }

    if (runRecord && Array.isArray(runRecord.newlyUnlockedCodex) && runRecord.newlyUnlockedCodex.length > 0) {
      state.codexUnread = true;
      updateCodexUnreadDot();
      updateAlgoCard();
      playSfx('unlock');
      for (const algoId of runRecord.newlyUnlockedCodex) {
        const entry = state.codexEntries.find((e) => e.id === algoId);
        const label = entry ? entry.name : algoId;
        showToast('◈ Codex Unlocked!', `${label} added to Algorithm Codex (B).`, 'gold');
      }
      if (window.MinotaurCodex && typeof window.MinotaurCodex.refresh === 'function') {
        window.MinotaurCodex.refresh();
      }
    }

    if (window.MinotaurStatsUI && typeof window.MinotaurStatsUI.refresh === 'function') {
      window.MinotaurStatsUI.refresh();
    }

    if (runRecord && runRecord.isNewBest && state.player.solved) {
      showToast('New Personal Best!', `Cleared in ${state.player.moves} moves.`, 'gold');
    }
    if (runRecord && Array.isArray(runRecord.newMilestones) && runRecord.newMilestones.length > 0) {
      playSfx('unlock');
      for (const m of runRecord.newMilestones) {
        showToast(`${m.icon || '★'} Milestone Unlocked`, m.title, 'gold');
      }
    }

    let seriesStageResult = null;
    if (window.MinotaurGameUI) {
      if (typeof window.MinotaurGameUI.syncDailyBadge === 'function') {
        window.MinotaurGameUI.syncDailyBadge();
      }
      if (typeof window.MinotaurGameUI.getActiveSeries === 'function' && window.MinotaurGameUI.getActiveSeries() && state.player.solved) {
        seriesStageResult = window.MinotaurGameUI.handleSeriesStageComplete(state.maze, state.player);
      }
      if (typeof window.MinotaurGameUI.showCompletionCard === 'function') {
        window.MinotaurGameUI.showCompletionCard({
          maze: state.maze,
          player: state.player,
          runRecord,
          dailyDate: state.activeDailyDate,
          studyTitle: state.activeStudy ? state.activeStudy.title : null,
          seriesStageResult,
        });
      }
    }
  }

  function computeCurrentGhost(liveMs) {
    if (!state.showGhost || !state.player.timerStarted || !window.MinotaurProfile) return null;
    if (state.pbGhostTrail && state.pbGhostTrail.length > 0 && typeof window.MinotaurProfile.interpolateGhost === 'function') {
      return window.MinotaurProfile.interpolateGhost(state.pbGhostTrail, liveMs);
    }
    if (typeof window.MinotaurProfile.interpolateParGhost === 'function') {
      return window.MinotaurProfile.interpolateParGhost(state.maze, state.player, liveMs);
    }
    return null;
  }

  function hasGhostToAnimate() {
    if (!state.showGhost || !state.player.timerStarted || !window.MinotaurProfile) return false;
    if (state.pbGhostTrail && state.pbGhostTrail.length > 0) return true;
    const par = state.player.par || (state.player.summary && state.player.summary.par);
    return Boolean(par && par.goldMs > 0);
  }

  function startHudTimer() {
    stopHudTimer();
    const waitFirst = Boolean(state.player.firstMoveClock && !state.player.timerStarted);
    if (waitFirst) {
      state.timerAnchorMs = 0;
      el.hudTime.textContent = 'Ready';
      if (window.MinotaurGameUI && typeof window.MinotaurGameUI.updatePuzzleHud === 'function') {
        window.MinotaurGameUI.updatePuzzleHud(state, 0);
      }
      return;
    }
    state.timerAnchorMs = performance.now() - (state.player.elapsedMs || 0);

    const updateHudTick = () => {
      if (!state.player.active || state.player.solved || state.player.defeated || state.player.timedOut) {
        stopHudTimer();
        return false;
      }

      const liveMs = currentLiveElapsedMs();
      el.hudTime.textContent = `${(liveMs / 1000).toFixed(1)}s`;
      updateHudTelemetry(liveMs);

      // Update live Viewport Puzzle HUD
      if (window.MinotaurGameUI && typeof window.MinotaurGameUI.updatePuzzleHud === 'function') {
        window.MinotaurGameUI.updatePuzzleHud(state, liveMs);
      }

      // Countdown timeout check
      if (
        state.player.trialRule === 'countdown' &&
        state.player.timerStarted &&
        state.player.par &&
        state.player.par.limitMs > 0 &&
        liveMs >= state.player.par.limitMs
      ) {
        triggerTimeout();
        return false;
      }
      return true;
    };

    // Low-frequency (10 Hz) timer for clock, par bar, and countdown timeout.
    updateHudTick();
    state.hudTimerId = setInterval(() => {
      if (!updateHudTick()) return;
      // Under reduced motion (or 3D/4D), update ghost position at 10 Hz instead of 60fps rAF.
      if (state.showGhost && state.player.timerStarted && (prefersReducedMotion() || isCube3D() || isHyper4D())) {
        const g = computeCurrentGhost(currentLiveElapsedMs());
        state.ghostPos = g;
        if (g && !isCube3D() && !isHyper4D()) {
          render();
        }
      }
    }, 100);

    // Only run a 60fps rAF loop for smooth 2D ghost orb animation when actively needed.
    if (hasGhostToAnimate() && !isCube3D() && !isHyper4D() && !prefersReducedMotion()) {
      const ghostTick = () => {
        if (!state.player.active || state.player.solved || state.player.defeated || state.player.timedOut || !hasGhostToAnimate()) {
          state.puzzleRafId = null;
          state.ghostPos = null;
          return;
        }
        const g = computeCurrentGhost(currentLiveElapsedMs());
        state.ghostPos = g;
        if (g) render();
        state.puzzleRafId = requestAnimationFrame(ghostTick);
      };
      state.puzzleRafId = requestAnimationFrame(ghostTick);
    }
  }

  function stopHudTimer() {
    if (state.hudTimerId != null) {
      clearInterval(state.hudTimerId);
      state.hudTimerId = null;
    }
    if (state.puzzleRafId != null) {
      cancelAnimationFrame(state.puzzleRafId);
      state.puzzleRafId = null;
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

    if (state.maze && state.maze.hyper4d) {
      const h4 = state.maze.hyper4d;
      if (h4.basePoly != null) {
        if (!state.edgeOpen || clamped < state.stepIndex) {
          state.edgeOpen = new Uint8Array((h4.initialOpen || []).map((v) => (v ? 1 : 0)));
          if (h4.initialStates) {
            state.cellStates = decodeBytes(h4.initialStates);
          } else {
            state.cellStates = new Uint8Array((h4.layerCells || 0) * (h4.depth || 1) * (h4.sizeT || 1));
          }
          state.stepIndex = 0;
          state.activeCell = null;
          state.highlightCells = [];
          state.lastStepKind = null;
        }
        while (state.stepIndex < clamped) {
          applySingleHyperStep(steps[state.stepIndex]);
          state.stepIndex++;
        }
        return;
      }
      if (!state.walls4d || clamped < state.stepIndex) {
        state.walls4d = decodeBytes(h4.initialWalls);
        if (h4.initialStates) {
          state.cellStates = decodeBytes(h4.initialStates);
        } else {
          state.cellStates = new Uint8Array(h4.width * h4.height * h4.depth * h4.sizeT);
        }
        state.stepIndex = 0;
        state.activeCell = null;
        state.highlightCells = [];
        state.lastStepKind = null;
      }
      while (state.stepIndex < clamped) {
        applySingleHyperStep(steps[state.stepIndex]);
        state.stepIndex++;
      }
      return;
    }

    if (state.maze && state.maze.cube3d) {
      const c3 = state.maze.cube3d;
      if (c3.basePoly != null) {
        if (!state.edgeOpen || clamped < state.stepIndex) {
          state.edgeOpen = new Uint8Array((c3.initialOpen || []).map((v) => (v ? 1 : 0)));
          if (c3.initialStates) {
            state.cellStates = decodeBytes(c3.initialStates);
          } else {
            state.cellStates = new Uint8Array((c3.layerCells || 0) * (c3.depth || 1));
          }
          state.stepIndex = 0;
          state.activeCell = null;
          state.highlightCells = [];
          state.lastStepKind = null;
        }
        while (state.stepIndex < clamped) {
          applySingleCubeStep(steps[state.stepIndex]);
          state.stepIndex++;
        }
        return;
      }
      if (!state.walls3d || clamped < state.stepIndex) {
        state.walls3d = decodeBytes(c3.initialWalls);
        if (c3.initialStates) {
          state.cellStates = decodeBytes(c3.initialStates);
        } else {
          state.cellStates = new Uint8Array(c3.width * c3.height * c3.depth);
        }
        state.stepIndex = 0;
        state.activeCell = null;
        state.highlightCells = [];
        state.lastStepKind = null;
      }
      while (state.stepIndex < clamped) {
        applySingleCubeStep(steps[state.stepIndex]);
        state.stepIndex++;
      }
      return;
    }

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

  function applySingleHyperStep(step) {
    if (isPoly4D()) {
      if (state.edgeOpen) {
        if (step.edgeOp) state.edgeOpen[step.edgeOp.edgeId] = step.edgeOp.open ? 1 : 0;
        if (step.edgeOps) {
          for (const op of step.edgeOps) state.edgeOpen[op.edgeId] = op.open ? 1 : 0;
        }
      }
      if (step.cellMarks) {
        for (const m of step.cellMarks) state.cellStates[m.cell] = m.state;
      }
      state.activeCell = step.activeCell != null ? step.activeCell : null;
      state.highlightCells = step.highlightCells || [];
      state.lastStepKind = step.kind;
      return;
    }
    const edges = state.hyperEdges || (state.maze && state.maze.hyper4d && state.maze.hyper4d.edges) || [];
    const oppMap = (window.MinotaurHyper4D && window.MinotaurHyper4D.OPPOSITE_4D) || {
      1: 4, 2: 8, 4: 1, 8: 2, 16: 32, 32: 16, 64: 128, 128: 64,
    };
    const applyOp = (op) => {
      const edge = edges[op.edgeId];
      if (!edge) return;
      const opp = oppMap[edge.dir];
      if (op.open) {
        state.walls4d[edge.a] &= ~edge.dir;
        if (opp != null) state.walls4d[edge.b] &= ~opp;
      } else {
        state.walls4d[edge.a] |= edge.dir;
        if (opp != null) state.walls4d[edge.b] |= opp;
      }
    };
    if (step.edgeOp) applyOp(step.edgeOp);
    if (step.edgeOps) {
      for (const op of step.edgeOps) applyOp(op);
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

  function applySingleCubeStep(step) {
    if (isPoly3D()) {
      if (state.edgeOpen) {
        if (step.edgeOp) state.edgeOpen[step.edgeOp.edgeId] = step.edgeOp.open ? 1 : 0;
        if (step.edgeOps) {
          for (const op of step.edgeOps) state.edgeOpen[op.edgeId] = op.open ? 1 : 0;
        }
      }
      if (step.cellMarks) {
        for (const m of step.cellMarks) state.cellStates[m.cell] = m.state;
      }
      state.activeCell = step.activeCell != null ? step.activeCell : null;
      state.highlightCells = step.highlightCells || [];
      state.lastStepKind = step.kind;
      return;
    }
    const edges = state.cubeEdges || (state.maze && state.maze.cube3d && state.maze.cube3d.edges) || [];
    const oppMap = (window.MinotaurCube3D && window.MinotaurCube3D.OPPOSITE_3D) || {
      1: 4, 2: 8, 4: 1, 8: 2, 16: 32, 32: 16,
    };
    const applyOp = (op) => {
      const edge = edges[op.edgeId];
      if (!edge) return;
      const opp = oppMap[edge.dir];
      if (op.open) {
        state.walls3d[edge.a] &= ~edge.dir;
        if (opp != null) state.walls3d[edge.b] &= ~opp;
      } else {
        state.walls3d[edge.a] |= edge.dir;
        if (opp != null) state.walls3d[edge.b] |= opp;
      }
    };
    if (step.edgeOp) applyOp(step.edgeOp);
    if (step.edgeOps) {
      for (const op of step.edgeOps) applyOp(op);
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
    if (el.narrationText) el.narrationText.setAttribute('aria-live', 'off');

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
    if (el.narrationText) el.narrationText.setAttribute('aria-live', 'polite');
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
    // Exclusive Full Screen toggle works globally (F11 or Alt+Enter), even over screensaver/modals.
    const isF11Toggle = e.key === 'F11' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey;
    const isAltEnterToggle = e.key === 'Enter' && e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey;
    if (isF11Toggle || isAltEnterToggle) {
      if (isDesktopFrameless() || canUseBrowserFullscreen()) {
        e.preventDefault();
        if (!e.repeat) {
          toggleExclusiveFullscreen();
        }
        return;
      }
    }

    if (window.MinotaurScreensaver && window.MinotaurScreensaver.isActive()) {
      if (window.MinotaurScreensaver.handleKeyDown(e)) return;
    }

    const statsOpen = Boolean(window.MinotaurStatsUI && typeof window.MinotaurStatsUI.isOpen === 'function' && window.MinotaurStatsUI.isOpen());
    const codexOpen = Boolean(window.MinotaurCodex && typeof window.MinotaurCodex.isOpen === 'function' && window.MinotaurCodex.isOpen());
    const journalOpen = Boolean(window.MinotaurGameUI && window.MinotaurGameUI.isJournalOpen && window.MinotaurGameUI.isJournalOpen());
    const completionOpen = Boolean(window.MinotaurGameUI && window.MinotaurGameUI.isCompletionOpen && window.MinotaurGameUI.isCompletionOpen());
    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    const typingInField = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(e.target && e.target.isContentEditable);

    // Esc priority: #hotkeys-modal -> #codex-modal -> #stats-modal -> #journal-modal -> #settings-modal -> #completion-card -> #legend-popover -> exclusive fullscreen
    if (e.key === 'Escape' && !e.defaultPrevented) {
      if (state.hotkeysOpen) {
        e.preventDefault();
        closeHotkeys();
        return;
      }
      if (codexOpen) {
        e.preventDefault();
        window.MinotaurCodex.close();
        if (el.codexBtn) el.codexBtn.setAttribute('aria-expanded', 'false');
        return;
      }
      if (statsOpen) {
        e.preventDefault();
        window.MinotaurStatsUI.close();
        return;
      }
      if (journalOpen) {
        e.preventDefault();
        window.MinotaurGameUI.closeJournal();
        return;
      }
      if (state.settingsOpen) {
        e.preventDefault();
        closeSettings();
        return;
      }
      if (completionOpen) {
        e.preventDefault();
        window.MinotaurGameUI.hideCompletionCard();
        return;
      }
      if (state.ui.legendOpen) {
        e.preventDefault();
        setUiFlag('legendOpen', false);
        return;
      }
      if (isFullscreenActive() && !typingInField) {
        e.preventDefault();
        toggleExclusiveFullscreen(false);
        return;
      }
    }

    if (state.hotkeysOpen) {
      if (e.key === 'Tab') {
        const dialog = el.hotkeysModal.querySelector('[role="dialog"]') || el.hotkeysModal;
        trapFocusKey(e, dialog);
      }
      return;
    }
    if (statsOpen) {
      return;
    }
    if (state.settingsOpen) {
      if (e.key === 'Tab') {
        const dialog = el.settingsModal.querySelector('[role="dialog"]') || el.settingsModal;
        trapFocusKey(e, dialog);
      }
      return;
    }
    if (journalOpen) {
      return;
    }

    const hasModifier = e.ctrlKey || e.metaKey || e.altKey;

    if (completionOpen) {
      if (!typingInField && !hasModifier) {
        if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          window.MinotaurGameUI.hideCompletionCard();
          spawnPlayer();
        } else if (e.key === 'n' || e.key === 'N') {
          e.preventDefault();
          nextSameSettingsMaze();
        }
      }
      return;
    }

    // Never hijack OS/browser shortcuts (Ctrl/Cmd/Alt + key).
    if (hasModifier) return;

    // Conflict-free Floating HUD shortcuts
    if (!typingInField) {
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        if (state.ui.focusMode) setUiFlag('focusMode', false);
        setUiFlag('genOpen', !state.ui.genOpen);
        playSfx('click');
        return;
      }
      if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        if (state.ui.focusMode) setUiFlag('focusMode', false);
        setUiFlag('navOpen', !state.ui.navOpen);
        playSfx('click');
        return;
      }
      if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        if (state.settingsOpen) closeSettings();
        else openSettings();
        return;
      }
      if (e.key === 'i' || e.key === 'I') {
        if (window.MinotaurStatsUI && typeof window.MinotaurStatsUI.open === 'function') {
          e.preventDefault();
          if (statsOpen) window.MinotaurStatsUI.close();
          else window.MinotaurStatsUI.open('overview');
          return;
        }
      }
      if (e.key === 'b' || e.key === 'B') {
        if (window.MinotaurCodex && typeof window.MinotaurCodex.open === 'function') {
          e.preventDefault();
          if (codexOpen) {
            window.MinotaurCodex.close();
            if (el.codexBtn) el.codexBtn.setAttribute('aria-expanded', 'false');
          } else {
            openCodex();
          }
          return;
        }
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setUiFlag('focusMode', !state.ui.focusMode);
        playSfx('click');
        return;
      }
      if (e.shiftKey && (e.key === 'S' || e.key === 's')) {
        if (window.MinotaurScreensaver && typeof window.MinotaurScreensaver.toggle === 'function') {
          e.preventDefault();
          window.MinotaurScreensaver.toggle();
          return;
        }
      }
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        if (state.ui.focusMode) setUiFlag('focusMode', false);
        setUiFlag('legendOpen', !state.ui.legendOpen);
        playSfx('click');
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        if (state.hotkeysOpen) closeHotkeys();
        else openHotkeys();
        return;
      }
    }

    // Global Journal toggle shortcut
    if (!typingInField && (e.key === 'j' || e.key === 'J')) {
      if (window.MinotaurGameUI && typeof window.MinotaurGameUI.openJournal === 'function') {
        e.preventDefault();
        if (journalOpen) window.MinotaurGameUI.closeJournal();
        else window.MinotaurGameUI.openJournal('daily');
        return;
      }
    }

    // Relaxing puzzle shortcuts when player is active
    if (!typingInField && state.player.active) {
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        triggerHint();
        return;
      }
      if ((e.key === 'u' || e.key === 'U' || e.key === 'Backspace') && state.player.allowUndo) {
        e.preventDefault();
        triggerUndo();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleChalkAtCurrent();
        return;
      }
      if ((e.key === 'n' || e.key === 'N') && state.playStyle !== 'action') {
        e.preventDefault();
        nextSameSettingsMaze();
        return;
      }
    }

    // Global 4D hypercube view hotkeys (outside input fields)
    if (!typingInField && isHyper4D()) {
      if (e.key === 'Tab') {
        e.preventDefault();
        cycleHyperPlane(e.shiftKey ? -1 : 1);
        return;
      }
      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        cycleHyperViewMode();
        return;
      }
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        resetHyperCamera('reset');
        return;
      }
      if (e.key === '{' || (e.shiftKey && e.key === '[')) {
        e.preventDefault();
        scrubHyperT(-1);
        return;
      }
      if (e.key === '}' || (e.shiftKey && e.key === ']')) {
        e.preventDefault();
        scrubHyperT(1);
        return;
      }
      if (e.key === '[') {
        e.preventDefault();
        scrubHyperZ(-1);
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        scrubHyperZ(1);
        return;
      }
      if (state.mode !== 'stepwise' && e.key === ',') {
        e.preventDefault();
        scrubHyperT(-1);
        return;
      }
      if (state.mode !== 'stepwise' && e.key === '.') {
        e.preventDefault();
        scrubHyperT(1);
        return;
      }
    }

    // Global 3D cube view hotkeys (outside input fields)
    if (!typingInField && isCube3D()) {
      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        cycleCubeViewMode();
        return;
      }
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        resetCubeCamera('reset');
        return;
      }
      if (e.key === '[') {
        e.preventDefault();
        scrubCubeSlice(-1);
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        scrubCubeSlice(1);
        return;
      }
    }

    // When the player is spawned, Arrow keys (and WASD) always drive movement,
    // and number keys 1-9 activate dynamic compass exits on non-grid mazes.
    if (state.player.active) {
      if (isHyper4D()) {
        const planeDirs = (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.getPlaneDirections === 'function')
          ? window.MinotaurHyper4D.getPlaneDirections(state.hyper4dView)
          : { vertUp: 'up', vertDown: 'down', portalPos: 'future', portalNeg: 'past' };
        const moveHyperDir = (dir) => {
          if (isMesh4D() && window.MinotaurHyper4D && typeof window.MinotaurHyper4D.resolveScreenDirectionMove4D === 'function') {
            const target = window.MinotaurHyper4D.resolveScreenDirectionMove4D(state, state.hyper4dView, dir);
            if (target >= 0) {
              enqueueMoveCell(target);
            } else {
              state.bump = { dir, untilMs: performance.now() + 140 };
              scheduleBumpClear();
              renderHyperViews();
            }
            return;
          }
          enqueueMove(dir);
        };
        if (!typingInField && e.key >= '1' && e.key <= '9') {
          const idx = parseInt(e.key, 10) - 1;
          const exit = state.hyperOpenExits[idx];
          if (exit) {
            e.preventDefault();
            enqueueMoveCell(exit.neighbor);
            return;
          }
        }
        if (!typingInField && (e.code === 'KeyE' || e.code === 'PageUp')) {
          e.preventDefault();
          moveHyperDir(planeDirs.vertUp);
          return;
        }
        if (!typingInField && (e.code === 'KeyQ' || e.code === 'PageDown')) {
          e.preventDefault();
          moveHyperDir(planeDirs.vertDown);
          return;
        }
        if (!typingInField && (e.code === 'KeyX' || e.code === 'Home')) {
          e.preventDefault();
          moveHyperDir(planeDirs.portalPos);
          return;
        }
        if (!typingInField && (e.code === 'KeyZ' || e.code === 'End')) {
          e.preventDefault();
          moveHyperDir(planeDirs.portalNeg);
          return;
        }
        const screenDir = KEY_TO_DIR[e.code] || KEY_TO_DIR[e.key];
        if (screenDir) {
          e.preventDefault();
          if (isMesh4D() && window.MinotaurHyper4D && typeof window.MinotaurHyper4D.resolveScreenDirectionMove4D === 'function') {
            moveHyperDir(screenDir);
            return;
          }
          const worldDir = (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.resolveCameraPlanarDirection === 'function')
            ? window.MinotaurHyper4D.resolveCameraPlanarDirection(state.hyper4dView, screenDir)
            : screenDir;
          enqueueMove(worldDir);
          return;
        }
        if (!typingInField && (e.key === 'r' || e.key === 'R')) {
          e.preventDefault();
          spawnPlayer();
        }
        return;
      }
      if (isCube3D()) {
        const moveCubeDir = (dir) => {
          if (isMesh3D() && window.MinotaurCube3D && typeof window.MinotaurCube3D.resolveScreenDirectionMove3D === 'function') {
            const target = window.MinotaurCube3D.resolveScreenDirectionMove3D(state, state.cube3dView, dir);
            if (target >= 0) {
              enqueueMoveCell(target);
            } else {
              state.bump = { dir, untilMs: performance.now() + 140 };
              scheduleBumpClear();
              renderCubeViews();
            }
            return;
          }
          enqueueMove(dir);
        };
        if (!typingInField && e.key >= '1' && e.key <= '9') {
          const idx = parseInt(e.key, 10) - 1;
          const exit = state.cubeOpenExits[idx];
          if (exit) {
            e.preventDefault();
            enqueueMoveCell(exit.neighbor);
            return;
          }
        }
        if (!typingInField && (e.code === 'KeyE' || e.code === 'PageUp')) {
          e.preventDefault();
          moveCubeDir('up');
          return;
        }
        if (!typingInField && (e.code === 'KeyQ' || e.code === 'PageDown')) {
          e.preventDefault();
          moveCubeDir('down');
          return;
        }
        const screenDir = KEY_TO_DIR[e.code] || KEY_TO_DIR[e.key];
        if (screenDir) {
          e.preventDefault();
          if (isMesh3D() && window.MinotaurCube3D && typeof window.MinotaurCube3D.resolveScreenDirectionMove3D === 'function') {
            moveCubeDir(screenDir);
            return;
          }
          const worldDir = (window.MinotaurCube3D && typeof window.MinotaurCube3D.resolveCameraPlanarDirection === 'function')
            ? window.MinotaurCube3D.resolveCameraPlanarDirection(state.cube3dView, screenDir)
            : screenDir;
          enqueueMove(worldDir);
          return;
        }
        if (!typingInField && (e.key === 'r' || e.key === 'R')) {
          e.preventDefault();
          spawnPlayer();
        }
        return;
      }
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

  function updateHyper4DToolbar() {
    if (!el.hyper4dToolbar) return;
    const hyper = isHyper4D();
    const wasHidden = el.hyper4dToolbar.classList.contains('hidden');
    el.hyper4dToolbar.classList.toggle('hidden', !hyper);
    if (wasHidden === hyper) {
      resizeCanvas();
    }
    if (!hyper) {
      if (el.hyper4dMorphBar) el.hyper4dMorphBar.classList.add('hidden');
      return;
    }

    const { dimW, dimH, plane } = hyperPlaneDims();
    const vs = state.hyper4dView;
    const maxH = Math.max(0, dimH - 1);
    const curH = Math.max(0, Math.min(maxH, (vs.sliceH != null ? vs.sliceH : vs.activeT) || 0));
    vs.sliceH = curH;
    if (plane.id === 'xyz') vs.activeT = curH;

    const maxW = Math.max(0, dimW - 1);
    const curW = Math.max(0, Math.min(maxW, (vs.sliceW != null ? vs.sliceW : vs.sliceZ) || 0));
    vs.sliceW = curW;
    if (plane.wAxis === 2) vs.sliceZ = curW;

    for (const btn of el.hyper4dModeBtns) {
      btn.classList.toggle('active', btn.dataset.h4Mode === vs.viewMode);
    }
    const poly4d = isPoly4D();
    for (const btn of el.hyper4dPlaneBtns) {
      const pId = btn.dataset.h4Plane;
      const hide = poly4d && (pId === 'tyz' || pId === 'xtz');
      btn.classList.toggle('hidden', hide);
      btn.classList.toggle('active', pId === plane.id);
    }
    const showInnerBar = vs.viewMode === 'morph' || vs.viewMode === 'gallery';
    if (el.hyper4dInnerBar) {
      el.hyper4dInnerBar.classList.toggle('hidden', !showInnerBar);
    }
    for (const btn of el.hyper4dInnerBtns) {
      btn.classList.toggle('active', btn.dataset.h4Inner === vs.innerMode);
    }
    if (el.hyper4dWStepper) {
      const showW = showInnerBar && (vs.innerMode === 'walls' || vs.innerMode === 'exploded');
      el.hyper4dWStepper.classList.toggle('hidden', !showW);
    }
    if (el.hyper4dExplodeBar) {
      const showExplode = showInnerBar && vs.innerMode === 'exploded';
      el.hyper4dExplodeBar.classList.toggle('hidden', !showExplode);
    }
    if (el.hyper4dExplodeSlider && document.activeElement !== el.hyper4dExplodeSlider) {
      el.hyper4dExplodeSlider.value = String(Math.round((state.hyperExplodeSpacing || 2.05) * 100));
    }
    if (el.hyper4dExplodeVal) {
      el.hyper4dExplodeVal.textContent = `${(state.hyperExplodeSpacing || 2.05).toFixed(2)}×`;
    }
    if (el.hyper4dWLabel) {
      el.hyper4dWLabel.textContent = `${plane.wName} ${curW}/${maxW}`;
    }
    if (el.hyper4dWPrev) el.hyper4dWPrev.disabled = curW <= 0;
    if (el.hyper4dWNext) el.hyper4dWNext.disabled = curW >= maxW;
    if (el.hyper4dGhostBtn) {
      el.hyper4dGhostBtn.classList.toggle('hidden', vs.viewMode !== 'morph');
      el.hyper4dGhostBtn.textContent = `Ghost ${plane.hName}±1`;
      el.hyper4dGhostBtn.classList.toggle('active', Boolean(vs.ghostTemporal));
      el.hyper4dGhostBtn.title = `Overlay adjacent ${plane.hNegLabel} (${plane.hName}−1, magenta) & ${plane.hPosLabel} (${plane.hName}+1, cyan) corridors and targets on this slice`;
      el.hyper4dGhostBtn.setAttribute('aria-pressed', String(Boolean(vs.ghostTemporal)));
    }
    const showWireBar = vs.viewMode === 'tesseract' || vs.innerMode !== 'exploded';
    if (el.hyper4dWireBar) {
      el.hyper4dWireBar.classList.toggle('hidden', !showWireBar);
    }
    const hWirePct = Math.round(((vs.wireOpacity != null ? vs.wireOpacity : 0.75)) * 100);
    if (el.hyper4dWireOpacity && document.activeElement !== el.hyper4dWireOpacity) {
      el.hyper4dWireOpacity.value = String(hWirePct);
    }
    if (el.hyper4dWireVal) {
      el.hyper4dWireVal.textContent = `${hWirePct}%`;
    }
    if (el.hyper4dGalleryBar) {
      el.hyper4dGalleryBar.classList.toggle('hidden', vs.viewMode !== 'gallery');
    }
    if (el.hyper4dRiftsBtn) {
      el.hyper4dRiftsBtn.classList.toggle('active', Boolean(vs.showAllRifts));
    }
    if (el.hyper4dTLabel) {
      el.hyper4dTLabel.textContent = `${plane.hName} ${curH}/${maxH}`;
    }
    if (el.hyper4dTPrev) el.hyper4dTPrev.disabled = curH <= 0;
    if (el.hyper4dTNext) el.hyper4dTNext.disabled = curH >= maxH;
    if (el.hyper4dTFollowBtn) {
      const hasPlayer = Boolean(state.player && state.player.active);
      el.hyper4dTFollowBtn.disabled = !hasPlayer;
      el.hyper4dTFollowBtn.classList.toggle('active', hasPlayer && Boolean(vs.autoFollowH));
      el.hyper4dTFollowBtn.title = hasPlayer ? 'Auto-follow player era' : 'Spawn player to auto-follow era';
    }
    syncHyperMorphBar();
  }

  function renderHyper4DSlice() {
    if (!isHyper4D() || !state.player.active || !el.hyper4dSliceCanvas || !hyperSliceCtx) return;
    if (!window.MinotaurHyper4D || typeof window.MinotaurHyper4D.renderSlice2D !== 'function') return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = 204;
    const cssH = 204;
    if (el.hyper4dSliceCanvas.width !== Math.round(cssW * dpr) || el.hyper4dSliceCanvas.height !== Math.round(cssH * dpr)) {
      el.hyper4dSliceCanvas.width = Math.round(cssW * dpr);
      el.hyper4dSliceCanvas.height = Math.round(cssH * dpr);
      el.hyper4dSliceCanvas.style.width = `${cssW}px`;
      el.hyper4dSliceCanvas.style.height = `${cssH}px`;
    }
    hyperSliceCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    window.MinotaurHyper4D.renderSlice2D(hyperSliceCtx, cssW, cssH, state, state.hyper4dView, getTheme());
  }

  function handleHyperSliceClick(e) {
    if (!isHyper4D() || !state.player.active || state.player.solved || state.player.defeated) return;
    if (!window.MinotaurHyper4D || typeof window.MinotaurHyper4D.hitTestSlice2D !== 'function') return;
    const rect = el.hyper4dSliceCanvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const hitCell = window.MinotaurHyper4D.hitTestSlice2D(cx, cy, state, state.hyper4dView);
    if (hitCell >= 0 && hitCell !== state.player.posCell) {
      enqueueMoveCell(hitCell);
    }
  }

  function updateHyper4DPanel() {
    if (!el.hyper4dPanel) return;
    const hyper = isHyper4D();
    const shouldShow = hyper && Boolean(state.player.active);
    const wasHidden = el.hyper4dPanel.classList.contains('hidden');

    if (hyper) {
      el.playerKeyHint.textContent = isPoly4D() ? 'Compass / E/Q / X/Z / 1–9' : 'WASD / E/Q / X/Z / 1–8';
    }
    el.hyper4dPanel.classList.toggle('hidden', !shouldShow);

    if (wasHidden === shouldShow) {
      resizeCanvas();
    }

    if (!shouldShow) {
      state.hyperOpenExits = [];
      state.hyperPanelSig = '';
      return;
    }

    const h4 = state.maze.hyper4d;
    const vs = state.hyper4dView;
    const poly4d = Boolean(h4.basePoly);
    const layerCells = h4.layerCells || (h4.basePoly && h4.basePoly.cells && h4.basePoly.cells.length) || 1;
    const depth = h4.depth || 1;
    const vol = layerCells * depth;
    const eraPrefix = 'T';
    const layerPrefix = 'Z';
    const { dimW, dimH, plane } = hyperPlaneDims();
    const maxH = Math.max(0, dimH - 1);
    const maxW = Math.max(0, dimW - 1);

    const polyCellCoord4D = (cid) => {
      const t = Math.floor(cid / vol);
      const z = Math.floor((cid % vol) / layerCells);
      const x = cid % layerCells;
      return { x, y: 0, z, t };
    };

    const posCellId = state.player.posCell || 0;
    const goalCellId = state.player.goalCell != null ? state.player.goalCell : h4.goalCell;
    const pos4d = poly4d
      ? polyCellCoord4D(posCellId)
      : hyperPlayerCoord();
    const posArr = [pos4d.x, pos4d.y, pos4d.z, pos4d.t];
    const goal4d = poly4d
      ? polyCellCoord4D(goalCellId)
      : (state.player.goal4d || (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function'
        ? window.MinotaurHyper4D.cellToCoord(goalCellId, h4.width, h4.height, h4.depth)
        : { x: 0, y: 0, z: 0, t: 0 }));
    const goalArr = [goal4d.x, goal4d.y, goal4d.z, goal4d.t];

    const hAxisIdx = poly4d ? (plane.id === 'xyt' ? 2 : 3) : plane.hAxis;
    const wAxisIdx = poly4d ? (plane.id === 'xyt' ? 3 : 2) : plane.wAxis;
    const hPrefix = poly4d ? (plane.id === 'xyt' ? layerPrefix : eraPrefix) : plane.hName;
    const wPrefix = poly4d ? (plane.id === 'xyt' ? eraPrefix : layerPrefix) : plane.wName;

    if (vs.autoFollowH) {
      const targetH = posArr[hAxisIdx];
      if (vs.viewMode === 'morph' && Math.abs((vs.targetMorphH || 0) - targetH) > 0.01 && window.MinotaurHyper4D && typeof window.MinotaurHyper4D.setMorphH === 'function') {
        window.MinotaurHyper4D.setMorphH(vs, targetH, maxH, false, renderHyperViews);
      } else {
        vs.sliceH = targetH;
      }
    }
    if (vs.autoFollowW) vs.sliceW = posArr[wAxisIdx];
    vs.sliceH = Math.max(0, Math.min(maxH, (vs.sliceH != null ? vs.sliceH : posArr[hAxisIdx]) || 0));
    vs.sliceW = Math.max(0, Math.min(maxW, (vs.sliceW != null ? vs.sliceW : posArr[wAxisIdx]) || 0));
    if (plane.id === 'xyz') vs.activeT = vs.sliceH;
    if (wAxisIdx === 2) vs.sliceZ = vs.sliceW;
    updateHyper4DToolbar();

    if (el.hyper4dCoordBadge) {
      if (poly4d) {
        el.hyper4dCoordBadge.textContent = `#${pos4d.x} · Z${pos4d.z} · T${pos4d.t}`;
      } else {
        const planeSuffix = plane.id !== 'xyz' ? ` · ${plane.label}` : '';
        el.hyper4dCoordBadge.textContent = `(${pos4d.x}, ${pos4d.y}, ${pos4d.z}, T${pos4d.t})${planeSuffix}`;
      }
    }

    const yawBucket = Math.round((vs.yaw || 0) * 4);
    const pitchBucket = Math.round((vs.pitch || 0) * 4);
    const rotBucket = vs.viewMode === 'tesseract'
      ? `|xw${Math.round((vs.rotXW || 0) * 4)}|yw${Math.round((vs.rotYW || 0) * 4)}`
      : '';
    const enemySig = (state.player.enemies || [])
      .filter((e) => e.alive)
      .map((e) => `${e.id}@${e.cell}:${e.hp}`)
      .join(',');
    const potionSig = (state.player.potions || [])
      .filter((p) => !p.collected)
      .map((p) => `${p.id}@${p.cell}`)
      .join(',');
    const sig = `${state.sessionId}|${plane.id}|${vs.viewMode}|${state.player.posCell}|H${vs.sliceH}|W${vs.sliceW}|${vs.autoFollowH}|${vs.autoFollowW}|y${yawBucket}|p${pitchBucket}${rotBucket}|${state.player.moves}|${state.player.solved}|${state.player.defeated}|${enemySig}|${potionSig}`;
    if (sig === state.hyperPanelSig) {
      renderHyper4DSlice();
      return;
    }
    state.hyperPanelSig = sig;

    const prismNeighbors4 = poly4d
      ? ((window.MinotaurHyper4D && typeof window.MinotaurHyper4D.getOpenPrismNeighbors4D === 'function')
        ? window.MinotaurHyper4D.getOpenPrismNeighbors4D(state, posCellId, vs)
        : (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.getOpenMeshNeighbors4D === 'function'
          ? window.MinotaurHyper4D.getOpenMeshNeighbors4D(state, posCellId, vs)
          : null))
      : null;
    const neighbors = (!poly4d && window.MinotaurHyper4D && typeof window.MinotaurHyper4D.getOpenNeighbors4D === 'function' && state.walls4d)
      ? window.MinotaurHyper4D.getOpenNeighbors4D(state.walls4d, h4.width, h4.height, h4.depth, h4.sizeT, posCellId)
      : [];
    const byDir = Object.fromEntries(neighbors.map((n) => [n.dir, n]));
    const hasPortalPos = poly4d
      ? Boolean(prismNeighbors4 && prismNeighbors4.portalPos && prismNeighbors4.portalPos.open)
      : Boolean(byDir[plane.hPosDir] && byDir[plane.hPosDir].open);
    const hasPortalNeg = poly4d
      ? Boolean(prismNeighbors4 && prismNeighbors4.portalNeg && prismNeighbors4.portalNeg.open)
      : Boolean(byDir[plane.hNegDir] && byDir[plane.hNegDir].open);

    // 1. Hidden-axis strip (T0..T3 in XYZ, X0..X3 in TYZ, Y0..Y3 in XTZ, Z0..Z3 in XYT)
    if (el.hyper4dTimeStrip) {
      el.hyper4dTimeStrip.innerHTML = '';
      const enemyHs = new Set();
      for (const e of (state.player.enemies || [])) {
        if (!e.alive) continue;
        const ec = poly4d
          ? polyCellCoord4D(e.cell)
          : (e.pos4d || (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function'
            ? window.MinotaurHyper4D.cellToCoord(e.cell, h4.width, h4.height, h4.depth)
            : null));
        if (ec) enemyHs.add([ec.x, ec.y, ec.z, ec.t][hAxisIdx]);
      }
      const potionHs = new Set();
      for (const p of (state.player.potions || [])) {
        if (p.collected) continue;
        const pc = poly4d
          ? polyCellCoord4D(p.cell)
          : (p.pos4d || (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function'
            ? window.MinotaurHyper4D.cellToCoord(p.cell, h4.width, h4.height, h4.depth)
            : null));
        if (pc) potionHs.add([pc.x, pc.y, pc.z, pc.t][hAxisIdx]);
      }

      const startCell4 = (state.player.startCell != null ? state.player.startCell : h4.startCell) || 0;
      const start4d = poly4d
        ? polyCellCoord4D(startCell4)
        : (state.player.start4d || (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function'
          ? window.MinotaurHyper4D.cellToCoord(startCell4, h4.width, h4.height, h4.depth)
          : { x: 0, y: 0, z: 0, t: 0 }));
      const startArr = [start4d.x, start4d.y, start4d.z, start4d.t];
      const showSolutionPips4 = Boolean(state.showSolution && Array.isArray(h4.optimalCells) && h4.optimalCells.length >= 2);
      const showGoalPip4 = (state.player.active && !state.player.goalHidden) || showSolutionPips4;
      const showStartPip4 = (state.player.active && ((state.player.moves || 0) > 0 || showSolutionPips4)) || showSolutionPips4;

      for (let hv = 0; hv < dimH; hv++) {
        const pill = document.createElement('button');
        pill.type = 'button';
        let cls = 'hyper4d-time-pill';
        if (hv === vs.sliceH) cls += ' active';
        if (hasPortalPos && hv === posArr[hAxisIdx] + 1) cls += ' portal-future';
        if (hasPortalNeg && hv === posArr[hAxisIdx] - 1) cls += ' portal-past';
        pill.className = cls;
        pill.textContent = `${hPrefix}${hv}`;
        if (hv === posArr[hAxisIdx]) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip player';
          pip.title = 'Player';
          pill.appendChild(pip);
        }
        if (showStartPip4 && hv === startArr[hAxisIdx] && (!(state.player.active && (state.player.moves || 0) === 0 && hv === posArr[hAxisIdx]))) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip start';
          pip.title = 'Start';
          pill.appendChild(pip);
        }
        if (showGoalPip4 && hv === goalArr[hAxisIdx]) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip goal';
          pip.title = 'Goal';
          pill.appendChild(pip);
        }
        if (enemyHs.has(hv)) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip enemy';
          pip.title = 'Enemy';
          pill.appendChild(pip);
        }
        if (potionHs.has(hv)) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip potion';
          pip.title = 'Potion';
          pill.appendChild(pip);
        }
        pill.addEventListener('click', () => setHyperActiveT(hv, true));
        el.hyper4dTimeStrip.appendChild(pill);
      }
    }

    // 2. Vertical w-axis strip for the active hyperplane slice
    if (el.hyper4dLayerStrip) {
      el.hyper4dLayerStrip.innerHTML = '';
      const enemyWs = new Set();
      for (const e of (state.player.enemies || [])) {
        if (!e.alive) continue;
        const ec = poly4d
          ? polyCellCoord4D(e.cell)
          : (e.pos4d || (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function'
            ? window.MinotaurHyper4D.cellToCoord(e.cell, h4.width, h4.height, h4.depth)
            : null));
        if (ec) {
          const ea = [ec.x, ec.y, ec.z, ec.t];
          if (ea[hAxisIdx] === vs.sliceH) enemyWs.add(ea[wAxisIdx]);
        }
      }
      const potionWs = new Set();
      for (const p of (state.player.potions || [])) {
        if (p.collected) continue;
        const pc = poly4d
          ? polyCellCoord4D(p.cell)
          : (p.pos4d || (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function'
            ? window.MinotaurHyper4D.cellToCoord(p.cell, h4.width, h4.height, h4.depth)
            : null));
        if (pc) {
          const pa = [pc.x, pc.y, pc.z, pc.t];
          if (pa[hAxisIdx] === vs.sliceH) potionWs.add(pa[wAxisIdx]);
        }
      }

      const startCell4w = (state.player.startCell != null ? state.player.startCell : h4.startCell) || 0;
      const start4dw = poly4d
        ? polyCellCoord4D(startCell4w)
        : (state.player.start4d || (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function'
          ? window.MinotaurHyper4D.cellToCoord(startCell4w, h4.width, h4.height, h4.depth)
          : { x: 0, y: 0, z: 0, t: 0 }));
      const startArrW = [start4dw.x, start4dw.y, start4dw.z, start4dw.t];
      const showSolutionPips4w = Boolean(state.showSolution && Array.isArray(h4.optimalCells) && h4.optimalCells.length >= 2);
      const showGoalPip4w = (state.player.active && !state.player.goalHidden) || showSolutionPips4w;
      const showStartPip4w = (state.player.active && ((state.player.moves || 0) > 0 || showSolutionPips4w)) || showSolutionPips4w;

      for (let wv = 0; wv < dimW; wv++) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `cube3d-layer-pill${wv === vs.sliceW ? ' active' : ''}`;
        pill.textContent = `${wPrefix}${wv}`;
        if (posArr[hAxisIdx] === vs.sliceH && wv === posArr[wAxisIdx]) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip player';
          pill.appendChild(pip);
        }
        if (showStartPip4w && startArrW[hAxisIdx] === vs.sliceH && wv === startArrW[wAxisIdx] && (!(state.player.active && (state.player.moves || 0) === 0 && posArr[hAxisIdx] === vs.sliceH && wv === posArr[wAxisIdx]))) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip start';
          pip.title = 'Start';
          pill.appendChild(pip);
        }
        if (showGoalPip4w && goalArr[hAxisIdx] === vs.sliceH && wv === goalArr[wAxisIdx]) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip goal';
          pill.appendChild(pip);
        }
        if (enemyWs.has(wv)) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip enemy';
          pill.appendChild(pip);
        }
        if (potionWs.has(wv)) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip potion';
          pill.appendChild(pip);
        }
        pill.addEventListener('click', () => setHyperSliceZ(wv, true));
        el.hyper4dLayerStrip.appendChild(pill);
      }
    }

    // 3. 8-way move pad adapted to the active 4D hyperplane
    const disabled = Boolean(state.player.solved || state.player.defeated);
    const classifyExit = (entry) => {
      if (!entry || !entry.open) return { variant: 'blocked', note: '' };
      if (entry.neighbor === state.player.goalCell) return { variant: 'goal', note: 'Goal!' };
      const enemy = findLivingPolyEnemy(entry.neighbor);
      if (enemy) {
        const kindName = enemy.kind.charAt(0).toUpperCase() + enemy.kind.slice(1);
        return {
          variant: 'enemy',
          note: state.player.rpgEnabled ? `${kindName} (${enemy.hp}/${enemy.maxHp})` : `${kindName}!`,
        };
      }
      const potion = findUncollectedPolyPotion(entry.neighbor);
      if (potion) return { variant: 'potion', note: `Potion (+${potion.heal})` };
      return { variant: 'open', note: `(${entry.x},${entry.y},${entry.z},T${entry.t})` };
    };

    const bindHover = (btn, cellId, peekH = null) => {
      const enter = () => {
        vs.hoverTargetCell = cellId;
        if (peekH != null && peekH >= 0 && peekH <= maxH) {
          vs.peekH = peekH;
          if (plane.id === 'xyz') vs.peekT = peekH;
        }
        renderHyperViews();
      };
      const leave = () => {
        if (vs.hoverTargetCell === cellId) vs.hoverTargetCell = -1;
        if (peekH != null && vs.peekH === peekH) {
          vs.peekH = null;
          vs.peekT = null;
        }
        renderHyperViews();
      };
      btn.addEventListener('mouseenter', enter);
      btn.addEventListener('focus', enter);
      btn.addEventListener('mouseleave', leave);
      btn.addEventListener('blur', leave);
    };

    const order = (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.getPlanarButtonOrder === 'function')
      ? window.MinotaurHyper4D.getPlanarButtonOrder(vs)
      : { up: 'north', right: 'east', down: 'south', left: 'west' };
    const shortLabel = {
      north: 'N', east: 'E', south: 'S', west: 'W',
      up: 'Up', down: 'Dn', future: 'T+', past: 'T−',
    };
    const capLabel = {
      north: 'North', east: 'East', south: 'South', west: 'West',
      up: 'Up', down: 'Down', future: 'Future', past: 'Past',
    };

    if (poly4d && prismNeighbors4) {
      const prismExitMeta = (entry) => {
        if (!entry || entry.neighbor < 0) return { variant: 'blocked', note: '' };
        if (entry.neighbor === state.player.goalCell) return { variant: 'goal', note: 'Goal!' };
        const enemy = findLivingPolyEnemy(entry.neighbor);
        if (enemy) {
          const kindName = enemy.kind.charAt(0).toUpperCase() + enemy.kind.slice(1);
          return {
            variant: 'enemy',
            note: state.player.rpgEnabled ? `${kindName} (${enemy.hp}/${enemy.maxHp})` : `${kindName}!`,
          };
        }
        const potion = findUncollectedPolyPotion(entry.neighbor);
        if (potion) return { variant: 'potion', note: `Potion (+${potion.heal})` };
        return { variant: 'open', note: `#${entry.baseIdx != null ? entry.baseIdx : entry.neighbor}` };
      };
      const arrowSvg = (deg) =>
        `<svg viewBox="0 0 24 24" style="transform: rotate(${deg.toFixed(1)}deg)" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>`;

      const planarList = (prismNeighbors4.spatial || prismNeighbors4.planar || []).map((n) => ({
        ...n,
        open: true,
        dir: 'spatial',
        label: `Cell #${n.neighbor}`,
        peekH: null,
      }));
      const vertUpEntry = prismNeighbors4.vertUp && prismNeighbors4.vertUp.open
        ? { ...prismNeighbors4.vertUp, dir: plane.wPosDir, label: plane.wPosDir === 'up' ? '▲ Up' : '▲ Future', peekH: null }
        : null;
      const vertDownEntry = prismNeighbors4.vertDown && prismNeighbors4.vertDown.open
        ? { ...prismNeighbors4.vertDown, dir: plane.wNegDir, label: plane.wNegDir === 'down' ? '▼ Down' : '▼ Past', peekH: null }
        : null;
      const portalPosEntry = prismNeighbors4.portalPos && prismNeighbors4.portalPos.open
        ? { ...prismNeighbors4.portalPos, dir: plane.hPosDir, label: plane.hPosDir === 'future' ? '⏩ Future' : '⏩ Up', peekH: vs.sliceH + 1 }
        : null;
      const portalNegEntry = prismNeighbors4.portalNeg && prismNeighbors4.portalNeg.open
        ? { ...prismNeighbors4.portalNeg, dir: plane.hNegDir, label: plane.hNegDir === 'past' ? '⏪ Past' : '⏪ Down', peekH: vs.sliceH - 1 }
        : null;

      state.hyperOpenExits = [
        ...planarList,
        ...(vertUpEntry ? [vertUpEntry] : []),
        ...(vertDownEntry ? [vertDownEntry] : []),
        ...(portalPosEntry ? [portalPosEntry] : []),
        ...(portalNegEntry ? [portalNegEntry] : []),
      ];

      if (el.hyper4dMovePad) {
        el.hyper4dMovePad.innerHTML = '';
        const topRow = document.createElement('div');
        topRow.className = 'hyper4d-move-top';

        const dial = document.createElement('div');
        dial.className = 'prism-compass-dial';
        dial.innerHTML = '<div class="prism-compass-center" aria-hidden="true"></div>';
        const cx = 56;
        const cy = 56;
        const arrowR = 39;

        planarList.forEach((entry, idx) => {
          const hotkey = idx + 1;
          const info = prismExitMeta(entry);
          const ang = entry.screenAngle != null ? entry.screenAngle : (entry.angle || 0);
          const deg = (ang * 180) / Math.PI;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `prism-compass-arrow ${info.variant === 'open' ? '' : info.variant}`.trim();
          btn.style.left = `${cx + arrowR * Math.cos(ang)}px`;
          btn.style.top = `${cy + arrowR * Math.sin(ang)}px`;
          btn.disabled = disabled;
          btn.title = `${hotkey}: ${info.note}`;
          btn.innerHTML = `${arrowSvg(deg)}<span class="prism-compass-hotkey">${hotkey}</span>`;
          btn.addEventListener('click', () => enqueueMoveCell(entry.neighbor));
          bindHover(btn, entry.neighbor, null);
          dial.appendChild(btn);
        });

        const makePrismBtn = (entry, dir, glyph, extraCls, peekH = null) => {
          const isOpen = Boolean(entry && entry.open);
          const info = isOpen ? prismExitMeta(entry) : { variant: 'blocked', note: '' };
          const variantCls = (extraCls.includes('future') || extraCls.includes('past')) && info.variant === 'open'
            ? `open ${extraCls.includes('future') ? 'future' : 'past'}`
            : info.variant;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `cube3d-pad-btn ${extraCls} ${variantCls}`;
          btn.disabled = disabled || !isOpen;
          if (extraCls.includes('vert')) {
            const kHint = dir === plane.wPosDir ? 'E' : 'Q';
            btn.innerHTML = `<span>${glyph}</span><span>${shortLabel[dir] || dir} (${kHint})</span>`;
          } else {
            const kHint = dir === plane.hPosDir ? 'X' : 'Z';
            btn.innerHTML = `<span>${glyph}</span><span>${capLabel[dir] || dir} (${kHint})</span>`;
          }
          btn.title = isOpen ? `${dir.toUpperCase()} -> ${info.note}` : `${dir.toUpperCase()} (wall)`;
          if (isOpen) {
            btn.addEventListener('click', () => enqueueMoveCell(entry.neighbor));
            bindHover(btn, entry.neighbor, peekH);
          }
          return btn;
        };

        const vert = document.createElement('div');
        vert.className = 'cube3d-vert-col';
        vert.appendChild(makePrismBtn(vertUpEntry, plane.wPosDir, '▲', 'vert'));
        vert.appendChild(makePrismBtn(vertDownEntry, plane.wNegDir, '▼', 'vert'));

        topRow.appendChild(dial);
        topRow.appendChild(vert);

        const timeRow = document.createElement('div');
        timeRow.className = 'hyper4d-time-row';
        timeRow.appendChild(makePrismBtn(portalNegEntry, plane.hNegDir, '⏪', 'time-btn past', vs.sliceH - 1));
        timeRow.appendChild(makePrismBtn(portalPosEntry, plane.hPosDir, '⏩', 'time-btn future', vs.sliceH + 1));

        el.hyper4dMovePad.appendChild(topRow);
        el.hyper4dMovePad.appendChild(timeRow);
      }

      if (el.hyper4dExitList) {
        el.hyper4dExitList.innerHTML = '';
        state.hyperOpenExits.forEach((entry, idx) => {
          const hotkey = idx + 1;
          const info = prismExitMeta(entry);
          const clsExtra = info.variant === 'open'
            ? (entry.dir === plane.hPosDir ? 'future' : (entry.dir === plane.hNegDir ? 'past' : ''))
            : info.variant;
          const row = document.createElement('button');
          row.type = 'button';
          row.className = `cube3d-exit-row ${clsExtra}`.trim();
          row.disabled = disabled;
          row.innerHTML = `<span class="compass-exit-num">${hotkey}</span><span>${escapeHtml(entry.label)} · ${escapeHtml(info.note)}</span>`;
          row.addEventListener('click', () => enqueueMoveCell(entry.neighbor));
          bindHover(row, entry.neighbor, entry.peekH);
          el.hyper4dExitList.appendChild(row);
        });
      }

      renderHyper4DSlice();
      return;
    }

    if (el.hyper4dMovePad) {
      el.hyper4dMovePad.innerHTML = '';

      const topRow = document.createElement('div');
      topRow.className = 'hyper4d-move-top';

      const cross = document.createElement('div');
      cross.className = 'cube3d-planar-cross';

      const makeSlot = (dir, glyph, extraCls = '', peekH = null) => {
        const entry = byDir[dir];
        const info = classifyExit(entry);
        const variantCls = (extraCls.includes('future') || extraCls.includes('past')) && info.variant === 'open'
          ? `open ${extraCls.includes('future') ? 'future' : 'past'}`
          : info.variant;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cube3d-pad-btn${extraCls ? ` ${extraCls}` : ''} ${variantCls}`;
        btn.disabled = disabled || !entry || !entry.open;
        if (extraCls.includes('vert')) {
          const kHint = dir === plane.wPosDir ? 'E' : 'Q';
          btn.innerHTML = `<span>${glyph}</span><span>${shortLabel[dir]} (${kHint})</span>`;
        } else if (extraCls.includes('time-btn')) {
          const kHint = dir === plane.hPosDir ? 'X' : 'Z';
          btn.innerHTML = `<span>${glyph}</span><span>${capLabel[dir]} (${kHint})</span>`;
        } else {
          btn.textContent = `${glyph} ${shortLabel[dir] || dir}`;
        }
        btn.title = entry && entry.open
          ? `${dir.toUpperCase()} -> ${info.note}`
          : `${dir.toUpperCase()} (wall)`;
        if (entry && entry.open) {
          btn.addEventListener('click', () => enqueueMove(dir));
          bindHover(btn, entry.neighbor, peekH);
        }
        return btn;
      };

      const spacer = () => document.createElement('div');
      cross.appendChild(spacer());
      cross.appendChild(makeSlot(order.up, '↑'));
      cross.appendChild(spacer());
      cross.appendChild(makeSlot(order.left, '←'));
      const center = document.createElement('div');
      center.className = 'cube3d-pad-center';
      center.textContent = plane.label;
      cross.appendChild(center);
      cross.appendChild(makeSlot(order.right, '→'));
      cross.appendChild(spacer());
      cross.appendChild(makeSlot(order.down, '↓'));
      cross.appendChild(spacer());

      const vert = document.createElement('div');
      vert.className = 'cube3d-vert-col';
      vert.appendChild(makeSlot(plane.wPosDir, '▲', 'vert'));
      vert.appendChild(makeSlot(plane.wNegDir, '▼', 'vert'));

      topRow.appendChild(cross);
      topRow.appendChild(vert);

      const timeRow = document.createElement('div');
      timeRow.className = 'hyper4d-time-row';
      timeRow.appendChild(makeSlot(plane.hNegDir, '⏪', 'time-btn past', vs.sliceH - 1));
      timeRow.appendChild(makeSlot(plane.hPosDir, '⏩', 'time-btn future', vs.sliceH + 1));

      el.hyper4dMovePad.appendChild(topRow);
      el.hyper4dMovePad.appendChild(timeRow);
    }

    const dirOrder = [order.up, order.right, order.down, order.left, plane.wPosDir, plane.wNegDir, plane.hPosDir, plane.hNegDir];
    state.hyperOpenExits = dirOrder
      .map((d) => byDir[d])
      .filter((entry) => entry && entry.open);

    if (el.hyper4dExitList) {
      el.hyper4dExitList.innerHTML = '';
      const dirName = {
        north: 'North', east: 'East', south: 'South', west: 'West',
        up: '▲ Up', down: '▼ Down', future: '⏩ Future', past: '⏪ Past',
      };
      state.hyperOpenExits.forEach((entry, idx) => {
        const hotkey = idx + 1;
        const info = classifyExit(entry);
        const clsExtra = info.variant === 'open'
          ? (entry.dir === plane.hPosDir ? 'future' : (entry.dir === plane.hNegDir ? 'past' : ''))
          : info.variant;
        const row = document.createElement('button');
        row.type = 'button';
        row.className = `cube3d-exit-row ${clsExtra}`.trim();
        row.disabled = disabled;
        row.innerHTML = `<span class="compass-exit-num">${hotkey}</span><span>${escapeHtml(dirName[entry.dir])} · ${escapeHtml(info.note)}</span>`;
        row.addEventListener('click', () => enqueueMoveCell(entry.neighbor));
        const peekH = entry.dir === plane.hPosDir ? vs.sliceH + 1 : (entry.dir === plane.hNegDir ? vs.sliceH - 1 : null);
        bindHover(row, entry.neighbor, peekH);
        el.hyper4dExitList.appendChild(row);
      });
    }

    renderHyper4DSlice();
  }

  function updateCube3DToolbar() {
    if (!el.cube3dToolbar) return;
    const cube = isCube3D();
    const wasHidden = el.cube3dToolbar.classList.contains('hidden');
    el.cube3dToolbar.classList.toggle('hidden', !cube);
    if (wasHidden === cube) {
      resizeCanvas();
    }
    if (!cube) return;

    const vs = state.cube3dView;
    const poly3d = isPoly3D();
    const showSliceBar = vs.viewMode === 'walls' || vs.viewMode === 'exploded';
    if (el.cube3dSliceBar) {
      el.cube3dSliceBar.classList.toggle('hidden', !showSliceBar);
    }
    if (el.cube3dAxisGroup) {
      el.cube3dAxisGroup.classList.toggle('hidden', poly3d || vs.viewMode !== 'walls');
    }
    if (el.cube3dWireBar) {
      el.cube3dWireBar.classList.toggle('hidden', vs.viewMode === 'exploded');
    }
    if (el.cube3dExplodeBar) {
      el.cube3dExplodeBar.classList.toggle('hidden', vs.viewMode !== 'exploded');
    }
    if (el.cube3dExplodeSlider && document.activeElement !== el.cube3dExplodeSlider) {
      el.cube3dExplodeSlider.value = String(Math.round((state.cubeExplodeSpacing || 2.15) * 100));
    }
    if (el.cube3dExplodeVal) {
      el.cube3dExplodeVal.textContent = `${(state.cubeExplodeSpacing || 2.15).toFixed(2)}×`;
    }
    const wirePct = Math.round(((vs.wireOpacity != null ? vs.wireOpacity : 0.75)) * 100);
    if (el.cube3dWireOpacity && document.activeElement !== el.cube3dWireOpacity) {
      el.cube3dWireOpacity.value = String(wirePct);
    }
    if (el.cube3dWireVal) {
      el.cube3dWireVal.textContent = `${wirePct}%`;
    }
    const contrastPct = Math.round(((vs.wireContrast != null ? vs.wireContrast : 1.0)) * 100);
    if (el.cube3dWireContrast && document.activeElement !== el.cube3dWireContrast) {
      el.cube3dWireContrast.value = String(contrastPct);
    }
    if (el.cube3dContrastVal) {
      el.cube3dContrastVal.textContent = `${contrastPct}%`;
    }
    for (const btn of el.cube3dModeBtns) {
      btn.classList.toggle('active', btn.dataset.viewMode === vs.viewMode);
    }
    for (const btn of el.cube3dAxisBtns) {
      btn.classList.toggle('active', btn.dataset.axis === vs.sliceAxis);
    }
    const maxIdx = Math.max(0, cubeSliceLimit() - 1);
    clampCubeSliceIndex();
    const axisTag = (vs.sliceAxis || 'z').toUpperCase();
    if (el.cube3dSliceLabel) {
      el.cube3dSliceLabel.textContent = (poly3d || vs.viewMode === 'exploded')
        ? `L ${vs.sliceIndex}/${maxIdx}`
        : `${axisTag} ${vs.sliceIndex}/${maxIdx}`;
    }
    if (el.cube3dSlicePrev) el.cube3dSlicePrev.disabled = vs.sliceIndex <= 0;
    if (el.cube3dSliceNext) el.cube3dSliceNext.disabled = vs.sliceIndex >= maxIdx;
    if (el.cube3dFollowBtn) {
      const hasPlayer = Boolean(state.player && state.player.active);
      el.cube3dFollowBtn.disabled = !hasPlayer;
      el.cube3dFollowBtn.classList.toggle('active', hasPlayer && Boolean(vs.autoFollowSlice));
      el.cube3dFollowBtn.title = hasPlayer ? 'Auto-follow player slice' : 'Spawn player to auto-follow slice';
    }
  }

  function renderCube3DSlice() {
    if (!isCube3D() || !state.player.active || !el.cube3dSliceCanvas || !sliceCtx) return;
    if (!window.MinotaurCube3D || typeof window.MinotaurCube3D.renderSlice2D !== 'function') return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = 196;
    const cssH = 196;
    if (el.cube3dSliceCanvas.width !== Math.round(cssW * dpr) || el.cube3dSliceCanvas.height !== Math.round(cssH * dpr)) {
      el.cube3dSliceCanvas.width = Math.round(cssW * dpr);
      el.cube3dSliceCanvas.height = Math.round(cssH * dpr);
      el.cube3dSliceCanvas.style.width = `${cssW}px`;
      el.cube3dSliceCanvas.style.height = `${cssH}px`;
    }
    sliceCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    window.MinotaurCube3D.renderSlice2D(sliceCtx, cssW, cssH, state, state.cube3dView, getTheme());
  }

  function handleCubeSliceClick(e) {
    if (!isCube3D() || !state.player.active || state.player.solved || state.player.defeated) return;
    if (!window.MinotaurCube3D || typeof window.MinotaurCube3D.hitTestSlice2D !== 'function') return;
    const rect = el.cube3dSliceCanvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const hitCell = window.MinotaurCube3D.hitTestSlice2D(cx, cy, state, state.cube3dView);
    if (hitCell >= 0 && hitCell !== state.player.posCell) {
      enqueueMoveCell(hitCell);
    }
  }

  function updateCube3DPanel() {
    if (!el.cube3dPanel) return;
    const cube = isCube3D();
    const shouldShow = cube && Boolean(state.player.active);
    const wasHidden = el.cube3dPanel.classList.contains('hidden');

    if (cube && !isHyper4D()) {
      el.playerKeyHint.textContent = isPoly3D() ? 'Compass / E/Q / 1–9' : 'WASD / E / Q / 1–6';
    }
    el.cube3dPanel.classList.toggle('hidden', !shouldShow);

    if (wasHidden === shouldShow) {
      resizeCanvas();
    }

    if (!shouldShow) {
      state.cubeOpenExits = [];
      state.cubePanelSig = '';
      return;
    }

    const c3 = state.maze.cube3d;
    const vs = state.cube3dView;
    const poly3d = Boolean(c3.basePoly);
    const layerCells = c3.layerCells || (c3.basePoly && c3.basePoly.cells && c3.basePoly.cells.length) || 1;
    const layerPrefix = 'L';
    const axis = poly3d ? 'z' : (vs.sliceAxis || 'z');
    const sliceLimit = cubeSliceLimit();

    const polyCellLayer3D = (cid) => Math.floor(cid / layerCells);

    const posCellId = state.player.posCell || 0;
    const goalCellId = state.player.goalCell != null ? state.player.goalCell : c3.goalCell;
    const pos3d = poly3d
      ? { x: posCellId % layerCells, y: 0, z: polyCellLayer3D(posCellId) }
      : (state.player.pos3d || (window.MinotaurCube3D
        ? window.MinotaurCube3D.cellToCoord(posCellId, c3.width, c3.height)
        : { x: 0, y: 0, z: 0 }));
    const goal3d = poly3d
      ? { x: goalCellId % layerCells, y: 0, z: polyCellLayer3D(goalCellId) }
      : (state.player.goal3d || (window.MinotaurCube3D
        ? window.MinotaurCube3D.cellToCoord(goalCellId, c3.width, c3.height)
        : { x: 0, y: 0, z: 0 }));

    if (vs.autoFollowSlice) {
      vs.sliceIndex = axis === 'x' ? pos3d.x : (axis === 'y' ? pos3d.y : pos3d.z);
    }
    clampCubeSliceIndex();
    updateCube3DToolbar();

    if (el.cube3dCoordBadge) {
      el.cube3dCoordBadge.textContent = poly3d
        ? `#${pos3d.x} · L${pos3d.z}`
        : `(${pos3d.x}, ${pos3d.y}, ${pos3d.z})`;
    }

    const yawBucket = Math.round((vs.yaw || 0) * 4);
    const pitchBucket = Math.round((vs.pitch || 0) * 4);
    const enemySig = (state.player.enemies || [])
      .filter((e) => e.alive)
      .map((e) => `${e.id}@${e.cell}:${e.hp}`)
      .join(',');
    const potionSig = (state.player.potions || [])
      .filter((p) => !p.collected)
      .map((p) => `${p.id}@${p.cell}`)
      .join(',');
    const sig = `${state.sessionId}|${state.player.posCell}|${axis}:${vs.sliceIndex}|${vs.autoFollowSlice}|y${yawBucket}|p${pitchBucket}|${state.player.moves}|${state.player.solved}|${state.player.defeated}|${enemySig}|${potionSig}`;
    if (sig === state.cubePanelSig) {
      renderCube3DSlice();
      return;
    }
    state.cubePanelSig = sig;

    // 1. Layer strip with colored entity pips
    if (el.cube3dLayerStrip) {
      el.cube3dLayerStrip.innerHTML = '';
      const coordForAxis = (c) => (axis === 'x' ? c.x : (axis === 'y' ? c.y : c.z));
      const pCoord = coordForAxis(pos3d);
      const gCoord = coordForAxis(goal3d);
      const enemyCoords = new Set();
      for (const e of (state.player.enemies || [])) {
        if (!e.alive) continue;
        if (poly3d) {
          enemyCoords.add(polyCellLayer3D(e.cell));
        } else {
          const ec = e.pos3d || (window.MinotaurCube3D
            ? window.MinotaurCube3D.cellToCoord(e.cell, c3.width, c3.height)
            : null);
          if (ec) enemyCoords.add(coordForAxis(ec));
        }
      }
      const potionCoords = new Set();
      for (const p of (state.player.potions || [])) {
        if (p.collected) continue;
        if (poly3d) {
          potionCoords.add(polyCellLayer3D(p.cell));
        } else {
          const pc = p.pos3d || (window.MinotaurCube3D
            ? window.MinotaurCube3D.cellToCoord(p.cell, c3.width, c3.height)
            : null);
          if (pc) potionCoords.add(coordForAxis(pc));
        }
      }

      const startCell3 = (state.player.startCell != null ? state.player.startCell : c3.startCell) || 0;
      const sCoord = poly3d
        ? polyCellLayer3D(startCell3)
        : coordForAxis(state.player.start3d || (window.MinotaurCube3D
          ? window.MinotaurCube3D.cellToCoord(startCell3, c3.width, c3.height)
          : { x: 0, y: 0, z: 0 }));
      const showSolutionPips3 = Boolean(state.showSolution && Array.isArray(c3.optimalCells) && c3.optimalCells.length >= 2);
      const showGoalPip3 = (state.player.active && !state.player.goalHidden) || showSolutionPips3;
      const showStartPip3 = (state.player.active && ((state.player.moves || 0) > 0 || showSolutionPips3)) || showSolutionPips3;

      const prefix = poly3d ? layerPrefix : (axis === 'z' ? 'L' : axis.toUpperCase());
      for (let i = 0; i < sliceLimit; i++) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `cube3d-layer-pill${i === vs.sliceIndex ? ' active' : ''}`;
        pill.textContent = `${prefix}${i}`;
        if (i === pCoord) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip player';
          pip.title = 'Player';
          pill.appendChild(pip);
        }
        if (showStartPip3 && i === sCoord && (!(state.player.active && (state.player.moves || 0) === 0 && i === pCoord))) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip start';
          pip.title = 'Start';
          pill.appendChild(pip);
        }
        if (showGoalPip3 && i === gCoord) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip goal';
          pip.title = 'Goal';
          pill.appendChild(pip);
        }
        if (enemyCoords.has(i)) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip enemy';
          pip.title = 'Enemy';
          pill.appendChild(pip);
        }
        if (potionCoords.has(i)) {
          const pip = document.createElement('span');
          pip.className = 'cube3d-pip potion';
          pip.title = 'Potion';
          pill.appendChild(pip);
        }
        pill.addEventListener('click', () => setCubeSliceIndex(i, true));
        el.cube3dLayerStrip.appendChild(pill);
      }
    }

    // 2. 6-way / prism exits
    if (poly3d) {
      const prismNeighbors3 = (window.MinotaurCube3D && typeof window.MinotaurCube3D.getOpenPrismNeighbors3D === 'function')
        ? window.MinotaurCube3D.getOpenPrismNeighbors3D(state, posCellId, vs)
        : (window.MinotaurCube3D && typeof window.MinotaurCube3D.getOpenMeshNeighbors3D === 'function'
          ? window.MinotaurCube3D.getOpenMeshNeighbors3D(state, posCellId, vs)
          : null);
      const disabled = Boolean(state.player.solved || state.player.defeated);
      const prismExitMeta = (entry) => {
        if (!entry || entry.neighbor < 0) return { variant: 'blocked', note: '' };
        if (entry.neighbor === state.player.goalCell) return { variant: 'goal', note: 'Goal!' };
        const enemy = findLivingPolyEnemy(entry.neighbor);
        if (enemy) {
          const kindName = enemy.kind.charAt(0).toUpperCase() + enemy.kind.slice(1);
          return {
            variant: 'enemy',
            note: state.player.rpgEnabled ? `${kindName} (${enemy.hp}/${enemy.maxHp})` : `${kindName}!`,
          };
        }
        const potion = findUncollectedPolyPotion(entry.neighbor);
        if (potion) return { variant: 'potion', note: `Potion (+${potion.heal})` };
        return { variant: 'open', note: `#${entry.neighbor}` };
      };
      const bindHover = (btn, cellId) => {
        btn.addEventListener('mouseenter', () => {
          vs.hoverTargetCell = cellId;
          renderCubeViews();
        });
        btn.addEventListener('focus', () => {
          vs.hoverTargetCell = cellId;
          renderCubeViews();
        });
        btn.addEventListener('mouseleave', () => {
          if (vs.hoverTargetCell === cellId) {
            vs.hoverTargetCell = -1;
            renderCubeViews();
          }
        });
        btn.addEventListener('blur', () => {
          if (vs.hoverTargetCell === cellId) {
            vs.hoverTargetCell = -1;
            renderCubeViews();
          }
        });
      };
      const arrowSvg = (deg) =>
        `<svg viewBox="0 0 24 24" style="transform: rotate(${deg.toFixed(1)}deg)" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>`;

      const rawPlanar = (prismNeighbors3 && (prismNeighbors3.planar || prismNeighbors3.spatial || prismNeighbors3.all)) || [];
      const planarList = rawPlanar.map((n) => ({
        ...n,
        open: true,
        dir: 'planar',
        label: `Cell #${n.neighbor}`,
      }));
      const upEntry = prismNeighbors3 && prismNeighbors3.up && prismNeighbors3.up.open
        ? { ...prismNeighbors3.up, dir: 'up', label: '▲ Up' }
        : null;
      const downEntry = prismNeighbors3 && prismNeighbors3.down && prismNeighbors3.down.open
        ? { ...prismNeighbors3.down, dir: 'down', label: '▼ Down' }
        : null;

      state.cubeOpenExits = [
        ...planarList,
        ...(upEntry ? [upEntry] : []),
        ...(downEntry ? [downEntry] : []),
      ];

      if (el.cube3dMovePad) {
        el.cube3dMovePad.innerHTML = '';
        const dial = document.createElement('div');
        dial.className = 'prism-compass-dial';
        dial.innerHTML = '<div class="prism-compass-center" aria-hidden="true"></div>';
        const cx = 56;
        const cy = 56;
        const arrowR = 39;

        planarList.forEach((entry, idx) => {
          const hotkey = idx + 1;
          const info = prismExitMeta(entry);
          const ang = entry.screenAngle != null ? entry.screenAngle : (entry.angle || 0);
          const deg = (ang * 180) / Math.PI;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `prism-compass-arrow ${info.variant === 'open' ? '' : info.variant}`.trim();
          btn.style.left = `${cx + arrowR * Math.cos(ang)}px`;
          btn.style.top = `${cy + arrowR * Math.sin(ang)}px`;
          btn.disabled = disabled;
          btn.title = `${hotkey}: ${info.note}`;
          btn.innerHTML = `${arrowSvg(deg)}<span class="prism-compass-hotkey">${hotkey}</span>`;
          btn.addEventListener('click', () => enqueueMoveCell(entry.neighbor));
          bindHover(btn, entry.neighbor);
          dial.appendChild(btn);
        });

        const makeVert = (entry, dir, glyph) => {
          const isOpen = Boolean(entry && entry.open);
          const info = isOpen ? prismExitMeta(entry) : { variant: 'blocked', note: '' };
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `cube3d-pad-btn vert ${info.variant}`;
          btn.disabled = disabled || !isOpen;
          btn.innerHTML = `<span>${glyph}</span><span>${dir === 'up' ? 'Up (E)' : 'Dn (Q)'}</span>`;
          btn.title = isOpen ? `${dir.toUpperCase()} -> ${info.note}` : `${dir.toUpperCase()} (wall)`;
          if (isOpen) {
            btn.addEventListener('click', () => enqueueMoveCell(entry.neighbor));
            bindHover(btn, entry.neighbor);
          }
          return btn;
        };

        const vert = document.createElement('div');
        vert.className = 'cube3d-vert-col';
        vert.appendChild(makeVert(upEntry, 'up', '▲'));
        vert.appendChild(makeVert(downEntry, 'down', '▼'));

        el.cube3dMovePad.appendChild(dial);
        el.cube3dMovePad.appendChild(vert);
      }

      if (el.cube3dExitList) {
        el.cube3dExitList.innerHTML = '';
        state.cubeOpenExits.forEach((entry, idx) => {
          const hotkey = idx + 1;
          const info = prismExitMeta(entry);
          const row = document.createElement('button');
          row.type = 'button';
          row.className = `cube3d-exit-row ${info.variant === 'open' ? '' : info.variant}`.trim();
          row.disabled = disabled;
          row.innerHTML = `<span class="compass-exit-num">${hotkey}</span><span>${escapeHtml(entry.label)} · ${escapeHtml(info.note)}</span>`;
          row.addEventListener('click', () => enqueueMoveCell(entry.neighbor));
          bindHover(row, entry.neighbor);
          el.cube3dExitList.appendChild(row);
        });
      }

      renderCube3DSlice();
      return;
    }

    const neighbors = (window.MinotaurCube3D && typeof window.MinotaurCube3D.getOpenNeighbors3D === 'function' && state.walls3d)
      ? window.MinotaurCube3D.getOpenNeighbors3D(state.walls3d, c3.width, c3.height, c3.depth, state.player.posCell || 0)
      : [];
    const byDir = Object.fromEntries(neighbors.map((n) => [n.dir, n]));
    const disabled = Boolean(state.player.solved || state.player.defeated);

    const classifyExit = (entry) => {
      if (!entry || !entry.open) return { variant: 'blocked', note: '' };
      if (entry.neighbor === state.player.goalCell) return { variant: 'goal', note: 'Goal!' };
      const enemy = findLivingPolyEnemy(entry.neighbor);
      if (enemy) {
        const kindName = enemy.kind.charAt(0).toUpperCase() + enemy.kind.slice(1);
        return {
          variant: 'enemy',
          note: state.player.rpgEnabled ? `${kindName} (${enemy.hp}/${enemy.maxHp})` : `${kindName}!`,
        };
      }
      const potion = findUncollectedPolyPotion(entry.neighbor);
      if (potion) return { variant: 'potion', note: `Potion (+${potion.heal})` };
      return { variant: 'open', note: `(${entry.x},${entry.y},${entry.z})` };
    };

    const bindHover = (btn, cellId) => {
      btn.addEventListener('mouseenter', () => {
        vs.hoverTargetCell = cellId;
        renderCubeViews();
      });
      btn.addEventListener('focus', () => {
        vs.hoverTargetCell = cellId;
        renderCubeViews();
      });
      btn.addEventListener('mouseleave', () => {
        if (vs.hoverTargetCell === cellId) {
          vs.hoverTargetCell = -1;
          renderCubeViews();
        }
      });
      btn.addEventListener('blur', () => {
        if (vs.hoverTargetCell === cellId) {
          vs.hoverTargetCell = -1;
          renderCubeViews();
        }
      });
    };

    const order = (window.MinotaurCube3D && typeof window.MinotaurCube3D.getPlanarButtonOrder === 'function')
      ? window.MinotaurCube3D.getPlanarButtonOrder(vs)
      : { up: 'north', right: 'east', down: 'south', left: 'west' };

    const shortLabel = { north: 'N', east: 'E', south: 'S', west: 'W', up: '▲ Up', down: '▼ Dn' };

    if (el.cube3dMovePad) {
      el.cube3dMovePad.innerHTML = '';
      const cross = document.createElement('div');
      cross.className = 'cube3d-planar-cross';

      const makeSlot = (dir, glyph, isVert = false) => {
        const entry = byDir[dir];
        const info = classifyExit(entry);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cube3d-pad-btn${isVert ? ' vert' : ''} ${info.variant}`;
        btn.disabled = disabled || !entry || !entry.open;
        if (isVert) {
          btn.innerHTML = `<span>${glyph}</span><span>${dir === 'up' ? 'Up (E)' : 'Dn (Q)'}</span>`;
        } else {
          btn.textContent = `${glyph} ${shortLabel[dir] || dir}`;
        }
        btn.title = entry && entry.open
          ? `${dir.toUpperCase()} -> ${info.note || `(${entry.x},${entry.y},${entry.z})`}`
          : `${dir.toUpperCase()} (wall)`;
        if (entry && entry.open) {
          btn.addEventListener('click', () => enqueueMove(dir));
          bindHover(btn, entry.neighbor);
        }
        return btn;
      };

      const spacer = () => document.createElement('div');

      cross.appendChild(spacer());
      cross.appendChild(makeSlot(order.up, '↑'));
      cross.appendChild(spacer());
      cross.appendChild(makeSlot(order.left, '←'));
      const center = document.createElement('div');
      center.className = 'cube3d-pad-center';
      center.textContent = '3D';
      cross.appendChild(center);
      cross.appendChild(makeSlot(order.right, '→'));
      cross.appendChild(spacer());
      cross.appendChild(makeSlot(order.down, '↓'));
      cross.appendChild(spacer());

      const vert = document.createElement('div');
      vert.className = 'cube3d-vert-col';
      vert.appendChild(makeSlot('up', '▲', true));
      vert.appendChild(makeSlot('down', '▼', true));

      el.cube3dMovePad.appendChild(cross);
      el.cube3dMovePad.appendChild(vert);
    }

    const dirOrder = [order.up, order.right, order.down, order.left, 'up', 'down'];
    state.cubeOpenExits = dirOrder
      .map((d) => byDir[d])
      .filter((entry) => entry && entry.open);

    if (el.cube3dExitList) {
      el.cube3dExitList.innerHTML = '';
      const dirName = { north: 'North', east: 'East', south: 'South', west: 'West', up: '▲ Up', down: '▼ Down' };
      state.cubeOpenExits.forEach((entry, idx) => {
        const hotkey = idx + 1;
        const info = classifyExit(entry);
        const row = document.createElement('button');
        row.type = 'button';
        row.className = `cube3d-exit-row ${info.variant === 'open' ? '' : info.variant}`.trim();
        row.disabled = disabled;
        row.innerHTML = `<span class="compass-exit-num">${hotkey}</span><span>${escapeHtml(dirName[entry.dir])} · ${escapeHtml(info.note)}</span>`;
        row.addEventListener('click', () => enqueueMoveCell(entry.neighbor));
        bindHover(row, entry.neighbor);
        el.cube3dExitList.appendChild(row);
      });
    }

    renderCube3DSlice();
  }

  function updateCompass() {
    const hyper = isHyper4D();
    const cube = isCube3D();
    const isPoly = !hyper && !cube && Boolean(state.maze && state.maze.poly);
    const shouldShow = isPoly && Boolean(state.player.active);
    const wasHidden = el.polyCompassPanel.classList.contains('hidden');

    if (!cube && !hyper) {
      el.playerKeyHint.textContent = isPoly ? 'Compass / 1–6' : 'Arrow Keys';
    }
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
      rowBtn.innerHTML = `<span class="compass-exit-num">${hotkey}</span><span>${escapeHtml(labelText)}</span>`;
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

  function chalkKeyForSquare(x, y) {
    return `${x},${y}`;
  }

  function chalkKeyForCell(cellId) {
    return `c:${cellId}`;
  }

  function toggleChalkAtCurrent() {
    if (!state.player.active) return;
    if (state.maze && state.maze.poly) {
      const k = chalkKeyForCell(state.player.posCell || 0);
      if (state.chalkCells.has(k)) state.chalkCells.delete(k);
      else state.chalkCells.add(k);
      render();
    } else if (!isCube3D() && !isHyper4D() && state.player.pos) {
      const k = chalkKeyForSquare(state.player.pos.x, state.player.pos.y);
      if (state.chalkCells.has(k)) state.chalkCells.delete(k);
      else state.chalkCells.add(k);
      render();
    }
  }

  function handleCanvasContextMenu(e) {
    if (!state.maze || !state.player.active || isCube3D() || isHyper4D()) return;
    e.preventDefault();
    const rect = el.canvas.getBoundingClientRect();
    if (state.maze.poly) {
      if (!state.polyTransform) return;
      const { scale, offX, offY } = state.polyTransform;
      const gx = (e.clientX - rect.left - offX) / scale;
      const gy = (e.clientY - rect.top - offY) / scale;
      for (const c of state.maze.poly.cells) {
        if (pointInPolygon(gx, gy, c.vertices)) {
          const k = chalkKeyForCell(c.id);
          if (state.chalkCells.has(k)) state.chalkCells.delete(k);
          else state.chalkCells.add(k);
          render();
          break;
        }
      }
      return;
    }
    const w = state.maze.width;
    const h = state.maze.height;
    const playScale = state.player.playScale || 1;
    const cellPx = rect.width / w;
    const playCellPx = cellPx / playScale;
    const px = Math.floor((e.clientX - rect.left) / playCellPx);
    const py = Math.floor((e.clientY - rect.top) / playCellPx);
    if (px >= 0 && px < w * playScale && py >= 0 && py < h * playScale) {
      const k = chalkKeyForSquare(px, py);
      if (state.chalkCells.has(k)) state.chalkCells.delete(k);
      else state.chalkCells.add(k);
      render();
    }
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

    const hyper = isHyper4D();
    const cube = isCube3D();
    const isPoly = !hyper && !cube && Boolean(state.maze.poly);
    const dimLabel = hyper
      ? `${state.maze.hyper4d.width}×${state.maze.hyper4d.height}×${state.maze.hyper4d.depth}×${state.maze.hyper4d.sizeT}`
      : (cube
        ? `${state.maze.cube3d.width}×${state.maze.cube3d.height}×${state.maze.cube3d.depth}`
        : (isPoly && state.maze.topology === 'polar'
          ? `${state.maze.width} rings`
          : `${state.maze.width}×${state.maze.height}`));
    const topoLabel = (hyper || cube || isPoly) ? ` • ${state.maze.topology}` : '';
    const chaosLabel = state.zoneVisuals
      ? ` • ${state.zoneVisuals.layout === 'patchwork' ? 'Patchwork' : 'Voronoi'} (${state.zoneVisuals.zoneCount} zones)`
      : '';
    const seedSuffix = el.copySeedBtn ? '' : ` • Seed ${state.maze.seed}`;
    el.statusTitle.textContent = `${state.maze.algorithm.name} (${dimLabel}${topoLabel}${chaosLabel}${seedSuffix})`;

    if (state.player.active) {
      if (state.player.solved) {
        el.statusPill.textContent = 'Solved!';
        el.statusPill.className = 'status-pill done';
      } else if (state.player.timedOut) {
        el.statusPill.textContent = 'Time Up';
        el.statusPill.className = 'status-pill defeated';
      } else if (state.player.defeated) {
        el.statusPill.textContent = 'Defeated';
        el.statusPill.className = 'status-pill defeated';
      } else {
        el.statusPill.textContent = 'Player Active';
        el.statusPill.className = 'status-pill playing';
      }
      el.spawnBtn.textContent = 'Respawn';
      el.playerHud.classList.remove('hidden');
      if (hyper) {
        const p4 = hyperPlayerCoord();
        el.hudPos.textContent = `(${p4.x}, ${p4.y}, ${p4.z}, T${p4.t})`;
      } else if (cube) {
        const p3 = state.player.pos3d || (window.MinotaurCube3D
          ? window.MinotaurCube3D.cellToCoord(state.player.posCell || 0, state.maze.cube3d.width, state.maze.cube3d.height)
          : { x: 0, y: 0, z: 0 });
        el.hudPos.textContent = `(${p3.x}, ${p3.y}, ${p3.z})`;
      } else {
        el.hudPos.textContent = isPoly
          ? `#${state.player.posCell}`
          : `(${state.player.pos.x}, ${state.player.pos.y})`;
      }
      el.hudMoves.textContent = String(state.player.moves);
      const optimalSteps = state.player.optimalMoves != null
        ? state.player.optimalMoves
        : Math.max(0, (state.maze.optimalPath?.length || 1) - 1);
      el.hudOptimal.textContent = String(optimalSteps);
      if (state.player.firstMoveClock && !state.player.timerStarted) {
        el.hudTime.textContent = 'Ready';
      } else {
        el.hudTime.textContent = `${(currentLiveElapsedMs() / 1000).toFixed(1)}s`;
      }
      if (window.MinotaurGameUI && typeof window.MinotaurGameUI.updatePuzzleHud === 'function') {
        window.MinotaurGameUI.updatePuzzleHud(state, currentLiveElapsedMs());
      }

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
      if (window.MinotaurGameUI && typeof window.MinotaurGameUI.updatePuzzleHud === 'function') {
        window.MinotaurGameUI.updatePuzzleHud(state, 0);
      }
      const vitalsWasHidden = el.viewportVitals.classList.contains('hidden');
      el.viewportVitals.classList.add('hidden');
      if (!vitalsWasHidden) resizeCanvas();
      el.statusPill.textContent = 'Completed Maze';
      el.statusPill.className = 'status-pill done';
      el.spawnBtn.textContent = 'Spawn Player';
      el.playerHud.classList.add('hidden');
    } else if (state.isPlaying) {
      if (window.MinotaurGameUI && typeof window.MinotaurGameUI.updatePuzzleHud === 'function') {
        window.MinotaurGameUI.updatePuzzleHud(state, 0);
      }
      const vitalsWasHidden = el.viewportVitals.classList.contains('hidden');
      el.viewportVitals.classList.add('hidden');
      if (!vitalsWasHidden) resizeCanvas();
      el.statusPill.textContent = 'Generating…';
      el.statusPill.className = 'status-pill';
      el.spawnBtn.textContent = 'Spawn Player';
      el.playerHud.classList.add('hidden');
    } else {
      if (window.MinotaurGameUI && typeof window.MinotaurGameUI.updatePuzzleHud === 'function') {
        window.MinotaurGameUI.updatePuzzleHud(state, 0);
      }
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
        if (hyper) {
          const g4 = state.player.goal4d || (window.MinotaurHyper4D && typeof window.MinotaurHyper4D.cellToCoord === 'function'
            ? window.MinotaurHyper4D.cellToCoord(state.player.goalCell || 0, state.maze.hyper4d.width, state.maze.hyper4d.height, state.maze.hyper4d.depth)
            : { x: 0, y: 0, z: 0, t: 0 });
          el.narrationText.textContent = `Reached goal (${g4.x}, ${g4.y}, ${g4.z}, T${g4.t}) in ${state.player.moves} moves!`;
        } else if (cube) {
          const g3 = state.player.goal3d || (window.MinotaurCube3D
            ? window.MinotaurCube3D.cellToCoord(state.player.goalCell || 0, state.maze.cube3d.width, state.maze.cube3d.height)
            : { x: 0, y: 0, z: 0 });
          el.narrationText.textContent = `Reached goal (${g3.x}, ${g3.y}, ${g3.z}) in ${state.player.moves} moves!`;
        } else if (state.player.goal) {
          el.narrationText.textContent = `Reached goal (${state.player.goal.x}, ${state.player.goal.y}) in ${state.player.moves} moves!`;
        } else {
          el.narrationText.textContent = `Reached goal in ${state.player.moves} moves!`;
        }
      } else if (hyper) {
        el.narrationText.textContent = 'Drag to orbit, scroll to zoom. Arrows/WASD planar, E/Q Up/Down, X/Z Future/Past, V mode.';
      } else if (cube) {
        el.narrationText.textContent = 'Drag to orbit, scroll to zoom. Arrows/WASD move planar, E/Q move Up/Down, V cycles view mode.';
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

    updateHudTelemetry();
    syncPlayStripVisibility();
    updateQuickBars();
    updateCompass();
    updateCube3DToolbar();
    updateCube3DPanel();
    updateHyper4DToolbar();
    updateHyper4DPanel();
  }

  // --- HiDPI Canvas Rendering ---

  function resizeCanvas() {
    if (!state.maze) return;
    const rect = el.canvasContainer.getBoundingClientRect();
    const ssActive = Boolean(window.MinotaurScreensaver && window.MinotaurScreensaver.isActive());
    const focus = Boolean(state.ui && state.ui.focusMode);
    let padTop = ssActive ? 14 : (focus ? 52 : 60);
    let padBottom = ssActive ? 14 : (focus ? 64 : 64);
    const padSide = ssActive ? 14 : (focus ? 16 : 28);
    if (!focus && !ssActive) {
      const hasPlayStrip = el.hudPlayStrip && !el.hudPlayStrip.classList.contains('hidden');
      if (hasPlayStrip) padTop += 48;
      const has3dBar = el.cube3dToolbar && !el.cube3dToolbar.classList.contains('hidden');
      const has4dBar = el.hyper4dToolbar && !el.hyper4dToolbar.classList.contains('hidden');
      if (has3dBar || has4dBar) padTop += 46;
      const hasMorphBar = el.hyper4dMorphBar && !el.hyper4dMorphBar.classList.contains('hidden');
      const hasZoneLegend = el.zoneLegend && !el.zoneLegend.classList.contains('hidden');
      if (hasMorphBar) padBottom += 46;
      if (hasZoneLegend) padBottom += 34;
    }
    const availW = Math.max(200, rect.width - padSide * 2);
    const availH = Math.max(200, rect.height - padTop - padBottom);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let cssW;
    let cssH;
    if (isCube3D() || isHyper4D()) {
      cssW = Math.max(240, Math.floor(availW));
      cssH = Math.max(240, Math.floor(availH));
    } else if (state.maze.poly) {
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
    if (isHyper4D()) {
      const hasState = isPoly4D() ? Boolean(state.edgeOpen) : Boolean(state.walls4d);
      if (!hasState || !window.MinotaurHyper4D || typeof window.MinotaurHyper4D.renderMain4D !== 'function') return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = el.canvas.width / dpr;
      const cssH = el.canvas.height / dpr;
      window.MinotaurHyper4D.renderMain4D(ctx, cssW, cssH, state, state.hyper4dView, getTheme());
      return;
    }
    if (isCube3D()) {
      const hasState = isPoly3D() ? Boolean(state.edgeOpen) : Boolean(state.walls3d);
      if (!hasState || !window.MinotaurCube3D || typeof window.MinotaurCube3D.renderMain3D !== 'function') return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = el.canvas.width / dpr;
      const cssH = el.canvas.height / dpr;
      window.MinotaurCube3D.renderMain3D(ctx, cssW, cssH, state, state.cube3dView, getTheme());
      return;
    }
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

    // 1. Cell fills (algorithm states, optional distance heatmap, or Chaos algorithm zones)
    const maxDist = Math.max(1, state.maze.maxDistance || 1);
    const hasZoneOverlay = Boolean(state.zoneVisuals && state.showZones && state.maze.cellZones);
    const focusZoneAlgo = state.hoverZoneAlgo || state.pinnedZoneAlgo;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (done && state.showHeatmap) {
          const dist = state.maze.distances[idx];
          const t = dist >= 0 ? dist / maxDist : 0;
          const hue = 215 - t * 185; // Cool blue near Start -> warm amber/coral near Goal
          const light = theme.isLight ? (78 - t * 22) : (22 + t * 24);
          ctx.fillStyle = `hsl(${hue}, 72%, ${light}%)`;
          ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
        } else {
          const cs = state.cellStates[idx];
          ctx.fillStyle = stateColors[cs] || stateColors[STATE_UNVISITED];
          ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);

          if (hasZoneOverlay) {
            const zId = state.maze.cellZones[idx];
            const zInfo = state.maze.zones[zId];
            const rgb = zInfo ? state.zoneVisuals.colorByAlgo[zInfo.algorithmId] : null;
            if (rgb) {
              let alpha = 0;
              if (focusZoneAlgo) {
                alpha = zInfo.algorithmId === focusZoneAlgo
                  ? (theme.isLight ? 0.42 : 0.48)
                  : 0.06;
              } else if (!done) {
                if (cs === STATE_UNVISITED) {
                  alpha = theme.isLight ? 0.09 : 0.11;
                } else if (cs === STATE_VISITED || cs === STATE_FINALIZED) {
                  alpha = theme.isLight ? 0.24 : 0.27;
                }
              } else {
                alpha = theme.isLight ? 0.24 : 0.28;
              }
              if (alpha > 0) {
                ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
                ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
              }
            }
          }
        }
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
    const showSolutionPreview = Boolean(done && state.showSolution && state.maze.optimalPath && state.maze.optimalPath.length > 1);
    if (showSolutionPreview) {
      drawSolutionPath2D(ctx, () => {
        state.maze.optimalPath.forEach((p, i) => {
          const px = (p.x + 0.5) * cell;
          const py = (p.y + 0.5) * cell;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
      }, Math.max(2.0, Math.min(6.0, cell * 0.18)), theme.isLight);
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

    // 6. Start & Goal markers (STRICT: shown when spawned, OR when previewing solution path; no spoilers before spawn!)
    if (state.player.active || showSolutionPreview) {
      const s = state.player.active ? state.player.start : state.maze.start;
      const g = state.player.active ? state.player.goal : state.maze.goal;
      const mCell = state.player.active ? playCell : cell;
      const atStart = state.player.active && s && state.player.pos &&
        state.player.pos.x === s.x && state.player.pos.y === s.y;
      const showStart = Boolean(s) && (state.player.active
        ? (((state.player.moves || 0) > 0 || showSolutionPreview) && !atStart)
        : showSolutionPreview);
      const showGoal = Boolean(g) && (state.player.active
        ? !state.player.goalHidden
        : showSolutionPreview);

      if (showStart) {
        drawStartMarker2D(
          ctx,
          (s.x + 0.5) * mCell,
          (s.y + 0.5) * mCell,
          Math.max(4, mCell * 0.28),
          theme.isLight,
          state.player.active ? 0.82 : 0.96
        );
      }

      if (showGoal) {
        const goalLocked = Boolean(
          state.player.active &&
          Array.isArray(state.player.waystones) &&
          state.player.waystones.some((ws) => !ws.collected)
        );
        drawGoalMarker2D(
          ctx,
          (g.x + 0.5) * mCell,
          (g.y + 0.5) * mCell,
          Math.max(4.5, mCell * 0.34),
          goalLocked,
          theme.isLight,
          1.0
        );
      }
    }

    // 6a. Route comparison optimal tour overlay (emerald)
    if (
      state.compareRoute &&
      state.player.active &&
      state.player.summary &&
      Array.isArray(state.player.summary.optimalTourPath) &&
      state.player.summary.optimalTourPath.length > 1
    ) {
      ctx.save();
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.88)';
      ctx.lineWidth = Math.max(2, playCell * 0.2);
      ctx.setLineDash([Math.max(4, playCell * 0.35), Math.max(3, playCell * 0.2)]);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.player.summary.optimalTourPath.forEach((p, i) => {
        const px = (p.x + 0.5) * playCell;
        const py = (p.y + 0.5) * playCell;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 6b. Chalk marks (manual breadcrumb markers toggled by M or right-click)
    if (state.player.active && state.chalkCells && state.chalkCells.size > 0) {
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(71, 85, 105, 0.65)' : 'rgba(226, 232, 240, 0.62)';
      ctx.fillStyle = theme.isLight ? 'rgba(148, 163, 184, 0.22)' : 'rgba(226, 232, 240, 0.14)';
      ctx.lineWidth = Math.max(1.1, playCell * 0.08);
      ctx.setLineDash([2.5, 2]);
      const cr = Math.max(3, playCell * 0.24);
      for (const k of state.chalkCells) {
        if (k.startsWith('c:')) continue;
        const parts = k.split(',');
        const cx = (parseInt(parts[0], 10) + 0.5) * playCell;
        const cy = (parseInt(parts[1], 10) + 0.5) * playCell;
        ctx.beginPath();
        ctx.moveTo(cx, cy - cr);
        ctx.lineTo(cx + cr, cy);
        ctx.lineTo(cx, cy + cr);
        ctx.lineTo(cx - cr, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6c. Lantern Fog-of-War overlay (computed before waystones/ghost)
    const fogActive = Boolean(state.player.active && state.player.fogRadius > 0 && !state.player.solved);
    const visSet = fogActive ? new Set(state.player.visibleCells || []) : null;
    const revSet = fogActive ? new Set(state.player.revealedCells || []) : null;
    const logicalIdx = (px, py) => {
      const lx = Math.floor(px / playScale);
      const ly = Math.floor(py / playScale);
      return ly * w + lx;
    };

    // 6d. Waystones (cyan/violet glowing diamond crystals; hidden under unrevealed fog)
    if (state.player.active && Array.isArray(state.player.waystones)) {
      for (const ws of state.player.waystones) {
        if (ws.collected || !ws.pos) continue;
        if (fogActive && !revSet.has(logicalIdx(ws.pos.x, ws.pos.y))) continue;
        const wx = (ws.pos.x + 0.5) * playCell;
        const wy = (ws.pos.y + 0.5) * playCell;
        const wr = Math.max(4, playCell * 0.3);
        ctx.save();
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(wx, wy - wr);
        ctx.lineTo(wx + wr * 0.85, wy);
        ctx.lineTo(wx, wy + wr);
        ctx.lineTo(wx - wr * 0.85, wy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = Math.max(1.1, playCell * 0.08);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6e. Echo Pulse hint halo & next-step ring
    if (state.player.active && state.echoHint && performance.now() < state.echoHint.untilMs) {
      const px = (state.player.pos.x + 0.5) * playCell;
      const py = (state.player.pos.y + 0.5) * playCell;
      const life = Math.max(0, 1 - (state.echoHint.untilMs - performance.now()) / 2600);
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - life) * 0.72})`;
      ctx.lineWidth = Math.max(1.5, playCell * 0.12);
      ctx.beginPath();
      ctx.arc(px, py, playCell * (0.6 + life * 2.2), 0, Math.PI * 2);
      ctx.stroke();
      if (state.echoHint.nextPos) {
        const hx = (state.echoHint.nextPos.x + 0.5) * playCell;
        const hy = (state.echoHint.nextPos.y + 0.5) * playCell;
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = Math.max(2, playCell * 0.12);
        ctx.beginPath();
        ctx.arc(hx, hy, Math.max(5, playCell * 0.34), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6f. Ghost Pacer Orb
    if (state.player.active && state.showGhost && state.ghostPos && state.ghostPos.x != null && state.ghostPos.y != null) {
      const gpx = (state.ghostPos.x + 0.5) * playCell;
      const gpy = (state.ghostPos.y + 0.5) * playCell;
      ctx.save();
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 10;
      ctx.fillStyle = 'rgba(192, 132, 252, 0.65)';
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(gpx, gpy, Math.max(4, playCell * 0.26), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 6g. Render fog veil over unrevealed & dimmed cells
    if (fogActive) {
      const unrevFill = theme.isLight ? 'rgba(222, 212, 194, 0.94)' : 'rgba(10, 12, 18, 0.90)';
      const dimFill = theme.isLight ? 'rgba(222, 212, 194, 0.42)' : 'rgba(10, 12, 18, 0.46)';
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const cid = y * w + x;
          if (visSet.has(cid)) continue;
          ctx.fillStyle = revSet.has(cid) ? dimFill : unrevFill;
          ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
        }
      }
    }

    // 7. Crisp maze walls
    ctx.strokeStyle = theme.wall;
    ctx.lineWidth = Math.max(1.0, Math.min(2.5, cell * 0.12));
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

    // 7a. Chaos inter-zone boundary preview (during generation) & bridge thresholds (completed)
    if (hasZoneOverlay) {
      const cz = state.maze.cellZones;
      ctx.save();
      ctx.lineCap = 'butt';
      if (!done) {
        ctx.strokeStyle = theme.isLight ? 'rgba(35, 30, 24, 0.30)' : 'rgba(255, 255, 255, 0.26)';
        ctx.lineWidth = Math.max(1, cell * 0.06);
        ctx.setLineDash([Math.max(3, cell * 0.18), Math.max(2, cell * 0.14)]);
        ctx.beginPath();
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const z0 = cz[y * w + x];
            if (x + 1 < w && cz[y * w + x + 1] !== z0) {
              const bx = (x + 1) * cell;
              ctx.moveTo(bx, y * cell);
              ctx.lineTo(bx, (y + 1) * cell);
            }
            if (y + 1 < h && cz[(y + 1) * w + x] !== z0) {
              const by = (y + 1) * cell;
              ctx.moveTo(x * cell, by);
              ctx.lineTo((x + 1) * cell, by);
            }
          }
        }
        ctx.stroke();
      } else {
        // Highlight open bridge doorways connecting different zones.
        ctx.strokeStyle = theme.active;
        ctx.lineWidth = Math.max(1.4, cell * 0.085);
        ctx.setLineDash([Math.max(2.5, cell * 0.16), Math.max(2, cell * 0.14)]);
        ctx.beginPath();
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const z0 = cz[idx];
            const mask = state.walls[idx];
            if (x + 1 < w && cz[idx + 1] !== z0 && !(mask & WALL_EAST)) {
              const bx = (x + 1) * cell;
              ctx.moveTo(bx, y * cell + 2);
              ctx.lineTo(bx, (y + 1) * cell - 2);
            }
            if (y + 1 < h && cz[idx + w] !== z0 && !(mask & WALL_SOUTH)) {
              const by = (y + 1) * cell;
              ctx.moveTo(x * cell + 2, by);
              ctx.lineTo((x + 1) * cell - 2, by);
            }
          }
        }
        ctx.stroke();
      }

      // Spotlight outline when hovering or pinning an algorithm in the zone legend.
      if (focusZoneAlgo && state.zoneVisuals.colorByAlgo[focusZoneAlgo]) {
        const [r, g, b] = state.zoneVisuals.colorByAlgo[focusZoneAlgo];
        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.95)`;
        ctx.lineWidth = Math.max(2, cell * 0.11);
        ctx.beginPath();
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const aAlgo = state.maze.zones[cz[y * w + x]]?.algorithmId;
            if (x + 1 < w) {
              const bAlgo = state.maze.zones[cz[y * w + x + 1]]?.algorithmId;
              if ((aAlgo === focusZoneAlgo) !== (bAlgo === focusZoneAlgo)) {
                const bx = (x + 1) * cell;
                ctx.moveTo(bx, y * cell);
                ctx.lineTo(bx, (y + 1) * cell);
              }
            }
            if (y + 1 < h) {
              const bAlgo = state.maze.zones[cz[(y + 1) * w + x]]?.algorithmId;
              if ((aAlgo === focusZoneAlgo) !== (bAlgo === focusZoneAlgo)) {
                const by = (y + 1) * cell;
                ctx.moveTo(x * cell, by);
                ctx.lineTo((x + 1) * cell, by);
              }
            }
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    }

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

    // 7d. Crumbling Thread sealed cells
    if (state.player.active && Array.isArray(state.player.sealedCells) && state.player.sealedCells.length > 0) {
      ctx.save();
      ctx.fillStyle = theme.isLight ? 'rgba(71, 85, 105, 0.55)' : 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
      ctx.lineWidth = Math.max(1, playCell * 0.06);
      for (const idx of state.player.sealedCells) {
        const sx = (idx % playW) * playCell;
        const sy = Math.floor(idx / playW) * playCell;
        ctx.fillRect(sx + 1, sy + 1, playCell - 2, playCell - 2);
        ctx.beginPath();
        ctx.moveTo(sx + 3, sy + 3);
        ctx.lineTo(sx + playCell - 3, sy + playCell - 3);
        ctx.moveTo(sx + playCell - 3, sy + 3);
        ctx.lineTo(sx + 3, sy + playCell - 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8. Tiered pursuit enemies (Scout, Brute, Stalker, Guardian boss)
    if (state.player.active && state.player.enemies && state.player.enemies.length > 0) {
      for (const enemy of state.player.enemies) {
        if (!enemy.alive) continue;

        let fill = '#ef4444';
        let stroke = '#fecaca';
        let padFactor = 0.18;
        let lineFactor = 0.08;

        if (enemy.kind === 'guardian') {
          fill = '#991b1b';
          stroke = '#fbbf24';
          padFactor = 0.05;
          lineFactor = 0.13;
        } else if (enemy.kind === 'brute') {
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

        // Guardian charge telegraph glow
        if (enemy.kind === 'guardian' && enemy.chargeReady) {
          ctx.save();
          ctx.shadowColor = '#f97316';
          ctx.shadowBlur = 14;
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = Math.max(2, playCell * 0.12);
          ctx.strokeRect(ex - 2, ey - 2, ew + 4, ew + 4);
          ctx.restore();
        }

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

        // Horned crown emblem for Guardian boss
        if (enemy.kind === 'guardian') {
          ctx.save();
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.moveTo(ex + ew * 0.18, ey + ew * 0.18);
          ctx.lineTo(ex + ew * 0.08, ey - ew * 0.14);
          ctx.lineTo(ex + ew * 0.36, ey + ew * 0.06);
          ctx.lineTo(ex + ew * 0.50, ey - ew * 0.18);
          ctx.lineTo(ex + ew * 0.64, ey + ew * 0.06);
          ctx.lineTo(ex + ew * 0.92, ey - ew * 0.14);
          ctx.lineTo(ex + ew * 0.82, ey + ew * 0.18);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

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

    if (window.MinotaurFX && typeof window.MinotaurFX.render === 'function' && window.MinotaurFX.hasActive() && el.canvas) {
      const dpr = window.devicePixelRatio || 1;
      window.MinotaurFX.render(ctx, el.canvas.width / dpr, el.canvas.height / dpr, performance.now());
    }
    if (el.touchSpatialPad) {
      el.touchSpatialPad.classList.add('hidden');
    }
  }

  function drawSolutionPath2D(ctx, drawPathFn, lineWidth, isLight) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    drawPathFn();
    ctx.strokeStyle = isLight ? 'rgba(4, 120, 87, 0.10)' : 'rgba(16, 185, 129, 0.12)';
    ctx.lineWidth = lineWidth * 1.48;
    ctx.stroke();
    ctx.strokeStyle = isLight ? 'rgba(4, 120, 87, 0.88)' : 'rgba(52, 211, 153, 0.88)';
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    ctx.restore();
  }

  function drawStartMarker2D(ctx, x, y, r, isLight, alpha) {
    const a = alpha == null ? 1 : Math.max(0, Math.min(1, alpha));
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
    ctx.lineWidth = Math.max(1.4, Math.min(2.4, r * 0.24));
    ctx.stroke();
    if (r >= 8) {
      const tickOut = r + r * 0.22;
      const tickIn = r * 0.92;
      ctx.save();
      ctx.globalAlpha *= 0.55;
      ctx.lineWidth = Math.max(1.0, Math.min(1.5, r * 0.12));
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
    const a = alpha == null ? 1 : Math.max(0, Math.min(1, alpha));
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
      ctx.lineWidth = Math.max(1.3, Math.min(1.9, r * 0.18));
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
      ctx.lineWidth = Math.max(1.2, Math.min(1.9, r * 0.18));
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

    // 1. Fill polygon cells with algorithm state, optional BFS distance heatmap, or Chaos algorithm zones.
    const maxDist = Math.max(1, state.maze.maxDistance || 1);
    const hasZoneOverlay = Boolean(state.zoneVisuals && state.showZones && state.maze.cellZones);
    const focusZoneAlgo = state.hoverZoneAlgo || state.pinnedZoneAlgo;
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

      const isHl = Boolean(hlSet && hlSet.has(c.id));
      const isAct = !done && state.activeCell === c.id;
      const cs = state.cellStates[c.id];

      if (done && state.showHeatmap) {
        const dist = pm.cellDistances[c.id];
        const t = dist >= 0 ? dist / maxDist : 0;
        const light = theme.isLight ? (78 - t * 22) : (22 + t * 24);
        ctx.fillStyle = `hsl(${215 - t * 185}, 72%, ${light}%)`;
        ctx.fill();
      } else if (isHl) {
        ctx.fillStyle = state.lastStepKind === 'erase_loop'
          ? theme.highlightPolyErase
          : theme.highlightPolyHunt;
        ctx.fill();
      } else if (isAct) {
        ctx.fillStyle = state.lastStepKind === 'erase_loop' ? theme.erase : theme.active;
        ctx.fill();
      } else {
        ctx.fillStyle = stateColors[cs] || stateColors[STATE_UNVISITED];
        ctx.fill();

        if (hasZoneOverlay) {
          const zId = state.maze.cellZones[c.id];
          const zInfo = state.maze.zones[zId];
          const rgb = zInfo ? state.zoneVisuals.colorByAlgo[zInfo.algorithmId] : null;
          if (rgb) {
            let alpha = 0;
            if (focusZoneAlgo) {
              alpha = zInfo.algorithmId === focusZoneAlgo
                ? (theme.isLight ? 0.42 : 0.48)
                : 0.06;
            } else if (!done) {
              if (cs === STATE_UNVISITED) {
                alpha = theme.isLight ? 0.09 : 0.11;
              } else if (cs === STATE_VISITED || cs === STATE_FINALIZED) {
                alpha = theme.isLight ? 0.24 : 0.27;
              }
            } else {
              alpha = theme.isLight ? 0.24 : 0.28;
            }
            if (alpha > 0) {
              ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
              ctx.fill();
            }
          }
        }
      }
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
    const showSolutionPreview = Boolean(done && state.showSolution && pm.optimalCells && pm.optimalCells.length > 1);
    if (showSolutionPreview) {
      drawSolutionPath2D(ctx, () => {
        pm.optimalCells.forEach((cid, i) => {
          const p = pm.cells[cid].center;
          if (i === 0) ctx.moveTo(tx(p.x), ty(p.y));
          else ctx.lineTo(tx(p.x), ty(p.y));
        });
      }, Math.max(2.0, Math.min(5.5, scale * 0.14)), theme.isLight);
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

    // 4. Start & Goal markers (STRICT: shown when spawned, OR when previewing solution path; no spoilers before spawn!)
    const unit = Math.max(7, Math.min(20, scale * 0.42));
    if (state.player.active || showSolutionPreview) {
      const sc = pm.cells[pm.startCell].center;
      const gc = pm.cells[pm.goalCell].center;
      const showStart = state.player.active
        ? (((state.player.moves || 0) > 0 || showSolutionPreview) && state.player.posCell !== pm.startCell)
        : showSolutionPreview;
      const showGoal = state.player.active
        ? !state.player.goalHidden
        : showSolutionPreview;

      if (showStart) {
        drawStartMarker2D(ctx, tx(sc.x), ty(sc.y), unit * 0.46, theme.isLight, state.player.active ? 0.82 : 0.96);
      }

      if (showGoal) {
        const polyGoalLocked = Boolean(
          state.player.active &&
          Array.isArray(state.player.waystones) &&
          state.player.waystones.some((ws) => !ws.collected)
        );
        drawGoalMarker2D(ctx, tx(gc.x), ty(gc.y), unit * 0.56, polyGoalLocked, theme.isLight, 1.0);
      }
    }

    // 4a. Route comparison optimal tour overlay on polygonal mazes (emerald)
    if (
      state.compareRoute &&
      state.player.active &&
      state.player.summary &&
      Array.isArray(state.player.summary.optimalTourCells) &&
      state.player.summary.optimalTourCells.length > 1
    ) {
      ctx.save();
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.88)';
      ctx.lineWidth = Math.max(2, scale * 0.15);
      ctx.setLineDash([Math.max(4, scale * 0.25), Math.max(3, scale * 0.16)]);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.player.summary.optimalTourCells.forEach((cid, i) => {
        const p = pm.cells[cid].center;
        if (i === 0) ctx.moveTo(tx(p.x), ty(p.y));
        else ctx.lineTo(tx(p.x), ty(p.y));
      });
      ctx.stroke();
      ctx.restore();
    }

    // 4b. Chalk marks on polygonal mazes
    if (state.player.active && state.chalkCells && state.chalkCells.size > 0) {
      ctx.save();
      ctx.strokeStyle = theme.isLight ? 'rgba(71, 85, 105, 0.65)' : 'rgba(226, 232, 240, 0.62)';
      ctx.fillStyle = theme.isLight ? 'rgba(148, 163, 184, 0.22)' : 'rgba(226, 232, 240, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([2.5, 2]);
      const cr = unit * 0.38;
      for (const k of state.chalkCells) {
        if (!k.startsWith('c:')) continue;
        const cid = parseInt(k.slice(2), 10);
        const cellObj = pm.cells[cid];
        if (!cellObj) continue;
        const cx = tx(cellObj.center.x);
        const cy = ty(cellObj.center.y);
        ctx.beginPath();
        ctx.moveTo(cx, cy - cr);
        ctx.lineTo(cx + cr, cy);
        ctx.lineTo(cx, cy + cr);
        ctx.lineTo(cx - cr, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4c. Polygonal Lantern Fog-of-War veil
    const polyFogActive = Boolean(state.player.active && state.player.fogRadius > 0 && !state.player.solved);
    const polyVisSet = polyFogActive ? new Set(state.player.visibleCells || []) : null;
    const polyRevSet = polyFogActive ? new Set(state.player.revealedCells || []) : null;
    if (polyFogActive) {
      const unrevFill = theme.isLight ? 'rgba(222, 212, 194, 0.94)' : 'rgba(10, 12, 18, 0.90)';
      const dimFill = theme.isLight ? 'rgba(222, 212, 194, 0.42)' : 'rgba(10, 12, 18, 0.46)';
      for (const c of pm.cells) {
        if (polyVisSet.has(c.id)) continue;
        ctx.beginPath();
        c.vertices.forEach((v, i) => {
          if (i === 0) ctx.moveTo(tx(v.x), ty(v.y));
          else ctx.lineTo(tx(v.x), ty(v.y));
        });
        ctx.closePath();
        ctx.fillStyle = polyRevSet.has(c.id) ? dimFill : unrevFill;
        ctx.fill();
      }
    }

    // 4d. Waystones on polygonal mazes
    if (state.player.active && Array.isArray(state.player.waystones)) {
      for (const ws of state.player.waystones) {
        if (ws.collected || ws.cell == null) continue;
        if (polyFogActive && !polyRevSet.has(ws.cell)) continue;
        const wc = pm.cells[ws.cell] && pm.cells[ws.cell].center;
        if (!wc) continue;
        const wx = tx(wc.x);
        const wy = ty(wc.y);
        const wr = unit * 0.46;
        ctx.save();
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(wx, wy - wr);
        ctx.lineTo(wx + wr * 0.85, wy);
        ctx.lineTo(wx, wy + wr);
        ctx.lineTo(wx - wr * 0.85, wy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = Math.max(1.1, unit * 0.1);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4e. Echo Pulse hint halo & next cell ring on polygonal mazes
    if (state.player.active && state.echoHint && performance.now() < state.echoHint.untilMs) {
      const pc = pm.cells[state.player.posCell] && pm.cells[state.player.posCell].center;
      const life = Math.max(0, 1 - (state.echoHint.untilMs - performance.now()) / 2600);
      if (pc) {
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - life) * 0.72})`;
        ctx.lineWidth = Math.max(1.6, unit * 0.16);
        ctx.beginPath();
        ctx.arc(tx(pc.x), ty(pc.y), unit * (0.7 + life * 2.2), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (state.echoHint.nextCell != null && pm.cells[state.echoHint.nextCell]) {
        const hc = pm.cells[state.echoHint.nextCell].center;
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx(hc.x), ty(hc.y), unit * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4f. Ghost Pacer Orb on polygonal mazes
    if (state.player.active && state.showGhost && state.ghostPos && state.ghostPos.cell != null && pm.cells[state.ghostPos.cell]) {
      const gc2 = pm.cells[state.ghostPos.cell].center;
      ctx.save();
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 10;
      ctx.fillStyle = 'rgba(192, 132, 252, 0.65)';
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(tx(gc2.x), ty(gc2.y), unit * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 5. Crisp polygonal walls (lineCap='round' joins angled corners smoothly)
    ctx.strokeStyle = theme.wall;
    ctx.lineWidth = Math.max(1.0, Math.min(2.4, scale * 0.085));
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const e of pm.edges) {
      if (state.edgeOpen[e.id]) continue;
      ctx.moveTo(tx(e.p1.x), ty(e.p1.y));
      ctx.lineTo(tx(e.p2.x), ty(e.p2.y));
    }
    ctx.stroke();

    // 5a. Chaos inter-zone boundary preview & bridge thresholds on polygonal edges
    if (hasZoneOverlay) {
      const cz = state.maze.cellZones;
      ctx.save();
      ctx.lineCap = 'butt';
      if (!done) {
        ctx.strokeStyle = theme.isLight ? 'rgba(35, 30, 24, 0.30)' : 'rgba(255, 255, 255, 0.26)';
        ctx.lineWidth = Math.max(1, scale * 0.055);
        ctx.setLineDash([Math.max(3, scale * 0.14), Math.max(2, scale * 0.12)]);
        ctx.beginPath();
        for (const e of pm.edges) {
          if (e.b !== -1 && cz[e.a] !== cz[e.b]) {
            ctx.moveTo(tx(e.p1.x), ty(e.p1.y));
            ctx.lineTo(tx(e.p2.x), ty(e.p2.y));
          }
        }
        ctx.stroke();
      } else {
        ctx.strokeStyle = theme.active;
        ctx.lineWidth = Math.max(1.4, scale * 0.08);
        ctx.setLineDash([Math.max(2.5, scale * 0.14), Math.max(2, scale * 0.12)]);
        ctx.beginPath();
        for (const e of pm.edges) {
          if (e.b !== -1 && state.edgeOpen[e.id] && cz[e.a] !== cz[e.b]) {
            ctx.moveTo(tx(e.p1.x), ty(e.p1.y));
            ctx.lineTo(tx(e.p2.x), ty(e.p2.y));
          }
        }
        ctx.stroke();
      }

      if (focusZoneAlgo && state.zoneVisuals.colorByAlgo[focusZoneAlgo]) {
        const [r, g, b] = state.zoneVisuals.colorByAlgo[focusZoneAlgo];
        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.95)`;
        ctx.lineWidth = Math.max(2, scale * 0.10);
        ctx.beginPath();
        for (const e of pm.edges) {
          if (e.b === -1) continue;
          const aAlgo = state.maze.zones[cz[e.a]]?.algorithmId;
          const bAlgo = state.maze.zones[cz[e.b]]?.algorithmId;
          if ((aAlgo === focusZoneAlgo) !== (bAlgo === focusZoneAlgo)) {
            ctx.moveTo(tx(e.p1.x), ty(e.p1.y));
            ctx.lineTo(tx(e.p2.x), ty(e.p2.y));
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    }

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

    if (window.MinotaurFX && typeof window.MinotaurFX.render === 'function' && window.MinotaurFX.hasActive() && el.canvas) {
      const dpr = window.devicePixelRatio || 1;
      window.MinotaurFX.render(ctx, el.canvas.width / dpr, el.canvas.height / dpr, performance.now());
    }
    if (el.touchSpatialPad) {
      const showTouchPad = Boolean(state.player.active && (isCube3D() || isHyper4D()));
      el.touchSpatialPad.classList.toggle('hidden', !showTouchPad);
      el.touchSpatialPad.classList.toggle('is-4d', isHyper4D());
    }
  }

  init();
})();
