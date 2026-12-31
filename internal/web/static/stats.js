(function (global) {
  'use strict';

  const TABS = ['overview', 'combat', 'breakdown', 'history'];
  const HISTORY_FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'solved', label: 'Solved' },
    { id: 'time_trial', label: 'Time Trial' },
    { id: 'action', label: 'Action' },
    { id: 'defeated', label: 'Defeated' },
  ];

  let bridge = null;
  let activeTab = 'overview';
  let historyFilter = 'all';
  let listenersBound = false;
  let lastFocusBeforeOpen = null;
  let resetArmed = false;
  let resetTimer = null;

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

  function formatLongDuration(ms) {
    const safe = Math.max(0, Math.round(Number(ms) || 0));
    const totalSec = Math.floor(safe / 1000);
    const hours = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hours > 0) return `${hours}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }

  function formatRelativeDate(ts) {
    const n = Number(ts) || 0;
    if (n <= 0) return '';
    try {
      const dt = new Date(n);
      const diffMs = Date.now() - n;
      const mins = Math.floor(diffMs / 60000);
      if (mins < 1) return 'Just now';
      if (mins < 60) return `${mins}m ago`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `${hours}h ago`;
      const days = Math.floor(hours / 24);
      if (days < 7) return `${days}d ago`;
      return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch (_) {
      return '';
    }
  }

  function formatNumber(n) {
    return (Math.round(Number(n) || 0)).toLocaleString();
  }

  function outcomeLabel(run) {
    if (!run) return 'Unknown';
    if (run.outcome === 'defeated') return 'Defeated';
    if (run.outcome === 'timeout') return 'Timed Out';
    if (run.flawless) return 'Flawless';
    return 'Cleared';
  }

  function medalBadge(medal) {
    switch (medal) {
      case 'gold': return '🥇 Gold';
      case 'silver': return '🥈 Silver';
      case 'bronze': return '🥉 Bronze';
      case 'timeout': return '⌛ Time Up';
      case 'defeated': return '☠ Defeat';
      default: return '◈ Clear';
    }
  }

  function playModeLabel(mode) {
    if (mode === 'time_trial') return 'Time Trial';
    if (mode === 'action') return 'Action';
    return 'Explore';
  }

  function getProfile() {
    return global.MinotaurProfile || null;
  }

  function getSFX() {
    return global.MinotaurSFX || null;
  }

  function notify(msg) {
    if (bridge && typeof bridge.onNotice === 'function') {
      bridge.onNotice(msg);
    }
  }

  function getSummary() {
    const prof = getProfile();
    if (!prof || typeof prof.getStatsSummary !== 'function') return null;
    const topologies = (bridge && typeof bridge.getTopologies === 'function') ? bridge.getTopologies() : [];
    const algorithms = (bridge && typeof bridge.getAlgorithms === 'function') ? bridge.getAlgorithms() : [];
    return prof.getStatsSummary(topologies, algorithms);
  }

  // ── Focus trap helpers ────────────────────────────────────────────────────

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

  // ── SVG Efficiency Trend chart ────────────────────────────────────────────

  function renderEfficiencyChart(trend) {
    if (!Array.isArray(trend) || trend.length === 0) {
      return `
        <div class="stats-chart-empty">
          Clear a labyrinth to begin tracking your efficiency trend.
        </div>
      `;
    }

    const width = 560;
    const height = 156;
    const padL = 34;
    const padR = 12;
    const padT = 16;
    const padB = 24;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;
    const count = trend.length;
    const slotW = innerW / Math.max(count, 1);
    const barW = Math.min(24, Math.max(8, slotW * 0.56));

    const gridLines = [0, 50, 100].map((val) => {
      const y = padT + innerH - (val / 100) * innerH;
      return `
        <line class="stats-chart-grid" x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" />
        <text class="stats-chart-label" x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${val}%</text>
      `;
    }).join('');

    const bars = [];
    const points = [];
    const dots = [];

    for (let i = 0; i < count; i++) {
      const item = trend[i];
      const eff = Math.min(100, Math.max(0, Number(item.efficiencyPct) || 0));
      const cx = padL + slotW * i + slotW / 2;
      const barH = Math.max(2, (eff / 100) * innerH);
      const y = padT + innerH - barH;
      const barClass = item.flawless ? 'stats-chart-bar is-flawless' : 'stats-chart-bar';
      const title = `${item.topology} • ${item.algorithmName} (${item.dims}) — ${eff.toFixed(1)}% • ${formatDuration(item.elapsedMs)}`;

      bars.push(`<rect class="${barClass}" x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3"><title>${escapeHtml(title)}</title></rect>`);
      points.push(`${cx.toFixed(1)},${y.toFixed(1)}`);
      dots.push(`<circle class="stats-chart-dot${item.flawless ? ' is-flawless' : ''}" cx="${cx.toFixed(1)}" cy="${y.toFixed(1)}" r="3"><title>${escapeHtml(title)}</title></circle>`);
    }

    const lineSvg = count > 1
      ? `<polyline class="stats-chart-line" points="${points.join(' ')}" fill="none" />`
      : '';

    const axisCaption = count === 1
      ? 'Last clear'
      : `Last ${count} clears (oldest → newest)`;

    return `
      <div class="stats-chart-wrap">
        <svg class="stats-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Efficiency trend for recent cleared runs">
          ${gridLines}
          ${bars.join('')}
          ${lineSvg}
          ${dots.join('')}
          <text class="stats-chart-caption" x="${padL}" y="${height - 6}">${escapeHtml(axisCaption)}</text>
        </svg>
      </div>
    `;
  }

  // ── Tab renderers ─────────────────────────────────────────────────────────

  function renderOverview(summary) {
    const t = summary.totals;
    const totalMedals = t.goldMedals + t.silverMedals + t.bronzeMedals;

    const kpiHtml = `
      <div class="stats-kpi-grid">
        <div class="stats-kpi-card">
          <div class="stats-kpi-label">Clears &amp; Win Rate</div>
          <div class="stats-kpi-value">${formatNumber(t.solves)}</div>
          <div class="stats-kpi-sub">${summary.winRate.toFixed(1)}% win rate • ${formatNumber(t.attempts)} runs</div>
        </div>
        <div class="stats-kpi-card">
          <div class="stats-kpi-label">Play Time &amp; Fastest</div>
          <div class="stats-kpi-value">${escapeHtml(formatLongDuration(t.totalPlayTimeMs))}</div>
          <div class="stats-kpi-sub">Best: ${t.fastestSolveMs > 0 ? escapeHtml(formatDuration(t.fastestSolveMs)) : '—'} • Avg: ${summary.avgSolveMs > 0 ? escapeHtml(formatDuration(summary.avgSolveMs)) : '—'}</div>
        </div>
        <div class="stats-kpi-card">
          <div class="stats-kpi-label">Career Efficiency</div>
          <div class="stats-kpi-value">${summary.avgEfficiency.toFixed(1)}%</div>
          <div class="stats-kpi-sub">✦ ${formatNumber(t.flawless)} flawless • ${summary.weightedEfficiency.toFixed(1)}% wtd</div>
        </div>
        <div class="stats-kpi-card">
          <div class="stats-kpi-label">Win Streak</div>
          <div class="stats-kpi-value">${formatNumber(t.currentWinStreak)}</div>
          <div class="stats-kpi-sub">Best streak: ${formatNumber(t.bestWinStreak)}</div>
        </div>
        <div class="stats-kpi-card">
          <div class="stats-kpi-label">Medals</div>
          <div class="stats-kpi-value">${formatNumber(totalMedals)}</div>
          <div class="stats-kpi-sub">🥇 ${t.goldMedals} • 🥈 ${t.silverMedals} • 🥉 ${t.bronzeMedals}</div>
        </div>
        <div class="stats-kpi-card">
          <div class="stats-kpi-label">Total Moves</div>
          <div class="stats-kpi-value">${formatNumber(t.totalMoves)}</div>
          <div class="stats-kpi-sub">◆ ${formatNumber(t.totalWaystonesCollected)} waystones • ${formatNumber(t.totalHintsUsed)} hints</div>
        </div>
      </div>
    `;

    const playStyleRows = summary.playStyleBreakdown.map((item) => `
      <div class="stats-bar-row">
        <div class="stats-bar-meta">
          <span class="stats-bar-name">${escapeHtml(item.label)}</span>
          <span class="stats-bar-value">${formatNumber(item.count)} (${item.pct.toFixed(0)}%)</span>
        </div>
        <div class="stats-bar-track">
          <div class="stats-bar-fill is-mode-${escapeHtml(item.id)}" style="width: ${Math.min(100, Math.max(0, item.pct))}%"></div>
        </div>
      </div>
    `).join('');

    const dimRows = summary.dimensionBreakdown.map((item) => `
      <div class="stats-bar-row">
        <div class="stats-bar-meta">
          <span class="stats-bar-name">${escapeHtml(item.label)}</span>
          <span class="stats-bar-value">${formatNumber(item.solves)} clears (${item.pct.toFixed(0)}%)</span>
        </div>
        <div class="stats-bar-track">
          <div class="stats-bar-fill is-dim-${item.dimension}" style="width: ${Math.min(100, Math.max(0, item.pct))}%"></div>
        </div>
      </div>
    `).join('');

    const favTopo = summary.favoriteTopology;
    const favAlgo = summary.favoriteAlgorithm;
    const prof = getProfile();
    const codexUnlocked = (prof && typeof prof.getCodexCount === 'function') ? prof.getCodexCount() : 0;
    const codexTotal = 24;
    const huntStats = (prof && typeof prof.getHuntStats === 'function') ? prof.getHuntStats() : null;
    const huntFloor = huntStats ? (Number(huntStats.bestFloor) || 0) : 0;
    const huntScore = huntStats ? (Number(huntStats.bestScore) || 0) : 0;
    const huntRuns = huntStats ? (Number(huntStats.runs) || 0) : 0;

    const favHtml = `
      <div class="stats-favorites-grid">
        <div class="stats-favorite-card">
          <div class="stats-favorite-label">Favorite Topology</div>
          <div class="stats-favorite-value">${favTopo ? escapeHtml(favTopo.name) : '—'}</div>
          <div class="stats-favorite-sub">${favTopo ? `${formatNumber(favTopo.solves)} clears • Best ${favTopo.bestMs > 0 ? escapeHtml(formatDuration(favTopo.bestMs)) : '—'}` : 'No runs recorded yet'}</div>
        </div>
        <div class="stats-favorite-card">
          <div class="stats-favorite-label">Favorite Algorithm</div>
          <div class="stats-favorite-value">${favAlgo ? escapeHtml(favAlgo.name) : '—'}</div>
          <div class="stats-favorite-sub">${favAlgo ? `${formatNumber(favAlgo.solves)} clears • ${favAlgo.avgEfficiency.toFixed(1)}% avg eff` : 'No runs recorded yet'}</div>
        </div>
        <div class="stats-favorite-card">
          <div class="stats-favorite-label">Codex Progress</div>
          <div class="stats-favorite-value">${formatNumber(codexUnlocked)} / ${codexTotal}</div>
          <div class="stats-favorite-sub">${Math.round((codexUnlocked / codexTotal) * 100)}% algorithms discovered</div>
        </div>
        <div class="stats-favorite-card">
          <div class="stats-favorite-label">Best Hunt Floor / Score</div>
          <div class="stats-favorite-value">${huntFloor > 0 ? `Floor ${formatNumber(huntFloor)}` : '—'}</div>
          <div class="stats-favorite-sub">${huntFloor > 0 ? `${formatNumber(huntScore)} pts • ${formatNumber(huntRuns)} run${huntRuns === 1 ? '' : 's'}` : 'No Hunt runs yet'}</div>
        </div>
      </div>
    `;

    return `
      <div class="stats-panel" role="tabpanel" aria-labelledby="stats-tab-overview">
        ${kpiHtml}
        <div class="stats-split-grid">
          <section class="stats-section-card">
            <h3 class="stats-section-title">Play Style</h3>
            <div class="stats-bar-list">${playStyleRows}</div>
          </section>
          <section class="stats-section-card">
            <h3 class="stats-section-title">Dimensions</h3>
            <div class="stats-bar-list">${dimRows}</div>
          </section>
        </div>
        ${favHtml}
        <section class="stats-section-card">
          <div class="stats-section-head">
            <h3 class="stats-section-title">Efficiency Trend</h3>
            <span class="stats-section-meta">Last ${summary.recentEfficiencyTrend.length} solved</span>
          </div>
          ${renderEfficiencyChart(summary.recentEfficiencyTrend)}
        </section>
      </div>
    `;
  }

  function renderCombat(summary) {
    const c = summary.combatSummary;
    const combatEmpty = c.actionAttempts === 0 && c.enemiesDefeated === 0 && c.potionsCollected === 0;

    return `
      <div class="stats-panel" role="tabpanel" aria-labelledby="stats-tab-combat">
        <div class="stats-kpi-grid stats-kpi-grid--combat">
          <div class="stats-kpi-card">
            <div class="stats-kpi-label">Action Clears</div>
            <div class="stats-kpi-value">${formatNumber(c.actionSolves)}</div>
            <div class="stats-kpi-sub">Survivals in Action mode</div>
          </div>
          <div class="stats-kpi-card">
            <div class="stats-kpi-label">Action Defeats</div>
            <div class="stats-kpi-value">${formatNumber(c.actionDefeats)}</div>
            <div class="stats-kpi-sub">Fallen to the Minotaur's kin</div>
          </div>
          <div class="stats-kpi-card">
            <div class="stats-kpi-label">Action Win Rate</div>
            <div class="stats-kpi-value">${c.actionWinRate.toFixed(1)}%</div>
            <div class="stats-kpi-sub">${formatNumber(c.actionAttempts)} total Action runs</div>
          </div>
          <div class="stats-kpi-card">
            <div class="stats-kpi-label">Enemies Defeated</div>
            <div class="stats-kpi-value">${formatNumber(c.enemiesDefeated)}</div>
            <div class="stats-kpi-sub">Labyrinth Hunter milestone at 10</div>
          </div>
          <div class="stats-kpi-card">
            <div class="stats-kpi-label">Avg Kills / Run</div>
            <div class="stats-kpi-value">${c.avgKillsPerRun.toFixed(1)}</div>
            <div class="stats-kpi-sub">Across all Action attempts</div>
          </div>
          <div class="stats-kpi-card">
            <div class="stats-kpi-label">Highest RPG Level</div>
            <div class="stats-kpi-value">${c.highestRpgLevel > 0 ? `Lv ${formatNumber(c.highestRpgLevel)}` : '—'}</div>
            <div class="stats-kpi-sub">Peak progression reached</div>
          </div>
          <div class="stats-kpi-card">
            <div class="stats-kpi-label">Potions Collected</div>
            <div class="stats-kpi-value">${formatNumber(c.potionsCollected)}</div>
            <div class="stats-kpi-sub">Restorative draughts consumed</div>
          </div>
        </div>
        ${combatEmpty ? `
          <div class="stats-empty-state">
            <p class="stats-empty-title">No Action runs recorded yet.</p>
            <p class="stats-empty-sub">Switch to <strong>Action</strong> mode to battle patrolling enemies, earn XP levels, and collect healing potions.</p>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderBreakdownTable(title, rows, kind) {
    if (!rows || rows.length === 0) {
      return `
        <section class="stats-section-card">
          <h3 class="stats-section-title">${escapeHtml(title)}</h3>
          <div class="stats-empty-state stats-empty-state--compact">
            No ${escapeHtml(kind === 'topology' ? 'topology' : 'algorithm')} records yet. Clear a maze to populate this table.
          </div>
        </section>
      `;
    }

    const bodyRows = rows.map((row) => {
      const dimBadge = kind === 'topology' && row.dimension
        ? `<span class="stats-dim-chip">${row.dimension}D</span>`
        : '';
      const dataAttr = kind === 'topology'
        ? `data-stats-launch-topo="${escapeHtml(row.id)}"`
        : `data-stats-launch-algo="${escapeHtml(row.id)}"`;
      return `
        <tr>
          <td class="stats-td-name">
            <span class="stats-row-title">${escapeHtml(row.name)}</span>
            ${dimBadge}
          </td>
          <td class="stats-td-num">${formatNumber(row.solves)}${row.attempts > row.solves ? `<span class="stats-muted"> / ${formatNumber(row.attempts)}</span>` : ''}</td>
          <td class="stats-td-num">${row.bestMs > 0 ? escapeHtml(formatDuration(row.bestMs)) : '—'}</td>
          <td class="stats-td-num">${row.avgEfficiency > 0 ? `${row.avgEfficiency.toFixed(1)}%` : '—'}</td>
          <td class="stats-td-action">
            <button type="button" class="stats-btn stats-btn--xs" ${dataAttr}>Play</button>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <section class="stats-section-card">
        <div class="stats-section-head">
          <h3 class="stats-section-title">${escapeHtml(title)}</h3>
          <span class="stats-section-meta">${rows.length} tracked</span>
        </div>
        <div class="stats-table-wrap">
          <table class="stats-table">
            <thead>
              <tr>
                <th>Name</th>
                <th class="stats-th-num">Clears</th>
                <th class="stats-th-num">Best Time</th>
                <th class="stats-th-num">Avg Eff</th>
                <th class="stats-th-action"></th>
              </tr>
            </thead>
            <tbody>
              ${bodyRows}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderBreakdown(summary) {
    return `
      <div class="stats-panel" role="tabpanel" aria-labelledby="stats-tab-breakdown">
        ${renderBreakdownTable('Topologies', summary.topologyRows, 'topology')}
        ${renderBreakdownTable('Algorithms', summary.algorithmRows, 'algorithm')}
      </div>
    `;
  }

  function filterRuns(runs, filterId) {
    if (!Array.isArray(runs)) return [];
    switch (filterId) {
      case 'solved':
        return runs.filter((r) => r && r.outcome === 'solved');
      case 'time_trial':
        return runs.filter((r) => r && r.playMode === 'time_trial');
      case 'action':
        return runs.filter((r) => r && r.playMode === 'action');
      case 'defeated':
        return runs.filter((r) => r && (r.outcome === 'defeated' || r.outcome === 'timeout'));
      default:
        return runs;
    }
  }

  function renderHistory(summary) {
    const filterHtml = HISTORY_FILTERS.map((f) => {
      const active = f.id === historyFilter;
      return `<button type="button" class="stats-filter-pill${active ? ' is-active' : ''}" data-stats-filter="${escapeHtml(f.id)}" aria-pressed="${active ? 'true' : 'false'}">${escapeHtml(f.label)}</button>`;
    }).join('');

    const filtered = filterRuns(summary.recentRuns, historyFilter);
    const listHtml = filtered.length === 0
      ? `<div class="stats-empty-state">No matching runs in history yet.</div>`
      : filtered.map((run, idx) => {
        const origIdx = summary.recentRuns.indexOf(run);
        const outcomeClass = run.outcome === 'defeated'
          ? 'is-defeated'
          : (run.outcome === 'timeout' ? 'is-timeout' : (run.flawless ? 'is-flawless' : 'is-solved'));
        const combatParts = [];
        if (run.playMode === 'action' || run.enemiesDefeated > 0 || run.level > 0) {
          if (run.enemiesDefeated > 0) combatParts.push(`⚔ ${run.enemiesDefeated}`);
          if (run.level > 0) combatParts.push(`Lv ${run.level}`);
          if (run.potionsCollected > 0) combatParts.push(`🧪 ${run.potionsCollected}`);
        }
        const metaParts = [
          escapeHtml(formatDuration(run.elapsedMs)),
          `${run.efficiencyPct.toFixed(1)}% eff`,
          `${formatNumber(run.moves)} moves`,
        ];
        if (combatParts.length > 0) metaParts.push(escapeHtml(combatParts.join(' • ')));

        return `
          <div class="stats-history-row ${outcomeClass}">
            <div class="stats-history-main">
              <div class="stats-history-top">
                <span class="stats-outcome-badge ${outcomeClass}">${escapeHtml(outcomeLabel(run))}</span>
                <span class="stats-history-mode">${escapeHtml(playModeLabel(run.playMode))}</span>
                ${run.outcome === 'solved' ? `<span class="stats-history-medal">${escapeHtml(medalBadge(run.medal))}</span>` : ''}
                <span class="stats-history-time">${escapeHtml(formatRelativeDate(run.ts))}</span>
              </div>
              <div class="stats-history-title">
                ${escapeHtml(run.topology)} • ${escapeHtml(run.algorithmName)} <span class="stats-muted">(${escapeHtml(run.dims || `${run.width}×${run.height}`)})</span>
              </div>
              <div class="stats-history-meta">${metaParts.join(' · ')}</div>
            </div>
            <div class="stats-history-actions">
              <button type="button" class="stats-btn stats-btn--xs" data-stats-replay="${origIdx >= 0 ? origIdx : idx}">Replay Seed</button>
            </div>
          </div>
        `;
      }).join('');

    return `
      <div class="stats-panel" role="tabpanel" aria-labelledby="stats-tab-history">
        <div class="stats-filter-bar" role="group" aria-label="Filter recent runs">
          ${filterHtml}
        </div>
        <div class="stats-history-list">
          ${listHtml}
        </div>
        <section class="stats-section-card stats-profile-actions">
          <h3 class="stats-section-title">Profile Data</h3>
          <p class="stats-section-sub">Export a backup of your stats, personal bests, and milestones, or restore from JSON.</p>
          <div class="stats-profile-btns">
            <button type="button" class="stats-btn" id="stats-export-btn">Export JSON</button>
            <label class="stats-btn stats-file-btn" tabindex="0" role="button">
              Import JSON
              <input type="file" id="stats-import-input" accept="application/json,.json" hidden />
            </label>
            <button type="button" class="stats-btn stats-btn--danger${resetArmed ? ' is-armed' : ''}" id="stats-reset-btn">
              ${resetArmed ? 'Confirm Reset' : 'Reset Profile'}
            </button>
          </div>
          <div class="stats-inline-notice" id="stats-notice" role="status" aria-live="polite"></div>
        </section>
      </div>
    `;
  }

  function showInlineNotice(msg, isError) {
    const el = $('stats-notice');
    if (el) {
      el.textContent = msg || '';
      el.classList.toggle('is-error', Boolean(isError));
    }
    notify(msg);
  }

  function clearResetArm() {
    resetArmed = false;
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }
    const btn = $('stats-reset-btn');
    if (btn) {
      btn.classList.remove('is-armed');
      btn.textContent = 'Reset Profile';
    }
  }

  // ── Rendering & tab switching ─────────────────────────────────────────────

  function updateTabButtons() {
    const modal = $('stats-modal');
    if (!modal) return;
    modal.querySelectorAll('[data-stats-tab]').forEach((btn) => {
      const tab = btn.getAttribute('data-stats-tab');
      const isSelected = tab === activeTab;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      btn.setAttribute('tabindex', isSelected ? '0' : '-1');
    });
  }

  function render() {
    const body = $('stats-body');
    if (!body) return;
    updateTabButtons();

    const summary = getSummary();
    if (!summary) {
      body.innerHTML = `<div class="stats-empty-state">Profile storage is unavailable.</div>`;
      return;
    }

    if (activeTab === 'combat') body.innerHTML = renderCombat(summary);
    else if (activeTab === 'breakdown') body.innerHTML = renderBreakdown(summary);
    else if (activeTab === 'history') body.innerHTML = renderHistory(summary);
    else body.innerHTML = renderOverview(summary);
  }

  function handleBodyClick(e) {
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;

    const filterBtn = target.closest('[data-stats-filter]');
    if (filterBtn) {
      const next = filterBtn.getAttribute('data-stats-filter');
      if (next && next !== historyFilter) {
        historyFilter = next;
        const sfx = getSFX();
        if (sfx) sfx.play('click');
        render();
      }
      return;
    }

    const launchTopoBtn = target.closest('[data-stats-launch-topo]');
    if (launchTopoBtn) {
      const topoId = launchTopoBtn.getAttribute('data-stats-launch-topo');
      if (bridge && typeof bridge.launchConfig === 'function' && topoId) {
        const sfx = getSFX();
        if (sfx) sfx.play('click');
        close();
        bridge.launchConfig(topoId, null);
      }
      return;
    }

    const launchAlgoBtn = target.closest('[data-stats-launch-algo]');
    if (launchAlgoBtn) {
      const algoId = launchAlgoBtn.getAttribute('data-stats-launch-algo');
      if (bridge && typeof bridge.launchConfig === 'function' && algoId) {
        const sfx = getSFX();
        if (sfx) sfx.play('click');
        close();
        bridge.launchConfig(null, algoId);
      }
      return;
    }

    const replayBtn = target.closest('[data-stats-replay]');
    if (replayBtn) {
      const idx = Number(replayBtn.getAttribute('data-stats-replay'));
      const summary = getSummary();
      const run = summary && summary.recentRuns && Number.isInteger(idx) ? summary.recentRuns[idx] : null;
      if (run && bridge && typeof bridge.replayRun === 'function') {
        const sfx = getSFX();
        if (sfx) sfx.play('click');
        close();
        bridge.replayRun(run);
      }
      return;
    }

    if (target.closest('#stats-export-btn')) {
      const prof = getProfile();
      if (!prof || typeof prof.exportJSON !== 'function') return;
      try {
        const json = prof.exportJSON();
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `minotaur-profile-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showInlineNotice('Profile exported.', false);
      } catch (_) {
        showInlineNotice('Export failed.', true);
      }
      return;
    }

    if (target.closest('#stats-reset-btn')) {
      const prof = getProfile();
      if (!prof || typeof prof.reset !== 'function') return;
      if (!resetArmed) {
        resetArmed = true;
        const btn = $('stats-reset-btn');
        if (btn) {
          btn.classList.add('is-armed');
          btn.textContent = 'Confirm Reset';
        }
        showInlineNotice('Click "Confirm Reset" within 4 seconds to erase all profile data.', true);
        if (resetTimer) clearTimeout(resetTimer);
        resetTimer = setTimeout(clearResetArm, 4000);
        return;
      }
      clearResetArm();
      prof.reset();
      render();
      showInlineNotice('Profile reset.', false);
    }
  }

  function handleBodyChange(e) {
    const input = e.target;
    if (!input || input.id !== 'stats-import-input') return;
    const file = input.files && input.files[0];
    if (!file) return;
    const prof = getProfile();
    if (!prof || typeof prof.importJSON !== 'function') return;

    const reader = new FileReader();
    reader.onload = function () {
      const result = prof.importJSON(String(reader.result || ''));
      if (result && result.ok) {
        render();
        showInlineNotice('Profile imported successfully.', false);
      } else {
        showInlineNotice((result && result.error) || 'Failed to import profile.', true);
      }
      input.value = '';
    };
    reader.onerror = function () {
      showInlineNotice('Could not read the selected file.', true);
      input.value = '';
    };
    reader.readAsText(file);
  }

  function bindListeners() {
    if (listenersBound) return;
    const modal = $('stats-modal');
    if (!modal) return;
    listenersBound = true;

    modal.querySelectorAll('[data-stats-close]').forEach((el) => {
      el.addEventListener('click', () => close());
    });

    const tabBtns = Array.from(modal.querySelectorAll('[data-stats-tab]'));
    tabBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-stats-tab');
        if (tab && TABS.includes(tab) && tab !== activeTab) {
          activeTab = tab;
          clearResetArm();
          const sfx = getSFX();
          if (sfx) sfx.play('click');
          render();
        }
      });

      btn.addEventListener('keydown', (e) => {
        let nextIdx = -1;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabBtns.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabBtns.length) % tabBtns.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabBtns.length - 1;
        if (nextIdx >= 0) {
          e.preventDefault();
          const nextBtn = tabBtns[nextIdx];
          const nextTab = nextBtn.getAttribute('data-stats-tab');
          if (nextTab && TABS.includes(nextTab)) {
            activeTab = nextTab;
            clearResetArm();
            render();
            nextBtn.focus();
          }
        }
      });
    });

    const body = $('stats-body');
    if (body) {
      body.addEventListener('click', handleBodyClick);
      body.addEventListener('change', handleBodyChange);
      body.addEventListener('keydown', (e) => {
        const fileLabel = e.target && e.target.closest ? e.target.closest('.stats-file-btn') : null;
        if (fileLabel && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          const input = fileLabel.querySelector('input[type="file"]');
          if (input) input.click();
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || !isOpen()) return;
      if (global.MinotaurModals && typeof global.MinotaurModals.isOpen === 'function' && global.MinotaurModals.isOpen('stats')) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      trapFocusKey(e, modal);
    });
  }

  // ── Public API ────────────────────────────────────────────────────────────

  function isOpen() {
    const modal = $('stats-modal');
    return Boolean(modal && !modal.hidden && !modal.classList.contains('hidden'));
  }

  function open(tab) {
    bindListeners();
    const modal = $('stats-modal');
    if (!modal) return;
    if (tab && TABS.includes(tab)) activeTab = tab;
    clearResetArm();
    lastFocusBeforeOpen = document.activeElement;
    modal.hidden = false;
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    render();
    const sfx = getSFX();
    if (sfx) sfx.play('click');
    if (bridge && typeof bridge.onToggle === 'function') {
      bridge.onToggle(true);
    }
    if (global.MinotaurModals && typeof global.MinotaurModals.push === 'function') {
      const dialog = modal.querySelector('[role="dialog"]') || modal;
      global.MinotaurModals.push('stats', {
        el: dialog,
        onClose: close,
        opener: lastFocusBeforeOpen,
      });
    }
    const focusTarget = modal.querySelector('[data-stats-tab].is-active') || modal.querySelector('[data-stats-close]');
    if (focusTarget && typeof focusTarget.focus === 'function') {
      focusTarget.focus();
    }
  }

  function close() {
    const modal = $('stats-modal');
    if (!modal || !isOpen()) return;
    clearResetArm();
    modal.hidden = true;
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    if (global.MinotaurModals && typeof global.MinotaurModals.pop === 'function') {
      global.MinotaurModals.pop('stats');
    }
    if (bridge && typeof bridge.onToggle === 'function') {
      bridge.onToggle(false);
    }
    if (lastFocusBeforeOpen && typeof lastFocusBeforeOpen.focus === 'function') {
      try {
        lastFocusBeforeOpen.focus();
      } catch (_) {
        // Ignore stale focus targets
      }
    }
    lastFocusBeforeOpen = null;
  }

  function refresh() {
    if (isOpen()) {
      render();
    }
  }

  function init(bridgeObj) {
    bridge = bridgeObj || null;
    bindListeners();
  }

  global.MinotaurStatsUI = {
    init,
    open,
    close,
    isOpen,
    refresh,
  };
})(window);
