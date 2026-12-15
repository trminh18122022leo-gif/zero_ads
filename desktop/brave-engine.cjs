'use strict';
// Brave Rust (adblock-rs) native engine adapter.
// Native matcher is selected only after positive, negative, exception, and resource probes.
// Ghostery is kept strictly as an explicit degraded fallback when native adblock-rs cannot load.
const R = require('./content-resources.cjs');

function sanitizeSelectorList(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(x => typeof x === 'string' && x.length > 0 && x.length < 4096 && !/[{};<>@\\]/.test(x));
}

function selectorsToCss(list) {
  const clean = sanitizeSelectorList(list);
  return clean.length ? clean.map(x => x + ' { display: none !important; }').join('\n') : '';
}

function parseProceduralActions(rawList) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (const item of rawList) {
    if (typeof item !== 'string' || item.length > 8192) continue;
    try {
      const parsed = JSON.parse(item);
      if (parsed && Array.isArray(parsed.selector) && parsed.selector.length > 0) {
        out.push(parsed);
      }
    } catch {}
  }
  return out;
}

function adapt(lib, cosmeticLib = null, format = 'text') {
  if (typeof lib?.FilterSet !== 'function' || typeof lib?.Engine !== 'function') {
    throw Error('INVALID_BRAVE_API');
  }
  return {
    name: 'Brave Rust',
    format,
    Request: { fromRawDetails: r => r },
    FiltersEngine: {
      parse(input, config = {}) {
        const set = new lib.FilterSet(false);
        if (Array.isArray(input)) {
          for (const source of input) {
            if (!source || typeof source.text !== 'string' || !source.text) continue;
            const payload = format === 'array' ? source.text.split(/\r?\n/).filter(Boolean) : source.text;
            const perms = Number.isInteger(source.permissions) ? source.permissions : 0;
            try {
              set.addFilters(payload, perms ? { permissions: perms } : undefined);
            } catch {
              set.addFilters(payload);
            }
          }
        } else {
          const text = String(input || '');
          set.addFilters(format === 'array' ? text.split(/\r?\n/).filter(Boolean) : text);
        }
        // Pass single argument only; 2nd arg is deprecated in adblock-rs 0.13.5+ (optimization always enabled).
        const engine = new lib.Engine(set);
        const nativeResourceReady = R.setupNative(engine, { includeScriptlets: true });
        // Only compile companion if explicitly needed AND native lacks cosmetic APIs (avoid double RAM usage).
        const hasNativeCosmetics = typeof engine.urlCosmeticResources === 'function';
        const hasNativeDomCosmetics = typeof engine.hiddenClassIdSelectors === 'function';
        const companion = (!hasNativeCosmetics && cosmeticLib?.FiltersEngine)
          ? cosmeticLib.FiltersEngine.parse(Array.isArray(input) ? input.map(s => s.text).join('\n') : String(input || ''), config)
          : null;
        const companionReady = companion ? R.setup(companion) : false;
        const resourceReady = nativeResourceReady || companionReady;

        // Per-URL cache of exceptions & generichide so hiddenClassIdSelectors avoids redundant lookups
        const urlCache = new Map();
        function queryUrlResources(url) {
          if (!hasNativeCosmetics || typeof url !== 'string' || !url) {
            return { hideSelectors: [], proceduralActions: [], exceptions: [], injectedScript: '', generichide: false, styles: '' };
          }
          try {
            const raw = engine.urlCosmeticResources(url) || {};
            const hideSelectors = sanitizeSelectorList(raw.hide_selectors);
            const proceduralActions = parseProceduralActions(raw.procedural_actions);
            const exceptions = Array.isArray(raw.exceptions) ? raw.exceptions.filter(x => typeof x === 'string') : [];
            const injectedScript = typeof raw.injected_script === 'string' ? raw.injected_script : '';
            const generichide = raw.generichide === true;
            const styles = selectorsToCss(hideSelectors);
            if (urlCache.size >= 64) urlCache.delete(urlCache.keys().next().value);
            urlCache.set(url, { exceptions, generichide });
            return { hideSelectors, proceduralActions, exceptions, injectedScript, generichide, styles };
          } catch {
            return { hideSelectors: [], proceduralActions: [], exceptions: [], injectedScript: '', generichide: false, styles: '' };
          }
        }

        function queryDomSelectors(url, classes, ids) {
          if (!hasNativeDomCosmetics) return '';
          let meta = urlCache.get(url);
          if (!meta && hasNativeCosmetics && url) {
            queryUrlResources(url);
            meta = urlCache.get(url);
          }
          if (meta?.generichide) return '';
          try {
            const selectors = engine.hiddenClassIdSelectors(
              Array.isArray(classes) ? classes : [],
              Array.isArray(ids) ? ids : [],
              meta?.exceptions || []
            );
            return selectorsToCss(selectors);
          } catch {
            return '';
          }
        }

        return {
          resourceReady,
          nativeResourceReady,
          hasNativeCosmetics,
          hasNativeDomCosmetics,
          urlCosmeticResources: queryUrlResources,
          hiddenClassIdSelectors: queryDomSelectors,
          serialize() {
            if (typeof engine.serialize !== 'function') return null;
            try { return Buffer.from(engine.serialize()); } catch { return null; }
          },
          getCosmeticsFilters(opts = {}) {
            if (opts.getRulesFromDOM) {
              if (hasNativeDomCosmetics) {
                return { styles: queryDomSelectors(opts.url || '', opts.classes || [], opts.ids || []) };
              }
              if (companion?.getCosmeticsFilters) return companion.getCosmeticsFilters(opts);
              return { styles: '' };
            }
            if (hasNativeCosmetics) {
              const res = queryUrlResources(opts.url || '');
              return {
                styles: res.styles,
                proceduralActions: res.proceduralActions,
                injectedScript: opts.getInjectionRules ? res.injectedScript : '',
                generichide: res.generichide,
                exceptions: res.exceptions,
              };
            }
            if (companion?.getCosmeticsFilters) return companion.getCosmeticsFilters(opts);
            return { styles: '' };
          },
          match(r) {
            const type = r.type || 'other';
            const source = r.sourceUrl || '';
            const method = (r.method || 'GET').toLowerCase();
            let detail;
            try {
              detail = engine.check(r.url, source, type, method, true);
            } catch {
              detail = engine.check(r.url, source, type);
            }
            const result = typeof detail === 'boolean' ? detail : detail?.should_block;
            if (typeof result !== 'boolean') throw Error('INVALID_BRAVE_RESULT');
            if (!result) {
              if (typeof detail?.rewritten_url === 'string' && detail.rewritten_url && detail.rewritten_url !== r.url) {
                return { match: false, rewrittenUrl: detail.rewritten_url };
              }
              return { match: false };
            }
            if (typeof detail?.redirect === 'string' && R.safeRedirect(detail.redirect, type)) {
              return { match: true, redirect: detail.redirect, important: detail.important === true };
            }
            const other = companionReady ? companion.match(cosmeticLib.Request.fromRawDetails(r)) : null;
            if (other?.match && other.redirect) return { match: true, redirect: other.redirect };
            // An unsupported replacement must not silently become a destructive cancellation.
            if (detail?.redirect) return { match: true, redirect: detail.redirect };
            return { match: true, important: detail?.important === true };
          },
        };
      },
      deserialize(buffer) {
        if (typeof lib.Engine !== 'function' || !Buffer.isBuffer(buffer) || !buffer.length) return null;
        const emptySet = new lib.FilterSet(false);
        const engine = new lib.Engine(emptySet);
        if (typeof engine.deserialize !== 'function') return null;
        const ab = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
        engine.deserialize(ab);
        const nativeResourceReady = R.setupNative(engine, { includeScriptlets: true });
        const hasNativeCosmetics = typeof engine.urlCosmeticResources === 'function';
        const hasNativeDomCosmetics = typeof engine.hiddenClassIdSelectors === 'function';
        const urlCache = new Map();

        function queryUrlResources(url) {
          if (!hasNativeCosmetics || typeof url !== 'string' || !url) {
            return { hideSelectors: [], proceduralActions: [], exceptions: [], injectedScript: '', generichide: false, styles: '' };
          }
          try {
            const raw = engine.urlCosmeticResources(url) || {};
            const hideSelectors = sanitizeSelectorList(raw.hide_selectors);
            const proceduralActions = parseProceduralActions(raw.procedural_actions);
            const exceptions = Array.isArray(raw.exceptions) ? raw.exceptions.filter(x => typeof x === 'string') : [];
            const injectedScript = typeof raw.injected_script === 'string' ? raw.injected_script : '';
            const generichide = raw.generichide === true;
            const styles = selectorsToCss(hideSelectors);
            if (urlCache.size >= 64) urlCache.delete(urlCache.keys().next().value);
            urlCache.set(url, { exceptions, generichide });
            return { hideSelectors, proceduralActions, exceptions, injectedScript, generichide, styles };
          } catch {
            return { hideSelectors: [], proceduralActions: [], exceptions: [], injectedScript: '', generichide: false, styles: '' };
          }
        }

        function queryDomSelectors(url, classes, ids) {
          if (!hasNativeDomCosmetics) return '';
          let meta = urlCache.get(url);
          if (!meta && hasNativeCosmetics && url) {
            queryUrlResources(url);
            meta = urlCache.get(url);
          }
          if (meta?.generichide) return '';
          try {
            return selectorsToCss(engine.hiddenClassIdSelectors(
              Array.isArray(classes) ? classes : [],
              Array.isArray(ids) ? ids : [],
              meta?.exceptions || []
            ));
          } catch {
            return '';
          }
        }

        return {
          resourceReady: nativeResourceReady,
          nativeResourceReady,
          hasNativeCosmetics,
          hasNativeDomCosmetics,
          deserialized: true,
          urlCosmeticResources: queryUrlResources,
          hiddenClassIdSelectors: queryDomSelectors,
          serialize() {
            try { return Buffer.from(engine.serialize()); } catch { return null; }
          },
          getCosmeticsFilters(opts = {}) {
            if (opts.getRulesFromDOM) {
              return { styles: queryDomSelectors(opts.url || '', opts.classes || [], opts.ids || []) };
            }
            const res = queryUrlResources(opts.url || '');
            return {
              styles: res.styles,
              proceduralActions: res.proceduralActions,
              injectedScript: opts.getInjectionRules ? res.injectedScript : '',
              generichide: res.generichide,
              exceptions: res.exceptions,
            };
          },
          match(r) {
            const type = r.type || 'other';
            const source = r.sourceUrl || '';
            const method = (r.method || 'GET').toLowerCase();
            let detail;
            try { detail = engine.check(r.url, source, type, method, true); }
            catch { detail = engine.check(r.url, source, type); }
            const result = typeof detail === 'boolean' ? detail : detail?.should_block;
            if (typeof result !== 'boolean') throw Error('INVALID_BRAVE_RESULT');
            if (!result) {
              if (typeof detail?.rewritten_url === 'string' && detail.rewritten_url && detail.rewritten_url !== r.url) {
                return { match: false, rewrittenUrl: detail.rewritten_url };
              }
              return { match: false };
            }
            if (typeof detail?.redirect === 'string' && R.safeRedirect(detail.redirect, type)) {
              return { match: true, redirect: detail.redirect, important: detail.important === true };
            }
            if (detail?.redirect) return { match: true, redirect: detail.redirect };
            return { match: true, important: detail?.important === true };
          },
        };
      },
    },
  };
}

