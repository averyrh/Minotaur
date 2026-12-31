(function (global) {
  'use strict';

  const GO_KEYWORDS = new Set([
    'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else',
    'fallthrough', 'for', 'func', 'go', 'goto', 'if', 'import', 'interface',
    'map', 'package', 'range', 'return', 'select', 'struct', 'switch', 'type',
    'var', 'true', 'false', 'nil', 'iota',
  ]);

  const GO_TYPES = new Set([
    'bool', 'byte', 'complex64', 'complex128', 'error', 'float32', 'float64',
    'int', 'int8', 'int16', 'int32', 'int64', 'rune', 'string', 'uint', 'uint8',
    'uint16', 'uint32', 'uint64', 'uintptr', 'any', 'comparable', 'Cell', 'Grid',
    'Maze', 'Point', 'Coord', 'Edge', 'Node', 'RNG', 'Vec',
  ]);

  let deps = null;
  let entries = [];
  let activeFilter = 'all';
  let selectedId = null;
  let openState = false;
  let listenersBound = false;

  let dom = {
    modal: null,
    list: null,
    detail: null,
    progress: null,
    closeBtn: null,
    backdrop: null,
    filterBtns: [],
  };

  function hasDocument() {
    return typeof global.document !== 'undefined' && global.document !== null;
  }

  function byId(id) {
    if (!hasDocument() || typeof global.document.getElementById !== 'function') return null;
    return global.document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function highlightGoCode(snippet) {
    const src = String(snippet == null ? '' : snippet);
    if (!src) return '';

    const tokenRe = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|`[^`]*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b0[xX][0-9a-fA-F_]+\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

    let out = '';
    let lastIndex = 0;
    let match;

    while ((match = tokenRe.exec(src)) !== null) {
      if (match.index > lastIndex) {
        out += escapeHtml(src.slice(lastIndex, match.index));
      }
      const tok = match[0];
      const escaped = escapeHtml(tok);

      if (tok.startsWith('//') || tok.startsWith('/*')) {
        out += `<span class="tok-com">${escaped}</span>`;
      } else if (tok.startsWith('"') || tok.startsWith('`') || tok.startsWith("'")) {
        out += `<span class="tok-str">${escaped}</span>`;
      } else if (tok[0] >= '0' && tok[0] <= '9') {
        out += `<span class="tok-num">${escaped}</span>`;
      } else if (GO_KEYWORDS.has(tok)) {
        out += `<span class="tok-kw">${escaped}</span>`;
      } else if (GO_TYPES.has(tok)) {
        out += `<span class="tok-type">${escaped}</span>`;
      } else {
        const nextChar = src[tokenRe.lastIndex] || '';
        if (nextChar === '(') {
          out += `<span class="tok-fn">${escaped}</span>`;
        } else if (tok[0] >= 'A' && tok[0] <= 'Z') {
          out += `<span class="tok-type">${escaped}</span>`;
        } else {
          out += escaped;
        }
      }
      lastIndex = tokenRe.lastIndex;
    }

    if (lastIndex < src.length) {
      out += escapeHtml(src.slice(lastIndex));
    }
    return out;
  }

  function isEntryUnlocked(id) {
    if (!id) return false;
    if (global.MinotaurProfile && typeof global.MinotaurProfile.isCodexUnlocked === 'function') {
      return Boolean(global.MinotaurProfile.isCodexUnlocked(id));
    }
    return false;
  }

  function getUnlockedCount() {
    if (global.MinotaurProfile && typeof global.MinotaurProfile.getCodexCount === 'function') {
      return Number(global.MinotaurProfile.getCodexCount()) || 0;
    }
    let count = 0;
    for (let i = 0; i < entries.length; i++) {
      if (isEntryUnlocked(entries[i].id)) count += 1;
    }
    return count;
  }

  function isSpatialEntry(entry) {
    if (!entry) return false;
    if (entry.spatial === true || entry.category === 'spatial') return true;
    const minDim = Number(entry.minDimension) || 0;
    if (minDim >= 3) return true;
    const rec = String(entry.recommendedTopology || '');
    return rec.endsWith('3d') || rec.endsWith('4d');
  }

  function getFilteredEntries() {
    if (activeFilter === 'unlocked') {
      return entries.filter((e) => isEntryUnlocked(e.id));
    }
    if (activeFilter === 'locked') {
      return entries.filter((e) => !isEntryUnlocked(e.id));
    }
    if (activeFilter === 'spatial') {
      return entries.filter(isSpatialEntry);
    }
    return entries.slice();
  }

  function refreshDomRefs() {
    dom.modal = byId('codex-modal');
    dom.list = byId('codex-list');
    dom.detail = byId('codex-detail');
    dom.progress = byId('codex-progress');
    dom.closeBtn = byId('codex-close-btn') || (dom.modal ? dom.modal.querySelector('[data-codex-close]') : null);
    dom.backdrop = dom.modal ? dom.modal.querySelector('.modal-backdrop, .codex-backdrop') : null;
    dom.filterBtns = dom.modal && typeof dom.modal.querySelectorAll === 'function'
      ? Array.prototype.slice.call(dom.modal.querySelectorAll('[data-codex-filter]'))
      : [];
  }

  function bindListeners() {
    if (listenersBound || !dom.modal) return;
    listenersBound = true;

    if (dom.closeBtn && typeof dom.closeBtn.addEventListener === 'function') {
      dom.closeBtn.addEventListener('click', () => close());
    }
    if (dom.backdrop && typeof dom.backdrop.addEventListener === 'function') {
      dom.backdrop.addEventListener('click', () => close());
    }

    for (let i = 0; i < dom.filterBtns.length; i++) {
      const btn = dom.filterBtns[i];
      if (!btn || typeof btn.addEventListener !== 'function') continue;
      btn.addEventListener('click', () => {
        const nextFilter = btn.getAttribute('data-codex-filter') || 'all';
        activeFilter = nextFilter;
        refresh();
      });
    }

    if (dom.list && typeof dom.list.addEventListener === 'function') {
      dom.list.addEventListener('click', (e) => {
        const item = e.target && typeof e.target.closest === 'function'
          ? e.target.closest('[data-codex-id]')
          : null;
        if (!item) return;
        selectedId = item.getAttribute('data-codex-id');
        refresh();
        if (deps && typeof deps.playSfx === 'function') deps.playSfx('click');
      });
    }

    if (dom.detail && typeof dom.detail.addEventListener === 'function') {
      dom.detail.addEventListener('click', (e) => {
        const launchBtn = e.target && typeof e.target.closest === 'function'
          ? e.target.closest('[data-codex-launch]')
          : null;
        if (launchBtn) {
          const algoId = launchBtn.getAttribute('data-codex-launch');
          const topoId = launchBtn.getAttribute('data-codex-topo') || '';
          close();
          if (deps && typeof deps.launchAlgorithm === 'function') {
            deps.launchAlgorithm(algoId, topoId || undefined);
          }
          return;
        }

        const copyBtn = e.target && typeof e.target.closest === 'function'
          ? e.target.closest('[data-codex-copy]')
          : null;
        if (copyBtn) {
          const entry = entries.find((en) => en.id === selectedId);
          if (!entry || !entry.codeSnippet) return;
          const prevText = copyBtn.textContent;
          if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
            global.navigator.clipboard.writeText(entry.codeSnippet).then(() => {
              copyBtn.textContent = 'Copied!';
              setTimeout(() => { copyBtn.textContent = prevText; }, 1400);
            }).catch(() => {});
          }
        }
      });
    }
  }

  function renderProgress() {
    if (!dom.progress) return;
    const total = entries.length || 24;
    const unlocked = Math.min(total, getUnlockedCount());
    const pct = total > 0 ? Math.round((unlocked / total) * 100) : 0;
    dom.progress.innerHTML = `<span class="codex-progress-label">${unlocked} / ${total} Unlocked</span>` +
      `<span class="codex-progress-bar"><span class="codex-progress-fill" style="width:${pct}%"></span></span>`;
  }

  function renderFilters() {
    for (let i = 0; i < dom.filterBtns.length; i++) {
      const btn = dom.filterBtns[i];
      const f = btn.getAttribute('data-codex-filter') || 'all';
      const active = f === activeFilter;
      if (btn.classList) btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function renderList(filtered) {
    if (!dom.list) return;
    if (filtered.length === 0) {
      dom.list.innerHTML = '<div class="codex-empty">No algorithms match this filter yet.</div>';
      return;
    }

    const html = filtered.map((entry) => {
      const unlocked = isEntryUnlocked(entry.id);
      const isSelected = entry.id === selectedId;
      const spatial = isSpatialEntry(entry);
      const statusIcon = unlocked ? '◈' : '🔒';
      const meta = unlocked
        ? escapeHtml(entry.yearOrEra || entry.category || 'Unlocked')
        : 'Solve to unlock';
      return `<button type="button" class="codex-item${isSelected ? ' is-selected' : ''}${unlocked ? ' is-unlocked' : ' is-locked'}" data-codex-id="${escapeHtml(entry.id)}">` +
        `<span class="codex-item-icon" aria-hidden="true">${statusIcon}</span>` +
        `<span class="codex-item-body">` +
        `<span class="codex-item-title">${escapeHtml(entry.name || entry.id)}${spatial ? ' <span class="codex-badge-spatial">3D/4D</span>' : ''}</span>` +
        `<span class="codex-item-meta">${meta}</span>` +
        `</span>` +
        `</button>`;
    }).join('');

    dom.list.innerHTML = html;
  }

  function renderDetail(entry) {
    if (!dom.detail) return;
    if (!entry) {
      dom.detail.innerHTML = '<div class="codex-empty">Select an algorithm to inspect its entry.</div>';
      return;
    }

    const unlocked = isEntryUnlocked(entry.id);
    const topo = escapeHtml(entry.recommendedTopology || '');
    const name = escapeHtml(entry.name || entry.id);

    if (!unlocked) {
      const teaser = escapeHtml(entry.teaser || entry.summary || 'Complete a labyrinth generated with this algorithm to unlock its history, intuition, and Go source walkthrough.');
      dom.detail.innerHTML =
        `<div class="codex-detail-locked">` +
        `<div class="codex-detail-kicker">Locked Codex Entry</div>` +
        `<h3 class="codex-detail-title">${name}</h3>` +
        `<p class="codex-detail-teaser">${teaser}</p>` +
        `<button type="button" class="btn primary codex-cta" data-codex-launch="${escapeHtml(entry.id)}" data-codex-topo="${topo}">Generate &amp; Play Now &rarr;</button>` +
        `</div>`;
      return;
    }

    const props = Array.isArray(entry.properties) ? entry.properties : [];
    const propHtml = props.map((p) => `<span class="codex-prop-chip">${escapeHtml(p)}</span>`).join('');
    const complexityHtml = [
      entry.timeComplexity ? `<span class="codex-complexity-badge">Time: ${escapeHtml(entry.timeComplexity)}</span>` : '',
      entry.spaceComplexity ? `<span class="codex-complexity-badge">Space: ${escapeHtml(entry.spaceComplexity)}</span>` : '',
    ].filter(Boolean).join('');

    const highlighted = highlightGoCode(entry.codeSnippet || '');

    dom.detail.innerHTML =
      `<div class="codex-detail-unlocked">` +
      `<div class="codex-detail-header">` +
      `<div>` +
      `<div class="codex-detail-kicker">${escapeHtml(entry.yearOrEra || 'Algorithm Codex')}</div>` +
      `<h3 class="codex-detail-title">${name}</h3>` +
      `</div>` +
      `<button type="button" class="btn primary codex-play-btn" data-codex-launch="${escapeHtml(entry.id)}" data-codex-topo="${topo}">Play This Algorithm</button>` +
      `</div>` +

      `<section class="codex-section">` +
      `<h4>Origin &amp; Discovery</h4>` +
      `<div class="codex-meta-row">` +
      (entry.discoverer ? `<span><strong>Discoverer:</strong> ${escapeHtml(entry.discoverer)}</span>` : '') +
      (entry.yearOrEra ? `<span><strong>Era:</strong> ${escapeHtml(entry.yearOrEra)}</span>` : '') +
      `</div>` +
      `<p>${escapeHtml(entry.originStory || '')}</p>` +
      `</section>` +

      `<section class="codex-section">` +
      `<h4>How It Works</h4>` +
      `<p>${escapeHtml(entry.howItWorks || '')}</p>` +
      (entry.biasAndTexture ? `<p class="codex-bias"><strong>Bias &amp; Texture:</strong> ${escapeHtml(entry.biasAndTexture)}</p>` : '') +
      ((complexityHtml || propHtml) ? `<div class="codex-badges">${complexityHtml}${propHtml}</div>` : '') +
      `</section>` +

      `<section class="codex-section">` +
      `<div class="codex-code-header">` +
      `<h4>Inside Minotaur</h4>` +
      (entry.codeSnippet ? `<button type="button" class="btn codex-copy-btn" data-codex-copy="1">Copy Snippet</button>` : '') +
      `</div>` +
      ((entry.codeFile || entry.codeSymbol)
        ? `<div class="codex-code-loc">${escapeHtml(entry.codeFile || '')}${entry.codeSymbol ? ` &middot; <code>${escapeHtml(entry.codeSymbol)}</code>` : ''}</div>`
        : '') +
      (entry.codeExplanation ? `<p>${escapeHtml(entry.codeExplanation)}</p>` : '') +
      (entry.codeSnippet ? `<pre class="codex-code-block"><code>${highlighted}</code></pre>` : '') +
      `</section>` +
      `</div>`;
  }

  function refresh() {
    refreshDomRefs();
    renderProgress();
    renderFilters();
    const filtered = getFilteredEntries();
    if (!selectedId || !filtered.some((e) => e.id === selectedId)) {
      selectedId = filtered.length > 0 ? filtered[0].id : null;
    }
    renderList(filtered);
    const selected = filtered.find((e) => e.id === selectedId) || null;
    renderDetail(selected);
  }

  function setEntries(nextEntries) {
    entries = Array.isArray(nextEntries) ? nextEntries.slice() : [];
    if (openState) refresh();
  }

  function open(algoId) {
    refreshDomRefs();
    if (!dom.modal) return false;
    bindListeners();

    if (entries.length === 0 && deps && typeof deps.getEntries === 'function') {
      const loaded = deps.getEntries();
      if (Array.isArray(loaded)) entries = loaded.slice();
    }

    if (algoId) {
      selectedId = algoId;
      activeFilter = 'all';
    }

    const opener = hasDocument() ? global.document.activeElement : null;
    dom.modal.hidden = false;
    dom.modal.classList.remove('hidden');
    dom.modal.setAttribute('aria-hidden', 'false');
    openState = true;

    if (global.MinotaurModals && typeof global.MinotaurModals.push === 'function') {
      global.MinotaurModals.push('codex', {
        el: dom.modal,
        onClose: () => hideModalOnly(),
        opener,
      });
    }

    refresh();
    return true;
  }

  function hideModalOnly() {
    openState = false;
    if (dom.modal) {
      dom.modal.hidden = true;
      dom.modal.classList.add('hidden');
      dom.modal.setAttribute('aria-hidden', 'true');
    }
  }

  function close() {
    if (!openState && (!dom.modal || dom.modal.classList.contains('hidden'))) return;
    hideModalOnly();
    if (global.MinotaurModals && typeof global.MinotaurModals.pop === 'function') {
      global.MinotaurModals.pop('codex');
    }
  }

  function isOpen() {
    return openState;
  }

  function init(injectedDeps) {
    deps = injectedDeps || null;
    refreshDomRefs();
    bindListeners();
    if (deps && typeof deps.getEntries === 'function') {
      const loaded = deps.getEntries();
      if (Array.isArray(loaded)) entries = loaded.slice();
    }
  }

  global.MinotaurCodex = {
    init,
    setEntries,
    open,
    close,
    isOpen,
    refresh,
    highlightGoCode,
  };
})(typeof window !== 'undefined' ? window : globalThis);
