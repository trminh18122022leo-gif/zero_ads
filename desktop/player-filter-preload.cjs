'use strict';
// Runs at document start in the sandboxed preload; no privileged API exposed to page.
// The main-world function is self-contained because Electron serializes it.
function installPlayerFilter() {
  const allowed = ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com'];
  if (location.protocol !== 'https:' || !allowed.includes(location.hostname) || location.port) return false;
  const playerAdFields = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams', 'adBreakParams'];
  const feedAdKeys = [
    'adSlotRenderer',
    'promotedSparklesWebRenderer',
    'promotedVideoRenderer',
    'displayAdRenderer',
    'inFeedAdLayoutRenderer',
    'bannerPromoRenderer',
    'statementBannerRenderer',
    'feedAdMetadataViewModel',
    'playerLegacyDesktopWatchAdsRenderer',
  ];
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // Only prune ad metadata from ordinary successful player responses.
  // Never touch streamingData, DRM, login, age-gate, or entitlement fields.
  function pruneSinglePlayer(o) {
    if (
      !o ||
      typeof o !== 'object' ||
      Array.isArray(o) ||
      !own(o, 'videoDetails') ||
      !own(o, 'playabilityStatus') ||
      o.playabilityStatus?.status !== 'OK' ||
      !o.videoDetails ||
      typeof o.videoDetails.videoId !== 'string' ||
      !o.streamingData ||
      typeof o.streamingData !== 'object'
    ) {
      return false;
    }
    let pruned = false;
    for (const k of playerAdFields) {
      if (own(o, k)) {
        delete o[k];
        pruned = true;
      }
    }
    return pruned;
  }

  function pruneFeedAds(node, depth) {
    if (!node || typeof node !== 'object' || depth > 14) return;
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        const item = node[i];
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          if (feedAdKeys.some(k => own(item, k))) {
            node.splice(i, 1);
            continue;
          }
          // Shorts reel ad entries
          if (item?.command?.reelWatchEndpoint?.adClientParams?.isAd) {
            node.splice(i, 1);
            continue;
          }
        }
        pruneFeedAds(item, depth + 1);
      }
      return;
    }
    if (own(node, 'adPlacements') || own(node, 'adSlots') || own(node, 'playerAds')) {
      pruneSinglePlayer(node);
    }
    if (own(node, 'playerResponse') && node.playerResponse && typeof node.playerResponse === 'object') {
      pruneSinglePlayer(node.playerResponse);
    }
    for (const k of Object.keys(node)) {
      if (k === 'streamingData' || k === 'formats' || k === 'adaptiveFormats' || k === 'captions' || k === 'microformat') continue;
      const v = node[k];
      if (v && typeof v === 'object') pruneFeedAds(v, depth + 1);
    }
  }

  function prune(o) {
    try {
      if (!o || typeof o !== 'object') return o;
      // Handle array-wrapped responses (e.g. /youtubei/v1/get_watch returns [{playerResponse}, {watchNextResponse}])
      if (Array.isArray(o)) {
        for (const item of o) {
          if (!item || typeof item !== 'object') continue;
          pruneSinglePlayer(item);
          if (own(item, 'playerResponse')) pruneSinglePlayer(item.playerResponse);
          if (own(item, 'watchNextResponse')) pruneFeedAds(item.watchNextResponse, 0);
          if (own(item, 'response')) pruneFeedAds(item.response, 0);
        }
        return o;
      }
      // Standard /youtubei/v1/player or ytInitialPlayerResponse
      if (pruneSinglePlayer(o)) return o;
      // Wrapped playerResponse (/get_watch, /resolve_url, /playlist)
      if (own(o, 'playerResponse')) pruneSinglePlayer(o.playerResponse);
      const prefetch = o?.endpoint?.watchEndpoint?.unserializedPrefetchData?.playerResponse;
      if (prefetch) pruneSinglePlayer(prefetch);
      // Shorts sequence / browse / search / next feed ads
      if (own(o, 'reelWatchSequenceResponse') || own(o, 'contents') || own(o, 'onResponseReceivedEndpoints') || own(o, 'onResponseReceivedActions') || own(o, 'entries')) {
        pruneFeedAds(o, 0);
      }
    } catch {}
    return o;
  }

  // Initial globals assigned directly by inline scripts before any fetch/XHR
  for (const key of ['ytInitialPlayerResponse', 'ytInitialData']) {
    try {
      const desc = Object.getOwnPropertyDescriptor(globalThis, key);
      if (!desc || (desc.configurable && Object.hasOwn(desc, 'value') && desc.writable)) {
        let value = prune(desc?.value);
        Object.defineProperty(globalThis, key, {
          configurable: true,
          enumerable: desc?.enumerable ?? true,
          get() { return value; },
          set(v) { value = prune(v); },
        });
      }
    } catch {}
  }

  const originalParse = JSON.parse;
  const originalJson = typeof Response !== 'undefined' ? Response.prototype.json : null;
  const originalText = typeof Response !== 'undefined' ? Response.prototype.text : null;

  const isPlayerEndpoint = raw => {
    try {
      const u = new URL(raw, location.href);
      return u.protocol === 'https:' && allowed.includes(u.hostname) && !u.port && (
        u.pathname === '/youtubei/v1/player' ||
        u.pathname === '/youtubei/v1/get_watch' ||
        u.pathname === '/youtubei/v1/navigation/resolve_url' ||
        u.pathname === '/youtubei/v1/reel/reel_watch_sequence' ||
        u.pathname === '/youtubei/v1/next'
      );
    } catch {
      return false;
    }
  };

  try {
    JSON.parse = function (...args) {
      return prune(Reflect.apply(originalParse, this, args));
    };
  } catch {}

  if (originalJson) {
    try {
      Response.prototype.json = function (...args) {
        const eligible = isPlayerEndpoint(this.url);
        const p = Reflect.apply(originalJson, this, args);
        return eligible ? p.then(prune) : p;
      };
    } catch {}
  }

  if (originalText) {
    try {
      Response.prototype.text = function (...args) {
        const eligible = isPlayerEndpoint(this.url);
        const p = Reflect.apply(originalText, this, args);
        if (!eligible) return p;
        return p.then(text => {
          if (typeof text !== 'string' || !text) return text;
          if (!text.includes('"adPlacements"') && !text.includes('"adSlots"') && !text.includes('"playerAds"') && !text.includes('"adSlotRenderer"')) {
            return text;
          }
          try {
            const parsed = Reflect.apply(originalParse, JSON, [text]);
            prune(parsed);
            return JSON.stringify(parsed);
          } catch {
            return text;
          }
        });
      };
    } catch {}
  }

  // XHR response & responseText on player/watch endpoints
  try {
    if (typeof XMLHttpRequest !== 'undefined') {
      const proto = XMLHttpRequest.prototype;
      const dResp = Object.getOwnPropertyDescriptor(proto, 'response');
      if (dResp?.configurable && typeof dResp.get === 'function') {
        Object.defineProperty(proto, 'response', {
          ...dResp,
          get() {
            const result = Reflect.apply(dResp.get, this, []);
            if (!isPlayerEndpoint(this.responseURL)) return result;
            if (this.responseType === 'json') return prune(result);
            if ((this.responseType === '' || this.responseType === 'text') && typeof result === 'string' && (result.includes('"adPlacements"') || result.includes('"adSlots"') || result.includes('"playerAds"'))) {
              try {
                const parsed = Reflect.apply(originalParse, JSON, [result]);
                prune(parsed);
                return JSON.stringify(parsed);
              } catch { return result; }
            }
            return result;
          },
        });
      }
      const dText = Object.getOwnPropertyDescriptor(proto, 'responseText');
      if (dText?.configurable && typeof dText.get === 'function') {
        Object.defineProperty(proto, 'responseText', {
          ...dText,
          get() {
            const result = Reflect.apply(dText.get, this, []);
            if (typeof result !== 'string' || !isPlayerEndpoint(this.responseURL)) return result;
            if (!result.includes('"adPlacements"') && !result.includes('"adSlots"') && !result.includes('"playerAds"')) return result;
            try {
              const parsed = Reflect.apply(originalParse, JSON, [result]);
              prune(parsed);
              return JSON.stringify(parsed);
            } catch { return result; }
          },
        });
      }
    }
  } catch {}

  // Brave MPL-2.0 derived YouTube SABR backoff elimination (exact UMP Part 35 decoder + SPA support).
  // ONLY rewrites pure pre-roll ad-backoff UMP packets BEFORE current videoId has buffered/started;
  // caps reset at 1 per videoId so a server-side ad countdown is never restarted twice, and guards against SPA races.
  try {
    if (!globalThis.__sqSabrFixInstalled && typeof globalThis.fetch === 'function' && typeof ReadableStream === 'function') {
      globalThis.__sqSabrFixInstalled = true;
      let trackedVid = '';
      let navTries = 0;
      let lastResetAt = 0;
      let confirmedPlayingVid = '';
      let spaNavigating = false;
      const origSabrFetch = globalThis.fetch;
      const currentUrlVid = () => {
        try { return new URLSearchParams(location.search).get('v') || ''; } catch { return ''; }
      };
      const syncVidBudget = vid => {
        if (vid && vid !== trackedVid) {
          trackedVid = vid;
          navTries = 0;
          lastResetAt = 0;
          if (confirmedPlayingVid !== vid) confirmedPlayingVid = '';
        }
      };
      document.addEventListener('yt-navigate-start', () => {
        spaNavigating = true;
        navTries = 0;
        lastResetAt = 0;
        confirmedPlayingVid = '';
      }, { passive: true });
      document.addEventListener('yt-navigate-finish', () => {
        spaNavigating = false;
        syncVidBudget(currentUrlVid());
      }, { passive: true });
      document.addEventListener('timeupdate', e => {
        try {
          const v = e.target;
          if (!v || v.tagName !== 'VIDEO' || v.paused || v.currentTime < 0.08) return;
          const p = document.querySelector('#movie_player, .html5-video-player');
          if (p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'))) return;
          const pVid = p?.getVideoData?.()?.video_id || '';
          const uVid = currentUrlVid();
          if (uVid && (!pVid || pVid === uVid)) confirmedPlayingVid = uVid;
        } catch {}
      }, true);

      const isPremium = () => {
        try { return !!document.querySelector('#logo-icon [aria-label*="Premium"], ytd-topbar-logo-renderer[is-premium], ytmusic-logo[is-premium]'); } catch { return false; }
      };
      const hasPlaybackStarted = () => {
        try {
          const uVid = currentUrlVid();
          if (uVid && confirmedPlayingVid === uVid) return true;
          const p = document.querySelector('#movie_player, .html5-video-player');
          const pVid = p?.getVideoData?.()?.video_id || '';
          // During SPA transition while player still holds the OLD video_id, treat new video as not started yet
          if (uVid && pVid && pVid !== uVid) return false;
          const v = document.querySelector('video');
          if (!v) return false;
          if (uVid && pVid === uVid) {
            if (v.currentTime > 0.05 && !v.paused && v.readyState >= 3) return true;
            if (!(v.currentTime > 0) && v.buffered && v.buffered.length === 1 && v.buffered.start(0) === 0 && v.buffered.end(0) > 2 && v.readyState >= 3) return true;
          }
          return false;
        } catch {
          return false;
        }
      };
      const readUmpVarint = (buf, pos) => {
        if (pos >= buf.length) return null;
        const b0 = buf[pos];
        if (b0 < 0x80) return { val: b0, next: pos + 1 };
        if (b0 < 0xc0 && pos + 1 < buf.length) return { val: (b0 & 0x3f) + (buf[pos + 1] << 6), next: pos + 2 };
        if (b0 < 0xe0 && pos + 2 < buf.length) return { val: (b0 & 0x1f) + (buf[pos + 1] << 5) + (buf[pos + 2] << 13), next: pos + 3 };
        if (b0 < 0xf0 && pos + 3 < buf.length) return { val: (b0 & 0x0f) + (buf[pos + 1] << 4) + (buf[pos + 2] << 12) + (buf[pos + 3] << 20), next: pos + 4 };
        if (pos + 4 < buf.length) {
          const v = (buf[pos + 1] | (buf[pos + 2] << 8) | (buf[pos + 3] << 16) | (buf[pos + 4] << 24)) >>> 0;
          return { val: v, next: pos + 5 };
        }
        return null;
      };
      const rewriteAdBackoffUmp = buf => {
        if (hasPlaybackStarted()) return false;
        let pos = 0;
        const policySlices = [];
        while (pos < buf.length) {
          const t = readUmpVarint(buf, pos); if (!t) break;
          const s = readUmpVarint(buf, t.next); if (!s) break;
          const start = s.next, end = Math.min(buf.length, start + s.val);
          if (t.val === 20 || t.val === 21 || t.val === 47 || t.val === 52 || t.val === 53 || t.val === 58) {
            return false;
          }
          if (t.val === 35 && s.val > 0 && s.val <= 24) {
            policySlices.push([start, end]);
          }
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
      };
      const triggerSabrReset = () => {
        try {
          if (spaNavigating || hasPlaybackStarted()) return false;
          const p = document.querySelector('#movie_player, .html5-video-player');
          const vd = p && typeof p.getVideoData === 'function' ? p.getVideoData() : null;
          const uVid = currentUrlVid();
          const pVid = vd && vd.video_id ? vd.video_id : '';
          // On SPA navigation, wait until player's videoData matches the URL's videoId
          if (uVid && pVid && pVid !== uVid) return false;
          const vid = pVid || uVid;
          if (!vid || !p || typeof p.loadVideoById !== 'function') return false;
          syncVidBudget(vid);
          const now = Date.now();
          if (navTries >= 1 || now - lastResetAt < 450) return false;
          navTries++;
          lastResetAt = now;
          if (vd) try { vd.isInlinePlaybackNoAd = true; } catch {}
          try { if (typeof p.cancelPlayback === 'function') p.cancelPlayback(); } catch {}
          setTimeout(() => {
            try {
              if (hasPlaybackStarted()) return;
              const activeUrlVid = currentUrlVid();
              if (activeUrlVid && activeUrlVid !== vid) return;
              const curVd = typeof p.getVideoData === 'function' ? p.getVideoData() : null;
              if (curVd) try { curVd.isInlinePlaybackNoAd = true; } catch {}
              p.loadVideoById(vid);
            } catch {}
          }, 70);
          return true;
        } catch {
          return false;
        }
      };
      globalThis.fetch = new Proxy(origSabrFetch, {
        apply(target, thisArg, argList) {
          const reqUrl = typeof argList[0] === 'string' ? argList[0] : (argList[0] && argList[0].url) || '';
          const p = Reflect.apply(target, thisArg, argList);
          // Fast-path: once playback has started/buffered, never touch SABR fetch streams!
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
                        if (rewriteAdBackoffUmp(merged)) triggerSabrReset();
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
    }
  } catch {}

  // Defend against hidden iframe bypass (YouTube appending an iframe to steal clean fetch/JSON.parse)
  try {
    if (typeof Node !== 'undefined' && Node.prototype) {
      for (const method of ['appendChild', 'insertBefore']) {
        const orig = Node.prototype[method];
        if (typeof orig !== 'function') continue;
        Node.prototype[method] = function (...args) {
          const out = Reflect.apply(orig, this, args);
          try {
            const node = args[0];
            if (node && node.tagName === 'IFRAME' && node.contentWindow) {
              const cw = node.contentWindow;
              if (cw.JSON && cw.JSON.parse !== JSON.parse) cw.JSON.parse = JSON.parse;
              if (cw.Response?.prototype && originalJson) {
                cw.Response.prototype.json = Response.prototype.json;
                if (originalText) cw.Response.prototype.text = Response.prototype.text;
              }
              if (typeof globalThis.fetch === 'function' && cw.fetch !== globalThis.fetch) cw.fetch = globalThis.fetch;
            }
          } catch {}
          return out;
        };
      }
    }
  } catch {}

  return JSON.parse !== originalParse || (originalJson ? Response.prototype.json !== originalJson : false);
}

// CSP & Trusted-Types safe main-world executor for Brave Rust authorized scriptlet calls.
// Runs synchronously via contextBridge.executeInMainWorld without eval or inline <script> tags.
function runBraveScriptletCalls(calls) {
  if (!Array.isArray(calls) || !calls.length) return 0;
  function parseRe(pattern) {
    if (typeof pattern !== 'string' || !pattern) return null;
    if (pattern.length >= 2 && pattern[0] === '/') {
      const last = pattern.lastIndexOf('/');
      if (last > 0) {
        try { return new RegExp(pattern.slice(1, last), pattern.slice(last + 1)); } catch { return null; }
      }
    }
    try { return new RegExp(pattern.replace(/[.*+?^$()|[\]\\]/g, '\\$&')); } catch { return null; }
  }
  function matches(val, pat) {
    if (!pat) return true;
    const s = String(val == null ? '' : val);
    if (pat.startsWith('!')) return !matches(s, pat.slice(1));
    const re = parseRe(pat);
    return re ? re.test(s) : s.includes(pat);
  }
  function parseUrlMatch(args) {
    for (let i = 0; i < args.length; i++) {
      const a = String(args[i] || '').trim();
      if (a === 'propsToMatch' && i + 1 < args.length) {
        const spec = String(args[i + 1] || '').trim();
        const um = /url:(\S+)/.exec(spec);
        return um ? um[1] : spec;
      }
      if (a.startsWith('url:')) return a.slice(4);
    }
    return '';
  }
  function prunePath(root, parts, idx) {
    if (!root || typeof root !== 'object' || idx >= parts.length) return false;
    const part = parts[idx], isLast = idx === parts.length - 1;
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
          if (prunePath(root[i], parts, idx + 1)) {
            if (part === '[-]') root.splice(i, 1);
            changed = true;
          }
        }
      } else {
        for (const k of Object.keys(root)) if (prunePath(root[k], parts, idx + 1)) changed = true;
      }
      return changed;
    }
    if (!Object.prototype.hasOwnProperty.call(root, part)) return false;
    if (isLast) { try { delete root[part]; return true; } catch { return false; } }
    return prunePath(root[part], parts, idx + 1);
  }
  function pruneObj(obj, rawPaths) {
    if (!obj || typeof obj !== 'object') return obj;
    const paths = String(rawPaths || '').trim().split(/\s+/).filter(Boolean);
    for (const p of paths) {
      if (p === 'important' || p === 'legacyImportant') continue;
      const parts = p.split('.').filter(Boolean);
      if (!parts.length) continue;
      prunePath(obj, parts, 0);
      if (Array.isArray(obj) && parts[0] !== '[]' && parts[0] !== '[-]') {
        for (const item of obj) prunePath(item, parts, 0);
      }
    }
    return obj;
  }
  const unq = s => (typeof s === 'string' && s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") ? s.slice(1, -1) : String(s || '');

  // Coalesce all fetch-rewriting scriptlets (sqJsonPruneFetch + sqTrustedRpfr) into ONE single Proxy
  // to avoid stacking 8+ nested fetch wrappers on YouTube.
  const fetchPruneRules = [];
  const fetchReplaceRules = [];
  const fetchXmlRules = [];
  const fetchM3uRules = [];
  let unifiedFetchInstalled = false;
  function ensureUnifiedFetch() {
    if (unifiedFetchInstalled || typeof globalThis.fetch !== 'function') return;
    unifiedFetchInstalled = true;
    const origFetch = globalThis.fetch;
    globalThis.fetch = new Proxy(origFetch, {
      apply(t, thisArg, a) {
        const reqUrl = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || '';
        const p = Reflect.apply(t, thisArg, a);
        const matchPrunes = fetchPruneRules.filter(r => !r.urlMatch || matches(reqUrl, r.urlMatch));
        const matchReplaces = fetchReplaceRules.filter(r => !r.urlSpec || matches(reqUrl, r.urlSpec));
        const matchXmls = fetchXmlRules.filter(r => !r.urlFilter || matches(reqUrl, r.urlFilter));
        const matchM3us = fetchM3uRules.filter(r => !r.urlFilter || matches(reqUrl, r.urlFilter));
        if (!matchPrunes.length && !matchReplaces.length && !matchXmls.length && !matchM3us.length) return p;
        return p.then(resp => {
          if (!resp || typeof resp !== 'object') return resp;
          const mUrl = resp.url || reqUrl;
          const activePrunes = matchPrunes.filter(r => !r.urlMatch || matches(mUrl, r.urlMatch));
          const activeReplaces = matchReplaces.filter(r => !r.urlSpec || matches(mUrl, r.urlSpec));
          const activeXmls = matchXmls.filter(r => !r.urlFilter || matches(mUrl, r.urlFilter));
          const activeM3us = matchM3us.filter(r => !r.urlFilter || matches(mUrl, r.urlFilter));
          if (!activePrunes.length && !activeReplaces.length && !activeXmls.length && !activeM3us.length) return resp;
          const origJson = resp.json.bind(resp), origText = resp.text.bind(resp);
          const applyText = txt => {
            if (typeof txt !== 'string' || !txt) return txt;
            let cur = txt;
            for (const r of activeReplaces) {
              cur = r.re ? cur.replace(r.re, r.rawRep) : (cur.includes(r.rawPat) ? cur.split(r.rawPat).join(r.rawRep) : cur);
            }
            if (activeXmls.length && cur.trim().startsWith('<') && typeof DOMParser !== 'undefined') {
              for (const r of activeXmls) {
                if (r.needle && !matches(cur, r.needle)) continue;
                try {
                  const doc = new DOMParser().parseFromString(cur, 'text/xml');
                  if (!doc.querySelector('parsererror')) {
                    const els = doc.querySelectorAll(r.selector);
                    if (els.length) {
                      els.forEach(el => el.remove());
                      cur = new XMLSerializer().serializeToString(doc);
                    }
                  }
                } catch {}
              }
            }
            if (activeM3us.length && cur.includes('#EXTM3U')) {
              for (const r of activeM3us) {
                const lines = cur.split(/\r?\n/), out = [];
                for (let i = 0; i < lines.length; i++) {
                  if (matches(lines[i], r.pattern)) {
                    if (lines[i].startsWith('#EXTINF') && i + 1 < lines.length && !lines[i + 1].startsWith('#')) i++;
                    continue;
                  }
                  out.push(lines[i]);
                }
                cur = out.join('\n');
              }
            }
            if (activePrunes.length) {
              try {
                const d = JSON.parse(cur);
                for (const r of activePrunes) pruneObj(d, r.rawPaths);
                cur = JSON.stringify(d);
              } catch {}
            }
            return cur;
          };
          try {
            resp.text = () => origText().then(applyText);
            resp.json = () => activeReplaces.length
              ? origText().then(txt => JSON.parse(applyText(txt)))
              : origJson().then(d => { try { for (const r of activePrunes) pruneObj(d, r.rawPaths); } catch {} return d; });
          } catch {}
          return resp;
        });
      },
    });
  }

  const handlers = {
    sqSetConstant(chain, rawValue) {
      if (typeof chain !== 'string' || !chain) return;
      const parts = chain.split('.').filter(Boolean);
      if (!parts.length || parts.length > 8) return;
      const valMap = { undefined: undefined, false: false, true: true, null: null, '': '', emptyStr: '', noopFunc: () => {}, trueFunc: () => true, falseFunc: () => false };
      const constant = Object.prototype.hasOwnProperty.call(valMap, rawValue) ? valMap[rawValue] : (/^-?\d+$/.test(String(rawValue)) ? Number(rawValue) : undefined);
      function trap(owner, idx) {
        if (!owner || (typeof owner !== 'object' && typeof owner !== 'function')) return;
        const prop = parts[idx];
        const desc = Object.getOwnPropertyDescriptor(owner, prop);
        if (desc && !desc.configurable) return;
        if (idx === parts.length - 1) {
          try { Object.defineProperty(owner, prop, { configurable: true, enumerable: desc ? desc.enumerable : true, get() { return constant; }, set() {} }); } catch {}
          return;
        }
        const prevGet = desc && typeof desc.get === 'function' ? desc.get : null;
        const prevSet = desc && typeof desc.set === 'function' ? desc.set : null;
        let cur = prevGet ? prevGet.call(owner) : owner[prop];
        if (cur && typeof cur === 'object') trap(cur, idx + 1);
        try {
          Object.defineProperty(owner, prop, {
            configurable: true,
            enumerable: desc ? desc.enumerable : true,
            get() { return prevGet ? prevGet.call(this) : cur; },
            set(v) {
              if (prevSet) prevSet.call(this, v);
              else cur = v;
              const next = prevGet ? prevGet.call(this) : v;
              if (next && typeof next === 'object') trap(next, idx + 1);
            },
          });
        } catch {}
      }
      trap(globalThis, 0);
    },
    sqJsonPrune(rawPaths) {
      if (!rawPaths) return;
      const origParse = JSON.parse;
      JSON.parse = new Proxy(origParse, {
        apply(t, thisArg, a) {
          const r = Reflect.apply(t, thisArg, a);
          try { return pruneObj(r, rawPaths); } catch { return r; }
        },
      });
    },
    sqJsonPruneFetch(rawPaths, _needles, a3, a4) {
      if (!rawPaths || typeof globalThis.fetch !== 'function') return;
      fetchPruneRules.push({ rawPaths, urlMatch: parseUrlMatch([a3, a4]) });
      ensureUnifiedFetch();
    },
    sqJsonPruneXhr(rawPaths, _needles, a3, a4) {
      if (!rawPaths || typeof XMLHttpRequest === 'undefined') return;
      const urlMatch = parseUrlMatch([a3, a4]);
      const proto = XMLHttpRequest.prototype;
      const dText = Object.getOwnPropertyDescriptor(proto, 'responseText');
      if (dText && dText.configurable && typeof dText.get === 'function') {
        Object.defineProperty(proto, 'responseText', {
          ...dText,
          get() {
            const res = Reflect.apply(dText.get, this, []);
            if (typeof res !== 'string' || (urlMatch && !matches(this.responseURL || '', urlMatch))) return res;
            try { const d = JSON.parse(res); pruneObj(d, rawPaths); return JSON.stringify(d); } catch { return res; }
          },
        });
      }
    },
    sqTrustedRpfr(pattern, replacement, urlFilter) {
      if (!pattern || typeof globalThis.fetch !== 'function') return;
      const rawPat = unq(pattern), rawRep = unq(replacement);
      const re = rawPat.startsWith('/') ? parseRe(rawPat) : null;
      const urlSpec = urlFilter ? String(urlFilter).replace(/^url:/, '') : '';
      fetchReplaceRules.push({ rawPat, rawRep, re, urlSpec });
      ensureUnifiedFetch();
    },
    sqTrustedRxhr(pattern, replacement, urlFilter) {
      if (!pattern || typeof XMLHttpRequest === 'undefined') return;
      const rawPat = unq(pattern), rawRep = unq(replacement);
      const re = rawPat.startsWith('/') ? parseRe(rawPat) : null;
      const urlSpec = urlFilter ? String(urlFilter).replace(/^url:/, '') : '';
      const rewrite = txt => typeof txt !== 'string' ? txt : re ? txt.replace(re, rawRep) : (txt.includes(rawPat) ? txt.split(rawPat).join(rawRep) : txt);
      const proto = XMLHttpRequest.prototype;
      const dText = Object.getOwnPropertyDescriptor(proto, 'responseText');
      if (dText && dText.configurable && typeof dText.get === 'function') {
        Object.defineProperty(proto, 'responseText', {
          ...dText,
          get() {
            const res = Reflect.apply(dText.get, this, []);
            if (typeof res !== 'string' || (urlSpec && !matches(this.responseURL || '', urlSpec))) return res;
            return rewrite(res);
          },
        });
      }
    },
    sqNanoStb(needle, delay, boost) {
      const targetDelay = delay === '*' || !delay ? -1 : parseInt(delay, 10);
      const factor = Math.max(0.001, Math.min(1, parseFloat(boost) || 0.05));
      const orig = globalThis.setTimeout;
      globalThis.setTimeout = new Proxy(orig, {
        apply(t, thisArg, a) {
          const ms = Number(a[1]) || 0;
          if ((targetDelay < 0 || ms === targetDelay) && (!needle || matches(String(a[0]), needle))) {
            a[1] = Math.max(1, Math.round(ms * factor));
          }
          return Reflect.apply(t, thisArg, a);
        },
      });
    },
    sqNanoSib(needle, delay, boost) {
      const targetDelay = delay === '*' || !delay ? -1 : parseInt(delay, 10);
      const factor = Math.max(0.02, Math.min(1, parseFloat(boost) || 0.05));
      const orig = globalThis.setInterval;
      globalThis.setInterval = new Proxy(orig, {
        apply(t, thisArg, a) {
          const ms = Number(a[1]) || 0;
          if ((targetDelay < 0 || ms === targetDelay) && (!needle || matches(String(a[0]), needle))) {
            a[1] = Math.max(10, Math.round(ms * factor));
          }
          return Reflect.apply(t, thisArg, a);
        },
      });
    },
    sqNostif(needle, delay) {
      const targetDelay = delay !== undefined && delay !== '' ? parseInt(delay, 10) : NaN;
      const orig = globalThis.setTimeout;
      globalThis.setTimeout = new Proxy(orig, {
        apply(t, thisArg, a) {
          const fn = String(a[0] || ''), ms = Number(a[1]) || 0;
          if ((!needle || matches(fn, needle)) && (Number.isNaN(targetDelay) || ms === targetDelay)) return 0;
          return Reflect.apply(t, thisArg, a);
        },
      });
    },
    sqNosiif(needle, delay) {
      const targetDelay = delay !== undefined && delay !== '' ? parseInt(delay, 10) : NaN;
      const orig = globalThis.setInterval;
      globalThis.setInterval = new Proxy(orig, {
        apply(t, thisArg, a) {
          const fn = String(a[0] || ''), ms = Number(a[1]) || 0;
          if ((!needle || matches(fn, needle)) && (Number.isNaN(targetDelay) || ms === targetDelay)) return 0;
          return Reflect.apply(t, thisArg, a);
        },
      });
    },
    sqNoFetchIf(propsToMatch) {
      if (typeof globalThis.fetch !== 'function') return;
      const raw = String(propsToMatch || '').trim();
      const urlPart = raw.split(/\s+/).find(t => !t.includes(':') || t.startsWith('url:')) || '';
      const urlPattern = urlPart.startsWith('url:') ? urlPart.slice(4) : urlPart;
      if (!urlPattern) return;
      const orig = globalThis.fetch;
      globalThis.fetch = new Proxy(orig, {
        apply(t, thisArg, a) {
          const url = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || '';
          if (matches(url, urlPattern)) return Promise.resolve(new Response('', { status: 200, statusText: 'OK' }));
          return Reflect.apply(t, thisArg, a);
        },
      });
    },
    sqNoXhrIf(propsToMatch) {
      if (typeof XMLHttpRequest === 'undefined') return;
      const raw = String(propsToMatch || '').trim();
      const urlPart = raw.split(/\s+/).find(t => !t.includes(':') || t.startsWith('url:')) || '';
      const urlPattern = urlPart.startsWith('url:') ? urlPart.slice(4) : urlPart;
      if (!urlPattern) return;
      const blocked = new WeakSet();
      const origOpen = XMLHttpRequest.prototype.open;
      const origSend = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = new Proxy(origOpen, {
        apply(t, thisArg, a) {
          if (matches(String(a[1] || ''), urlPattern)) blocked.add(thisArg);
          return Reflect.apply(t, thisArg, a);
        },
      });
      XMLHttpRequest.prototype.send = new Proxy(origSend, {
        apply(t, thisArg, a) {
          if (blocked.has(thisArg)) {
            try {
              Object.defineProperty(thisArg, 'readyState', { value: 4, configurable: true });
              Object.defineProperty(thisArg, 'status', { value: 200, configurable: true });
              Object.defineProperty(thisArg, 'responseText', { value: '', configurable: true });
              setTimeout(() => { try { thisArg.dispatchEvent(new Event('load')); } catch {} }, 0);
            } catch {}
            return;
          }
          return Reflect.apply(t, thisArg, a);
        },
      });
    },
    sqRemoveNodeText(nodeName, condition) {
      if (!nodeName || !condition || typeof MutationObserver === 'undefined') return;
      const target = String(nodeName).toUpperCase();
      const scrub = el => {
        if (el && el.tagName === target && matches(el.textContent || '', condition)) el.textContent = '';
      };
      const mo = new MutationObserver(muts => {
        for (const m of muts) {
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.tagName === target) scrub(n);
            else if (n.querySelectorAll) { try { for (const c of n.querySelectorAll(nodeName)) scrub(c); } catch {} }
          }
        }
      });
      const obsRoot = document.documentElement || document;
      if (obsRoot) mo.observe(obsRoot, { childList: true, subtree: true });
    },
    sqRemoveAttr(tokens, selector) {
      if (!tokens) return;
      const attrs = String(tokens).split(/\s*\|\s*/).filter(Boolean);
      const sel = selector || attrs.map(a => '[' + a + ']').join(',');
      const run = () => { try { for (const el of document.querySelectorAll(sel)) for (const a of attrs) el.removeAttribute(a); } catch {} };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
      else run();
    },
    sqRemoveClass(tokens, selector) {
      if (!tokens) return;
      const classes = String(tokens).split(/\s*\|\s*/).filter(Boolean);
      const sel = selector || classes.map(c => '.' + CSS.escape(c)).join(',');
      const run = () => { try { for (const el of document.querySelectorAll(sel)) el.classList.remove(...classes); } catch {} };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
      else run();
    },
    sqAeld(typePattern, listenerPattern) {
      if (typeof EventTarget === 'undefined') return;
      const orig = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = new Proxy(orig, {
        apply(t, thisArg, a) {
          if (matches(a[0], typePattern) && matches(String(a[1] || ''), listenerPattern)) return;
          return Reflect.apply(t, thisArg, a);
        },
      });
    },
    sqNowoif(pattern) {
      const orig = globalThis.open;
      if (typeof orig !== 'function') return;
      globalThis.open = new Proxy(orig, {
        apply(t, thisArg, a) {
          if (!pattern || matches(String(a[0] || ''), pattern)) return null;
          return Reflect.apply(t, thisArg, a);
        },
      });
    },
    sqPreventDomBypass(_targetMethod, propToSync) {
      if (!propToSync || typeof Node === 'undefined') return;
      for (const name of ['appendChild', 'insertBefore']) {
        const orig = Node.prototype[name];
        if (typeof orig !== 'function') continue;
        Node.prototype[name] = new Proxy(orig, {
          apply(t, thisArg, a) {
            const out = Reflect.apply(t, thisArg, a);
            try {
              const n = a[0];
              if (n && n.tagName === 'IFRAME' && n.contentWindow) {
                const cw = n.contentWindow;
                if (propToSync === 'fetch' && typeof globalThis.fetch === 'function') cw.fetch = globalThis.fetch;
                else if (propToSync === 'Request' && typeof globalThis.Request === 'function') cw.Request = globalThis.Request;
              }
            } catch {}
            return out;
          },
        });
      }
    },
    sqBraveBgPlay() {
      try {
        Object.defineProperty(document, 'hidden', { configurable: true, get() { return false; } });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get() { return 'visible'; } });
        document.addEventListener('visibilitychange', e => e.stopImmediatePropagation(), true);
      } catch {}
    },
    sqBraveYtSabrFix() {
      // Idempotently installed by installPlayerFilter() when advanced YouTube filtering is active.
    },
    sqBraveYtNavFix() {
      if (globalThis.__sqYtNavFixInstalled) return;
      globalThis.__sqYtNavFixInstalled = true;
      document.addEventListener('yt-navigate-finish', () => {
        try {
          const p = document.querySelector('#movie_player');
          const v = document.querySelector('video');
          if (p && v && v.paused && v.readyState >= 2 && location.pathname === '/watch') v.play().catch(() => {});
        } catch {}
      }, { passive: true });
    },
    sqBraveYtSpeedFix() {
      // Preserved as catalog-registered no-op inside player-filter-preload to obey media-rate immutability invariant.
    },
    sqSetLocalStorage(key, value) {
      if (typeof key !== 'string' || !key) return;
      const v = String(value ?? '');
      try {
        if (v === '$remove$') localStorage.removeItem(key);
        else if (['true', 'false', '0', '1', 'null', 'undefined', 'yes', 'no', 'on', 'off', 'accepted', 'rejected', ''].includes(v) || /^-?\d{1,6}$/.test(v)) {
          localStorage.setItem(key, v);
        }
      } catch {}
    },
    sqSetSessionStorage(key, value) {
      if (typeof key !== 'string' || !key) return;
      const v = String(value ?? '');
      try {
        if (v === '$remove$') sessionStorage.removeItem(key);
        else if (['true', 'false', '0', '1', 'null', 'undefined', 'yes', 'no', 'on', 'off', 'accepted', 'rejected', ''].includes(v) || /^-?\d{1,6}$/.test(v)) {
          sessionStorage.setItem(key, v);
        }
      } catch {}
    },
    sqPreventElSrc(tagName, match) {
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
          if (matches(String(v || ''), match)) return;
          return desc.set.call(this, v);
        },
      });
    },
    sqXmlPrune(selector, needle, urlFilter) {
      if (!selector || typeof globalThis.fetch !== 'function') return;
      fetchXmlRules.push({ selector: String(selector), needle: needle || '', urlFilter: urlFilter || '' });
      ensureUnifiedFetch();
    },
    sqM3uPrune(pattern, urlFilter) {
      if (!pattern || typeof globalThis.fetch !== 'function') return;
      fetchM3uRules.push({ pattern: String(pattern), urlFilter: urlFilter || '' });
      ensureUnifiedFetch();
    },
    sqNoBab() {
      try {
        if (typeof Document !== 'undefined' && Document.prototype && 'interestCohort' in Document.prototype) {
          Object.defineProperty(Document.prototype, 'interestCohort', { configurable: true, value: () => Promise.reject(new Error('disabled')) });
        }
      } catch {}
    },
  };

  let applied = 0;
  for (const c of calls) {
    if (!c || typeof c.fn !== 'string' || !Object.prototype.hasOwnProperty.call(handlers, c.fn)) continue;
    try {
      handlers[c.fn](...(Array.isArray(c.args) ? c.args : []));
      applied++;
    } catch {}
  }
  return applied;
}

