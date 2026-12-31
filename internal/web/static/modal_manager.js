(function (global) {
  'use strict';

  const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');

  let stack = [];
  let listenerAttached = false;

  function hasDocument() {
    return typeof global.document !== 'undefined' && global.document !== null;
  }

  function isScreensaverActive() {
    return Boolean(
      global.MinotaurScreensaver &&
      typeof global.MinotaurScreensaver.isActive === 'function' &&
      global.MinotaurScreensaver.isActive()
    );
  }

  function getFocusableElements(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const nodes = Array.prototype.slice.call(container.querySelectorAll(FOCUSABLE_SELECTOR));
    return nodes.filter((el) => {
      if (!el) return false;
      if (el.disabled) return false;
      if (typeof el.getAttribute === 'function' && el.getAttribute('aria-hidden') === 'true') {
        return false;
      }
      if (el.offsetParent === null && el.getClientRects) {
        try {
          if (el.getClientRects().length === 0) return false;
        } catch (_) {
          // ignore layout probe errors
        }
      }
      return true;
    });
  }

  function restoreFocus(opener) {
    if (!opener || typeof opener.focus !== 'function') return;
    if (opener.isConnected === false) return;
    try {
      opener.focus({ preventScroll: true });
    } catch (_) {
      try { opener.focus(); } catch (__) { /* ignore */ }
    }
  }

  function trapFocusKey(e, container) {
    if (!e || e.key !== 'Tab' || !container) return false;
    const items = getFocusableElements(container);
    if (items.length === 0) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof container.focus === 'function') {
        try { container.focus(); } catch (_) { /* ignore */ }
      }
      return true;
    }

    const first = items[0];
    const last = items[items.length - 1];
    const active = hasDocument() ? global.document.activeElement : null;
    const inside = active && typeof container.contains === 'function'
      ? container.contains(active)
      : items.indexOf(active) !== -1;

    if (e.shiftKey) {
      if (!inside || active === first) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        try { last.focus(); } catch (_) { /* ignore */ }
        return true;
      }
    } else if (!inside || active === last) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      try { first.focus(); } catch (_) { /* ignore */ }
      return true;
    }
    return false;
  }

  function handleKeyDown(e) {
    if (!e || e.defaultPrevented) return;
    if (isScreensaverActive()) return;
    if (stack.length === 0) return;

    const topEntry = stack[stack.length - 1];
    if (!topEntry) return;

    if (e.key === 'Escape') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      const popped = stack.pop();
      if (popped && typeof popped.onClose === 'function') {
        try { popped.onClose('escape'); } catch (_) { /* ignore */ }
      }
      if (popped) {
        restoreFocus(popped.opener);
      }
      return;
    }

    if (e.key === 'Tab' && topEntry.el) {
      trapFocusKey(e, topEntry.el);
    }
  }

  function ensureListener() {
    if (listenerAttached || !hasDocument() || typeof global.document.addEventListener !== 'function') {
      return;
    }
    global.document.addEventListener('keydown', handleKeyDown);
    listenerAttached = true;
  }

  function push(id, opts) {
    if (!id) return null;
    ensureListener();

    const o = opts || {};
    const existingIdx = stack.findIndex((item) => item.id === id);
    let inheritedOpener = null;
    if (existingIdx !== -1) {
      inheritedOpener = stack[existingIdx].opener || null;
      stack.splice(existingIdx, 1);
    }

    const activeEl = hasDocument() ? global.document.activeElement : null;
    const entry = {
      id: String(id),
      el: o.el || null,
      onClose: typeof o.onClose === 'function' ? o.onClose : null,
      opener: o.opener !== undefined ? o.opener : (inheritedOpener || activeEl || null),
    };
    stack.push(entry);
    return entry;
  }

  function pop(id) {
    if (stack.length === 0) return null;
    let idx = -1;
    if (id === undefined || id === null) {
      idx = stack.length - 1;
    } else {
      const target = String(id);
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].id === target) {
          idx = i;
          break;
        }
      }
    }
    if (idx === -1) return null;
    const removed = stack.splice(idx, 1)[0];
    if (removed && removed.opener) {
      restoreFocus(removed.opener);
    }
    return removed;
  }

  function isOpen(id) {
    const target = String(id);
    for (let i = 0; i < stack.length; i++) {
      if (stack[i].id === target) return true;
    }
    return false;
  }

  function top() {
    return stack.length > 0 ? stack[stack.length - 1] : null;
  }

  function closeAll() {
    const snapshot = stack.slice().reverse();
    stack = [];
    let restoreTarget = null;
    for (let i = 0; i < snapshot.length; i++) {
      const entry = snapshot[i];
      if (!entry) continue;
      if (entry.opener) restoreTarget = entry.opener;
      if (typeof entry.onClose === 'function') {
        try { entry.onClose('closeAll'); } catch (_) { /* ignore */ }
      }
    }
    if (restoreTarget) {
      restoreFocus(restoreTarget);
    }
  }

  global.MinotaurModals = {
    push,
    pop,
    isOpen,
    top,
    closeAll,
    trapFocusKey,
  };
})(typeof window !== 'undefined' ? window : globalThis);
