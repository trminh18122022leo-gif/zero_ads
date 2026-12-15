'use strict';
// Shared content filtering engine: Brave Rust native primary + Ghostery explicit degraded fallback.
// Supports per-source PermissionMask, native binary serialization cache, safe !#include resolution,
// bundled offline bootstrap, bounded compression/retries, atomic generation rollback, and diagnostics.
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const C = require('./content-resources.cjs');
const PP = require('./filter-preprocessor.cjs');
const Cache = require('./filter-cache.cjs');
const { readData } = require('./bounded-http.cjs');

const SOURCES = Object.freeze([
  'https://easylist.to/easylist/easylist.txt',
  'https://easylist.to/easylist/easyprivacy.txt',
  'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt',
  'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/unbreak.txt',
  'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/privacy.txt',
  'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/quick-fixes.txt',
  'https://raw.githubusercontent.com/brave/adblock-lists/master/brave-lists/brave-specific.txt',
  'https://raw.githubusercontent.com/abpvn/abpvn/master/filter/abpvn.txt',
]);

const REQUIRED = 2;
const MAX_BYTES = 8 * 1024 * 1024;
const TTL = 24 * 60 * 60 * 1000;
const VERSION = 2;
const BIN_CACHE_VERSION = 1;
const BOOTSTRAP_PATH = path.join(__dirname, 'bootstrap-filters.txt');

const TYPES = Object.freeze({
  mainFrame: 'main_frame',
  subFrame: 'sub_frame',
  stylesheet: 'stylesheet',
  script: 'script',
  image: 'image',
  font: 'font',
  object: 'object',
  xhr: 'xmlhttprequest',
  fetch: 'xmlhttprequest',
  ping: 'ping',
  beacon: 'ping',
  cspReport: 'csp_report',
  media: 'media',
  webSocket: 'websocket',
  other: 'other',
});

function sourcePermission(url) {
  if (typeof url !== 'string') return 0;
  if (url.startsWith('https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/')) {
    return C.scriptlets.PERMISSIONS.UBO_TRUSTED;
  }
  if (url.startsWith('https://raw.githubusercontent.com/brave/adblock-lists/master/brave-lists/')) {
    return C.scriptlets.PERMISSIONS.BRAVE_TRUSTED | C.scriptlets.PERMISSIONS.UBO_TRUSTED;
  }
  return C.scriptlets.PERMISSIONS.STANDARD;
}

function protectedRequest(d) {
  try {
    const u = new URL(d.url), h = u.hostname;
    return (
      (u.protocol !== 'https:' && u.protocol !== 'http:') ||
      ['mainFrame', 'main_frame', 'media'].includes(d.resourceType) ||
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '[::1]' ||
      [
        'accounts.google.com',
        'accounts.spotify.com',
        'api.spotify.com',
        'oauth2.googleapis.com',
        'www.googleapis.com',
        'googlevideo.com',
        'sndcdn.com',
        'secure.soundcloud.com',
        'nixcdn.com',
        'id.nhaccuatui.com',
        'scdn.co',
        'spotifycdn.com',
        'spotifycdn.net',
        'audio-ak-spotify-com.akamaized.net',
        'audio4-ak-spotify-com.akamaized.net',
      ].some(x => h === x || h.endsWith('.' + x))
    );
  } catch {
    return true;
  }
}

function validList(text, min = 100) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_BYTES) return false;
  const lines = text.split(/\r?\n/);
  const ruleCount = lines.filter(l => l && !/^[![]/.test(l)).length;
  if (ruleCount < min) return false;
  if (/^\s*(?:\[Adblock[^\n]*\]|!\s*(?:Title|Version|Last modified|Expires|EasyList|EasyPrivacy|Brave|uBlock|Homepage|Description))/i.test(text)) {
    return true;
  }
  // Allow verified included/Brave sub-lists that start with `! ` comment headers or valid filter lines (not HTML)
  return !/^\s*<!doctype|^\s*<html/i.test(text) && /^\s*!/.test(text);
}

