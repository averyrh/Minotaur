(function (global) {
  'use strict';

  const MAX_PARTICLES = 240;
  const MAX_DT_MS = 50;

  const PRESETS = {
    waystone: {
      count: 18,
      colors: ['#fde047', '#f59e0b', '#fef08a', '#fbbf24'],
      speedMin: 45,
      speedMax: 155,
      sizeMin: 2.2,
      sizeMax: 4.8,
      lifeMin: 420,
      lifeMax: 820,
      gravity: 110,
      drag: 0.96,
      shape: 'diamond',
    },
    potion: {
      count: 14,
      colors: ['#34d399', '#10b981', '#a7f3d0', '#6ee7b7'],
      speedMin: 35,
      speedMax: 115,
      sizeMin: 2.5,
      sizeMax: 5.0,
      lifeMin: 480,
      lifeMax: 900,
      gravity: -85,
      drag: 0.95,
      shape: 'circle',
    },
    defeat: {
      count: 26,
      colors: ['#ef4444', '#b91c1c', '#fca5a5', '#7f1d1d'],
      speedMin: 55,
      speedMax: 190,
      sizeMin: 2.5,
      sizeMax: 5.6,
      lifeMin: 500,
      lifeMax: 980,
      gravity: 220,
      drag: 0.95,
      shape: 'square',
    },
    guardian: {
      count: 28,
      colors: ['#f97316', '#ef4444', '#facc15', '#fb923c'],
      speedMin: 65,
      speedMax: 225,
      sizeMin: 3.0,
      sizeMax: 6.2,
      lifeMin: 520,
      lifeMax: 1050,
      gravity: 160,
      drag: 0.94,
      shape: 'diamond',
    },
    levelup: {
      count: 24,
      colors: ['#38bdf8', '#818cf8', '#facc15', '#e0f2fe'],
      speedMin: 50,
      speedMax: 170,
      sizeMin: 2.4,
      sizeMax: 5.0,
      lifeMin: 560,
      lifeMax: 1080,
      gravity: -60,
      drag: 0.96,
      shape: 'diamond',
    },
    victory: {
      count: 36,
      colors: ['#fde047', '#38bdf8', '#34d399', '#f472b6', '#c084fc'],
      speedMin: 70,
      speedMax: 245,
      sizeMin: 2.8,
      sizeMax: 6.0,
      lifeMin: 700,
      lifeMax: 1450,
      gravity: 130,
      drag: 0.96,
      shape: 'confetti',
    },
    mutator: {
      count: 16,
      colors: ['#c084fc', '#a855f7', '#38bdf8', '#e9d5ff'],
      speedMin: 40,
      speedMax: 140,
      sizeMin: 2.2,
      sizeMax: 4.5,
      lifeMin: 440,
      lifeMax: 840,
      gravity: 0,
      drag: 0.94,
      shape: 'circle',
    },
  };

  // Pre-allocated particle pool (zero per-frame GC).
  const pool = new Array(MAX_PARTICLES);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    pool[i] = {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      lifeMs: 0,
      maxLifeMs: 1,
      gravity: 0,
      drag: 0.95,
      rot: 0,
      vrot: 0,
      color: '#fde047',
      shape: 'circle',
    };
  }

  let poolCursor = 0;
  let activeCount = 0;
  let lastRenderMs = 0;

  let shakeIntensity = 0;
  let shakeDurationMs = 0;
  let shakeRemainingMs = 0;
  let shakeOffsetX = 0;
  let shakeOffsetY = 0;

  function prefersReducedMotion() {
    try {
      if (typeof global.matchMedia !== 'function') return false;
      return Boolean(global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function randRange(lo, hi) {
    return lo + Math.random() * (hi - lo);
  }

  function allocSlot() {
    for (let step = 0; step < MAX_PARTICLES; step++) {
      const idx = (poolCursor + step) % MAX_PARTICLES;
      if (!pool[idx].active) {
        poolCursor = (idx + 1) % MAX_PARTICLES;
        return pool[idx];
      }
    }
    const slot = pool[poolCursor];
    poolCursor = (poolCursor + 1) % MAX_PARTICLES;
    if (slot.active) activeCount = Math.max(0, activeCount - 1);
    return slot;
  }

  function burst(kind, x, y, opts) {
    if (prefersReducedMotion()) return 0;
    const preset = PRESETS[kind] || PRESETS.waystone;
    const o = opts || {};
    const count = Math.max(1, Math.min(MAX_PARTICLES, Math.round(Number(o.count) || preset.count)));
    const scale = Number.isFinite(Number(o.scale)) ? Math.max(0.25, Number(o.scale)) : 1;
    const spread = Number.isFinite(Number(o.spread)) ? Number(o.spread) : Math.PI * 2;
    const baseAngle = Number.isFinite(Number(o.angle)) ? Number(o.angle) : -Math.PI / 2;
    const grav = Number.isFinite(Number(o.gravity)) ? Number(o.gravity) : preset.gravity;
    const colors = Array.isArray(o.colors) && o.colors.length > 0
      ? o.colors
      : (o.color ? [o.color] : preset.colors);

    const originX = Number.isFinite(Number(x)) ? Number(x) : 0;
    const originY = Number.isFinite(Number(y)) ? Number(y) : 0;

    for (let i = 0; i < count; i++) {
      const p = allocSlot();
      const angle = spread >= Math.PI * 2
        ? Math.random() * Math.PI * 2
        : baseAngle + (Math.random() - 0.5) * spread;
      const speed = randRange(preset.speedMin, preset.speedMax) * scale;
      const life = randRange(preset.lifeMin, preset.lifeMax);

      p.active = true;
      p.x = originX + (Math.random() - 0.5) * 4;
      p.y = originY + (Math.random() - 0.5) * 4;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = randRange(preset.sizeMin, preset.sizeMax) * scale;
      p.lifeMs = life;
      p.maxLifeMs = life;
      p.gravity = grav;
      p.drag = preset.drag;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 9;
      p.color = colors[i % colors.length];
      p.shape = preset.shape;
      activeCount += 1;
    }

    return count;
  }

  function shake(intensity, durationMs) {
    if (prefersReducedMotion()) return;
    const amp = Math.max(0, Number(intensity) || 0);
    const dur = Math.max(0, Number(durationMs) || 0);
    if (amp <= 0 || dur <= 0) return;

    if (shakeRemainingMs <= 0 || amp >= shakeIntensity) {
      shakeIntensity = amp;
    }
    shakeDurationMs = Math.max(shakeDurationMs, dur);
    shakeRemainingMs = Math.max(shakeRemainingMs, dur);
    updateShakeOffset();
  }

  function updateShakeOffset() {
    if (shakeRemainingMs <= 0 || shakeDurationMs <= 0 || shakeIntensity <= 0) {
      shakeOffsetX = 0;
      shakeOffsetY = 0;
      return;
    }
    const falloff = shakeRemainingMs / shakeDurationMs;
    const amp = shakeIntensity * falloff;
    shakeOffsetX = (Math.random() * 2 - 1) * amp;
    shakeOffsetY = (Math.random() * 2 - 1) * amp;
  }

  function getShakeOffset() {
    if (prefersReducedMotion() || shakeRemainingMs <= 0) {
      return { x: 0, y: 0 };
    }
    return { x: shakeOffsetX, y: shakeOffsetY };
  }

  function hasActive() {
    return activeCount > 0 || shakeRemainingMs > 0;
  }

  function clear() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      pool[i].active = false;
    }
    poolCursor = 0;
    activeCount = 0;
    lastRenderMs = 0;
    shakeIntensity = 0;
    shakeDurationMs = 0;
    shakeRemainingMs = 0;
    shakeOffsetX = 0;
    shakeOffsetY = 0;
  }

  function step(dtMs) {
    const dtSec = dtMs / 1000;
    const dragPow = dtMs / 16.6667;

    if (shakeRemainingMs > 0) {
      shakeRemainingMs = Math.max(0, shakeRemainingMs - dtMs);
      if (shakeRemainingMs === 0) {
        shakeIntensity = 0;
        shakeDurationMs = 0;
        shakeOffsetX = 0;
        shakeOffsetY = 0;
      } else {
        updateShakeOffset();
      }
    }

    if (activeCount === 0) return;

    let alive = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.lifeMs -= dtMs;
      if (p.lifeMs <= 0) {
        p.active = false;
        continue;
      }
      const damp = Math.pow(p.drag, dragPow);
      p.vx *= damp;
      p.vy = p.vy * damp + p.gravity * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.rot += p.vrot * dtSec;
      alive += 1;
    }
    activeCount = alive;
  }

  function drawParticle(ctx, p) {
    const alpha = Math.max(0, Math.min(1, p.lifeMs / p.maxLifeMs));
    const r = p.size * (0.45 + 0.55 * alpha);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;

    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.25);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(0, r * 1.25);
      ctx.lineTo(-r * 0.85, 0);
      ctx.closePath();
      ctx.fill();
    } else if (p.shape === 'confetti') {
      ctx.fillRect(-r * 1.1, -r * 0.5, r * 2.2, r);
    } else {
      ctx.fillRect(-r, -r, r * 2, r * 2);
    }
    ctx.restore();
  }

  function render(ctx, w, h, nowMs) {
    const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    const dtMs = lastRenderMs > 0
      ? Math.max(0, Math.min(MAX_DT_MS, now - lastRenderMs))
      : 16.6667;
    lastRenderMs = now;

    if (!hasActive()) return false;
    step(dtMs);

    if (ctx && activeCount > 0) {
      ctx.save();
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = pool[i];
        if (!p.active) continue;
        if (w > 0 && (p.x < -32 || p.x > w + 32)) continue;
        if (h > 0 && (p.y < -32 || p.y > h + 32)) continue;
        drawParticle(ctx, p);
      }
      ctx.restore();
    }

    return hasActive();
  }

  global.MinotaurFX = {
    burst,
    shake,
    getShakeOffset,
    hasActive,
    render,
    clear,
  };
})(typeof window !== 'undefined' ? window : globalThis);
