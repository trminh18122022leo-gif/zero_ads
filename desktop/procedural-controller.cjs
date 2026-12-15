'use strict';
// Executes BOTH local typed procedural rules AND native Brave Rust (adblock-rs) procedural_actions
// strictly inside an isolated renderer world (world 1014). Never executes remote code and never
// hides or removes core media player elements.
const { hostFor } = require('./content-resources.cjs');

function script(rules) {
  return `(() => {
  const rules = ${JSON.stringify(rules)};
  const key = '__sqProcedural';
  globalThis[key]?.stop();
  const marked = new Set();
  const styled = new Map();
  let timer = null, observer = null;
  const mark = 'data-sq-procedural';
  const css = document.createElement('style');
  css.textContent = '[data-sq-procedural="1"]{display:none!important}';

  function isProtected(el) {
    if (!el || el.nodeType !== 1) return true;
    const tag = el.tagName;
    if (tag === 'HTML' || tag === 'BODY' || tag === 'HEAD' || tag === 'VIDEO' || tag === 'AUDIO') return true;
    if (el.id === 'movie_player' || el.classList?.contains('html5-video-player')) return true;
    try { return !!el.querySelector('video,audio,#movie_player,.html5-video-player'); } catch { return true; }
  }

  function parseRegex(arg) {
    if (typeof arg !== 'string') return null;
    if (arg.length >= 2 && arg[0] === '/') {
      const last = arg.lastIndexOf('/');
      if (last > 0) {
        try { return new RegExp(arg.slice(1, last), arg.slice(last + 1)); } catch { return null; }
      }
    }
    return null;
  }

  function matchText(text, arg) {
    const re = parseRegex(arg);
    if (re) return re.test(text);
    return text.includes(String(arg || ''));
  }

  function evalOp(nodes, op) {
    const out = [];
    const seen = new Set();
    const push = el => { if (el && el.nodeType === 1 && !seen.has(el) && out.length < 250) { seen.add(el); out.push(el); } };
    const type = op?.type, arg = op?.arg;
    if (type === 'css-selector') {
      if (!nodes) {
        try { for (const el of document.querySelectorAll(arg)) { push(el); if (out.length >= 250) break; } } catch {}
      } else {
        for (const n of nodes) {
          try { for (const el of n.querySelectorAll(arg)) { push(el); if (out.length >= 250) break; } } catch {}
        }
      }
      return out;
    }
    if (!nodes || !nodes.length) return out;
    if (type === 'has-text') {
      for (const el of nodes) {
        if (matchText((el.textContent || '').slice(0, 4096), arg)) push(el);
      }
    } else if (type === 'min-text-length') {
      const min = parseInt(arg, 10) || 0;
      for (const el of nodes) {
        if ((el.textContent || '').trim().length >= min) push(el);
      }
    } else if (type === 'matches-path') {
      const pathAndSearch = location.pathname + location.search;
      if (matchText(pathAndSearch, arg)) { for (const el of nodes) push(el); }
    } else if (type === 'matches-attr') {
      const eq = String(arg || '').indexOf('=');
      const name = (eq >= 0 ? arg.slice(0, eq) : arg).replace(/^["']|["']$/g, '').trim();
      const val = eq >= 0 ? arg.slice(eq + 1).replace(/^["']|["']$/g, '') : null;
      for (const el of nodes) {
        if (!name || !el.hasAttribute(name)) continue;
        if (val === null || matchText(el.getAttribute(name) || '', val)) push(el);
      }
    } else if (type === 'matches-css' || type === 'matches-css-before' || type === 'matches-css-after') {
      const pseudo = type === 'matches-css-before' ? '::before' : type === 'matches-css-after' ? '::after' : null;
      const col = String(arg || '').indexOf(':');
      if (col > 0) {
        const prop = arg.slice(0, col).trim();
        const val = arg.slice(col + 1).trim();
        for (const el of nodes) {
          try {
            const actual = getComputedStyle(el, pseudo).getPropertyValue(prop).trim();
            if (matchText(actual, val)) push(el);
          } catch {}
        }
      }
    } else if (type === 'upward') {
      const n = /^\\d+$/.test(String(arg)) ? parseInt(arg, 10) : 0;
      for (const el of nodes) {
        let cur = el;
        if (n > 0) {
          for (let i = 0; i < n && cur; i++) cur = cur.parentElement;
        } else if (typeof arg === 'string' && arg) {
          try { cur = el.parentElement?.closest(arg) || null; } catch { cur = null; }
        }
        if (cur) push(cur);
      }
    } else if (type === 'xpath') {
      for (const el of nodes) {
        try {
          const snap = document.evaluate(arg, el, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
          for (let i = 0; i < Math.min(snap.snapshotLength, 50); i++) push(snap.snapshotItem(i));
        } catch {}
      }
    }
    return out;
  }

  function applyAction(el, action) {
    if (isProtected(el)) return;
    if (!action || !action.type) {
      el.setAttribute(mark, '1');
      marked.add(el);
      return;
    }
    if (action.type === 'remove') {
      el.setAttribute(mark, '1');
      marked.add(el);
    } else if (action.type === 'style' && typeof action.arg === 'string' && !/url\\s*\\(|expression\\s*\\(|@import/i.test(action.arg)) {
      if (!styled.has(el)) styled.set(el, el.getAttribute('style'));
      el.style.cssText += ';' + action.arg;
    } else if (action.type === 'remove-attr' && typeof action.arg === 'string') {
      el.removeAttribute(action.arg);
    } else if (action.type === 'remove-class' && typeof action.arg === 'string') {
      el.classList.remove(action.arg);
    }
  }

  function run() {
    timer = null;
    for (const e of marked) e.removeAttribute(mark);
    marked.clear();
    for (const [e, prev] of styled) {
      if (prev === null) e.removeAttribute('style');
      else e.setAttribute('style', prev);
    }
    styled.clear();

    for (const r of rules) {
      if (Array.isArray(r.selector)) {
        // Native adblock-rs ProceduralOrActionFilter
        let nodes = null;
        for (const op of r.selector) {
          nodes = evalOp(nodes, op);
          if (!nodes.length) break;
        }
        if (nodes && nodes.length) {
          for (const el of nodes) applyAction(el, r.action || null);
        }
        continue;
      }
      // Legacy typed local rule ({ selector, text | child | attribute })
      let n = 0;
      try {
        for (const el of document.querySelectorAll(r.selector)) {
          if (++n > 200) break;
          if (isProtected(el)) continue;
          const match = typeof r.text === 'string'
            ? (el.textContent || '').slice(0, 4096).includes(r.text)
            : r.child ? !!el.querySelector(r.child)
            : r.attribute ? el.getAttribute(r.attribute) === r.value
            : false;
          if (match) {
            el.setAttribute(mark, '1');
            marked.add(el);
          }
        }
      } catch {}
    }
  }

  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    observer?.disconnect();
    css.remove();
    for (const e of marked) e.removeAttribute(mark);
    marked.clear();
    for (const [e, prev] of styled) {
      if (prev === null) e.removeAttribute('style');
      else e.setAttribute('style', prev);
    }
    styled.clear();
  };
  globalThis[key] = { stop, count: () => rules.length };
  if (!rules.length || !document.documentElement) return;
  document.documentElement.append(css);
  const attrFilter = [...new Set(['class', 'id', 'aria-label', 'title', ...rules.map(r => r.attribute).filter(Boolean)])];
  observer = new MutationObserver(() => {
    if (timer === null) timer = setTimeout(run, 300);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attrFilter });
  run();
})()`;
}

function create() {
  const state = new WeakMap();
  return {
    sync(wc, rules, revision) {
      if (!wc || wc.isDestroyed?.() || wc.isLoadingMainFrame?.() || !hostFor(wc.getURL()) || typeof wc.executeJavaScriptInIsolatedWorld !== 'function') return;
      const list = Array.isArray(rules) ? rules.slice(0, 100) : [];
      const key = JSON.stringify([wc.getURL(), revision, list]);
      if (state.get(wc) === key) return;
      state.set(wc, key);
      void Promise.resolve(wc.executeJavaScriptInIsolatedWorld(1014, [{ code: script(list) }])).catch(() => {
        if (state.get(wc) === key) state.delete(wc);
      });
    },
    invalidate(wc) {
      state.delete(wc);
    },
  };
}

module.exports = { create, script };
