'use strict';
const { createHash } = require('node:crypto');
const { videoId } = require('./native-online.cjs');

const TTL = 30 * 60 * 1000;
const WORLD_ID = 1019;

function prefix(id) {
  if (!/^[\w-]{11}$/.test(id || '')) throw Error('Invalid video ID');
  return createHash('sha256').update(id).digest('hex').slice(0, 4);
}

function sanitizeTitle(raw) {
  const s = String(raw || '').replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s.slice(0, 240);
}

function parse(data, id) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid DeArrow response');
  const entry = data[id];
  if (!entry || !Array.isArray(entry.titles)) return null;
  const candidates = entry.titles
    .filter(t => t && typeof t.title === 'string' && sanitizeTitle(t.title) && (t.locked === true || (Number.isFinite(t.votes) && t.votes >= 0)))
    .sort((a, b) => (Number(Boolean(b.locked)) - Number(Boolean(a.locked))) || ((b.votes || 0) - (a.votes || 0)));
  if (!candidates.length) return null;
  const best = candidates[0];
  if (best.original === true) return null;
  return sanitizeTitle(best.title) || null;
}

function createLookup(fetcher, now = Date.now) {
  const cache = new Map();
  const pending = new Map();
  return async id => {
    const key = prefix(id);
    const old = cache.get(id);
    if (old && now() - old.time < TTL) return old.title;
    if (pending.has(id)) return pending.get(id);
    if (pending.size >= 3) throw Error('DeArrow busy');
    const task = (async () => {
      const url = 'https://sponsor.ajay.app/api/branding/' + key;
      const r = await require('./bounded-http.cjs').readData(
        url,
        { timeoutMs: 5000, maxBytes: 512 * 1024, accept: 'application/json', allowedStatus: [200, 404] },
        fetcher
      );
      const title = r.status === 404 ? null : parse(JSON.parse(r.body.toString('utf8')), id);
      if (cache.size >= 256) cache.delete(cache.keys().next().value);
      cache.set(id, { title, time: now() });
      return title;
    })();
    pending.set(id, task);
    try {
      return await task;
    } finally {
      pending.delete(id);
    }
  };
}

function script(id, cleanTitle, enabled) {
  return `(()=>{const key='__sqDeArrow';const restore=()=>{const prev=globalThis[key];if(prev&&prev.el&&prev.orig&&prev.el.isConnected&&prev.el.dataset.sqDeArrowId){prev.el.textContent=prev.orig;delete prev.el.dataset.sqDeArrowId;}if(prev&&prev.timer)clearInterval(prev.timer);delete globalThis[key];};restore();if(!${Boolean(enabled)}||!${JSON.stringify(cleanTitle || '')})return {state:'off'};const id=${JSON.stringify(id || '')},title=${JSON.stringify(cleanTitle || '')};const apply=()=>{try{const u=new URL(location.href);const cur=u.searchParams.get('v')||(u.pathname.startsWith('/shorts/')||u.pathname.startsWith('/live/')?u.pathname.split('/')[2]:'');if(cur!==id){restore();return;}const el=document.querySelector('h1.ytd-watch-metadata yt-formatted-string, #title h1 yt-formatted-string');if(!el)return;if(el.dataset.sqDeArrowId===id&&el.textContent===title)return;const orig=el.dataset.sqOrigTitle||el.textContent||'';if(orig)el.dataset.sqOrigTitle=orig;el.dataset.sqDeArrowId=id;el.textContent=title;if(globalThis[key]){globalThis[key].el=el;globalThis[key].orig=orig;}}catch{}};const timer=setInterval(apply,500);globalThis[key]={timer,el:null,orig:'',dispose:restore};apply();return {state:'ready',applied:true};})()`;
}

function createController(lookup = createLookup()) {
  const states = new WeakMap();
  function disable(wc) {
    if (!wc || wc.isDestroyed() || !states.has(wc)) return;
    states.delete(wc);
    try {
      void Promise.resolve(wc.executeJavaScriptInIsolatedWorld(WORLD_ID, [{ code: script(null, null, false) }])).catch(() => {});
    } catch {}
  }
  return {
    WORLD_ID,
    disable,
    async apply(wc, enabled) {
      if (!wc || wc.isDestroyed()) return 'inactive';
      const id = enabled ? videoId(wc.getURL()) : null;
      if (!id) {
        disable(wc);
        return 'inactive';
      }
      const old = states.get(wc);
      if (old?.id === id && (old.promise || !old.retryAt || Date.now() < old.retryAt)) {
        return old.promise || old.status;
      }
      const entry = { id, status: 'loading' };
      states.set(wc, entry);
      entry.promise = (async () => {
        try {
          const title = await lookup(id);
          if (states.get(wc) !== entry || wc.isDestroyed() || videoId(wc.getURL()) !== id) return 'inactive';
          await wc.executeJavaScriptInIsolatedWorld(WORLD_ID, [{ code: script(id, title, Boolean(title)) }]);
          entry.status = title ? 'Đã chuẩn hóa tiêu đề' : 'Chưa có dữ liệu';
          return entry.status;
        } catch {
          if (states.get(wc) === entry) {
            entry.status = 'Không truy cập được dữ liệu';
            entry.retryAt = Date.now() + 30000;
          }
          return entry.status;
        } finally {
          entry.promise = null;
        }
      })();
      return entry.promise;
    },
  };
}

module.exports = { WORLD_ID, prefix, sanitizeTitle, parse, createLookup, script, createController };
