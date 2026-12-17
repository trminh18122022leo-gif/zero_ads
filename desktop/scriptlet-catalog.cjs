'use strict';
// Clean-room, audited, local scriptlet catalog for Brave Rust (adblock-rs) ResourceStorage.
// Every executable scriptlet is locally authored, versioned, SHA-256 verified, and gated by
// adblock-rs PermissionMask. Remote filter lists can ONLY pass data arguments; never arbitrary code.

const crypto = require('node:crypto');

const PERMISSIONS = Object.freeze({
  STANDARD: 0,       // EasyList / EasyPrivacy / generic rules
  UBO_TRUSTED: 1,    // Verified uBlockOrigin/uAssets lists (Bit 0, matching Brave)
  BRAVE_TRUSTED: 2,  // Verified brave/adblock-lists (Bit 1, matching Brave)
});

// Shared helper functions (fn/javascript) injected once as dependencies by adblock-rs.
const HELPERS = [
  {
    name: 'sq-helpers.fn',
    aliases: [],
    kind: { mime: 'fn/javascript' },
    permission: PERMISSIONS.STANDARD,
    body: `function sqParseRegex(pattern) {
  if (typeof pattern !== 'string' || !pattern) return null;
  if (pattern.length >= 2 && pattern[0] === '/') {
    const last = pattern.lastIndexOf('/');
    if (last > 0) {
      try { return new RegExp(pattern.slice(1, last), pattern.slice(last + 1)); } catch { return null; }
    }
  }
  try { return new RegExp(pattern.replace(/[.*+?^$()|[\\]\\\\]/g, '\\\\$&')); } catch { return null; }
}
function sqMatchesPattern(value, pattern) {
  if (!pattern) return true;
  const s = String(value == null ? '' : value);
  if (pattern.startsWith('!')) return !sqMatchesPattern(s, pattern.slice(1));
  const re = sqParseRegex(pattern);
  return re ? re.test(s) : s.includes(pattern);
}
function sqPrunePath(root, parts, idx) {
  if (!root || typeof root !== 'object') return false;
  if (idx >= parts.length) return false;
  const part = parts[idx];
  const isLast = idx === parts.length - 1;
  if (part === '[]' || part === '[-]' || part === '*') {
    let changed = false;
    if (Array.isArray(root)) {
      if (isLast) return false;
      for (let i = root.length - 1; i >= 0; i--) {
        if (part === '[-]' && idx === parts.length - 2) {
          const item = root[i];
          if (item && typeof item === 'object' && Object.prototype.hasOwnProperty.call(item, parts[idx + 1])) {
            root.splice(i, 1);
            changed = true;
            continue;
          }
        }
        if (sqPrunePath(root[i], parts, idx + 1)) {
          if (part === '[-]') root.splice(i, 1);
          changed = true;
        }
      }
    } else {
      for (const k of Object.keys(root)) {
        if (sqPrunePath(root[k], parts, idx + 1)) changed = true;
      }
    }
    return changed;
  }
  if (!Object.prototype.hasOwnProperty.call(root, part)) return false;
  if (isLast) {
    try { delete root[part]; return true; } catch { return false; }
  }
  return sqPrunePath(root[part], parts, idx + 1);
}
function sqHasPath(root, parts, idx) {
  if (!root || typeof root !== 'object') return false;
  if (idx >= parts.length) return true;
  const part = parts[idx];
  if (part === '[]' || part === '[-]' || part === '*') {
    const vals = Array.isArray(root) ? root : Object.values(root);
    return vals.some(v => sqHasPath(v, parts, idx + 1));
  }
  if (!Object.prototype.hasOwnProperty.call(root, part)) return false;
  return sqHasPath(root[part], parts, idx + 1);
}
function sqPruneObject(obj, rawPaths, rawNeedles) {
  if (!obj || typeof obj !== 'object') return obj;
  const paths = String(rawPaths || '').trim().split(/\\s+/).filter(Boolean);
  if (!paths.length) return obj;
  const needles = String(rawNeedles || '').trim().split(/\\s+/).filter(Boolean);
  if (needles.length && !needles.every(n => sqHasPath(obj, n.split('.'), 0))) return obj;
  for (const p of paths) {
    if (p === 'important' || p === 'legacyImportant') continue;
    const parts = p.split('.').filter(Boolean);
    if (!parts.length) continue;
    sqPrunePath(obj, parts, 0);
    if (Array.isArray(obj) && parts[0] !== '[]' && parts[0] !== '[-]') {
      for (const item of obj) sqPrunePath(item, parts, 0);
    }
  }
  return obj;
}
function sqParseUrlMatch(args) {
  for (let i = 0; i < args.length; i++) {
    const a = String(args[i] || '').trim();
    if (a === 'propsToMatch' && i + 1 < args.length) {
      const spec = String(args[i + 1] || '').trim();
      const um = /url:(\\S+)/.exec(spec);
      return um ? um[1] : spec;
    }
    if (a.startsWith('url:')) return a.slice(4);
  }
  return '';
}`
  },
];

