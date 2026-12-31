(function (global) {
  'use strict';

  let bridge = null;
  let dailySpec = null;
  let studiesCatalog = null;
  let activeTab = 'daily';
  let activeSeries = null; // { spec, stageIndex, stageResults: [], startedAt }
  let huntState = null;
  let lastCompletionContext = null;
  let lastHudAppState = null;
  let ghostDeltaMode = null; // 'pb' | 'par' | null (auto)
  let ghostTracker = { key: '', wasBehind: false, overtakeFired: false };
  let journalListenersBound = false;
  let hudListenersBound = false;
  let lastFocusBeforeJournal = null;
  let lastFocusBeforeCompletion = null;

  function getModals() {
    return (global.MinotaurModals && typeof global.MinotaurModals.push === 'function')
      ? global.MinotaurModals
      : null;
  }

  function getAlgoPersonalityTag(algoRef, fallbackSpec) {
    if (fallbackSpec && fallbackSpec.personalityTag) return String(fallbackSpec.personalityTag);
    if (!algoRef || !bridge || typeof bridge.getAlgorithms !== 'function') return '';
    const algos = bridge.getAlgorithms();
    if (!Array.isArray(algos)) return '';
    const key = typeof algoRef === 'string' ? algoRef : (algoRef.id || algoRef.name || '');
    const found = algos.find((a) => a && (a.id === key || a.name === key));
    return (found && found.personalityTag) ? String(found.personalityTag) : '';
  }

  function getFocusableElements(container) {
    if (!container) return [];
    const selector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector)).filter((el) => {
      if (el.hidden) return false;
      const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
      return !style || (style.display !== 'none' && style.visibility !== 'hidden');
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

  // ── Helpers ───────────────────────────────────────────────────────────────

  function $(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDuration(ms) {
    const safe = Math.max(0, Math.round(Number(ms) || 0));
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
      case 'defeat': return '⚔';
      default: return '◈';
    }
  }

  function medalLabel(medal) {
    switch (medal) {
      case 'gold': return 'Gold';
      case 'silver': return 'Silver';
      case 'bronze': return 'Bronze';
      case 'timeout': return 'Time Up';
      case 'defeat': return 'Defeated';
      default: return 'Cleared';
    }
  }

  function localTodayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getProfile() {
    return global.MinotaurProfile || null;
  }

  function computeSeriesMedal(avgEfficiency, stageMedals) {
    if (stageMedals.includes('timeout')) return 'bronze';
    const counts = { gold: 0, silver: 0, bronze: 0 };
    for (const m of stageMedals) {
      if (m in counts) counts[m] += 1;
    }
    if (counts.gold >= 2 && avgEfficiency >= 85) return 'gold';
    if (counts.gold + counts.silver >= 2 || avgEfficiency >= 75) return 'silver';
    return 'bronze';
  }

  function showInlineNotice(container, message, isError) {
    if (!container) return;
    let note = container.querySelector('.journal-notice');
    if (!note) {
      note = document.createElement('div');
      note.className = 'journal-notice';
      container.prepend(note);
    }
    note.textContent = message;
    note.classList.toggle('is-error', Boolean(isError));
  }

  function copyToClipboard(text, btn, defaultLabel) {
    if (!text) return;
    const onCopied = () => {
      if (!btn) return;
      btn.textContent = 'Copied!';
      setTimeout(() => {
        if (btn) btn.textContent = defaultLabel;
      }, 1600);
    };
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(text).then(onCopied).catch(() => {
        fallbackCopy(text, onCopied);
      });
    } else {
      fallbackCopy(text, onCopied);
    }
  }

  function fallbackCopy(text, onCopied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      if (onCopied) onCopied();
    } catch (_) {
      // Clipboard unavailable
    }
  }

  function formatSpecDims(spec) {
    if (!spec) return '';
    if (spec.topology === 'polar' || spec.topology === 'polar3d' || spec.topology === 'polar4d') {
      const base = `${spec.width || 6} rings`;
      if (spec.sizeT) return `${base}×${spec.depth || 3}×${spec.sizeT}`;
      if (spec.depth) return `${base}×${spec.depth}`;
      return base;
    }
    const parts = [spec.width || 0, spec.height || 0];
    if (spec.depth) parts.push(spec.depth);
    if (spec.sizeT) parts.push(spec.sizeT);
    return parts.join('×');
  }

  function formatSpecBadges(spec) {
    if (!spec) return '';
    const badges = [];
    if (spec.waystoneCount > 0) badges.push(`◆ ${spec.waystoneCount} Waystone${spec.waystoneCount > 1 ? 's' : ''}`);
    if (spec.fogRadius > 0) badges.push(`◉ Fog ${spec.fogRadius}`);
    if (spec.trialRule === 'countdown') badges.push('⏳ Countdown');
    else if (spec.playMode === 'time_trial') badges.push('◷ Time Trial');
    return badges.map((b) => `<span class="journal-pill">${escapeHtml(b)}</span>`).join('');
  }

  // ── Daily badge ───────────────────────────────────────────────────────────

  function syncDailyBadge() {
    const btn = $('daily-btn');
    if (!btn) return;
    const prof = getProfile();
    const dateKey = (dailySpec && dailySpec.date) ? dailySpec.date : localTodayStr();
    const status = prof ? prof.getDailyStatus(dateKey) : null;
    const solved = Boolean(status && status.solved);
    btn.classList.toggle('is-solved', solved);
    btn.setAttribute('aria-label', solved ? 'Daily Labyrinth (Completed today)' : 'Daily Labyrinth (New puzzle ready)');
    const dot = btn.querySelector('.daily-dot');
    if (dot) {
      dot.classList.toggle('is-solved', solved);
      dot.hidden = false;
      dot.title = solved ? 'Daily Labyrinth completed' : 'New Daily Labyrinth ready';
    }
  }

  // ── Series management ─────────────────────────────────────────────────────

  function getActiveSeries() {
    if (!activeSeries) return null;
    return {
      spec: activeSeries.spec,
      stageIndex: activeSeries.stageIndex,
      stageCount: (activeSeries.spec && Array.isArray(activeSeries.spec.stages)) ? activeSeries.spec.stages.length : 0,
      stageResults: activeSeries.stageResults.slice(),
    };
  }

  function clearSeries() {
    activeSeries = null;
  }

  function startSeries(seriesSpec) {
    if (!seriesSpec || !Array.isArray(seriesSpec.stages) || seriesSpec.stages.length === 0) {
      return false;
    }
    activeSeries = {
      spec: seriesSpec,
      stageIndex: 0,
      stageResults: [],
      startedAt: Date.now(),
      completed: false,
      finalSummary: null,
    };
    closeJournal();
    if (bridge && typeof bridge.launchPuzzleSpec === 'function') {
      bridge.launchPuzzleSpec(seriesSpec.stages[0], {
        seriesId: seriesSpec.id,
        seriesTitle: seriesSpec.title,
        stageIndex: 0,
        stageCount: seriesSpec.stages.length,
      });
    }
    return true;
  }

  function handleSeriesStageComplete(maze, player) {
    if (!activeSeries || !activeSeries.spec || !Array.isArray(activeSeries.spec.stages)) {
      return null;
    }
    const summary = (player && player.summary) || {};
    const elapsedMs = Number(summary.elapsedMs !== undefined ? summary.elapsedMs : (player && player.elapsedMs)) || 0;
    const efficiencyPct = Number(summary.efficiencyPct !== undefined ? summary.efficiencyPct : 100) || 0;
    const medal = summary.medal || 'completed';
    const stageIdx = activeSeries.stageIndex;
    const stageCount = activeSeries.spec.stages.length;

    // Avoid duplicate pushes if called twice for the same stage
    activeSeries.stageResults[stageIdx] = {
      stageIndex: stageIdx,
      elapsedMs,
      efficiencyPct,
      medal,
      flawless: Boolean(summary.flawless),
      topology: maze && maze.topology,
      algorithm: maze && maze.algorithm && (maze.algorithm.name || maze.algorithm.id || maze.algorithm),
    };

    const doneCount = activeSeries.stageResults.filter(Boolean).length;
    if (doneCount >= stageCount) {
      if (activeSeries.completed && activeSeries.finalSummary) {
        return { completed: true, summary: activeSeries.finalSummary };
      }
      const totalMs = activeSeries.stageResults.reduce((acc, r) => acc + (r ? r.elapsedMs : 0), 0);
      const avgEff = activeSeries.stageResults.reduce((acc, r) => acc + (r ? r.efficiencyPct : 0), 0) / Math.max(1, doneCount);
      const seriesMedal = computeSeriesMedal(avgEff, activeSeries.stageResults.map((r) => r.medal));
      const prof = getProfile();
      const seriesRecord = prof
        ? prof.recordSeriesRun({
          seriesId: activeSeries.spec.id,
          totalMs,
          avgEfficiency: Math.round(avgEff * 10) / 10,
          medal: seriesMedal,
        })
        : { isNewBest: false, newMilestones: [] };

      const finalSummary = {
        seriesId: activeSeries.spec.id,
        seriesTitle: activeSeries.spec.title,
        stageCount,
        totalMs,
        avgEfficiency: Math.round(avgEff * 10) / 10,
        medal: seriesMedal,
        isNewBest: seriesRecord.isNewBest,
        newMilestones: seriesRecord.newMilestones || [],
        stages: activeSeries.stageResults.slice(),
      };
      activeSeries.completed = true;
      activeSeries.finalSummary = finalSummary;
      return { completed: true, summary: finalSummary };
    }

    return {
      completed: false,
      nextStageIndex: stageIdx + 1,
      stageCount,
      stageResults: activeSeries.stageResults.slice(),
    };
  }

  function advanceToNextSeriesStage() {
    if (!activeSeries || !activeSeries.spec || !Array.isArray(activeSeries.spec.stages)) return;
    const nextIdx = activeSeries.stageIndex + 1;
    if (nextIdx >= activeSeries.spec.stages.length) return;
    activeSeries.stageIndex = nextIdx;
    hideCompletionCard();
    if (bridge && typeof bridge.advanceSeriesStage === 'function') {
      bridge.advanceSeriesStage(activeSeries.spec.stages[nextIdx], nextIdx, activeSeries.spec);
    } else if (bridge && typeof bridge.launchPuzzleSpec === 'function') {
      bridge.launchPuzzleSpec(activeSeries.spec.stages[nextIdx], {
        seriesId: activeSeries.spec.id,
        seriesTitle: activeSeries.spec.title,
        stageIndex: nextIdx,
        stageCount: activeSeries.spec.stages.length,
      });
    }
  }

  // ── Journal rendering ─────────────────────────────────────────────────────

  function renderDailyTab(body) {
    const prof = getProfile();
    const dateKey = (dailySpec && dailySpec.date) ? dailySpec.date : localTodayStr();
    const stats = prof ? prof.getDailyStats(dateKey) : { totalSolved: 0, currentStreak: 0, bestStreak: 0, solvedDates: [] };
    const status = prof ? prof.getDailyStatus(dateKey) : null;

    if (!dailySpec) {
      body.innerHTML = `
        <div class="journal-section">
          <div class="journal-empty">Today's Daily Labyrinth is still loading. Try again in a moment.</div>
        </div>
      `;
      return;
    }

    const dailyEff = (Number(status && status.efficiencyPct) || 0).toFixed(1);
    const solvedHtml = status && status.solved
      ? `<span class="journal-badge is-success">${medalEmoji(status.medal)} Solved • ${escapeHtml(formatDuration(status.bestMs))} • ${escapeHtml(dailyEff)}%</span>`
      : `<span class="journal-badge">Unsolved Today</span>`;

    body.innerHTML = `
      <div class="journal-daily-hero">
        <div class="journal-daily-meta">
          <div class="journal-eyebrow">Daily Labyrinth • ${escapeHtml(dateKey)}</div>
          <h3 class="journal-card-title">${escapeHtml(dailySpec.title || `${dailySpec.topology} • ${dailySpec.algorithm}`)}</h3>
          <p class="journal-card-desc">${escapeHtml(dailySpec.description || 'A curated daily maze shared deterministically across every runner.')}</p>
          <div class="journal-pill-row">
            <span class="journal-pill">${escapeHtml(dailySpec.topology)}</span>
            <span class="journal-pill">${escapeHtml(dailySpec.algorithm)}</span>
            ${(() => {
              const pTag = getAlgoPersonalityTag(dailySpec.algorithm, dailySpec);
              return pTag ? `<span class="journal-pill journal-personality-tag">${escapeHtml(pTag)}</span>` : '';
            })()}
            <span class="journal-pill">${escapeHtml(formatSpecDims(dailySpec))}</span>
            ${formatSpecBadges(dailySpec)}
          </div>
          <div class="journal-status-row">${solvedHtml}</div>
        </div>
        <div class="journal-daily-actions">
          <button type="button" class="journal-primary-btn" id="journal-launch-daily">
            ${status && status.solved ? 'Play Again' : 'Start Daily'}
          </button>
        </div>
      </div>

      <div class="journal-stat-strip">
        <div class="journal-stat-card">
          <div class="journal-stat-value">${stats.currentStreak}</div>
          <div class="journal-stat-label">Current Streak</div>
        </div>
        <div class="journal-stat-card">
          <div class="journal-stat-value">${stats.bestStreak}</div>
          <div class="journal-stat-label">Best Streak</div>
        </div>
        <div class="journal-stat-card">
          <div class="journal-stat-value">${stats.totalSolved}</div>
          <div class="journal-stat-label">Dailies Cleared</div>
        </div>
      </div>
    `;

    const launchBtn = body.querySelector('#journal-launch-daily');
    if (launchBtn) {
      launchBtn.addEventListener('click', () => {
        closeJournal();
        if (bridge && typeof bridge.launchPuzzleSpec === 'function') {
          bridge.launchPuzzleSpec(dailySpec, { dailyDate: dateKey });
        }
      });
    }
  }

  function renderStudiesTab(body) {
    const prof = getProfile();
    const chapters = (studiesCatalog && Array.isArray(studiesCatalog.chapters)) ? studiesCatalog.chapters : [];
    const seriesList = (studiesCatalog && Array.isArray(studiesCatalog.series)) ? studiesCatalog.series : [];

    if (chapters.length === 0 && seriesList.length === 0) {
      body.innerHTML = `<div class="journal-empty">Curated studies are loading. Please wait a moment.</div>`;
      return;
    }

    let html = '';

    // Cartographer's Hunt (Endless Roguelike Run) launch card
    const huntBest = (prof && typeof prof.getHuntStats === 'function') ? prof.getHuntStats() : null;
    const huntMeta = (huntBest && huntBest.bestFloor > 0)
      ? `Best: Floor ${huntBest.bestFloor} • ${huntBest.bestScore.toLocaleString()} pts`
      : '2D → 3D → 4D Guardian Bosses';
    html += `
      <div class="journal-section">
        <div class="journal-section-title">Cartographer's Hunt (Endless Run)</div>
        <div class="journal-study-card is-series is-hunt">
          <div class="journal-study-head">
            <div class="journal-card-title">⚔ Cartographer's Hunt</div>
            <span class="journal-pill ${huntBest && huntBest.bestFloor > 0 ? 'is-success' : ''}">${escapeHtml(huntMeta)}</span>
          </div>
          <p class="journal-card-desc">Descend through escalating dimensions with carried RPG stats. Floors 1–2 (2D), Floors 3–4 (3D), Floor 5+ (4D + Guardian Bosses). Choose a Portal Boon between every floor.</p>
          <div class="journal-study-foot">
            <button type="button" class="journal-primary-btn" id="journal-start-hunt-btn">
              ${huntState && huntState.active ? 'Restart Hunt' : 'Begin Hunt'}
            </button>
          </div>
        </div>
      </div>
    `;

    if (seriesList.length > 0) {
      html += `
        <div class="journal-section">
          <div class="journal-section-title">Flow Trial Series (3 Stages)</div>
          <div class="journal-series-grid">
      `;
      seriesList.forEach((s, idx) => {
        const st = prof ? prof.getSeriesStatus(s.id) : null;
        const statusText = st && st.solved
          ? `${medalEmoji(st.medal)} ${formatDuration(st.bestTotalMs)} • ${(Number(st.avgEfficiency) || 0).toFixed(1)}%`
          : `${Array.isArray(s.stages) ? s.stages.length : 3} stages`;
        html += `
          <div class="journal-study-card is-series">
            <div class="journal-study-head">
              <div class="journal-card-title">${escapeHtml(s.title)}</div>
              <span class="journal-pill ${st && st.solved ? 'is-success' : ''}">${escapeHtml(statusText)}</span>
            </div>
            <p class="journal-card-desc">${escapeHtml(s.description || '')}</p>
            <div class="journal-study-foot">
              <button type="button" class="journal-secondary-btn" data-launch-series="${idx}">
                ${st && st.solved ? 'Replay Series' : 'Begin Series'}
              </button>
            </div>
          </div>
        `;
      });
      html += `</div></div>`;
    }

    chapters.forEach((ch, ci) => {
      const studies = Array.isArray(ch.studies) ? ch.studies : [];
      html += `
        <div class="journal-section">
          <div class="journal-section-title">${escapeHtml(ch.title || `Chapter ${ci + 1}`)}</div>
          ${ch.description ? `<p class="journal-section-desc">${escapeHtml(ch.description)}</p>` : ''}
          <div class="journal-study-grid">
      `;
      studies.forEach((study, si) => {
        const st = prof ? prof.getStudyStatus(study.id) : null;
        const statusClass = st && st.solved ? (st.flawless ? 'is-flawless' : 'is-success') : '';
        const statusLabel = st && st.solved
          ? `${st.flawless ? '✦ ' : medalEmoji(st.medal) + ' '}${formatDuration(st.bestMs)}`
          : `${study.topology} • ${formatSpecDims(study)}`;
        html += `
          <div class="journal-study-card ${statusClass}">
            <div class="journal-study-head">
              <div class="journal-card-title">${escapeHtml(study.title)}</div>
              <span class="journal-pill ${statusClass}">${escapeHtml(statusLabel)}</span>
            </div>
            <p class="journal-card-desc">${escapeHtml(study.description || '')}</p>
            <div class="journal-pill-row">
              <span class="journal-pill">${escapeHtml(study.algorithm)}</span>
              ${(() => {
                const pTag = getAlgoPersonalityTag(study.algorithm, study);
                return pTag ? `<span class="journal-pill journal-personality-tag">${escapeHtml(pTag)}</span>` : '';
              })()}
              ${formatSpecBadges(study)}
            </div>
            <div class="journal-study-foot">
              <button type="button" class="journal-secondary-btn" data-launch-study="${ci}:${si}">
                ${st && st.solved ? 'Replay' : 'Enter Study'}
              </button>
            </div>
          </div>
        `;
      });
      html += `</div></div>`;
    });

    body.innerHTML = html;

    const huntBtn = body.querySelector('#journal-start-hunt-btn');
    if (huntBtn) {
      huntBtn.addEventListener('click', () => {
        startHunt();
      });
    }

    body.querySelectorAll('[data-launch-series]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.launchSeries);
        const seriesSpec = seriesList[idx];
        if (!seriesSpec) return;
        if (bridge && typeof bridge.startSeries === 'function') {
          bridge.startSeries(seriesSpec);
        } else {
          startSeries(seriesSpec);
        }
      });
    });

    body.querySelectorAll('[data-launch-study]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const parts = String(btn.dataset.launchStudy || '').split(':');
        const ch = chapters[Number(parts[0])];
        const study = ch && Array.isArray(ch.studies) ? ch.studies[Number(parts[1])] : null;
        if (!study) return;
        closeJournal();
        if (bridge && typeof bridge.launchPuzzleSpec === 'function') {
          bridge.launchPuzzleSpec(study, { studyId: study.id, studyTitle: study.title });
        }
      });
    });
  }

  function renderAtlasTab(body) {
    const prof = getProfile();
    const topos = (bridge && typeof bridge.getTopologies === 'function') ? bridge.getTopologies() : [];
    const algos = (bridge && typeof bridge.getAlgorithms === 'function') ? bridge.getAlgorithms() : [];

    if (!prof || topos.length === 0 || algos.length === 0) {
      body.innerHTML = `<div class="journal-empty">Topology & algorithm atlas will appear once catalogs finish loading.</div>`;
      return;
    }

    const summary = prof.getAtlasSummary(topos, algos);
    const pct = summary.totalPairs > 0 ? Math.round((summary.solvedCount / summary.totalPairs) * 100) : 0;

    let headerCells = '<th class="atlas-corner">Topology</th>';
    for (const algo of algos) {
      const label = (algo && algo.name) ? algo.name : String(algo.id || algo);
      const short = label.length > 10 ? label.slice(0, 9) + '…' : label;
      headerCells += `<th class="atlas-col-head" title="${escapeHtml(label)}">${escapeHtml(short)}</th>`;
    }

    let rowsHtml = '';
    for (const row of summary.grid) {
      rowsHtml += `<tr><th class="atlas-row-head">${escapeHtml(row.topologyName)}</th>`;
      for (const cell of row.cells) {
        if (!cell.compatible) {
          rowsHtml += `<td class="atlas-cell is-na" title="${escapeHtml(row.topologyName)} × ${escapeHtml(cell.algorithmName)} (${escapeHtml(cell.incompatibleReason || 'Not supported on this topology')})">·</td>`;
        } else if (cell.entry && cell.entry.flawless > 0) {
          rowsHtml += `<td class="atlas-cell is-flawless" title="${escapeHtml(row.topologyName)} × ${escapeHtml(cell.algorithmName)} — ${cell.entry.solves} clear(s), flawless (${cell.entry.bestEfficiency.toFixed(1)}%)">✦</td>`;
        } else if (cell.entry && cell.entry.solves > 0) {
          rowsHtml += `<td class="atlas-cell is-solved" title="${escapeHtml(row.topologyName)} × ${escapeHtml(cell.algorithmName)} — ${cell.entry.solves} clear(s) (${cell.entry.bestEfficiency.toFixed(1)}%)">●</td>`;
        } else {
          rowsHtml += `<td class="atlas-cell is-empty" title="${escapeHtml(row.topologyName)} × ${escapeHtml(cell.algorithmName)} — not yet cleared">○</td>`;
        }
      }
      rowsHtml += '</tr>';
    }

    body.innerHTML = `
      <div class="journal-stat-strip">
        <div class="journal-stat-card">
          <div class="journal-stat-value">${summary.solvedCount}/${summary.totalPairs}</div>
          <div class="journal-stat-label">Atlas Pairs (${pct}%)</div>
        </div>
        <div class="journal-stat-card">
          <div class="journal-stat-value">${summary.flawlessCount}</div>
          <div class="journal-stat-label">Flawless Pairs</div>
        </div>
      </div>
      <div class="atlas-legend">
        <span><span class="atlas-dot is-flawless">✦</span> Flawless</span>
        <span><span class="atlas-dot is-solved">●</span> Cleared</span>
        <span><span class="atlas-dot is-empty">○</span> Unexplored</span>
        <span><span class="atlas-dot is-na">·</span> N/A</span>
      </div>
      <div class="atlas-scroll">
        <table class="atlas-table">
          <thead><tr>${headerCells}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  function renderRecordsTab(body) {
    const prof = getProfile();
    const totals = prof ? prof.getTotals() : {
      solves: 0, flawless: 0, goldMedals: 0, silverMedals: 0, bronzeMedals: 0,
      timeTrials: 0, waystoneOpt: 0, fogNoHint: 0, dailies: 0, seriesCompleted: 0,
    };
    const milestones = prof ? prof.listMilestones() : [];
    const unlockedCount = milestones.filter((m) => m.unlocked).length;

    const milestoneCards = milestones.map((m) => `
      <div class="milestone-card ${m.unlocked ? 'is-unlocked' : 'is-locked'}">
        <div class="milestone-icon">${escapeHtml(m.icon)}</div>
        <div class="milestone-body">
          <div class="milestone-title">${escapeHtml(m.title)}</div>
          <div class="milestone-desc">${escapeHtml(m.description)}</div>
        </div>
      </div>
    `).join('');

    body.innerHTML = `
      <div class="journal-stat-strip">
        <div class="journal-stat-card">
          <div class="journal-stat-value">${totals.solves}</div>
          <div class="journal-stat-label">Mazes Cleared</div>
        </div>
        <div class="journal-stat-card">
          <div class="journal-stat-value">${totals.flawless}</div>
          <div class="journal-stat-label">Flawless Clears</div>
        </div>
        <div class="journal-stat-card">
          <div class="journal-stat-value">${totals.goldMedals}</div>
          <div class="journal-stat-label">Gold Medals</div>
        </div>
        <div class="journal-stat-card">
          <div class="journal-stat-value">${unlockedCount}/${milestones.length}</div>
          <div class="journal-stat-label">Milestones</div>
        </div>
      </div>

      <div class="journal-section">
        <div class="journal-section-title">Milestones</div>
        <div class="milestone-grid">${milestoneCards}</div>
      </div>

      <div class="journal-section">
        <div class="journal-section-title">Statistics</div>
        <p class="journal-section-desc">Explore detailed topology breakdowns, combat totals, and run history.</p>
        <div class="journal-backup-actions">
          <button type="button" class="journal-primary-btn" id="journal-open-stats-btn">Open Full Statistics</button>
        </div>
      </div>

      <div class="journal-section">
        <div class="journal-section-title">Local Profile Backup</div>
        <p class="journal-section-desc">Progress is stored only in this browser. Export a JSON backup anytime.</p>
        <div class="journal-backup-actions">
          <button type="button" class="journal-secondary-btn" id="journal-export-btn">Export JSON</button>
          <button type="button" class="journal-secondary-btn" id="journal-import-btn">Import JSON</button>
          <button type="button" class="journal-danger-btn" id="journal-reset-btn">Reset Profile</button>
          <input type="file" id="journal-import-file" accept="application/json,.json" hidden />
        </div>
      </div>
    `;

    const openStatsBtn = body.querySelector('#journal-open-stats-btn');
    if (openStatsBtn) {
      openStatsBtn.addEventListener('click', () => {
        closeJournal();
        if (bridge && typeof bridge.openStats === 'function') {
          bridge.openStats('overview');
        }
      });
    }

    const exportBtn = body.querySelector('#journal-export-btn');
    if (exportBtn && prof) {
      exportBtn.addEventListener('click', () => {
        try {
          const blob = new Blob([prof.exportJSON()], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `minotaur-profile-${localTodayStr()}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showInlineNotice(body, 'Profile exported.', false);
        } catch (_) {
          showInlineNotice(body, 'Could not export profile in this browser.', true);
        }
      });
    }

    const importBtn = body.querySelector('#journal-import-btn');
    const importFile = body.querySelector('#journal-import-file');
    if (importBtn && importFile && prof) {
      importBtn.addEventListener('click', () => importFile.click());
      importFile.addEventListener('change', () => {
        const file = importFile.files && importFile.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const res = prof.importJSON(String(reader.result || ''));
          if (res.ok) {
            renderJournalTab(activeTab);
            syncDailyBadge();
            const newBody = $('journal-body');
            showInlineNotice(newBody, 'Profile imported successfully.', false);
          } else {
            showInlineNotice(body, res.error || 'Import failed.', true);
          }
        };
        reader.readAsText(file);
        importFile.value = '';
      });
    }

    const resetBtn = body.querySelector('#journal-reset-btn');
    if (resetBtn && prof) {
      let armed = false;
      resetBtn.addEventListener('click', () => {
        if (!armed) {
          armed = true;
          resetBtn.textContent = 'Confirm Reset?';
          setTimeout(() => {
            armed = false;
            if (resetBtn && resetBtn.isConnected) resetBtn.textContent = 'Reset Profile';
          }, 4000);
          return;
        }
        prof.reset();
        renderJournalTab(activeTab);
        syncDailyBadge();
        const newBody = $('journal-body');
        showInlineNotice(newBody, 'Local profile cleared.', false);
      });
    }
  }

  function renderJournalTab(tab) {
    const modal = $('journal-modal');
    const body = $('journal-body');
    if (!body) return;
    activeTab = tab || activeTab || 'daily';

    if (modal) {
      let activeTabId = '';
      modal.querySelectorAll('[data-journal-tab]').forEach((btn) => {
        const isCurrent = btn.dataset.journalTab === activeTab;
        btn.classList.toggle('is-active', isCurrent);
        btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
        btn.tabIndex = isCurrent ? 0 : -1;
        if (isCurrent && btn.id) activeTabId = btn.id;
      });
      if (activeTabId) {
        body.setAttribute('aria-labelledby', activeTabId);
      }
    }

    switch (activeTab) {
      case 'studies':
        renderStudiesTab(body);
        break;
      case 'atlas':
        renderAtlasTab(body);
        break;
      case 'records':
        renderRecordsTab(body);
        break;
      case 'daily':
      default:
        activeTab = 'daily';
        renderDailyTab(body);
        break;
    }
  }

  function openJournal(tab) {
    const modal = $('journal-modal');
    if (!modal) return;
    if (!isJournalOpen() && document.activeElement instanceof HTMLElement) {
      lastFocusBeforeJournal = document.activeElement;
    }
    modal.classList.add('is-open');
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    renderJournalTab(tab || activeTab || 'daily');
    const dialog = modal.querySelector('[role="dialog"]') || modal;
    const focusables = getFocusableElements(dialog);
    const activeTabBtn = modal.querySelector('[data-journal-tab].is-active');
    const modals = getModals();
    if (modals) {
      modals.push('journal', {
        el: dialog,
        onClose: closeJournal,
        opener: lastFocusBeforeJournal,
      });
    }
    if (activeTabBtn) activeTabBtn.focus();
    else if (focusables.length > 0) focusables[0].focus();
    if (bridge && typeof bridge.onJournalToggle === 'function') {
      bridge.onJournalToggle(true);
    }
  }

  function closeJournal() {
    const modal = $('journal-modal');
    if (!modal) return;
    const wasOpen = modal.classList.contains('is-open') || !modal.hidden;
    if (!wasOpen) return;
    modal.classList.remove('is-open');
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    const modals = getModals();
    if (modals) {
      modals.pop('journal');
    }
    if (lastFocusBeforeJournal && lastFocusBeforeJournal.isConnected) {
      lastFocusBeforeJournal.focus();
    }
    lastFocusBeforeJournal = null;
    if (bridge && typeof bridge.onJournalToggle === 'function') {
      bridge.onJournalToggle(false);
    }
  }

  function isJournalOpen() {
    const modal = $('journal-modal');
    if (!modal) return false;
    return modal.classList.contains('is-open') && !modal.hidden;
  }

  // ── Viewport Puzzle HUD ───────────────────────────────────────────────────

  function ensureHudDom(hud) {
    if (hud.dataset.initialized === '1') return;
    hud.dataset.initialized = '1';
    hud.innerHTML = `
      <div class="vp-hud-group vp-hud-timer-group">
        <span class="vp-hud-series-pill" hidden></span>
        <span class="vp-hud-clock" title="Elapsed time">0.0s</span>
        <span class="vp-hud-pace-label"></span>
        <span class="ghost-delta-pill" hidden title="Live split delta vs ghost"></span>
        <button type="button" class="vp-hud-btn vp-hud-ghost-toggle" hidden title="Toggle PB / Par ghost reference">PB</button>
      </div>
      <div class="vp-hud-par-track" title="Par Pace Bar">
        <div class="vp-hud-par-fill"></div>
        <span class="vp-hud-marker vp-marker-gold" title="Gold Par"></span>
        <span class="vp-hud-marker vp-marker-silver" title="Silver Par"></span>
        <span class="vp-hud-marker vp-marker-bronze" title="Bronze Par"></span>
      </div>
      <div class="vp-hud-group vp-hud-meta-group">
        <span class="vp-hud-waystones" hidden></span>
        <span class="vp-hud-efficiency" title="Move efficiency">100%</span>
      </div>
      <div class="vp-hud-group vp-hud-actions">
        <button type="button" class="vp-hud-btn vp-hud-hint-btn" title="Echo Pulse Hint (H)">Echo</button>
        <button type="button" class="vp-hud-btn vp-hud-undo-btn" title="Rewind last move (Z)">Rewind</button>
      </div>
    `;

    if (!hudListenersBound) {
      hudListenersBound = true;
      const hintBtn = hud.querySelector('.vp-hud-hint-btn');
      if (hintBtn) {
        hintBtn.addEventListener('click', () => {
          if (bridge && typeof bridge.triggerHint === 'function') bridge.triggerHint();
        });
      }
      const undoBtn = hud.querySelector('.vp-hud-undo-btn');
      if (undoBtn) {
        undoBtn.addEventListener('click', () => {
          if (bridge && typeof bridge.triggerUndo === 'function') bridge.triggerUndo();
        });
      }
      const ghostToggleBtn = hud.querySelector('.vp-hud-ghost-toggle');
      if (ghostToggleBtn) {
        ghostToggleBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          ghostDeltaMode = (ghostDeltaMode === 'par') ? 'pb' : 'par';
          ghostTracker.wasBehind = false;
          ghostTracker.overtakeFired = false;
          if (lastHudAppState) {
            updatePuzzleHud(lastHudAppState);
          }
        });
      }
    }
  }

  function updatePuzzleHud(appState, liveElapsedMs) {
    const hud = $('viewport-puzzle-hud');
    if (!hud) return;

    lastHudAppState = appState || null;
    const player = appState && appState.player;
    const active = Boolean(player && player.active);
    const hasPuzzleFeatures = active && (
      player.playMode === 'time_trial' ||
      Boolean(player.par && player.par.goldMs > 0) ||
      (Array.isArray(player.waystones) && player.waystones.length > 0) ||
      (Number(player.fogRadius) > 0) ||
      Boolean(activeSeries) ||
      Boolean(huntState && huntState.active)
    );

    if (!hasPuzzleFeatures) {
      hud.hidden = true;
      hud.classList.remove('is-visible');
      return;
    }

    ensureHudDom(hud);
    hud.hidden = false;
    hud.classList.add('is-visible');

    const par = player.par || (player.summary && player.summary.par) || null;
    const isCountdown = player.trialRule === 'countdown' && par && par.limitMs > 0;
    const elapsed = Math.max(0, Number(liveElapsedMs !== undefined ? liveElapsedMs : player.elapsedMs) || 0);
    const displayMs = isCountdown ? Math.max(0, par.limitMs - elapsed) : elapsed;

    const clockEl = hud.querySelector('.vp-hud-clock');
    if (clockEl) {
      if (player.timerStarted === false && elapsed === 0 && !player.solved && !player.timedOut) {
        clockEl.textContent = isCountdown ? formatDuration(par.limitMs) : 'Ready';
        clockEl.classList.add('is-waiting');
      } else {
        clockEl.textContent = formatDuration(displayMs);
        clockEl.classList.remove('is-waiting');
      }
      clockEl.classList.toggle('is-countdown', Boolean(isCountdown));
      clockEl.classList.toggle('is-urgent', Boolean(isCountdown && par.limitMs > 0 && displayMs < par.limitMs * 0.2));
    }

    // Pace bar & Gold/Silver/Bronze markers
    const trackEl = hud.querySelector('.vp-hud-par-track');
    const fillEl = hud.querySelector('.vp-hud-par-fill');
    const paceLabel = hud.querySelector('.vp-hud-pace-label');
    if (trackEl && par && par.goldMs > 0 && par.bronzeMs > 0) {
      trackEl.hidden = false;
      const scaleMax = Math.max(par.bronzeMs * 1.15, par.limitMs || 0, elapsed * 1.02, 1);
      const ratio = Math.min(1, Math.max(0, elapsed / scaleMax));
      if (fillEl) {
        fillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
        let tier = 'gold';
        if (elapsed > par.bronzeMs) tier = 'over';
        else if (elapsed > par.silverMs) tier = 'bronze';
        else if (elapsed > par.goldMs) tier = 'silver';
        fillEl.dataset.tier = tier;
        if (paceLabel) {
          paceLabel.textContent = tier === 'gold' ? 'Gold' : (tier === 'silver' ? 'Silver' : (tier === 'bronze' ? 'Bronze' : 'Zen'));
          paceLabel.dataset.tier = tier;
        }
      }
      const gMk = hud.querySelector('.vp-marker-gold');
      const sMk = hud.querySelector('.vp-marker-silver');
      const bMk = hud.querySelector('.vp-marker-bronze');
      if (gMk) gMk.style.left = `${Math.min(100, (par.goldMs / scaleMax) * 100).toFixed(1)}%`;
      if (sMk) sMk.style.left = `${Math.min(100, (par.silverMs / scaleMax) * 100).toFixed(1)}%`;
      if (bMk) bMk.style.left = `${Math.min(100, (par.bronzeMs / scaleMax) * 100).toFixed(1)}%`;
    } else if (trackEl) {
      trackEl.hidden = true;
      if (paceLabel) paceLabel.textContent = '';
    }

    // Waystone pips
    const wsEl = hud.querySelector('.vp-hud-waystones');
    if (wsEl) {
      const ws = Array.isArray(player.waystones) ? player.waystones : [];
      if (ws.length > 0) {
        wsEl.hidden = false;
        const pips = ws.map((w) => `<span class="vp-ws-pip ${w && w.collected ? 'is-collected' : ''}" title="Waystone">◆</span>`).join('');
        wsEl.innerHTML = pips;
      } else {
        wsEl.hidden = true;
        wsEl.innerHTML = '';
      }
    }

    // Move efficiency
    const effEl = hud.querySelector('.vp-hud-efficiency');
    if (effEl) {
      const opt = Number(player.optimalMoves || (player.summary && player.summary.optimalMoves)) || 0;
      const moves = Number(player.moves || (player.summary && player.summary.actualMoves)) || 0;
      const eff = moves === 0 ? 100 : (opt > 0 ? Math.min(100, Math.round((1000 * opt) / Math.max(1, moves)) / 10) : 100);
      effEl.textContent = `${eff.toFixed(eff % 1 === 0 ? 0 : 1)}%`;
      effEl.classList.toggle('is-perfect', eff >= 100);
    }

    // Live Par/PB Ghost Split-Delta Pill
    const deltaPill = hud.querySelector('.ghost-delta-pill');
    const ghostToggle = hud.querySelector('.vp-hud-ghost-toggle');
    const pbTrail = (appState && Array.isArray(appState.pbGhostTrail) && appState.pbGhostTrail.length > 0)
      ? appState.pbGhostTrail
      : null;
    const goldMs = par && Number(par.goldMs) > 0 ? Number(par.goldMs) : 0;
    const movesNow = Number(player.moves) || 0;
    const optMovesNow = Number(player.optimalMoves || (player.summary && player.summary.optimalMoves)) || 0;
    const mazeKey = (appState && appState.maze && (appState.maze.seed || appState.maze.id)) || '';
    const runKey = `${mazeKey}|${player.playMode || ''}`;

    if (ghostTracker.key !== runKey || (movesNow === 0 && elapsed < 100)) {
      ghostTracker = { key: runKey, wasBehind: false, overtakeFired: false };
    }

    let activeGhostMode = ghostDeltaMode;
    if (activeGhostMode === 'pb' && !pbTrail) activeGhostMode = goldMs > 0 ? 'par' : null;
    if (!activeGhostMode) activeGhostMode = pbTrail ? 'pb' : (goldMs > 0 ? 'par' : null);

    if (ghostToggle) {
      ghostToggle.hidden = !(pbTrail && goldMs > 0);
      ghostToggle.textContent = activeGhostMode === 'pb' ? 'PB' : 'Par';
      ghostToggle.title = activeGhostMode === 'pb' ? 'Comparing vs Personal Best ghost (click for Gold Par)' : 'Comparing vs Gold Par ghost (click for Personal Best)';
    }

    if (deltaPill) {
      let deltaMs = null;
      const hasStarted = elapsed > 0 || movesNow > 0 || player.timerStarted === true;
      if (hasStarted && !player.defeated && !player.timedOut) {
        if (activeGhostMode === 'pb' && pbTrail) {
          const pbTotalMs = Number(pbTrail[pbTrail.length - 1] && pbTrail[pbTrail.length - 1].t) || 0;
          if (pbTotalMs > 0) {
            const progress = optMovesNow > 0
              ? Math.min(1, movesNow / optMovesNow)
              : (pbTrail.length > 1 ? Math.min(1, movesNow / (pbTrail.length - 1)) : 0);
            deltaMs = elapsed - (pbTotalMs * progress);
          }
        } else if (activeGhostMode === 'par' && goldMs > 0) {
          if (optMovesNow > 0) {
            const progress = Math.min(1, movesNow / optMovesNow);
            deltaMs = elapsed - (goldMs * progress);
          } else {
            deltaMs = elapsed - goldMs;
          }
        }
      }

      if (deltaMs === null || !Number.isFinite(deltaMs)) {
        deltaPill.hidden = true;
        deltaPill.textContent = '';
        deltaPill.classList.remove('is-ahead', 'is-behind', 'is-even');
      } else {
        deltaPill.hidden = false;
        const absSec = (Math.abs(deltaMs) / 1000).toFixed(1);
        if (Math.abs(deltaMs) < 100) {
          deltaPill.textContent = '0.0s';
          deltaPill.classList.remove('is-ahead', 'is-behind');
          deltaPill.classList.add('is-even');
        } else if (deltaMs < 0) {
          deltaPill.textContent = `-${absSec}s`;
          deltaPill.classList.remove('is-behind', 'is-even');
          deltaPill.classList.add('is-ahead');
        } else {
          deltaPill.textContent = `+${absSec}s`;
          deltaPill.classList.remove('is-ahead', 'is-even');
          deltaPill.classList.add('is-behind');
        }
        deltaPill.dataset.mode = activeGhostMode || 'par';
        deltaPill.title = activeGhostMode === 'pb'
          ? 'Split delta vs Personal Best ghost'
          : 'Split delta vs Gold Par pace';

        // Fire bridge.onGhostOvertake() once per crossing from behind to ahead
        if (!player.solved) {
          if (deltaMs > 150) {
            ghostTracker.wasBehind = true;
            ghostTracker.overtakeFired = false;
          } else if (deltaMs < -150 && ghostTracker.wasBehind && !ghostTracker.overtakeFired) {
            ghostTracker.overtakeFired = true;
            ghostTracker.wasBehind = false;
            if (bridge && typeof bridge.onGhostOvertake === 'function') {
              bridge.onGhostOvertake({ deltaMs, mode: activeGhostMode });
            }
          }
        }
      }
    }

    // Series / Hunt pill
    const seriesEl = hud.querySelector('.vp-hud-series-pill');
    if (seriesEl) {
      if (huntState && huntState.active) {
        seriesEl.hidden = false;
        seriesEl.textContent = `Floor ${huntState.floor} • ${huntState.score.toLocaleString()}`;
      } else if (activeSeries && activeSeries.spec && Array.isArray(activeSeries.spec.stages)) {
        seriesEl.hidden = false;
        seriesEl.textContent = `Stage ${activeSeries.stageIndex + 1}/${activeSeries.spec.stages.length}`;
      } else {
        seriesEl.hidden = true;
      }
    }

    // Echo & Rewind buttons
    const finished = Boolean(player.solved || player.defeated || player.timedOut);
    const hintBtn = hud.querySelector('.vp-hud-hint-btn');
    if (hintBtn) {
      hintBtn.disabled = finished;
      const hintsUsed = Number(player.hintsUsed) || 0;
      hintBtn.textContent = hintsUsed > 0 ? `Echo (${hintsUsed})` : 'Echo';
    }
    const undoBtn = hud.querySelector('.vp-hud-undo-btn');
    if (undoBtn) {
      const allowUndo = Boolean(player.allowUndo);
      undoBtn.hidden = !allowUndo;
      undoBtn.disabled = finished || (Number(player.moves) || 0) === 0;
    }
  }

  // ── Cartographer's Hunt (Endless Roguelike) ───────────────────────────────

  const HUNT_BOON_POOL = [
    {
      id: 'heal_atk',
      icon: '⚔',
      title: 'Bloodforge Shrine',
      desc: 'Restore Full HP and gain +1 ATK for the next floor.',
      badge: 'Full HP • +1 ATK',
    },
    {
      id: 'bonus_dim',
      icon: '✦',
      title: 'Astral Ascent',
      desc: 'Leap +1 Dimension on the next floor for +150 bonus score.',
      badge: '+1 Dim • +150 pts',
    },
    {
      id: 'lantern',
      icon: '◉',
      title: 'Lantern Boon',
      desc: 'Dispel fog completely & add a Waystone (+100 bonus score).',
      badge: 'Clear Fog • +100 pts',
    },
    {
      id: 'guardian_gauntlet',
      icon: '👑',
      title: 'Guardian Gauntlet',
      desc: 'Challenge a Minotaur Guardian next floor (+2 Max HP, +250 pts).',
      badge: 'Boss • +2 HP • +250',
    },
  ];

  function pickHuntBoons(floor) {
    const seed = (floor * 31 + Date.now()) >>> 0;
    const pool = HUNT_BOON_POOL.slice();
    const firstIdx = seed % pool.length;
    const first = pool.splice(firstIdx, 1)[0];
    const secondIdx = (Math.floor(seed / 7) + floor) % pool.length;
    const second = pool[secondIdx];
    return [first, second];
  }

  function pickHuntAlgorithm(topology) {
    const safeDefaults = ['wilson', 'dfs', 'prim', 'kruskal', 'growing_tree', 'hunt_and_kill'];
    const algos = (bridge && typeof bridge.getAlgorithms === 'function') ? bridge.getAlgorithms() : [];
    const compatible = Array.isArray(algos)
      ? algos.filter((a) => {
        if (!a || !a.id) return false;
        if (a.exclusiveTopology && a.exclusiveTopology !== topology) return false;
        if (Array.isArray(a.supportedTopologies) && a.supportedTopologies.length > 0 && !a.supportedTopologies.includes(topology)) return false;
        return true;
      })
      : [];
    if (compatible.length > 0) {
      return compatible[Math.floor(Math.random() * compatible.length)].id;
    }
    return safeDefaults[Math.floor(Math.random() * safeDefaults.length)];
  }

  function buildHuntFloorSpec(floor, opts) {
    const options = opts || {};
    const safeFloor = Math.max(1, Math.floor(Number(floor) || 1));
    let dim = safeFloor <= 2 ? 2 : (safeFloor <= 4 ? 3 : 4);
    if (options.bonusDim && dim < 4) dim += 1;

    let topology = 'square';
    let width = 9;
    let height = 9;
    let depth = 0;
    let sizeT = 0;
    let fogRadius = options.lantern ? 0 : (safeFloor >= 2 ? 2 : 0);
    let forceGuardian = Boolean(options.forceGuardian || safeFloor >= 5);

    if (dim === 2) {
      topology = safeFloor % 2 === 0 ? 'hex' : 'square';
      width = safeFloor === 1 ? 9 : 11;
      height = safeFloor === 1 ? 9 : 11;
    } else if (dim === 3) {
      topology = 'cube3d';
      width = safeFloor >= 4 ? 5 : 4;
      height = safeFloor >= 4 ? 4 : 4;
      depth = 3;
      fogRadius = options.lantern ? 0 : 2;
    } else {
      topology = 'hyper4d';
      width = 3;
      height = 3;
      depth = 3;
      sizeT = safeFloor >= 7 ? 4 : 3;
      fogRadius = options.lantern ? 0 : 2;
      forceGuardian = true;
    }

    const carry = options.carry || (huntState && huntState.carry) || {
      level: 1, hp: 20, maxHp: 20, xp: 0, xpToNext: 10, attack: 3,
    };

    const spec = {
      title: `Hunt Floor ${safeFloor}`,
      topology,
      algorithm: pickHuntAlgorithm(topology),
      width,
      height,
      seed: `hunt-f${safeFloor}-${Date.now().toString(36)}`,
      playMode: 'action',
      rpg: true,
      enemies: true,
      forceGuardian,
      fogRadius,
      waystoneCount: options.lantern ? 2 : (safeFloor >= 3 ? 1 : 0),
      carryLevel: carry.level,
      carryHP: carry.hp,
      carryMaxHP: carry.maxHp,
      carryXP: carry.xp,
      carryXPToNext: carry.xpToNext,
      carryAttack: carry.attack,
      huntFloor: safeFloor,
      huntScore: huntState ? huntState.score : 0,
    };
    if (depth > 0) spec.depth = depth;
    if (sizeT > 0) spec.sizeT = sizeT;
    return spec;
  }

  function launchHuntFloorSpec(spec) {
    if (bridge && typeof bridge.launchHuntFloor === 'function') {
      bridge.launchHuntFloor(spec);
    } else if (bridge && typeof bridge.launchPuzzleSpec === 'function') {
      bridge.launchPuzzleSpec(spec, { huntFloor: spec.huntFloor, huntScore: spec.huntScore });
    }
  }

  function startHunt() {
    huntState = {
      active: true,
      floor: 1,
      score: 0,
      carry: { level: 1, hp: 20, maxHp: 20, xp: 0, xpToNext: 10, attack: 3 },
      boonHistory: [],
      startedAt: Date.now(),
      totalEnemiesSlain: 0,
    };
    clearSeries();
    closeJournal();
    hideCompletionCard();
    const spec = buildHuntFloorSpec(1, { carry: huntState.carry });
    launchHuntFloorSpec(spec);
    return true;
  }

  function isHuntActive() {
    return Boolean(huntState && huntState.active);
  }

  function getHuntState() {
    if (!huntState) return null;
    return {
      active: huntState.active,
      floor: huntState.floor,
      score: huntState.score,
      carry: Object.assign({}, huntState.carry),
      boonHistory: huntState.boonHistory.slice(),
      totalEnemiesSlain: huntState.totalEnemiesSlain,
    };
  }

  function abortHunt() {
    if (!huntState) return;
    const prof = getProfile();
    if (prof && typeof prof.recordHuntRun === 'function' && (huntState.floor > 1 || huntState.score > 0)) {
      prof.recordHuntRun(huntState.floor, huntState.score);
    }
    huntState = null;
    if (lastHudAppState) {
      updatePuzzleHud(lastHudAppState);
    }
  }

  function applyHuntBoonAndAdvance(boonId) {
    if (!huntState || !huntState.active) return;
    const opts = {};
    if (boonId === 'heal_atk') {
      huntState.carry.hp = huntState.carry.maxHp;
      huntState.carry.attack = (Number(huntState.carry.attack) || 3) + 1;
    } else if (boonId === 'bonus_dim') {
      opts.bonusDim = true;
      huntState.score += 150;
    } else if (boonId === 'lantern') {
      opts.lantern = true;
      huntState.score += 100;
    } else if (boonId === 'guardian_gauntlet') {
      opts.forceGuardian = true;
      huntState.carry.maxHp = (Number(huntState.carry.maxHp) || 20) + 2;
      huntState.carry.hp = Math.min(huntState.carry.maxHp, (Number(huntState.carry.hp) || huntState.carry.maxHp) + 4);
      huntState.score += 250;
    }
    huntState.boonHistory.push(boonId);
    huntState.floor += 1;
    opts.carry = huntState.carry;
    const nextSpec = buildHuntFloorSpec(huntState.floor, opts);
    hideCompletionCard();
    launchHuntFloorSpec(nextSpec);
  }

  // ── Completion Card ───────────────────────────────────────────────────────

  function showCompletionCard(runContext) {
    const card = $('completion-card');
    if (!card || !runContext) return;
    lastCompletionContext = runContext;

    const { maze, player, runRecord, dailyDate, studyTitle, seriesStageResult } = runContext;
    const summary = (player && player.summary) || {};
    const defeated = Boolean(player && player.defeated);
    const inHunt = isHuntActive();
    const prof = getProfile();
    const isActionMode = Boolean(
      defeated ||
      inHunt ||
      runContext.playStyle === 'action' ||
      (player && player.playMode === 'action')
    );
    const timedOut = !defeated && (Boolean(player && player.timedOut) || summary.medal === 'timeout');
    const medal = defeated ? 'defeat' : (summary.medal || (timedOut ? 'timeout' : 'completed'));
    const elapsedMs = Number(summary.elapsedMs !== undefined ? summary.elapsedMs : (player && player.elapsedMs)) || 0;
    const eff = Number(summary.efficiencyPct !== undefined ? summary.efficiencyPct : 100) || 0;
    const optMoves = Number(summary.optimalMoves !== undefined ? summary.optimalMoves : (player && player.optimalMoves)) || 0;
    const actMoves = Number(summary.actualMoves !== undefined ? summary.actualMoves : (player && player.moves)) || 0;
    const wsTotal = Number(summary.waystonesTotal) || (player && Array.isArray(player.waystones) ? player.waystones.length : 0);
    const wsFound = Number(summary.waystonesFound) || (player && Array.isArray(player.waystones) ? player.waystones.filter((w) => w && w.collected).length : 0);
    const hintsUsed = Number(summary.hintsUsed !== undefined ? summary.hintsUsed : (player && player.hintsUsed)) || 0;
    const undoCount = Number(summary.undoCount !== undefined ? summary.undoCount : (player && player.undoCount)) || 0;
    const enemiesSlain = Number(player && player.enemiesDefeated) || 0;
    const potionsCollected = Number(player && player.potionsCollected) || 0;
    const rpgEnabled = Boolean(player && player.rpgEnabled);
    const playerLevel = Number(player && player.level) || 1;
    const playerAttack = Number(player && player.attack) || 0;
    const algoId = (maze && maze.algorithm && (maze.algorithm.id || maze.algorithm)) || runContext.algorithmId || '';
    const newlyUnlockedCodex = (runRecord && runRecord.newlyUnlockedCodex) || runContext.newlyUnlockedCodex || null;
    const guardianSlain = Boolean(player && player.guardianSlain);

    let huntClearedFloor = false;
    let huntFinalFloor = 0;
    let huntFinalScore = 0;
    if (inHunt) {
      if (!defeated && !timedOut) {
        huntClearedFloor = true;
        huntState.totalEnemiesSlain += enemiesSlain;
        const floorBonus = (100 * huntState.floor) + (enemiesSlain * 25) + (guardianSlain ? 200 : 0) + Math.round(eff);
        huntState.score += floorBonus;
        if (player) {
          huntState.carry = {
            level: Math.max(1, Number(player.level) || huntState.carry.level || 1),
            hp: Math.max(1, Number(player.hp) || huntState.carry.hp || 10),
            maxHp: Math.max(10, Number(player.maxHp) || huntState.carry.maxHp || 20),
            xp: Math.max(0, Number(player.xp) || 0),
            xpToNext: Math.max(1, Number(player.xpToNext) || 10),
            attack: Math.max(1, Number(player.attack) || huntState.carry.attack || 3),
          };
        }
        if (prof && typeof prof.recordHuntRun === 'function') {
          prof.recordHuntRun(huntState.floor, huntState.score);
        }
        huntFinalFloor = huntState.floor;
        huntFinalScore = huntState.score;
      } else {
        huntFinalFloor = huntState.floor;
        huntFinalScore = huntState.score;
        if (prof && typeof prof.recordHuntRun === 'function') {
          prof.recordHuntRun(huntFinalFloor, huntFinalScore);
        }
        huntState = null;
      }
    }

    let heading = defeated
      ? 'Defeated in the Labyrinth'
      : (timedOut ? 'Time Expired' : (isActionMode ? 'Labyrinth Conquered' : 'Labyrinth Cleared'));
    let sub = '';
    if (huntClearedFloor) {
      heading = `Hunt Floor ${huntFinalFloor} Cleared`;
      sub = `Score: ${huntFinalScore.toLocaleString()} pts • Choose a Portal Boon`;
    } else if (inHunt && (defeated || timedOut)) {
      heading = `Hunt Ended — Floor ${huntFinalFloor}`;
      sub = `Final Score: ${huntFinalScore.toLocaleString()} pts`;
    } else if (!defeated && seriesStageResult && seriesStageResult.completed && seriesStageResult.summary) {
      heading = 'Flow Series Complete';
      sub = seriesStageResult.summary.seriesTitle || '';
    } else if (!defeated && seriesStageResult && !seriesStageResult.completed) {
      heading = `Stage ${seriesStageResult.nextStageIndex} of ${seriesStageResult.stageCount} Cleared`;
      sub = (activeSeries && activeSeries.spec && activeSeries.spec.title) || '';
    } else if (dailyDate) {
      sub = `Daily Labyrinth • ${dailyDate}`;
    } else if (studyTitle) {
      sub = `Study • ${studyTitle}`;
    }

    const badges = [];
    if (guardianSlain) badges.push('<span class="cc-badge cc-badge-guardian is-gold">👑 Guardian Slain</span>');
    if (runRecord && runRecord.isNewBest && !timedOut && !defeated) badges.push('<span class="cc-badge is-gold">New Personal Best</span>');
    if (summary.flawless && !timedOut && !defeated) badges.push('<span class="cc-badge is-flawless">✦ Flawless</span>');
    if (hintsUsed === 0 && !timedOut && !defeated) badges.push('<span class="cc-badge">Zero Hints</span>');
    if (wsTotal > 0) badges.push(`<span class="cc-badge">◆ ${wsFound}/${wsTotal} Waystones</span>`);

    const codexBannerHtml = newlyUnlockedCodex
      ? `
        <div class="codex-unlock-banner">
          <div class="codex-unlock-text">
            <strong>📖 Codex Entry Unlocked</strong>
            <span>Discover the algorithm behind this labyrinth.</span>
          </div>
          <button type="button" class="cc-btn cc-btn-primary" id="cc-codex-btn">Read Now →</button>
        </div>
      `
      : (algoId ? `<div class="cc-codex-link-row"><button type="button" class="cc-codex-subtle-link" id="cc-codex-link">Read in Codex →</button></div>` : '');

    const huntBoons = huntClearedFloor ? pickHuntBoons(huntFinalFloor) : [];
    const huntPortalHtml = huntClearedFloor
      ? `
        <div class="hunt-portal-grid" role="group" aria-label="Choose a Portal Boon">
          ${huntBoons.map((boon) => `
            <button type="button" class="hunt-portal-card" data-hunt-boon="${escapeHtml(boon.id)}">
              <div class="hunt-portal-icon">${escapeHtml(boon.icon)}</div>
              <div class="hunt-portal-title">${escapeHtml(boon.title)}</div>
              <div class="hunt-portal-desc">${escapeHtml(boon.desc)}</div>
              <span class="hunt-portal-badge">${escapeHtml(boon.badge)}</span>
            </button>
          `).join('')}
        </div>
      `
      : '';

    const allNewMilestones = []
      .concat(runRecord && Array.isArray(runRecord.newMilestones) ? runRecord.newMilestones : [])
      .concat(seriesStageResult && seriesStageResult.summary && Array.isArray(seriesStageResult.summary.newMilestones) ? seriesStageResult.summary.newMilestones : []);

    if (bridge && typeof bridge.showToast === 'function') {
      if (runRecord && runRecord.isNewBest && !timedOut && !defeated) {
        bridge.showToast('New Personal Best', `${formatDuration(elapsedMs)} • ${eff.toFixed(1)}%`, 'best');
      }
      allNewMilestones.forEach((m) => {
        bridge.showToast(`${m.icon || '✦'} ${m.title || 'Milestone Unlocked'}`, m.description || '', 'milestone');
      });
    }

    const milestoneHtml = allNewMilestones.length > 0
      ? `<div class="cc-milestones">${allNewMilestones.map((m) => `<span class="cc-milestone-chip">${escapeHtml(m.icon)} ${escapeHtml(m.title)}</span>`).join('')}</div>`
      : '';

    const seriesNextBtn = (!defeated && seriesStageResult && !seriesStageResult.completed)
      ? `<button type="button" class="cc-btn cc-btn-primary" id="cc-next-stage-btn">Next Stage →</button>`
      : '';

    const compareChecked = bridge && typeof bridge.getState === 'function' && Boolean((bridge.getState() || {}).compareRoute);

    const metricsHtml = isActionMode
      ? `
          <div class="cc-metric">
            <div class="cc-metric-val">${escapeHtml(formatDuration(elapsedMs))}</div>
            <div class="cc-metric-lbl">Time</div>
          </div>
          <div class="cc-metric">
            <div class="cc-metric-val">${enemiesSlain}</div>
            <div class="cc-metric-lbl">Enemies Slain</div>
          </div>
          ${rpgEnabled ? `
          <div class="cc-metric">
            <div class="cc-metric-val">Lv ${playerLevel} / ${playerAttack}</div>
            <div class="cc-metric-lbl">Level / ATK</div>
          </div>
          ` : `
          <div class="cc-metric">
            <div class="cc-metric-val">${actMoves}${optMoves > 0 ? ` / ${optMoves}` : ''}</div>
            <div class="cc-metric-lbl">Moves / Opt</div>
          </div>
          `}
          <div class="cc-metric">
            <div class="cc-metric-val">${potionsCollected}</div>
            <div class="cc-metric-lbl">Potions</div>
          </div>
        `
      : `
          <div class="cc-metric">
            <div class="cc-metric-val">${escapeHtml(formatDuration(elapsedMs))}</div>
            <div class="cc-metric-lbl">Time</div>
          </div>
          <div class="cc-metric">
            <div class="cc-metric-val">${escapeHtml(eff.toFixed(1))}%</div>
            <div class="cc-metric-lbl">Efficiency</div>
          </div>
          <div class="cc-metric">
            <div class="cc-metric-val">${actMoves}${optMoves > 0 ? ` / ${optMoves}` : ''}</div>
            <div class="cc-metric-lbl">Moves / Opt</div>
          </div>
          <div class="cc-metric">
            <div class="cc-metric-val">${hintsUsed} / ${undoCount}</div>
            <div class="cc-metric-lbl">Hints / Undo</div>
          </div>
        `;

    const retryLabel = defeated ? 'Respawn' : 'Retry';

    card.innerHTML = `
      <div class="cc-panel${defeated ? ' is-defeat' : (isActionMode ? ' is-action' : '')}" role="dialog" aria-label="${escapeHtml(heading)}">
        <button type="button" class="cc-close-btn" id="cc-close-btn" title="Dismiss to inspect maze" aria-label="Dismiss">×</button>
        <div class="cc-header">
          <div class="cc-medal" data-medal="${escapeHtml(medal)}">${medalEmoji(medal)}</div>
          <div class="cc-title-wrap">
            <div class="cc-title">${escapeHtml(heading)}</div>
            <div class="cc-subtitle">${escapeHtml(sub || medalLabel(medal))}</div>
          </div>
        </div>

        <div class="cc-metrics">
          ${metricsHtml}
        </div>

        ${badges.length > 0 ? `<div class="cc-badges">${badges.join('')}</div>` : ''}
        ${milestoneHtml}
        ${codexBannerHtml}
        ${huntPortalHtml}

        ${!timedOut && !defeated && !huntClearedFloor ? `
          <label class="cc-compare-toggle">
            <input type="checkbox" id="cc-compare-route" ${compareChecked ? 'checked' : ''} />
            <span>Compare Optimal Route</span>
          </label>
        ` : ''}

        <div class="cc-actions">
          ${huntClearedFloor ? `<button type="button" class="cc-btn cc-btn-ghost" id="cc-end-hunt-btn">End Hunt</button>` : ''}
          ${inHunt && (defeated || timedOut) ? `<button type="button" class="cc-btn cc-btn-primary" id="cc-restart-hunt-btn">Restart Hunt</button>` : ''}
          ${!huntClearedFloor ? seriesNextBtn : ''}
          ${!huntClearedFloor ? `<button type="button" class="cc-btn ${(seriesNextBtn || (inHunt && (defeated || timedOut))) ? '' : 'cc-btn-primary'}" id="cc-retry-btn">${escapeHtml(retryLabel)}</button>` : ''}
          ${!huntClearedFloor ? `<button type="button" class="cc-btn" id="cc-next-btn">Next Maze</button>` : ''}
          <button type="button" class="cc-btn" id="cc-remix-btn">Remix Seed</button>
          <button type="button" class="cc-btn" id="cc-copy-link-btn">Copy Link</button>
          <button type="button" class="cc-btn" id="cc-share-btn">Share</button>
          <button type="button" class="cc-btn cc-btn-ghost" id="cc-inspect-btn">Inspect</button>
        </div>
      </div>
    `;

    if (!isCompletionOpen() && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      lastFocusBeforeCompletion = document.activeElement;
    }
    card.hidden = false;
    card.classList.add('is-open');
    const modals = getModals();
    if (modals) {
      const dialog = card.querySelector('[role="dialog"]') || card;
      modals.push('completion', {
        el: dialog,
        onClose: hideCompletionCard,
        opener: lastFocusBeforeCompletion,
      });
    }
    const primaryBtn = card.querySelector('[data-hunt-boon]') || card.querySelector('#cc-next-stage-btn') || card.querySelector('#cc-restart-hunt-btn') || card.querySelector('#cc-retry-btn') || card.querySelector('#cc-close-btn');
    if (primaryBtn) primaryBtn.focus();

    const closeBtn = card.querySelector('#cc-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', hideCompletionCard);

    const inspectBtn = card.querySelector('#cc-inspect-btn');
    if (inspectBtn) inspectBtn.addEventListener('click', hideCompletionCard);

    const nextStageBtn = card.querySelector('#cc-next-stage-btn');
    if (nextStageBtn) nextStageBtn.addEventListener('click', advanceToNextSeriesStage);

    const endHuntBtn = card.querySelector('#cc-end-hunt-btn');
    if (endHuntBtn) {
      endHuntBtn.addEventListener('click', () => {
        abortHunt();
        hideCompletionCard();
      });
    }

    const restartHuntBtn = card.querySelector('#cc-restart-hunt-btn');
    if (restartHuntBtn) {
      restartHuntBtn.addEventListener('click', () => {
        startHunt();
      });
    }

    card.querySelectorAll('[data-hunt-boon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyHuntBoonAndAdvance(btn.getAttribute('data-hunt-boon'));
      });
    });

    const codexBtn = card.querySelector('#cc-codex-btn');
    if (codexBtn) {
      codexBtn.addEventListener('click', () => {
        if (bridge && typeof bridge.openCodex === 'function') {
          bridge.openCodex(newlyUnlockedCodex);
        }
      });
    }

    const codexLink = card.querySelector('#cc-codex-link');
    if (codexLink) {
      codexLink.addEventListener('click', () => {
        if (bridge && typeof bridge.openCodex === 'function') {
          bridge.openCodex(algoId);
        }
      });
    }

    const remixBtn = card.querySelector('#cc-remix-btn');
    if (remixBtn) {
      remixBtn.addEventListener('click', () => {
        hideCompletionCard();
        if (bridge && typeof bridge.remixSeed === 'function') {
          bridge.remixSeed();
        }
      });
    }

    const copyLinkBtn = card.querySelector('#cc-copy-link-btn');
    if (copyLinkBtn) {
      copyLinkBtn.addEventListener('click', () => {
        if (bridge && typeof bridge.copyShareLink === 'function') {
          const res = bridge.copyShareLink();
          if (typeof res === 'string' && res) {
            copyToClipboard(res, copyLinkBtn, 'Copy Link');
          } else {
            copyLinkBtn.textContent = 'Copied!';
            setTimeout(() => {
              if (copyLinkBtn && copyLinkBtn.isConnected) copyLinkBtn.textContent = 'Copy Link';
            }, 1600);
          }
        }
      });
    }

    const retryBtn = card.querySelector('#cc-retry-btn');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        hideCompletionCard();
        if (bridge && typeof bridge.retryCurrentMaze === 'function') bridge.retryCurrentMaze();
      });
    }

    const nextBtn = card.querySelector('#cc-next-btn');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        hideCompletionCard();
        clearSeries();
        if (bridge && typeof bridge.nextSameSettingsMaze === 'function') bridge.nextSameSettingsMaze();
      });
    }

    const shareBtn = card.querySelector('#cc-share-btn');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => {
        const prof = getProfile();
        const text = prof
          ? prof.formatShareCard({
            maze,
            player,
            dailyDate,
            studyTitle,
            seriesTitle: (seriesStageResult && seriesStageResult.summary && seriesStageResult.summary.seriesTitle) || '',
          })
          : `Minotaur — ${formatDuration(elapsedMs)} • ${eff.toFixed(1)}%`;
        copyToClipboard(text, shareBtn, 'Share');
      });
    }

    const compareInput = card.querySelector('#cc-compare-route');
    if (compareInput) {
      compareInput.addEventListener('change', () => {
        if (bridge && typeof bridge.setRouteCompare === 'function') {
          bridge.setRouteCompare(compareInput.checked);
        }
      });
    }

    if (seriesStageResult && seriesStageResult.completed) {
      clearSeries();
    }
    syncDailyBadge();
  }

  function hideCompletionCard() {
    const card = $('completion-card');
    if (!card) return;
    const wasOpen = card.classList.contains('is-open') || !card.hidden;
    if (!wasOpen) return;
    card.classList.remove('is-open');
    card.hidden = true;
    const modals = getModals();
    if (modals) {
      modals.pop('completion');
    }
    if (lastFocusBeforeCompletion && lastFocusBeforeCompletion.isConnected) {
      lastFocusBeforeCompletion.focus();
      lastFocusBeforeCompletion = null;
    }
  }

  function isCompletionOpen() {
    const card = $('completion-card');
    if (!card) return false;
    return card.classList.contains('is-open') && !card.hidden;
  }

  // ── Init & DOM wiring ─────────────────────────────────────────────────────

  function bindJournalListeners() {
    if (journalListenersBound) return;
    journalListenersBound = true;

    const dailyBtn = $('daily-btn');
    if (dailyBtn) {
      dailyBtn.addEventListener('click', () => {
        if (isJournalOpen() && activeTab === 'daily') closeJournal();
        else openJournal('daily');
      });
    }

    const modal = $('journal-modal');
    if (modal) {
      const tabButtons = Array.from(modal.querySelectorAll('[data-journal-tab]'));
      tabButtons.forEach((btn, idx) => {
        btn.addEventListener('click', () => {
          renderJournalTab(btn.dataset.journalTab);
        });
        btn.addEventListener('keydown', (e) => {
          let nextIdx = -1;
          if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabButtons.length;
          else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = tabButtons.length - 1;
          if (nextIdx >= 0) {
            e.preventDefault();
            const target = tabButtons[nextIdx];
            renderJournalTab(target.dataset.journalTab);
            target.focus();
          }
        });
      });

      const closeBtn = modal.querySelector('[data-journal-close]');
      if (closeBtn) closeBtn.addEventListener('click', closeJournal);

      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeJournal();
      });
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', (e) => {
        if (e.defaultPrevented) return;
        const modals = getModals();
        if (modals && (modals.isOpen('journal') || modals.isOpen('completion'))) {
          return;
        }
        if (e.key === 'Escape') {
          if (isJournalOpen()) {
            e.preventDefault();
            closeJournal();
          } else if (isCompletionOpen()) {
            e.preventDefault();
            hideCompletionCard();
          }
          return;
        }
        if (e.key === 'Tab') {
          if (isJournalOpen()) {
            const dialog = ($('journal-modal') && ($('journal-modal').querySelector('[role="dialog"]') || $('journal-modal'))) || null;
            trapFocusKey(e, dialog);
          } else if (isCompletionOpen()) {
            const card = $('completion-card');
            const dialog = (card && (card.querySelector('[role="dialog"]') || card)) || null;
            trapFocusKey(e, dialog);
          }
        }
      });
    }
  }

  function init(bridgeObj) {
    bridge = bridgeObj || {};
    bindJournalListeners();
    syncDailyBadge();
  }

  function setCatalogs(newDailySpec, newStudiesCatalog) {
    if (newDailySpec) dailySpec = newDailySpec;
    if (newStudiesCatalog) studiesCatalog = newStudiesCatalog;
    syncDailyBadge();
    if (isJournalOpen()) {
      renderJournalTab(activeTab);
    }
  }

  global.MinotaurGameUI = {
    init,
    setCatalogs,
    openJournal,
    closeJournal,
    isJournalOpen,
    updatePuzzleHud,
    showCompletionCard,
    hideCompletionCard,
    isCompletionOpen,
    syncDailyBadge,
    getActiveSeries,
    clearSeries,
    startSeries,
    handleSeriesStageComplete,
    startHunt,
    isHuntActive,
    getHuntState,
    abortHunt,
    getLastCompletionContext: function () {
      return lastCompletionContext;
    },
  };
})(window);