function verify(lib) {
  const e = lib.FiltersEngine.parse(
    '||ad.sq-test.example^$script\n@@||ad.sq-test.example/allowed.js$script\n||ad.sq-test.example/track$xmlhttprequest,domain=publisher.example',
    { loadCosmeticFilters: false }
  );
  const check = (url, type, source = 'https://publisher.example/') =>
    e.match(lib.Request.fromRawDetails({ url, type, sourceUrl: source })).match;
  if (
    check('https://ad.sq-test.example/a.js', 'script') !== true ||
    check('https://ad.sq-test.example/allowed.js', 'script') !== false ||
    check('https://ad.sq-test.example/a.png', 'image') !== false ||
    check('https://ad.sq-test.example/track', 'xmlhttprequest') !== true ||
    check('https://ad.sq-test.example/track', 'xmlhttprequest', 'https://other.example/') !== false
  ) {
    throw Error('FILTER_SELF_TEST_FAILED');
  }
  return lib;
}

function nativeAdapter(native, companion) {
  const errors = [];
  for (const format of ['text', 'array']) {
    try {
      return verify(adapt(native, companion, format));
    } catch (e) {
      errors.push(format + ': ' + (e.message || e.code));
    }
  }
  throw Error('BRAVE_API_PROBE_FAILED: ' + errors.join(' | '));
}

