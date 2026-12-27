(function (global) {
  'use strict';

  let bridge = null;
  let dailySpec = null;
  let studiesCatalog = null;
  let activeTab = 'daily';
  let activeSeries = null; // { spec, stageIndex, stageResults: [], startedAt }
  let lastCompletionContext = null;
  let journalListenersBound = false;
  let hudListenersBound = false;
  let lastFocusBeforeJournal = null;
  let lastFocusBeforeCompletion = null;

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
          rowsHtml += `<td class="atlas-cell is-na" title="${escapeHtml(row.topologyName)} × ${escapeHtml(cell.algorithmName)} (Square grid only)">·</td>`;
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
        <span><span class="atlas-dot is-na">·</span> Grid Only</span>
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
          URL.revokeObjectURL(url);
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
    modal.classList.remove('is-open');
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    if (wasOpen) {
      if (lastFocusBeforeJournal && lastFocusBeforeJournal.isConnected) {
        lastFocusBeforeJournal.focus();
      }
      lastFocusBeforeJournal = null;
      if (bridge && typeof bridge.onJournalToggle === 'function') {
        bridge.onJournalToggle(false);
      }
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
    }
  }

  function updatePuzzleHud(appState, liveElapsedMs) {
    const hud = $('viewport-puzzle-hud');
    if (!hud) return;

    const player = appState && appState.player;
    const active = Boolean(player && player.active);
    const hasPuzzleFeatures = active && (
      player.playMode === 'time_trial' ||
      Boolean(player.par && player.par.goldMs > 0) ||
      (Array.isArray(player.waystones) && player.waystones.length > 0) ||
      (Number(player.fogRadius) > 0) ||
      Boolean(activeSeries)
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

    // Series pill
    const seriesEl = hud.querySelector('.vp-hud-series-pill');
    if (seriesEl) {
      if (activeSeries && activeSeries.spec && Array.isArray(activeSeries.spec.stages)) {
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

  // ── Completion Card ───────────────────────────────────────────────────────

  function showCompletionCard(runContext) {
    const card = $('completion-card');
    if (!card || !runContext) return;
    lastCompletionContext = runContext;

    const { maze, player, runRecord, dailyDate, studyTitle, seriesStageResult } = runContext;
    const summary = (player && player.summary) || {};
    const defeated = Boolean(player && player.defeated);
    const isActionMode = Boolean(
      defeated ||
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

    let heading = defeated
      ? 'Defeated in the Labyrinth'
      : (timedOut ? 'Time Expired' : (isActionMode ? 'Labyrinth Conquered' : 'Labyrinth Cleared'));
    let sub = '';
    if (!defeated && seriesStageResult && seriesStageResult.completed && seriesStageResult.summary) {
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
    if (runRecord && runRecord.isNewBest && !timedOut && !defeated) badges.push('<span class="cc-badge is-gold">New Personal Best</span>');
    if (summary.flawless && !timedOut && !defeated) badges.push('<span class="cc-badge is-flawless">✦ Flawless</span>');
    if (hintsUsed === 0 && !timedOut && !defeated) badges.push('<span class="cc-badge">Zero Hints</span>');
    if (wsTotal > 0) badges.push(`<span class="cc-badge">◆ ${wsFound}/${wsTotal} Waystones</span>`);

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

        ${!timedOut && !defeated ? `
          <label class="cc-compare-toggle">
            <input type="checkbox" id="cc-compare-route" ${compareChecked ? 'checked' : ''} />
            <span>Compare Optimal Route</span>
          </label>
        ` : ''}

        <div class="cc-actions">
          ${seriesNextBtn}
          <button type="button" class="cc-btn ${seriesNextBtn ? '' : 'cc-btn-primary'}" id="cc-retry-btn">${escapeHtml(retryLabel)}</button>
          <button type="button" class="cc-btn" id="cc-next-btn">Next Maze</button>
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
    const primaryBtn = card.querySelector('#cc-next-stage-btn') || card.querySelector('#cc-retry-btn') || card.querySelector('#cc-close-btn');
    if (primaryBtn) primaryBtn.focus();

    const closeBtn = card.querySelector('#cc-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', hideCompletionCard);

    const inspectBtn = card.querySelector('#cc-inspect-btn');
    if (inspectBtn) inspectBtn.addEventListener('click', hideCompletionCard);

    const nextStageBtn = card.querySelector('#cc-next-stage-btn');
    if (nextStageBtn) nextStageBtn.addEventListener('click', advanceToNextSeriesStage);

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
    card.classList.remove('is-open');
    card.hidden = true;
    if (wasOpen && lastFocusBeforeCompletion && lastFocusBeforeCompletion.isConnected) {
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
        if (e.key === 'Escape') {
          if (isJournalOpen()) closeJournal();
          else if (isCompletionOpen()) hideCompletionCard();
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
    getLastCompletionContext: function () {
      return lastCompletionContext;
    },
  };
})(window);
