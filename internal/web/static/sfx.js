(function (global) {
  'use strict';

  const STORAGE_KEY = 'minotaur.sfx';
  const VOLUME_STORAGE_KEY = 'minotaur.sfx.volume';
  const DEFAULT_VOLUME = 0.75;

  let audioCtx = null;
  let enabled = false;
  let volume = DEFAULT_VOLUME;
  let initialized = false;
  let lastPlayed = Object.create(null);

  function clampVolume(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return DEFAULT_VOLUME;
    if (n < 0) return 0;
    if (n > 1) return 1;
    return Math.round(n * 100) / 100;
  }

  function loadVolume() {
    try {
      if (typeof global.localStorage === 'undefined' || !global.localStorage) return DEFAULT_VOLUME;
      const raw = global.localStorage.getItem(VOLUME_STORAGE_KEY);
      if (raw === null || raw === '') return DEFAULT_VOLUME;
      return clampVolume(raw);
    } catch (_) {
      return DEFAULT_VOLUME;
    }
  }

  function saveVolume(val) {
    try {
      if (typeof global.localStorage === 'undefined' || !global.localStorage) return;
      global.localStorage.setItem(VOLUME_STORAGE_KEY, String(clampVolume(val)));
    } catch (_) {
      // Storage unavailable
    }
  }

  function loadEnabled() {
    try {
      if (typeof global.localStorage === 'undefined' || !global.localStorage) return false;
      return global.localStorage.getItem(STORAGE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function saveEnabled(val) {
    try {
      if (typeof global.localStorage === 'undefined' || !global.localStorage) return;
      global.localStorage.setItem(STORAGE_KEY, val ? '1' : '0');
    } catch (_) {
      // Storage unavailable
    }
  }

  function prefersReducedMotion() {
    try {
      if (typeof global.matchMedia !== 'function') return false;
      return global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (_) {
      return false;
    }
  }

  function ensureContext() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }
    const Ctor = global.AudioContext || global.webkitAudioContext;
    if (typeof Ctor !== 'function') return null;
    try {
      audioCtx = new Ctor();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function tone(ctx, freq, startOffset, duration, type, peakGain, endFreq) {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    const scaledPeak = Math.max(0.0001, peakGain * volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(scaledPeak, now + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playKind(ctx, kind) {
    switch (kind) {
      case 'step':
        tone(ctx, 210, 0, 0.045, 'triangle', 0.035, 130);
        break;
      case 'bump':
        tone(ctx, 120, 0, 0.08, 'sawtooth', 0.045, 72);
        break;
      case 'waystone':
        tone(ctx, 523.25, 0, 0.14, 'sine', 0.06, 523.25);
        tone(ctx, 659.25, 0.07, 0.18, 'triangle', 0.055, 783.99);
        break;
      case 'potion':
        tone(ctx, 440, 0, 0.12, 'sine', 0.05, 659.25);
        tone(ctx, 880, 0.09, 0.18, 'sine', 0.045, 987.77);
        break;
      case 'hit':
        tone(ctx, 190, 0, 0.11, 'square', 0.05, 82);
        break;
      case 'defeat':
        tone(ctx, 293.66, 0, 0.18, 'sawtooth', 0.045, 220);
        tone(ctx, 220, 0.16, 0.28, 'sawtooth', 0.04, 146.83);
        break;
      case 'levelup':
        tone(ctx, 523.25, 0, 0.11, 'triangle', 0.06);
        tone(ctx, 659.25, 0.09, 0.11, 'triangle', 0.06);
        tone(ctx, 783.99, 0.18, 0.13, 'triangle', 0.06);
        tone(ctx, 1046.5, 0.28, 0.24, 'sine', 0.065);
        break;
      case 'victory':
        tone(ctx, 392.0, 0, 0.14, 'triangle', 0.06);
        tone(ctx, 523.25, 0.11, 0.14, 'triangle', 0.06);
        tone(ctx, 659.25, 0.22, 0.16, 'triangle', 0.065);
        tone(ctx, 783.99, 0.34, 0.32, 'sine', 0.07);
        break;
      case 'unlock':
        tone(ctx, 659.25, 0, 0.12, 'sine', 0.055);
        tone(ctx, 987.77, 0.09, 0.22, 'sine', 0.06);
        break;
      case 'hyperplane':
        tone(ctx, 293.66, 0, 0.16, 'sine', 0.05, 587.33);
        tone(ctx, 440.0, 0.05, 0.18, 'triangle', 0.04, 880.0);
        break;
      case 'portal':
        tone(ctx, 330.0, 0, 0.14, 'sine', 0.05, 660.0);
        tone(ctx, 495.0, 0.07, 0.18, 'triangle', 0.045, 990.0);
        tone(ctx, 742.5, 0.14, 0.2, 'sine', 0.035, 371.25);
        break;
      case 'overtake':
        tone(ctx, 587.33, 0, 0.09, 'triangle', 0.055, 783.99);
        tone(ctx, 880.0, 0.07, 0.14, 'sine', 0.055, 1046.5);
        break;
      case 'countdown':
        tone(ctx, 440.0, 0, 0.09, 'square', 0.032, 440.0);
        break;
      case 'guardian':
        tone(ctx, 110.0, 0, 0.22, 'sawtooth', 0.06, 82.41);
        tone(ctx, 164.81, 0.04, 0.24, 'square', 0.035, 98.0);
        break;
      case 'guardian_slain':
        tone(ctx, 220.0, 0, 0.14, 'sawtooth', 0.055, 110.0);
        tone(ctx, 440.0, 0.11, 0.16, 'triangle', 0.06, 659.25);
        tone(ctx, 880.0, 0.24, 0.28, 'sine', 0.065, 1174.66);
        break;
      case 'mutator':
        tone(ctx, 349.23, 0, 0.1, 'triangle', 0.045, 523.25);
        tone(ctx, 698.46, 0.06, 0.14, 'sine', 0.04, 466.16);
        break;
      case 'click':
      default:
        tone(ctx, 480, 0, 0.03, 'triangle', 0.03, 360);
        break;
    }
  }

  function init() {
    if (!initialized) {
      enabled = loadEnabled();
      volume = loadVolume();
      initialized = true;
    }
    return enabled;
  }

  function getVolume() {
    if (!initialized) init();
    return volume;
  }

  function setVolume(v) {
    if (!initialized) init();
    volume = clampVolume(v);
    saveVolume(volume);
    return volume;
  }

  function isEnabled() {
    if (!initialized) init();
    return enabled;
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    initialized = true;
    saveEnabled(enabled);
    if (enabled && !prefersReducedMotion()) {
      const ctx = ensureContext();
      if (ctx) {
        try {
          playKind(ctx, 'click');
        } catch (_) {
          // Ignore playback blocks
        }
      }
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!isEnabled());
  }

  function play(kind) {
    if (!initialized) init();
    if (!enabled || prefersReducedMotion()) return;
    const nowMs = Date.now();
    const minGap = kind === 'step' ? 35 : 25;
    if (lastPlayed[kind] && nowMs - lastPlayed[kind] < minGap) return;
    lastPlayed[kind] = nowMs;

    const ctx = ensureContext();
    if (!ctx) return;
    try {
      playKind(ctx, kind || 'click');
    } catch (_) {
      // Silently no-op if audio is blocked/unsupported
    }
  }

  init();

  global.MinotaurSFX = {
    init,
    isEnabled,
    setEnabled,
    toggle,
    getVolume,
    setVolume,
    play,
  };
})(typeof window !== 'undefined' ? window : globalThis);