function verifyNativeResource(lib) {
  const engine = lib.FiltersEngine.parse('||ad.sq-test.example^$script,redirect=noop.js', { loadCosmeticFilters: false });
  if (!engine.nativeResourceReady) throw Error('NATIVE_RESOURCE_API_UNAVAILABLE');
  const r = engine.match(lib.Request.fromRawDetails({ url: 'https://ad.sq-test.example/a.js', sourceUrl: 'https://publisher.example/', type: 'script' }));
  if (!r.match || !R.safeRedirect(r.redirect, 'script')) throw Error('NATIVE_REDIRECT_PROBE_FAILED');
  return true;
}

function select({ loadBrave = () => require('adblock-rs'), loadGhostery = () => require('@ghostery/adblocker'), strict = false } = {}) {
  let nativeError = '', nativeDetail = '';
  try {
    const native = loadBrave();
    let companion;
    try { companion = loadGhostery(); } catch {}
    return { lib: nativeAdapter(native, companion), name: 'Brave Rust', nativeError, nativeDetail };
  } catch (e) {
    nativeError = e.code || 'BRAVE_LOAD_FAILED';
    nativeDetail = String(e.message || e).split('\n')[0].slice(0, 300);
    if (strict) throw e;
  }
  return { lib: verify(loadGhostery()), name: 'Ghostery', nativeError, nativeDetail };
}

module.exports = { adapt, verify, nativeAdapter, verifyNativeResource, select, selectorsToCss, parseProceduralActions };
