'use strict';
// Local typed procedural rules + compatibility analyzer for upstream procedural & scriptlet rules.
// Actual upstream procedural filters and scriptlets are parsed and compiled natively by Brave Rust (adblock-rs).
const Scriptlets = require('./scriptlet-catalog.cjs');

const SELECTOR = /^(?:ytd-ad-slot-renderer|ytd-promoted-sparkles-web-renderer|ytd-promoted-video-renderer|ytd-display-ad-renderer|ytd-in-feed-ad-layout-renderer|ytd-banner-promo-renderer|ytmusic-ad-slot-renderer|ytmusic-promoted-shelf-renderer)(?:[.#][\w-]+)?$/;
const CHILD = /^(?:[a-z][\w-]{0,60}|[.#][\w-]{1,60})(?:[.#][\w-]{1,60})?$/i;
const literal = s => typeof s === 'string' && s.length > 0 && s.length <= 80 && !/[\\/\r\n()]/.test(s);
const registry = Object.freeze({ 'sq-hide-sponsored': 'text', 'sq-hide-attribute': 'attribute', 'sq-hide-child': 'child' });

// Native adblock-rs procedural operators & actions
const NATIVE_PROCEDURAL_RE = /:(?:has-text|matches-attr|matches-css|matches-css-before|matches-css-after|matches-path|min-text-length|upward|xpath|style|remove|remove-attr|remove-class)\(/;

function parseArgs(name, args) {
  const op = registry[name];
  if (!op || !SELECTOR.test(args[0] || '')) return null;
  const selector = args[0];
  if (op === 'text' && args.length === 2 && literal(args[1])) return { selector, text: args[1] };
  if (op === 'child' && args.length === 2 && CHILD.test(args[1])) return { selector, child: args[1] };
  if (op === 'attribute' && args.length === 3 && /^(?:aria-label|title|data-[\w-]{1,40})$/.test(args[1]) && literal(args[2])) {
    return { selector, attribute: args[1], value: args[2] };
  }
  return null;
}

function compile(text) {
  const rules = [];
  const stats = {
    supported: 0,
    unsupported: 0,
    exceptions: 0,
    limited: 0,
    nativeBreakdown: {
      nativeScriptletsSupported: 0,
      nativeScriptletsUnsupported: 0,
      nativeCssHas: 0,
      nativeProceduralActions: 0,
      localProcedural: 0,
    },
  };
  for (const line of text.split(/\r?\n/)) {
    const raw = line.trim();
    const m = /^([a-z0-9.,~-]+)(#@#|##)(.+)$/.exec(raw);
    if (!m) continue;
    const body = m[3];
    if (!body.includes(':has-text(') && !body.includes(':has(') && !body.includes('+js(') && !NATIVE_PROCEDURAL_RE.test(body)) continue;

    // Classify upstream rule compatibility accurately
    if (body.startsWith('+js(')) {
      const sm = /^\+js\(\s*([^,)\s]+)/.exec(body);
      const sName = sm ? sm[1].trim() : '';
      if (Object.hasOwn(registry, sName)) {
        // Handled below as local typed procedural rule
      } else if (Scriptlets.isSupported(sName)) {
        stats.nativeBreakdown.nativeScriptletsSupported++;
      } else {
        stats.nativeBreakdown.nativeScriptletsUnsupported++;
      }
    } else if (NATIVE_PROCEDURAL_RE.test(body)) {
      stats.nativeBreakdown.nativeProceduralActions++;
    } else if (body.includes(':has(')) {
      stats.nativeBreakdown.nativeCssHas++;
    }

    let r = null;
    const p = /^([^\s:]+):has-text\(([^()]+)\)$/.exec(body);
    const h = /^([^\s:]+):has\(([^()]+)\)$/.exec(body);
    const j = /^\+js\(([\w-]+),\s*([^()]+)\)$/.exec(body);
    if (p) r = parseArgs('sq-hide-sponsored', [p[1], p[2]]);
    else if (h) r = parseArgs('sq-hide-child', [h[1], h[2]]);
    else if (j) r = parseArgs(j[1], j[2].split(',').map(x => x.trim()));

    if (!r) {
      stats.unsupported++;
      continue;
    }
    const domains = m[1].split(',');
    if (domains.length > 32 || domains.some(d => !/^~?[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(d))) {
      stats.unsupported++;
      continue;
    }
    if (rules.length >= 500) {
      stats.limited++;
      continue;
    }
    const exception = m[2] === '#@#';
    rules.push({ domains, exception, ...r });
    stats.supported++;
    stats.nativeBreakdown.localProcedural++;
    if (exception) stats.exceptions++;
  }
  return { rules, stats };
}

function forHost(rules, h) {
  const hits = d => h === d || h.endsWith('.' + d);
  const applies = r => r.domains.some(d => !d.startsWith('~') && hits(d)) && !r.domains.some(d => d.startsWith('~') && hits(d.slice(1)));
  const relevant = rules.filter(applies);
  const payload = ({ domains, exception, ...r }) => r;
  const key = r => JSON.stringify(payload(r));
  const exceptions = new Set(relevant.filter(r => r.exception).map(key));
  const unique = new Map();
  for (const r of relevant) {
    if (!r.exception && !exceptions.has(key(r))) unique.set(key(r), payload(r));
  }
  return [...unique.values()].slice(0, 50);
}

module.exports = { registry, compile, forHost, NATIVE_PROCEDURAL_RE };