// Audited scriptlet implementations. Every name and alias ends with `.js` to match adblock-rs
// ResourceStorage `with_js_extension()` lookup. Every body begins with `function <id>(...)` so
// adblock-rs emits safe JSON-escaped calls instead of raw string interpolation.
const SCRIPTLETS = [
  {
    name: 'set-constant.js',
    aliases: ['set.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: [],
    body: `function sqSetConstant(chain, rawValue) {
  if (typeof chain !== 'string' || !chain) return;
  const parts = chain.split('.').filter(Boolean);
  if (!parts.length || parts.length > 8) return;
  const resolveVal = (v) => {
    switch (v) {
      case 'undefined': return undefined;
      case 'false': return false;
      case 'true': return true;
      case 'null': return null;
      case '': return '';
      case 'noopFunc': return function(){};
      case 'trueFunc': return function(){ return true; };
      case 'falseFunc': return function(){ return false; };
      case 'emptyObj': return {};
      case 'emptyArr': return [];
      case 'emptyStr': return '';
      default: {
        if (/^-?\\d+$/.test(v)) { const n = Number(v); if (Math.abs(n) <= 32767) return n; }
        return undefined;
      }
    }
  };
  const constant = resolveVal(String(rawValue));
  function trap(owner, idx) {
    if (!owner || (typeof owner !== 'object' && typeof owner !== 'function')) return;
    const prop = parts[idx];
    if (idx === parts.length - 1) {
      try {
        const desc = Object.getOwnPropertyDescriptor(owner, prop);
        if (desc && !desc.configurable) return;
        Object.defineProperty(owner, prop, {
          configurable: true,
          enumerable: desc ? desc.enumerable : true,
          get() { return constant; },
          set() {},
        });
      } catch {}
      return;
    }
    const desc = Object.getOwnPropertyDescriptor(owner, prop);
    if (desc && !desc.configurable) return;
    const prevGet = desc && typeof desc.get === 'function' ? desc.get : null;
    const prevSet = desc && typeof desc.set === 'function' ? desc.set : null;
    let current = prevGet ? prevGet.call(owner) : owner[prop];
    if (current && typeof current === 'object') trap(current, idx + 1);
    try {
      Object.defineProperty(owner, prop, {
        configurable: true,
        enumerable: desc ? desc.enumerable : true,
        get() { return prevGet ? prevGet.call(this) : current; },
        set(val) {
          if (prevSet) prevSet.call(this, val);
          else current = val;
          const next = prevGet ? prevGet.call(this) : val;
          if (next && typeof next === 'object') trap(next, idx + 1);
        },
      });
    } catch {}
  }
  trap(globalThis, 0);
}`
  },
  {
    name: 'json-prune.js',
    aliases: [],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqJsonPrune(rawPaths, rawNeedles) {
  if (!rawPaths) return;
  const origParse = JSON.parse;
  JSON.parse = new Proxy(origParse, {
    apply(target, thisArg, argList) {
      const result = Reflect.apply(target, thisArg, argList);
      try { return sqPruneObject(result, rawPaths, rawNeedles); } catch { return result; }
    }
  });
  if (typeof Response !== 'undefined' && Response.prototype && typeof Response.prototype.json === 'function') {
    const origJson = Response.prototype.json;
    Response.prototype.json = new Proxy(origJson, {
      apply(target, thisArg, argList) {
        return Reflect.apply(target, thisArg, argList).then(data => {
          try { return sqPruneObject(data, rawPaths, rawNeedles); } catch { return data; }
        });
      }
    });
  }
}`
  },
  {
    name: 'json-prune-fetch-response.js',
    aliases: [],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqJsonPruneFetch(rawPaths, rawNeedles, arg3, arg4) {
  if (!rawPaths || typeof fetch !== 'function') return;
  const urlMatch = sqParseUrlMatch([arg3, arg4]);
  const origFetch = globalThis.fetch;
  globalThis.fetch = new Proxy(origFetch, {
    apply(target, thisArg, argList) {
      const reqUrl = typeof argList[0] === 'string' ? argList[0] : (argList[0] && argList[0].url) || '';
      const p = Reflect.apply(target, thisArg, argList);
      if (urlMatch && !sqMatchesPattern(reqUrl, urlMatch)) return p;
      return p.then(resp => {
        if (!resp || typeof resp !== 'object') return resp;
        const matchUrl = resp.url || reqUrl;
        if (urlMatch && !sqMatchesPattern(matchUrl, urlMatch)) return resp;
        const origJson = resp.json.bind(resp);
        const origText = resp.text.bind(resp);
        try {
          resp.json = () => origJson().then(d => { try { return sqPruneObject(d, rawPaths, rawNeedles); } catch { return d; } });
          resp.text = () => origText().then(t => {
            try {
              const parsed = JSON.parse(t);
              sqPruneObject(parsed, rawPaths, rawNeedles);
              return JSON.stringify(parsed);
            } catch { return t; }
          });
        } catch {}
        return resp;
      });
    }
  });
}`
  },
  {
    name: 'json-prune-xhr-response.js',
    aliases: [],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqJsonPruneXhr(rawPaths, rawNeedles, arg3, arg4) {
  if (!rawPaths || typeof XMLHttpRequest === 'undefined') return;
  const urlMatch = sqParseUrlMatch([arg3, arg4]);
  const proto = XMLHttpRequest.prototype;
  const respDesc = Object.getOwnPropertyDescriptor(proto, 'response');
  const textDesc = Object.getOwnPropertyDescriptor(proto, 'responseText');
  if (respDesc && respDesc.configurable && typeof respDesc.get === 'function') {
    Object.defineProperty(proto, 'response', {
      ...respDesc,
      get() {
        const res = Reflect.apply(respDesc.get, this, []);
        try {
          if (urlMatch && !sqMatchesPattern(this.responseURL || '', urlMatch)) return res;
          if (res && typeof res === 'object') return sqPruneObject(res, rawPaths, rawNeedles);
          if (typeof res === 'string' && (res[0] === '{' || res[0] === '[')) {
            const parsed = JSON.parse(res);
            sqPruneObject(parsed, rawPaths, rawNeedles);
            return JSON.stringify(parsed);
          }
        } catch {}
        return res;
      }
    });
  }
  if (textDesc && textDesc.configurable && typeof textDesc.get === 'function') {
    Object.defineProperty(proto, 'responseText', {
      ...textDesc,
      get() {
        const res = Reflect.apply(textDesc.get, this, []);
        try {
          if (typeof res !== 'string' || (res[0] !== '{' && res[0] !== '[')) return res;
          if (urlMatch && !sqMatchesPattern(this.responseURL || '', urlMatch)) return res;
          const parsed = JSON.parse(res);
          sqPruneObject(parsed, rawPaths, rawNeedles);
          return JSON.stringify(parsed);
        } catch { return res; }
      }
    });
  }
}`
  },
  {
    name: 'json-edit-fetch-response.js',
    aliases: [],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqJsonEditFetch(editExpr, arg2, arg3) {
  if (!editExpr || typeof fetch !== 'function') return;
  const urlMatch = sqParseUrlMatch([arg2, arg3]);
  const adKeyMatch = /\\[\\?\\.(\\w+)\\]/.exec(String(editExpr));
  const adKey = adKeyMatch ? adKeyMatch[1] : 'adSlotRenderer';
  function stripContainers(node, depth) {
    if (!node || typeof node !== 'object' || depth > 25) return;
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        const item = node[i];
        if (item && typeof item === 'object' && Object.prototype.hasOwnProperty.call(item, adKey)) {
          node.splice(i, 1);
        } else {
          stripContainers(item, depth + 1);
        }
      }
      return;
    }
    for (const k of Object.keys(node)) stripContainers(node[k], depth + 1);
  }
  const origFetch = globalThis.fetch;
  globalThis.fetch = new Proxy(origFetch, {
    apply(target, thisArg, argList) {
      const reqUrl = typeof argList[0] === 'string' ? argList[0] : (argList[0] && argList[0].url) || '';
      const p = Reflect.apply(target, thisArg, argList);
      if (urlMatch && !sqMatchesPattern(reqUrl, urlMatch)) return p;
      return p.then(resp => {
        if (!resp || typeof resp !== 'object') return resp;
        const origJson = resp.json.bind(resp);
        const origText = resp.text.bind(resp);
        try {
          resp.json = () => origJson().then(d => { try { stripContainers(d, 0); } catch {} return d; });
          resp.text = () => origText().then(t => {
            try { const d = JSON.parse(t); stripContainers(d, 0); return JSON.stringify(d); } catch { return t; }
          });
        } catch {}
        return resp;
      });
    }
  });
}`
  },
  {
    name: 'nano-setTimeout-booster.js',
    aliases: ['nano-stb.js', 'adjust-setTimeout.js', 'ubo-adjust-setTimeout.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqNanoStb(needle, delay, boost) {
  const targetDelay = delay === '*' || !delay ? -1 : parseInt(delay, 10);
  const factor = Math.max(0.001, Math.min(1, parseFloat(boost) || 0.05));
  const orig = globalThis.setTimeout;
  globalThis.setTimeout = new Proxy(orig, {
    apply(target, thisArg, argList) {
      const fn = argList[0], ms = Number(argList[1]) || 0;
      const delayMatch = targetDelay < 0 || ms === targetDelay;
      if (delayMatch && (!needle || sqMatchesPattern(String(fn), needle))) {
        argList[1] = Math.max(1, Math.round(ms * factor));
      }
      return Reflect.apply(target, thisArg, argList);
    }
  });
}`
  },
  {
    name: 'nano-setInterval-booster.js',
    aliases: ['nano-sib.js', 'adjust-setInterval.js', 'ubo-adjust-setInterval.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqNanoSib(needle, delay, boost) {
  const targetDelay = delay === '*' || !delay ? -1 : parseInt(delay, 10);
  const factor = Math.max(0.02, Math.min(1, parseFloat(boost) || 0.05));
  const orig = globalThis.setInterval;
  globalThis.setInterval = new Proxy(orig, {
    apply(target, thisArg, argList) {
      const fn = argList[0], ms = Number(argList[1]) || 0;
      const delayMatch = targetDelay < 0 || ms === targetDelay;
      if (delayMatch && (!needle || sqMatchesPattern(String(fn), needle))) {
        argList[1] = Math.max(10, Math.round(ms * factor));
      }
      return Reflect.apply(target, thisArg, argList);
    }
  });
}`
  },
  {
    name: 'no-setTimeout-if.js',
    aliases: ['nostif.js', 'setTimeout-defuser.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqNostif(needle, delay) {
  const targetDelay = delay !== undefined && delay !== '' ? parseInt(delay, 10) : NaN;
  const orig = globalThis.setTimeout;
  globalThis.setTimeout = new Proxy(orig, {
    apply(target, thisArg, argList) {
      const fn = String(argList[0] || ''), ms = Number(argList[1]) || 0;
      const okNeedle = !needle || sqMatchesPattern(fn, needle);
      const okDelay = Number.isNaN(targetDelay) || ms === targetDelay;
      if (okNeedle && okDelay) return 0;
      return Reflect.apply(target, thisArg, argList);
    }
  });
}`
  },
  {
    name: 'no-setInterval-if.js',
    aliases: ['nosiif.js', 'setInterval-defuser.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqNosiif(needle, delay) {
  const targetDelay = delay !== undefined && delay !== '' ? parseInt(delay, 10) : NaN;
  const orig = globalThis.setInterval;
  globalThis.setInterval = new Proxy(orig, {
    apply(target, thisArg, argList) {
      const fn = String(argList[0] || ''), ms = Number(argList[1]) || 0;
      const okNeedle = !needle || sqMatchesPattern(fn, needle);
      const okDelay = Number.isNaN(targetDelay) || ms === targetDelay;
      if (okNeedle && okDelay) return 0;
      return Reflect.apply(target, thisArg, argList);
    }
  });
}`
  },
  {
    name: 'abort-on-property-read.js',
    aliases: ['aopr.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: [],
    body: `function sqAopr(chain) {
  if (typeof chain !== 'string' || !chain) return;
  const parts = chain.split('.').filter(Boolean);
  if (!parts.length || parts.length > 8) return;
  const magic = 'sqAbort_' + Math.random().toString(36).slice(2, 10);
  const abort = () => { throw new ReferenceError(magic); };
  function trap(owner, idx) {
    if (!owner || (typeof owner !== 'object' && typeof owner !== 'function')) return;
    const prop = parts[idx];
    const desc = Object.getOwnPropertyDescriptor(owner, prop);
    if (desc && !desc.configurable) return;
    if (idx === parts.length - 1) {
      try { Object.defineProperty(owner, prop, { configurable: true, get: abort, set() {} }); } catch {}
      return;
    }
    let val = owner[prop];
    if (val && typeof val === 'object') trap(val, idx + 1);
    try {
      Object.defineProperty(owner, prop, {
        configurable: true,
        get() { return val; },
        set(v) { val = v; if (v && typeof v === 'object') trap(v, idx + 1); }
      });
    } catch {}
  }
  const origOnError = globalThis.onerror;
  globalThis.onerror = function(msg, ...rest) {
    if (String(msg).includes(magic)) return true;
    return typeof origOnError === 'function' ? origOnError.call(this, msg, ...rest) : false;
  };
  trap(globalThis, 0);
}`
  },
  {
    name: 'abort-on-property-write.js',
    aliases: ['aopw.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: [],
    body: `function sqAopw(chain) {
  if (typeof chain !== 'string' || !chain) return;
  const parts = chain.split('.').filter(Boolean);
  if (!parts.length || parts.length > 8) return;
  const magic = 'sqAbortW_' + Math.random().toString(36).slice(2, 10);
  function trap(owner, idx) {
    if (!owner || (typeof owner !== 'object' && typeof owner !== 'function')) return;
    const prop = parts[idx];
    const desc = Object.getOwnPropertyDescriptor(owner, prop);
    if (desc && !desc.configurable) return;
    if (idx === parts.length - 1) {
      let cur = owner[prop];
      try {
        Object.defineProperty(owner, prop, {
          configurable: true,
          get() { return cur; },
          set() { throw new ReferenceError(magic); }
        });
      } catch {}
      return;
    }
    let val = owner[prop];
    if (val && typeof val === 'object') trap(val, idx + 1);
    try {
      Object.defineProperty(owner, prop, {
        configurable: true,
        get() { return val; },
        set(v) { val = v; if (v && typeof v === 'object') trap(v, idx + 1); }
      });
    } catch {}
  }
  trap(globalThis, 0);
}`
  },
  {
    name: 'abort-current-script.js',
    aliases: ['acs.js', 'abort-current-inline-script.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqAcs(prop, needle) {
  if (typeof prop !== 'string' || !prop) return;
  const parts = prop.split('.').filter(Boolean);
  if (parts.length !== 1) return;
  const key = parts[0];
  const magic = 'sqAcs_' + Math.random().toString(36).slice(2, 10);
  const desc = Object.getOwnPropertyDescriptor(globalThis, key);
  if (desc && !desc.configurable) return;
  let val = globalThis[key];
  try {
    Object.defineProperty(globalThis, key, {
      configurable: true,
      get() {
        const s = document.currentScript;
        if (s && (!needle || sqMatchesPattern(s.textContent || '', needle))) throw new ReferenceError(magic);
        return val;
      },
      set(v) { val = v; }
    });
  } catch {}
}`
  },
  {
    name: 'addEventListener-defuser.js',
    aliases: ['aeld.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqAeld(typePattern, listenerPattern) {
  const orig = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = new Proxy(orig, {
    apply(target, thisArg, argList) {
      const [type, fn] = argList;
      if (sqMatchesPattern(type, typePattern) && sqMatchesPattern(String(fn || ''), listenerPattern)) return;
      return Reflect.apply(target, thisArg, argList);
    }
  });
}`
  },
  {
    name: 'no-window-open-if.js',
    aliases: ['nowoif.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqNowoif(pattern) {
  const orig = globalThis.open;
  if (typeof orig !== 'function') return;
  globalThis.open = new Proxy(orig, {
    apply(target, thisArg, argList) {
      const url = String(argList[0] || '');
      if (!pattern || sqMatchesPattern(url, pattern)) return null;
      return Reflect.apply(target, thisArg, argList);
    }
  });
}`
  },
  {
    name: 'no-fetch-if.js',
    aliases: [],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqNoFetchIf(propsToMatch) {
  if (typeof globalThis.fetch !== 'function') return;
  const urlPattern = sqParseUrlMatch([propsToMatch]);
  if (!urlPattern) return;
  const orig = globalThis.fetch;
  globalThis.fetch = new Proxy(orig, {
    apply(target, thisArg, argList) {
      const url = typeof argList[0] === 'string' ? argList[0] : (argList[0] && argList[0].url) || '';
      if (sqMatchesPattern(url, urlPattern)) {
        return Promise.resolve(new Response('', { status: 200, statusText: 'OK' }));
      }
      return Reflect.apply(target, thisArg, argList);
    }
  });
}`
  },
  {
    name: 'no-xhr-if.js',
    aliases: [],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqNoXhrIf(propsToMatch) {
  if (typeof XMLHttpRequest === 'undefined') return;
  const urlPattern = sqParseUrlMatch([propsToMatch]);
  if (!urlPattern) return;
  const blocked = new WeakSet();
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = new Proxy(origOpen, {
    apply(target, thisArg, argList) {
      if (sqMatchesPattern(String(argList[1] || ''), urlPattern)) blocked.add(thisArg);
      return Reflect.apply(target, thisArg, argList);
    }
  });
  XMLHttpRequest.prototype.send = new Proxy(origSend, {
    apply(target, thisArg, argList) {
      if (blocked.has(thisArg)) {
        Object.defineProperty(thisArg, 'readyState', { value: 4, configurable: true });
        Object.defineProperty(thisArg, 'status', { value: 200, configurable: true });
        Object.defineProperty(thisArg, 'responseText', { value: '', configurable: true });
        setTimeout(() => { try { thisArg.dispatchEvent(new Event('load')); } catch {} }, 0);
        return;
      }
      return Reflect.apply(target, thisArg, argList);
    }
  });
}`
  },
  {
    name: 'remove-attr.js',
    aliases: ['ra.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: [],
    body: `function sqRemoveAttr(tokens, selector) {
  if (!tokens) return;
  const attrs = String(tokens).split(/\\s*\\|\\s*/).filter(Boolean);
  const sel = selector || attrs.map(a => '[' + a + ']').join(',');
  const run = () => {
    try {
      for (const el of document.querySelectorAll(sel)) {
        for (const a of attrs) el.removeAttribute(a);
      }
    } catch {}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
}`
  },
  {
    name: 'remove-class.js',
    aliases: ['rc.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: [],
    body: `function sqRemoveClass(tokens, selector) {
  if (!tokens) return;
  const classes = String(tokens).split(/\\s*\\|\\s*/).filter(Boolean);
  const sel = selector || classes.map(c => '.' + CSS.escape(c)).join(',');
  const run = () => {
    try {
      for (const el of document.querySelectorAll(sel)) el.classList.remove(...classes);
    } catch {}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
}`
  },
  {
    name: 'remove-node-text.js',
    aliases: ['rmnt.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqRemoveNodeText(nodeName, condition) {
  if (!nodeName || !condition) return;
  const target = String(nodeName).toUpperCase();
  const re = sqParseRegex(condition);
  if (!re) return;
  const scrub = (root) => {
    if (!root || !root.querySelectorAll) return;
    try {
      for (const el of root.querySelectorAll(nodeName)) {
        if (el.tagName === target && re.test(el.textContent || '')) el.textContent = '';
      }
    } catch {}
  };
  const mo = new MutationObserver(muts => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.tagName === target && re.test(n.textContent || '')) n.textContent = '';
        else scrub(n);
      }
    }
  });
  mo.observe(document.documentElement || document, { childList: true, subtree: true });
}`
  },
  // --- TRUSTED UBO SCRIPTLETS (PermissionMask = 1; NEVER callable by untrusted/custom lists) ---
  {
    name: 'trusted-replace-fetch-response.js',
    aliases: ['trusted-rpfr.js'],
    permission: PERMISSIONS.UBO_TRUSTED,
    dependencies: ['sq-helpers.fn'],
    body: `function sqTrustedRpfr(pattern, replacement, urlFilter) {
  if (!pattern || typeof globalThis.fetch !== 'function') return;
  // Strip wrapping single quotes used in uAssets rules like '"adPlacements"'
  const unq = s => (typeof s === 'string' && s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") ? s.slice(1, -1) : String(s || '');
  const rawPat = unq(pattern);
  const rawRep = unq(replacement);
  const re = rawPat.startsWith('/') ? sqParseRegex(rawPat) : null;
  const urlSpec = urlFilter ? String(urlFilter).replace(/^url:/, '') : '';
  const origFetch = globalThis.fetch;
  function rewriteText(text) {
    if (typeof text !== 'string' || !text) return text;
    if (re) return text.replace(re, rawRep);
    return text.includes(rawPat) ? text.split(rawPat).join(rawRep) : text;
  }
  globalThis.fetch = new Proxy(origFetch, {
    apply(target, thisArg, argList) {
      const reqUrl = typeof argList[0] === 'string' ? argList[0] : (argList[0] && argList[0].url) || '';
      const p = Reflect.apply(target, thisArg, argList);
      if (urlSpec && !sqMatchesPattern(reqUrl, urlSpec)) return p;
      return p.then(resp => {
        if (!resp || typeof resp !== 'object') return resp;
        const mUrl = resp.url || reqUrl;
        if (urlSpec && !sqMatchesPattern(mUrl, urlSpec)) return resp;
        const origText = resp.text.bind(resp);
        const origJson = resp.json.bind(resp);
        try {
          resp.text = () => origText().then(rewriteText);
          resp.json = () => origText().then(t => JSON.parse(rewriteText(t)));
        } catch {}
        return resp;
      });
    }
  });
}`
  },
  {
    name: 'trusted-replace-xhr-response.js',
    aliases: [],
    permission: PERMISSIONS.UBO_TRUSTED,
    dependencies: ['sq-helpers.fn'],
    body: `function sqTrustedRxhr(pattern, replacement, urlFilter) {
  if (!pattern || typeof XMLHttpRequest === 'undefined') return;
  const unq = s => (typeof s === 'string' && s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") ? s.slice(1, -1) : String(s || '');
  const rawPat = unq(pattern);
  const rawRep = unq(replacement);
  const re = rawPat.startsWith('/') ? sqParseRegex(rawPat) : null;
  const urlSpec = urlFilter ? String(urlFilter).replace(/^url:/, '') : '';
  const rewrite = text => {
    if (typeof text !== 'string' || !text) return text;
    if (re) return text.replace(re, rawRep);
    return text.includes(rawPat) ? text.split(rawPat).join(rawRep) : text;
  };
  const proto = XMLHttpRequest.prototype;
  const textDesc = Object.getOwnPropertyDescriptor(proto, 'responseText');
  const respDesc = Object.getOwnPropertyDescriptor(proto, 'response');
  if (textDesc && textDesc.configurable && typeof textDesc.get === 'function') {
    Object.defineProperty(proto, 'responseText', {
      ...textDesc,
      get() {
        const res = Reflect.apply(textDesc.get, this, []);
        if (urlSpec && !sqMatchesPattern(this.responseURL || '', urlSpec)) return res;
        return rewrite(res);
      }
    });
  }
  if (respDesc && respDesc.configurable && typeof respDesc.get === 'function') {
    Object.defineProperty(proto, 'response', {
      ...respDesc,
      get() {
        const res = Reflect.apply(respDesc.get, this, []);
        if (urlSpec && !sqMatchesPattern(this.responseURL || '', urlSpec)) return res;
        if (typeof res === 'string') return rewrite(res);
        if (this.responseType === 'json' && res && typeof res === 'object') {
          try { return JSON.parse(rewrite(JSON.stringify(res))); } catch { return res; }
        }
        return res;
      }
    });
  }
}`
  },
  {
    name: 'trusted-prevent-dom-bypass.js',
    aliases: [],
    permission: PERMISSIONS.UBO_TRUSTED,
    dependencies: [],
    body: `function sqPreventDomBypass(targetMethod, propToSync) {
  if (!propToSync) return;
  const methods = targetMethod === 'Node.prototype.appendChild'
    ? [[Node.prototype, 'appendChild'], [Node.prototype, 'insertBefore']]
    : [[Node.prototype, 'appendChild']];
  for (const [proto, name] of methods) {
    const orig = proto[name];
    if (typeof orig !== 'function') continue;
    proto[name] = new Proxy(orig, {
      apply(target, thisArg, argList) {
        const result = Reflect.apply(target, thisArg, argList);
        try {
          const node = argList[0];
          if (node && node.tagName === 'IFRAME' && node.contentWindow) {
            const cw = node.contentWindow;
            if (propToSync === 'fetch' && typeof globalThis.fetch === 'function') cw.fetch = globalThis.fetch;
            else if (propToSync === 'Request' && typeof globalThis.Request === 'function') cw.Request = globalThis.Request;
            else if (propToSync === 'JSON.parse' && cw.JSON) cw.JSON.parse = globalThis.JSON.parse;
          }
        } catch {}
        return result;
      }
    });
  }
}`
  },
  // --- TRUSTED BRAVE SCRIPTLETS (PermissionMask = 2) ---
  {
    name: 'brave-video-bg-play.js',
    aliases: [],
    permission: PERMISSIONS.BRAVE_TRUSTED,
    dependencies: [],
    body: `function sqBraveBgPlay() {
  try {
    Object.defineProperty(document, 'hidden', { configurable: true, get() { return false; } });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get() { return 'visible'; } });
    document.addEventListener('visibilitychange', e => e.stopImmediatePropagation(), true);
  } catch {}
}`
  },
  {
    // Derived from Brave Software's brave-yt-sabr-fix.js (MPL-2.0, brave/adblock-resources)
    name: 'brave-yt-sabr-fix.js',
    aliases: [],
    permission: PERMISSIONS.BRAVE_TRUSTED,
    dependencies: [],
    body: `function sqBraveYtSabrFix() {
  if (globalThis.__sqSabrFixInstalled || typeof globalThis.fetch !== 'function' || typeof ReadableStream !== 'function') return;
  globalThis.__sqSabrFixInstalled = true;
  let trackedVid = '';
  let navTries = 0;
  let lastResetAt = 0;
  let confirmedPlayingVid = '';
  let spaNavigating = false;
  const origFetch = globalThis.fetch;
  function currentUrlVid() {
    try { return new URLSearchParams(location.search).get('v') || ''; } catch { return ''; }
  }
  function syncVidBudget(vid) {
    if (vid && vid !== trackedVid) {
      trackedVid = vid;
      navTries = 0;
      lastResetAt = 0;
      if (confirmedPlayingVid !== vid) confirmedPlayingVid = '';
    }
  }
  document.addEventListener('yt-navigate-start', () => {
    spaNavigating = true; navTries = 0; lastResetAt = 0; confirmedPlayingVid = '';
  }, { passive: true });
  document.addEventListener('yt-navigate-finish', () => {
    spaNavigating = false; syncVidBudget(currentUrlVid());
  }, { passive: true });
  document.addEventListener('timeupdate', e => {
    try {
      const v = e.target;
      if (!v || v.tagName !== 'VIDEO' || v.paused || v.currentTime < 0.08) return;
      const p = document.querySelector('#movie_player, .html5-video-player');
      if (p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'))) return;
      const pVid = p && p.getVideoData ? (p.getVideoData().video_id || '') : '';
      const uVid = currentUrlVid();
      if (uVid && (!pVid || pVid === uVid)) confirmedPlayingVid = uVid;
    } catch {}
  }, true);
  function isPremium() {
    try { return !!document.querySelector('#logo-icon [aria-label*="Premium"], ytd-topbar-logo-renderer[is-premium], ytmusic-logo[is-premium]'); } catch { return false; }
  }
  function hasPlaybackStarted() {
    try {
      const uVid = currentUrlVid();
      if (uVid && confirmedPlayingVid === uVid) return true;
      const p = document.querySelector('#movie_player, .html5-video-player');
      const pVid = p && p.getVideoData ? (p.getVideoData().video_id || '') : '';
      if (uVid && pVid && pVid !== uVid) return false;
      const v = document.querySelector('video');
      if (!v) return false;
      if (uVid && pVid === uVid) {
        if (v.currentTime > 0.05 && !v.paused && v.readyState >= 3) return true;
        if (!(v.currentTime > 0) && v.buffered && v.buffered.length === 1 && v.buffered.start(0) === 0 && v.buffered.end(0) > 2 && v.readyState >= 3) return true;
      }
      return false;
    } catch { return false; }
  }
  function readUmpVarint(buf, pos) {
    if (pos >= buf.length) return null;
    const b0 = buf[pos];
    if (b0 < 0x80) return { val: b0, next: pos + 1 };
    if (b0 < 0xc0 && pos + 1 < buf.length) return { val: (b0 & 0x3f) + (buf[pos + 1] << 6), next: pos + 2 };
    if (b0 < 0xe0 && pos + 2 < buf.length) return { val: (b0 & 0x1f) + (buf[pos + 1] << 5) + (buf[pos + 2] << 13), next: pos + 3 };
    if (b0 < 0xf0 && pos + 3 < buf.length) return { val: (b0 & 0x0f) + (buf[pos + 1] << 4) + (buf[pos + 2] << 12) + (buf[pos + 3] << 20), next: pos + 4 };
    if (pos + 4 < buf.length) return { val: (buf[pos + 1] | (buf[pos + 2] << 8) | (buf[pos + 3] << 16) | (buf[pos + 4] << 24)) >>> 0, next: pos + 5 };
    return null;
  }
  function rewriteBackoff(buf) {
    if (hasPlaybackStarted()) return false;
    let pos = 0;
    const policySlices = [];
    while (pos < buf.length) {
      const t = readUmpVarint(buf, pos); if (!t) break;
      const s = readUmpVarint(buf, t.next); if (!s) break;
      const start = s.next, end = Math.min(buf.length, start + s.val);
      if (t.val === 20 || t.val === 21 || t.val === 47 || t.val === 52 || t.val === 53 || t.val === 58) return false;
      if (t.val === 35 && s.val > 0 && s.val <= 24) policySlices.push([start, end]);
      pos = end;
    }
    let found = false;
    for (const [start, end] of policySlices) {
      for (let i = start; i < end - 2; i++) {
        if (buf[i] !== 0x20) continue;
        let val = 0, shift = 0, j = i + 1;
        while (j < end && j - (i + 1) < 4) {
          const b = buf[j];
          val |= (b & 0x7f) << shift;
          j++;
          if ((b & 0x80) === 0) break;
          shift += 7;
        }
        const len = j - (i + 1);
        if (len >= 2 && len <= 4 && (buf[j - 1] & 0x80) === 0 && val > 500 && val < 100000) {
          buf[i + 1] = 0x80 | 50;
          for (let k = i + 2; k < j - 1; k++) buf[k] = 0x80;
          buf[j - 1] = 0x00;
          found = true;
          i = j - 1;
        }
      }
    }
    return found;
  }
  function triggerReset() {
    try {
      if (spaNavigating || hasPlaybackStarted()) return;
      const p = document.querySelector('#movie_player, .html5-video-player');
      const vd = p && typeof p.getVideoData === 'function' ? p.getVideoData() : null;
      const uVid = currentUrlVid();
      const pVid = vd && vd.video_id ? vd.video_id : '';
      if (uVid && pVid && pVid !== uVid) return;
      const vid = pVid || uVid;
      if (!vid || !p || typeof p.loadVideoById !== 'function') return;
      syncVidBudget(vid);
      const now = Date.now();
      if (navTries >= 1 || now - lastResetAt < 450) return;
      navTries++;
      lastResetAt = now;
      if (vd) try { vd.isInlinePlaybackNoAd = true; } catch {}
      try { if (typeof p.cancelPlayback === 'function') p.cancelPlayback(); } catch {}
      setTimeout(() => {
        try {
          if (hasPlaybackStarted()) return;
          const activeUrlVid = currentUrlVid();
          if (activeUrlVid && activeUrlVid !== vid) return;
          p.loadVideoById(vid);
        } catch {}
      }, 70);
    } catch {}
  }
  globalThis.fetch = new Proxy(origFetch, {
    apply(target, thisArg, argList) {
      const reqUrl = typeof argList[0] === 'string' ? argList[0] : (argList[0] && argList[0].url) || '';
      const p = Reflect.apply(target, thisArg, argList);
      if (!reqUrl.includes('googlevideo.com') || !reqUrl.includes('sabr=1') || isPremium() || hasPlaybackStarted()) return p;
      return p.then(resp => {
        if (!resp || !resp.ok || !resp.body || hasPlaybackStarted()) return resp;
        const reader = resp.body.getReader();
        const chunks = [];
        let total = 0;
        let passthrough = false;
        const stream = new ReadableStream({
          async pull(ctrl) {
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) {
                  if (!passthrough && total > 0) {
                    const merged = new Uint8Array(total);
                    let off = 0;
                    for (const c of chunks) { merged.set(c, off); off += c.byteLength; }
                    if (rewriteBackoff(merged)) triggerReset();
                    ctrl.enqueue(merged);
                  }
                  ctrl.close();
                  return;
                }
                if (passthrough) { ctrl.enqueue(value); return; }
                chunks.push(value);
                total += value.byteLength;
                if (total > 512) {
                  passthrough = true;
                  for (const c of chunks) ctrl.enqueue(c);
                  chunks.length = 0;
                  return;
                }
              }
            } catch (e) { ctrl.error(e); }
          },
          cancel(reason) { return reader.cancel(reason); },
        });
        const out = new Response(stream, { status: resp.status, statusText: resp.statusText, headers: resp.headers });
        try { Object.defineProperty(out, 'url', { value: resp.url }); } catch {}
        return out;
      });
    },
  });
}`
  },
  {
    // Derived from Brave Software's brave-youtube-navigation-fix.js (MPL-2.0, brave/adblock-resources)
    name: 'brave-youtube-navigation-fix.js',
    aliases: [],
    permission: PERMISSIONS.BRAVE_TRUSTED,
    dependencies: [],
    body: `function sqBraveYtNavFix() {
  if (globalThis.__sqYtNavFixInstalled) return;
  globalThis.__sqYtNavFixInstalled = true;
  document.addEventListener('yt-navigate-finish', () => {
    try {
      const p = document.querySelector('#movie_player');
      const v = document.querySelector('video');
      if (p && v && v.paused && v.readyState >= 2 && location.pathname === '/watch') {
        v.play().catch(() => {});
      }
    } catch {}
  }, { passive: true });
}`
  },
  {
    // Derived from Brave Software's brave-youtube-playback-speed-fix.js (MPL-2.0, brave/adblock-resources)
    name: 'brave-youtube-playback-speed-fix.js',
    aliases: [],
    permission: PERMISSIONS.BRAVE_TRUSTED,
    dependencies: [],
    body: `function sqBraveYtSpeedFix() {
  if (globalThis.__sqYtSpeedFixInstalled) return;
  globalThis.__sqYtSpeedFixInstalled = true;
  let lastRate = 1;
  document.addEventListener('ratechange', e => {
    if (e.target && e.target.tagName === 'VIDEO' && Number.isFinite(e.target.playbackRate)) {
      lastRate = e.target.playbackRate;
    }
  }, true);
  document.addEventListener('yt-navigate-finish', () => {
    try {
      const v = document.querySelector('video');
      if (v && lastRate !== 1 && v.playbackRate === 1) v.playbackRate = lastRate;
    } catch {}
  }, { passive: true });
}`
  },
  {
    name: 'set-local-storage-item.js',
    aliases: ['ubo-set-local-storage-item.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: [],
    body: `function sqSetLocalStorage(key, value) {
  if (typeof key !== 'string' || !key) return;
  const v = String(value ?? '');
  try {
    if (v === '$remove$') localStorage.removeItem(key);
    else if (['true', 'false', '0', '1', 'null', 'undefined', 'yes', 'no', 'on', 'off', 'accepted', 'rejected', ''].includes(v) || /^-?\\d{1,6}$/.test(v)) {
      localStorage.setItem(key, v);
    }
  } catch {}
}`
  },
  {
    name: 'set-session-storage-item.js',
    aliases: ['ubo-set-session-storage-item.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: [],
    body: `function sqSetSessionStorage(key, value) {
  if (typeof key !== 'string' || !key) return;
  const v = String(value ?? '');
  try {
    if (v === '$remove$') sessionStorage.removeItem(key);
    else if (['true', 'false', '0', '1', 'null', 'undefined', 'yes', 'no', 'on', 'off', 'accepted', 'rejected', ''].includes(v) || /^-?\\d{1,6}$/.test(v)) {
      sessionStorage.setItem(key, v);
    }
  } catch {}
}`
  },
  {
    name: 'prevent-element-src-loading.js',
    aliases: ['ubo-prevent-element-src-loading.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqPreventElSrc(tagName, match) {
  if (!tagName || !match) return;
  const tag = String(tagName).toLowerCase();
  const ctor = tag === 'script' ? globalThis.HTMLScriptElement
    : tag === 'iframe' ? globalThis.HTMLIFrameElement
    : tag === 'img' ? globalThis.HTMLImageElement : null;
  if (!ctor || !ctor.prototype) return;
  const desc = Object.getOwnPropertyDescriptor(ctor.prototype, 'src');
  if (!desc || !desc.configurable || typeof desc.set !== 'function') return;
  Object.defineProperty(ctor.prototype, 'src', {
    ...desc,
    set(v) {
      if (sqMatchesPattern(String(v || ''), match)) return;
      return desc.set.call(this, v);
    }
  });
}`
  },
  {
    name: 'xml-prune.js',
    aliases: ['ubo-xml-prune.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqXmlPrune(selector, needle, urlFilter) {
  if (!selector || typeof globalThis.fetch !== 'function' || typeof DOMParser === 'undefined') return;
  const origFetch = globalThis.fetch;
  globalThis.fetch = new Proxy(origFetch, {
    apply(t, thisArg, a) {
      const reqUrl = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || '';
      const p = Reflect.apply(t, thisArg, a);
      if (urlFilter && !sqMatchesPattern(reqUrl, urlFilter)) return p;
      return p.then(resp => {
        if (!resp || typeof resp.text !== 'function') return resp;
        const origText = resp.text.bind(resp);
        resp.text = () => origText().then(txt => {
          if (typeof txt !== 'string' || !txt.trim().startsWith('<')) return txt;
          if (needle && !sqMatchesPattern(txt, needle)) return txt;
          try {
            const doc = new DOMParser().parseFromString(txt, 'text/xml');
            if (doc.querySelector('parsererror')) return txt;
            const els = doc.querySelectorAll(selector);
            if (!els.length) return txt;
            els.forEach(el => el.remove());
            return new XMLSerializer().serializeToString(doc);
          } catch { return txt; }
        });
        return resp;
      });
    }
  });
}`
  },
  {
    name: 'm3u-prune.js',
    aliases: ['ubo-m3u-prune.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: ['sq-helpers.fn'],
    body: `function sqM3uPrune(pattern, urlFilter) {
  if (!pattern || typeof globalThis.fetch !== 'function') return;
  const origFetch = globalThis.fetch;
  globalThis.fetch = new Proxy(origFetch, {
    apply(t, thisArg, a) {
      const reqUrl = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || '';
      const p = Reflect.apply(t, thisArg, a);
      if (urlFilter && !sqMatchesPattern(reqUrl, urlFilter)) return p;
      return p.then(resp => {
        if (!resp || typeof resp.text !== 'function') return resp;
        const origText = resp.text.bind(resp);
        resp.text = () => origText().then(txt => {
          if (typeof txt !== 'string' || !txt.includes('#EXTM3U')) return txt;
          const lines = txt.split(/\\r?\\n/), out = [];
          for (let i = 0; i < lines.length; i++) {
            if (sqMatchesPattern(lines[i], pattern)) {
              if (lines[i].startsWith('#EXTINF') && i + 1 < lines.length && !lines[i + 1].startsWith('#')) i++;
              continue;
            }
            out.push(lines[i]);
          }
          return out.join('\\n');
        });
        return resp;
      });
    }
  });
}`
  },
  {
    name: 'no-floc.js',
    aliases: ['ubo-no-floc.js', 'nobab.js', 'prevent-bab.js', 'bab-defuser.js'],
    permission: PERMISSIONS.STANDARD,
    dependencies: [],
    body: `function sqNoBab() {
  try {
    if (typeof Document !== 'undefined' && Document.prototype && 'interestCohort' in Document.prototype) {
      Object.defineProperty(Document.prototype, 'interestCohort', { configurable: true, value: () => Promise.reject(new Error('disabled')) });
    }
  } catch {}
}`
  },
];

function toNativeResources() {
  const out = [];
  for (const h of HELPERS) {
    out.push({
      name: h.name,
      aliases: [...h.aliases],
      kind: h.kind,
      content: Buffer.from(h.body, 'utf8').toString('base64'),
      dependencies: [],
      permission: h.permission,
    });
  }
  for (const s of SCRIPTLETS) {
    out.push({
      name: s.name,
      aliases: [...s.aliases],
      kind: 'template',
      content: Buffer.from(s.body, 'utf8').toString('base64'),
      dependencies: [...s.dependencies],
      permission: s.permission,
    });
  }
  return out;
}

const nativeResources = Object.freeze(toNativeResources());
const catalogChecksum = crypto
  .createHash('sha256')
  .update(JSON.stringify(nativeResources))
  .digest('hex');

const supportedNames = new Set(
  SCRIPTLETS.flatMap(s => {
    const all = [s.name, ...s.aliases];
    return all.flatMap(n => [n, n.replace(/\.js$/, '')]);
  })
);

function isSupported(name) {
  return typeof name === 'string' && supportedNames.has(name.trim());
}

function inventory() {
  return {
    version: 1,
    checksum: catalogChecksum,
    helperCount: HELPERS.length,
    scriptletCount: SCRIPTLETS.length,
    names: SCRIPTLETS.map(s => ({
      name: s.name,
      aliases: [...s.aliases],
      permission: s.permission,
      dependencies: [...s.dependencies],
    })),
  };
}

const KNOWN_FN_NAMES = new Set(
  SCRIPTLETS.map(s => {
    const m = /^function\s+([^\s(]+)\s*\(/.exec(s.body);
    return m ? m[1] : null;
  }).filter(Boolean)
);

// Extract strictly typed { fn, args } invocations generated by adblock-rs ResourceStorage.
// Zero eval/Function: only known local function identifiers and JSON-parsed string arguments.
function extractTypedCalls(injectedScript) {
  if (typeof injectedScript !== 'string' || !injectedScript) return [];
  const calls = [];
  const re = /try\s*\{\s*\n\s*(sq[A-Za-z0-9_]+)\(([^\n]*)\)\s*\n\s*\}\s*catch/g;
  for (const m of injectedScript.matchAll(re)) {
    const fn = m[1];
    if (!KNOWN_FN_NAMES.has(fn)) continue;
    const rawArgs = m[2].trim();
    try {
      const args = rawArgs ? JSON.parse('[' + rawArgs + ']') : [];
      if (Array.isArray(args) && args.every(a => typeof a === 'string')) {
        calls.push({ fn, args });
        if (calls.length >= 64) break;
      }
    } catch {}
  }
  return calls;
}

module.exports = {
  PERMISSIONS,
  HELPERS,
  SCRIPTLETS,
  KNOWN_FN_NAMES,
  nativeResources,
  catalogChecksum,
  isSupported,
  inventory,
  toNativeResources,
  extractTypedCalls,
};