async function fetchList(url, fetcher) {
  if (!SOURCES.includes(url)) throw Error('unknown source');
  const idx = SOURCES.indexOf(url);
  const res = await readData(
    url,
    {
      timeoutMs: 20000,
      maxBytes: MAX_BYTES,
      accept: 'text/plain',
      allowCompression: !fetcher,
      allowRedirects: !fetcher,
      retries: fetcher ? 1 : 2,
    },
    fetcher
  );
  const text = res.body.toString('utf8');
  if (!validList(text, idx < REQUIRED ? 100 : 10)) throw Error('invalid list');

  // Safely resolve same-origin verified !#include sub-lists for uAssets filters (production HTTPS only)
  if (!fetcher && url.startsWith('https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/')) {
    try {
      const parsed = PP.processList(text);
      if (parsed.includeFiles.length > 0) {
        const base = url.slice(0, url.lastIndexOf('/') + 1);
        const includeResults = await Promise.allSettled(
          parsed.includeFiles.slice(0, 12).map(async name => {
            const subUrl = base + name;
            const subRes = await readData(subUrl, {
              timeoutMs: 12000,
              maxBytes: 2 * 1024 * 1024,
              accept: 'text/plain',
              allowCompression: true,
              allowRedirects: true,
              retries: 2,
            });
            const subText = subRes.body.toString('utf8');
            return validList(subText, 1) ? `! --- included: ${name} ---\n${subText}` : '';
          })
        );
        const extras = includeResults
          .filter(r => r.status === 'fulfilled' && r.value)
          .map(r => r.value);
        if (extras.length) {
          const merged = text + '\n' + extras.join('\n');
          if (Buffer.byteLength(merged) <= MAX_BYTES) return merged;
        }
      }
    } catch {}
  }
  return text;
}

// Use the actual initiating frame when Electron exposes it; never use the target as the source.
function sourceContext(d, fallback) {
  for (const value of [() => d.frame?.url, () => d.referrer, () => fallback]) {
    try {
      const u = new URL(value());
      if (['https:', 'http:'].includes(u.protocol) && !u.username && !u.password) return u.href;
    } catch {}
  }
  return '';
}

// Only allow plain hide-only CSS from rule engines. No URLs, imports, declarations or scripts from downloaded lists.
function safeHideCss(text) {
  if (typeof text !== 'string' || text.length > 256 * 1024 || /url\s*\(/i.test(text)) return '';
  const rules = [];
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim(), decl = m[2].trim();
    if (sel && sel.length < 4096 && /^display\s*:\s*none\s*!important\s*;?$/i.test(decl) && !/[;<>\\@]/.test(sel)) {
      rules.push(sel + ' { display: none !important; }');
    }
  }
  return rules.join('\n');
}

function unconditional(text) {
  return PP.processList(text).text;
}

function safeRewriteUrl(originalUrl, rewrittenUrl) {
  if (typeof rewrittenUrl !== 'string' || !rewrittenUrl || rewrittenUrl === originalUrl) return null;
  try {
    const orig = new URL(originalUrl);
    const next = new URL(rewrittenUrl);
    if (next.protocol !== 'https:' || next.username || next.password) return null;
    if (next.hostname !== orig.hostname) return null;
    if (next.hostname.endsWith('googlevideo.com') || next.hostname === 'accounts.google.com') return null;
    return next.href;
  } catch {
    return null;
  }
}

function readBootstrapText() {
  try {
    const text = fsSync.readFileSync(BOOTSTRAP_PATH, 'utf8');
    return text && text.length > 100 ? text : '';
  } catch {
    return '';
  }
}