// Preload is also tested in a Node VM. Sandboxed Electron does not require local modules here.
if (typeof process !== 'undefined' && process.versions?.electron) {
  const { contextBridge, ipcRenderer } = require('electron');
  const ytHosts = ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com'];
  const providerHosts = [
    ...ytHosts,
    'soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com',
    'nhaccuatui.com', 'www.nhaccuatui.com', 'm.nhaccuatui.com',
  ];
  if (process.isMainFrame && location.protocol === 'https:' && providerHosts.includes(location.hostname) && !location.port) {
    const isYoutube = ytHosts.includes(location.hostname);
    let policy;
    try { policy = ipcRenderer.sendSync('sq:player-filter-policy'); } catch {}
    let hook = false;
    let scriptletActive = false;
    if (policy?.enabled) {
      if (isYoutube) {
        try { hook = contextBridge.executeInMainWorld({ func: installPlayerFilter }) === true; } catch {}
      }
      // Execute locally audited Brave Rust authorized scriptlet calls synchronously at document_start.
      // Zero eval, zero inline <script> tags, 100% CSP & Trusted-Types compatible.
      if (Array.isArray(policy.scriptletCalls) && policy.scriptletCalls.length > 0) {
        try {
          const ran = contextBridge.executeInMainWorld({ func: runBraveScriptletCalls, args: [policy.scriptletCalls] });
          scriptletActive = Number.isInteger(ran) && ran > 0;
        } catch {}
      }
    }
    let seen = false, episode = 0, skipCount = 0, lastButton = null, lastClick = 0;
    const publish = () => ipcRenderer.send('sq:player-filter-status', { hook, scriptletActive, episode, skipCount });
    publish();
    if (isYoutube) {
      // Count observable ad episodes, and click only YouTube's own available skip button.
      // Never speed up, seek, or mute normal media; never count skip as ad-free.
      const inspect = () => {
        if (document.visibilityState === 'hidden') return;
        const player = document.querySelector('#movie_player,.html5-video-player');
        const ad = !!player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting'));
        if (ad && !seen) {
          episode++;
          publish();
        }
        seen = ad;
        if (!ad) {
          lastButton = null;
          return;
        }
        if (!policy?.enabled) return;
        const button = player.querySelector('button.ytp-ad-skip-button,button.ytp-ad-skip-button-modern,button.ytp-skip-ad-button');
        if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true' || !button.getClientRects().length || (button === lastButton && Date.now() - lastClick < 2000)) {
          return;
        }
        lastButton = button;
        lastClick = Date.now();
        button.click();
        skipCount++;
        publish();
      };
      const timer = setInterval(inspect, 500);
      window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
    }
  }
}