function create({
  dir,
  notify = () => {},
  load,
  select = require('./brave-engine.cjs').select,
  fetcher,
  now = Date.now,
  download = fetchList,
  useBootstrap = false,
} = {}) {
  let lib, engineName = 'Host', nativeError = '', nativeDetail = '', engine = null, updated = 0;
  let matchErrors = 0, cosmeticErrors = 0, state = 'basic', reason = '', busy = null, closed = false, refreshTimer = null, starting = null;
  let previousEntries = null, preprocessorStats = [], proceduralStats = {}, rollbackAvailable = false;
  let startupMs = 0, compileMs = 0, deserializedFromBin = false;
  const diagnostics = require('./filter-diagnostics.cjs').create();
  let procedural = [], resourceReady = false, nativeResourceReady = false, redirected = 0, rewritten = 0;
  let entries = Object.create(null), generation = 0, evaluated = 0, protectedSkipped = 0, matched = 0, failedSources = [];
  const waiters = new Set();
  const file = dir && path.join(dir, 'filter-lists-v2.json');
  const legacy = dir && path.join(dir, 'filter-lists-v1.json');
  const binFile = dir && path.join(dir, 'engine-cache-v1.bin');
  const binMetaFile = dir && path.join(dir, 'engine-cache-v1.json');

  function publish() {
    if (engine || closed || state !== 'loading') {
      for (const done of [...waiters]) done(!!engine);
    }
    if (!closed) notify();
  }

  function statusCode() {
    if (busy) return 'UPDATING';
    if (state === 'unavailable') return 'FAILED';
    if (!engine) return state === 'loading' ? 'UPDATING' : 'FAILED';
    if (engineName === 'Brave Rust' && state === 'ready' && nativeResourceReady) return 'NATIVE_READY';
    if (engineName !== 'Brave Rust' || state === 'stale' || !nativeResourceReady) return 'DEGRADED';
    return 'NOT_VERIFIED';
  }

  function snapshot() {
    return {
      state,
      statusCode: statusCode(),
      updated,
      reason,
      ready: !!engine,
      updating: !!busy,
      matchErrors,
      cosmeticErrors,
      engineName,
      nativeError,
      nativeDetail,
      quality: engineName === 'Brave Rust' && engine ? 'native' : engine ? 'fallback' : 'unavailable',
      generation,
      evaluated,
      protectedSkipped,
      matched,
      redirected,
      rewritten,
      resourceReady,
      nativeResourceReady,
      scriptletCatalog: C.scriptlets.inventory().scriptletCount,
      redirectCatalog: C.entries.length,
      deserializedFromBin,
      startupMs,
      compileMs,
      proceduralRules: procedural.length,
      proceduralStats,
      preprocessorStats,
      rollbackAvailable,
      diagnostics: diagnostics.snapshot(),
      lists: SOURCES.map((url, i) => ({
        url,
        required: i < REQUIRED,
        permission: sourcePermission(url),
        updated: entries[url]?.updated || 0,
        available: !!entries[url],
        failed: failedSources.includes(url),
      })),
    };
  }

  function validate(raw) {
    const out = Object.create(null);
    for (const [i, url] of SOURCES.entries()) {
      const e = raw?.[url];
      if (e && Number.isFinite(e.updated) && e.updated > 0 && e.updated <= now() && validList(e.text, i < REQUIRED ? 100 : 10)) {
        out[url] = { text: e.text, updated: e.updated };
      }
    }
    return out;
  }

  function computeCompileKey(processed) {
    const h = crypto.createHash('sha256');
    h.update(String(BIN_CACHE_VERSION) + '|' + C.checksum + '|' + engineName);
    for (const item of processed) {
      h.update('|' + item.url + ':' + item.permissions + ':' + item.text.length + ':');
      h.update(crypto.createHash('sha256').update(item.text).digest('hex'));
    }
    return h.digest('hex');
  }

  function compile(e, { allowBinCache = false } = {}) {
    if (!SOURCES.slice(0, REQUIRED).every(u => e[u])) throw Error('missing required lists');
    const t0 = Date.now();
    const processed = SOURCES.filter(u => e[u]).map(u => ({
      url: u,
      permissions: sourcePermission(u),
      ...PP.processList(e[u].text),
    }));
    const text = processed.map(x => x.text).join('\n');
    const proceduralResult = require('./procedural-rules.cjs').compile(text);
    const compileKey = computeCompileKey(processed);

    // Attempt fast native binary deserialization if cache matches exact SHA-256 of lists + resources
    let candidate = null;
    let usedBin = false;
    if (allowBinCache && binFile && binMetaFile && typeof lib?.FiltersEngine?.deserialize === 'function') {
      try {
        const meta = JSON.parse(fsSync.readFileSync(binMetaFile, 'utf8'));
        if (meta?.version === BIN_CACHE_VERSION && meta?.key === compileKey) {
          const buf = fsSync.readFileSync(binFile);
          const restored = lib.FiltersEngine.deserialize(buf);
          if (restored && restored.nativeResourceReady) {
            candidate = restored;
            usedBin = true;
          }
        }
      } catch {}
    }

    if (!candidate) {
      const parseInput = engineName === 'Brave Rust'
        ? processed.map(x => ({ text: x.text, permissions: x.permissions }))
        : text;
      candidate = lib.FiltersEngine.parse(parseInput, {
        loadNetworkFilters: true,
        loadCosmeticFilters: true,
        loadExtendedSelectors: false,
        loadPreprocessors: false,
      });
    }

    const elapsed = Date.now() - t0;
    return {
      engine: candidate,
      procedural: proceduralResult.rules,
      proceduralStats: proceduralResult.stats,
      preprocessorStats: processed.map(({ url, stats }) => ({ url, ...stats })),
      resourceReady: candidate.resourceReady === true || C.setup(candidate),
      nativeResourceReady: candidate.nativeResourceReady === true,
      compileKey,
      compileMs: elapsed,
      usedBin,
    };
  }

  function saveBinCacheAsync(candidate) {
    if (!binFile || !binMetaFile || candidate.usedBin || typeof candidate.engine?.serialize !== 'function') return;
    try {
      const buf = candidate.engine.serialize();
      if (!buf || !buf.length) return;
      void (async () => {
        try {
          await fs.mkdir(dir, { recursive: true });
          const tmpBin = binFile + '.tmp';
          await fs.writeFile(tmpBin, buf, { mode: 0o600 });
          await fs.rename(tmpBin, binFile);
          await Cache.atomic(binMetaFile, JSON.stringify({ version: BIN_CACHE_VERSION, key: candidate.compileKey, updated: now() }));
        } catch {}
      })();
    } catch {}
  }

  function install(candidate, e) {
    engine = candidate.engine;
    procedural = candidate.procedural;
    proceduralStats = candidate.proceduralStats;
    preprocessorStats = candidate.preprocessorStats;
    resourceReady = candidate.resourceReady;
    nativeResourceReady = candidate.nativeResourceReady;
    compileMs = candidate.compileMs || 0;
    deserializedFromBin = candidate.usedBin === true;
    entries = e;
    const reqTimes = SOURCES.slice(0, REQUIRED).map(u => e[u]?.updated).filter(Number.isFinite);
    updated = reqTimes.length ? Math.min(...reqTimes) : now();
    generation++;
  }

  function decide(d, sourceUrl) {
    if (!engine) return { cancel: false };
    if (protectedRequest(d)) {
      protectedSkipped++;
      return { cancel: false };
    }
    const type = TYPES[d.resourceType] || 'other';
    const source = sourceContext(d, sourceUrl);
    const finish = diagnostics.begin(type, source);
    let outcome = 'allowed';
    try {
      const request = lib.Request.fromRawDetails({
        url: d.url,
        sourceUrl: source,
        type,
        ...(typeof d.method === 'string' ? { method: d.method } : {}),
      });
      evaluated++;
      const result = engine.match(request);
      if (result.match === true) {
        const redirect = C.safeRedirect(result.redirect, type);
        if (redirect) {
          redirected++;
          outcome = 'redirected';
          return { cancel: false, redirectURL: redirect };
        }
        if (result.redirect) {
          outcome = 'unsupportedRedirect';
          return { cancel: false };
        }
        matched++;
        outcome = 'blocked';
        return { cancel: true };
      }
      if (result.rewrittenUrl) {
        const safe = safeRewriteUrl(d.url, result.rewrittenUrl);
        if (safe) {
          rewritten++;
          outcome = 'rewritten';
          return { cancel: false, redirectURL: safe, rewritten: true };
        }
      }
      return { cancel: false };
    } catch {
      outcome = 'error';
      matchErrors++;
      if (matchErrors === 1 || matchErrors % 100 === 0) publish();
      return { cancel: false };
    } finally {
      finish(outcome);
    }
  }

  function match(d, sourceUrl) {
    return decide(d, sourceUrl).cancel;
  }

  function cosmetics(url, features = null) {
    if (!engine) return '';
    try {
      const u = new URL(url);
      if (u.protocol !== 'https:' || !['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(u.hostname) || u.username || u.password) {
        return '';
      }
      if (typeof engine.getCosmeticsFilters !== 'function') return '';
      const r = engine.getCosmeticsFilters({
        url: u.href,
        hostname: u.hostname,
        domain: 'youtube.com',
        getBaseRules: !features,
        getRulesFromHostname: !features,
        getRulesFromDOM: !!features,
        ...(features ? require('./dom-cosmetics.cjs').features(features) : {}),
        getInjectionRules: false,
        getExtendedRules: false,
      });
      return r.active === false ? '' : safeHideCss(r.styles);
    } catch {
      cosmeticErrors++;
      return '';
    }
  }

  function isGenericHide(url) {
    if (!engine || !C.hostFor(url)) return false;
    try {
      if (typeof engine.urlCosmeticResources === 'function') {
        return engine.urlCosmeticResources(url)?.generichide === true;
      }
    } catch {}
    return false;
  }

  function scriptletsFor(url) {
    if (!engine || !C.hostFor(url)) return '';
    try {
      if (typeof engine.urlCosmeticResources === 'function') {
        const res = engine.urlCosmeticResources(url);
        return typeof res?.injectedScript === 'string' ? res.injectedScript : '';
      }
    } catch {}
    return '';
  }

  function scriptletCallsFor(url) {
    return C.scriptlets.extractTypedCalls(scriptletsFor(url));
  }

  function proceduralFor(url) {
    const localRules = C.forPage(procedural, url);
    if (!engine || !C.hostFor(url)) return localRules;
    try {
      if (typeof engine.urlCosmeticResources === 'function') {
        const res = engine.urlCosmeticResources(url);
        if (Array.isArray(res?.proceduralActions) && res.proceduralActions.length) {
          return [...res.proceduralActions.slice(0, 80), ...localRules];
        }
      }
    } catch {}
    return localRules;
  }

  async function persist(e) {
    if (!file) return;
    await fs.mkdir(dir, { recursive: true });
    await Cache.persist(file, e, engine ? entries : null);
  }

  async function readCache(candidate) {
    const stat = await fs.stat(candidate);
    if (stat.size > MAX_BYTES * SOURCES.length * 2) throw Error('cache too large');
    const raw = JSON.parse(await fs.readFile(candidate, 'utf8'));
    if (Cache.verify(raw)) return validate(raw.entries);
    if (raw.version === 1 && Array.isArray(raw.lists)) {
      return validate(Object.fromEntries(SOURCES.slice(0, REQUIRED).map((u, i) => [u, { text: raw.lists[i], updated: raw.updated }])));
    }
    throw Error('invalid cache or checksum');
  }

  async function restore() {
    if (!file) return;
    try {
      previousEntries = await readCache(file + '.previous');
      if (!SOURCES.slice(0, REQUIRED).every(u => previousEntries[u])) throw Error('incomplete rollback');
      rollbackAvailable = true;
    } catch {
      previousEntries = null;
      rollbackAvailable = false;
    }
    for (const candidate of [file, file + '.previous', legacy]) {
      try {
        const e = await readCache(candidate);
        const compiled = compile(e, { allowBinCache: candidate === file });
        if (closed) return;
        install(compiled, e);
        saveBinCacheAsync(compiled);
        state = candidate === file ? 'ready' : 'stale';
        if (candidate === file + '.previous') {
          previousEntries = null;
          rollbackAvailable = false;
          reason = 'Recovered previous valid cache.';
        }
        publish();
        return;
      } catch {}
    }
  }

  function installBootstrapFallback() {
    if (!useBootstrap || engine || !lib) return false;
    const text = readBootstrapText();
    if (!text) return false;
    try {
      const processed = PP.processList(text);
      const parseInput = engineName === 'Brave Rust'
        ? [{ text: processed.text, permissions: C.scriptlets.PERMISSIONS.UBO_TRUSTED | C.scriptlets.PERMISSIONS.BRAVE_TRUSTED }]
        : processed.text;
      const candidateEngine = lib.FiltersEngine.parse(parseInput, {
        loadNetworkFilters: true,
        loadCosmeticFilters: true,
        loadExtendedSelectors: false,
        loadPreprocessors: false,
      });
      const proceduralResult = require('./procedural-rules.cjs').compile(processed.text);
      install(
        {
          engine: candidateEngine,
          procedural: proceduralResult.rules,
          proceduralStats: proceduralResult.stats,
          preprocessorStats: [{ url: 'bundled://bootstrap-filters.txt', ...processed.stats }],
          resourceReady: candidateEngine.resourceReady === true || C.setup(candidateEngine),
          nativeResourceReady: candidateEngine.nativeResourceReady === true,
          compileMs: 0,
          usedBin: false,
        },
        entries
      );
      state = 'stale';
      reason = 'Đang dùng bộ lọc khởi động tích hợp; chờ cập nhật trực tuyến.';
      publish();
      return true;
    } catch {
      return false;
    }
  }

  async function rollback() {
    if (closed || busy || !previousEntries) return false;
    const target = previousEntries;
    busy = (async () => {
      try {
        const compiled = compile(target);
        if (file) await Cache.atomic(file, Cache.encode(target));
        if (closed) return false;
        install(compiled, target);
        saveBinCacheAsync(compiled);
        previousEntries = null;
        rollbackAvailable = false;
        if (file) await fs.rm(file + '.previous', { force: true }).catch(() => {});
        state = 'stale';
        reason = 'Restored previous filter generation; manual refresh available.';
        return true;
      } catch {
        return false;
      } finally {
        busy = null;
        publish();
      }
    })();
    return busy;
  }

  async function boot() {
    if (closed) return;
    const bootStart = Date.now();
    try {
      if (load) {
        lib = load();
        engineName = lib.name || 'Ghostery';
      } else {
        const chosen = select();
        lib = chosen.lib;
        engineName = chosen.name;
        nativeError = chosen.nativeError;
        nativeDetail = chosen.nativeDetail || '';
      }
    } catch (e) {
      state = 'unavailable';
      reason = 'Không nạp được engine nâng cao (' + (e.code || 'kiểm tra thất bại') + '). Dùng lọc host cơ bản; chạy npm run test:filters.';
      startupMs = Date.now() - bootStart;
      publish();
      return;
    }
    state = 'loading';
    publish();
    const hasDiskCache = !!(file && (fsSync.existsSync(file) || fsSync.existsSync(file + '.previous') || (legacy && fsSync.existsSync(legacy))));
    if (hasDiskCache) {
      await restore();
      if (closed) return;
    } else if (useBootstrap) {
      installBootstrapFallback();
    }
    if (!engine || SOURCES.some(u => !entries[u] || now() - entries[u].updated >= TTL)) {
      const ok = await refresh();
      if (!ok && !engine) installBootstrapFallback();
    }
    startupMs = Date.now() - bootStart;
    if (!closed) {
      refreshTimer = setInterval(() => {
        if (!closed && SOURCES.some(u => !entries[u] || now() - entries[u].updated >= TTL)) void refresh();
      }, TTL);
      refreshTimer.unref?.();
    }
  }

  function start() {
    return starting || (starting = boot());
  }

  function waitForReady(ms = 22000) {
    if (engine || state !== 'loading' || closed) return Promise.resolve(!!engine);
    return new Promise(resolve => {
      let timer;
      const done = value => {
        clearTimeout(timer);
        waiters.delete(done);
        resolve(value);
      };
      waiters.add(done);
      timer = setTimeout(() => done(!!engine), ms);
    });
  }

  function refresh() {
    if (closed || !lib) return Promise.resolve(false);
    if (busy) return busy;
    state = engine ? 'ready' : 'loading';
    reason = '';
    busy = (async () => {
      try {
        const next = Object.assign(Object.create(null), entries);
        const results = await Promise.allSettled(SOURCES.map(u => download(u, fetcher)));
        failedSources = [];
        for (const [i, r] of results.entries()) {
          const u = SOURCES[i];
          if (r.status === 'fulfilled' && validList(r.value, i < REQUIRED ? 100 : 10)) {
            next[u] = { text: r.value, updated: now() };
          } else {
            failedSources.push(u);
          }
        }
        if (closed) return false;
        if (results.every((r, i) => failedSources.includes(SOURCES[i]))) throw Error('all lists unavailable');
        const candidate = compile(next);
        let saved = true;
        try { await persist(next); } catch { saved = false; }
        if (closed) return false;
        if (engine) {
          previousEntries = entries;
          rollbackAvailable = true;
        }
        install(candidate, next);
        saveBinCacheAsync(candidate);
        state = failedSources.length ? 'stale' : 'ready';
        reason =
          (failedSources.length ? `Không cập nhật được ${failedSources.length}/${SOURCES.length} danh sách; giữ bản cache nếu có. ` : '') +
          (saved ? '' : 'Đã cập nhật trong RAM; không lưu được cache.');
        return true;
      } catch {
        if (!closed) {
          state = engine ? 'stale' : 'basic';
          reason = engine ? 'Cập nhật lỗi; giữ bộ quy tắc đã tải trước đó.' : 'Không tải đủ danh sách; dùng lọc host cơ bản.';
        }
        return false;
      } finally {
        busy = null;
        publish();
      }
    })();
    publish();
    return busy;
  }

  function exportDiagnostics(extra = {}) {
    const snap = snapshot();
    const mem = process.memoryUsage();
    return {
      schema: 'streamquiet.runtime-diagnostics.v1',
      timestamp: new Date(now()).toISOString(),
      runtime: {
        node: process.versions.node,
        electron: process.versions.electron || null,
        chrome: process.versions.chrome || null,
        platform: process.platform,
        arch: process.arch,
      },
      memoryMB: {
        rss: Math.round((mem.rss / 1048576) * 10) / 10,
        heapUsed: Math.round((mem.heapUsed / 1048576) * 10) / 10,
        external: Math.round((mem.external / 1048576) * 10) / 10,
      },
      engine: {
        statusCode: snap.statusCode,
        state: snap.state,
        engineName: snap.engineName,
        quality: snap.quality,
        nativeError: snap.nativeError,
        generation: snap.generation,
        resourceReady: snap.resourceReady,
        nativeResourceReady: snap.nativeResourceReady,
        scriptletCatalog: snap.scriptletCatalog,
        redirectCatalog: snap.redirectCatalog,
        deserializedFromBin: snap.deserializedFromBin,
        startupMs: snap.startupMs,
        compileMs: snap.compileMs,
        evaluated: snap.evaluated,
        protectedSkipped: snap.protectedSkipped,
        matched: snap.matched,
        redirected: snap.redirected,
        rewritten: snap.rewritten,
        matchErrors: snap.matchErrors,
        cosmeticErrors: snap.cosmeticErrors,
        proceduralRules: snap.proceduralRules,
        proceduralStats: snap.proceduralStats,
        rollbackAvailable: snap.rollbackAvailable,
        diagnostics: snap.diagnostics,
        listsAvailable: snap.lists.filter(x => x.available).length,
        listsTotal: snap.lists.length,
        listsFailed: snap.lists.filter(x => x.failed).length,
      },
      ...extra,
    };
  }

  return {
    start,
    refresh,
    rollback,
    waitForReady,
    snapshot,
    exportDiagnostics,
    isReady: () => !!engine,
    match,
    decide,
    cosmetics,
    isGenericHide,
    scriptletsFor,
    scriptletCallsFor,
    procedural: proceduralFor,
    close() {
      closed = true;
      clearInterval(refreshTimer);
      publish();
    },
  };
}

module.exports = {
  create,
  protectedRequest,
  validList,
  fetchList,
  SOURCES,
  TYPES,
  sourceContext,
  safeHideCss,
  unconditional,
  sourcePermission,
  safeRewriteUrl,
};
