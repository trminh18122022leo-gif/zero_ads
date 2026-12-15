'use strict';
// Original, inert, local resource catalog + audited scriptlet catalog for Brave Rust (adblock-rs).
// Never execute arbitrary JavaScript supplied by remote filter lists.
const crypto = require('node:crypto');
const Scriptlets = require('./scriptlet-catalog.cjs');

const GIF_1X1 = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
// Minimal valid 2x2 transparent PNG
const PNG_2X2 = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAC0lEQVQI12NgAAIAAAUAAeImBZsAAAAASUVORK5CYII=';
// Minimal valid silent MPEG1 Layer3 frame (108 bytes, canonical standard base64)
const MP3_SILENT = Buffer.concat([Buffer.from([0xff, 0xf3, 0x44, 0xc4, 0x00, 0x00, 0x00, 0x03, 0x48, 0x00, 0x00, 0x00, 0x00, 0x4c, 0x41, 0x4d, 0x45, 0x33, 0x2e, 0x31, 0x30, 0x30]), Buffer.alloc(86, 0xaa)]).toString('base64');
// Minimal valid empty MP4 ftyp+moov container
const MP4_SILENT = 'AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQAAAAhtZGF0AAAAKG1vb3YAAABsbXZoZAAAAAB8mJ4AfJieAAAD6AAAAAAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAg==';

const entries = [
  { name: 'noop.js', aliases: ['noopjs', 'noop-js', 'MIME_TYPE_STUB.js', 'empty.js'], body: '/* StreamQuiet: intentionally empty */', contentType: 'application/javascript' },
  { name: 'noop.txt', aliases: ['nooptext', 'empty', 'MIME_TYPE_STUB.txt'], body: '', contentType: 'text/plain' },
  { name: 'noop.json', aliases: ['noopjson', 'MIME_TYPE_STUB.json'], body: '{}', contentType: 'application/json' },
  { name: '1x1.gif', aliases: ['1x1-transparent.gif', 'MIME_TYPE_STUB.gif'], body: GIF_1X1, contentType: 'image/gif;base64' },
  { name: '2x2.png', aliases: ['2x2-transparent.png', '32x32.png', '32x32-transparent.png'], body: PNG_2X2, contentType: 'image/png;base64' },
  { name: 'noop.css', aliases: ['noopcss', 'MIME_TYPE_STUB.css'], body: '/* intentionally empty */', contentType: 'text/css' },
  { name: 'empty.json', aliases: ['empty-json'], body: '[]', contentType: 'application/json' },
  { name: 'noop.html', aliases: ['empty.html', 'noopframe', 'noop-frame'], body: '<!doctype html><title></title>', contentType: 'text/html' },
  // adblock-rs MimeType supports `text/xml` (not `application/xml`)
  { name: 'noop.xml', aliases: ['empty.xml'], body: '<?xml version="1.0"?><root/>', contentType: 'text/xml' },
  { name: 'noop-vmap1.0.xml', aliases: ['noopvmap-1.0', 'noopvmap-1.0.xml'], body: '<?xml version="1.0" encoding="UTF-8"?><vmap:VMAP xmlns:vmap="http://www.iab.net/videos/vmap" version="1.0"/>', contentType: 'text/xml' },
  { name: 'noop-0.1s.mp3', aliases: ['noopmp3-0.1s', 'noop-0.5s.mp3'], body: MP3_SILENT, contentType: 'audio/mp3;base64' },
  { name: 'noop-1s.mp4', aliases: ['noopmp4-1s', 'blank-mp4'], body: MP4_SILENT, contentType: 'video/mp4;base64' },
  // Inert ad-API compatibility stubs (pure local no-op JS, zero network/DOM side effects)
  { name: 'doubleclick_instream_ad_status.js', aliases: ['ad_status.js'], body: 'window.google_ad_status = 1;', contentType: 'application/javascript' },
  { name: 'googlesyndication_adsbygoogle.js', aliases: ['adsbygoogle.js'], body: '(function(){window.adsbygoogle=window.adsbygoogle||{loaded:true,push:function(){}};})();', contentType: 'application/javascript' },
  { name: 'googletagmanager_gtm.js', aliases: ['gtm.js'], body: '(function(){var dl=window.dataLayer;if(Array.isArray(dl)){dl.hide={end:function(){}};}})();', contentType: 'application/javascript' },
  { name: 'google-analytics_analytics.js', aliases: ['analytics.js'], body: '(function(){var fn=function(){};fn.create=fn;fn.getByName=function(){return null;};fn.getAll=function(){return [];};fn.remove=fn;fn.loaded=true;window.ga=window.ga||fn;})();', contentType: 'application/javascript' },
  { name: 'google-analytics_ga.js', aliases: ['ga.js'], body: '(function(){var fn=function(){};window._gat=window._gat||{_getTracker:function(){return {_trackPageview:fn,_trackEvent:fn};},_createTracker:function(){return {_trackPageview:fn};}};window._gaq=window._gaq||{push:fn};})();', contentType: 'application/javascript' },
];

const catalog = JSON.stringify({ scriptlets: [], redirects: entries });
const checksum = crypto.createHash('sha256').update(catalog + '|' + Scriptlets.catalogChecksum).digest('hex');

function nativeRedirectEntries() {
  return entries.map(e => ({
    name: e.name,
    aliases: [...e.aliases],
    kind: { mime: e.contentType.split(';')[0] },
    content: e.contentType.includes('base64') ? e.body : Buffer.from(e.body).toString('base64'),
  }));
}

function nativeEntries({ includeScriptlets = true } = {}) {
  const redirects = nativeRedirectEntries();
  if (!includeScriptlets) return redirects;
  return [...redirects, ...Scriptlets.toNativeResources()];
}

function setupNative(engine, options = {}) {
  if (typeof engine?.useResources !== 'function') return false;
  try {
    engine.useResources(nativeEntries(options));
    return true;
  } catch {
    return false;
  }
}

function setup(engine) {
  if (typeof engine?.updateResources !== 'function') return false;
  try {
    engine.updateResources(catalog, checksum);
    return true;
  } catch {
    return false;
  }
}

const ALLOWED_REDIRECT_TYPES = Object.freeze({
  'application/javascript': ['script'],
  'text/plain': ['xhr', 'xmlhttprequest', 'other', 'ping'],
  'application/json': ['xhr', 'xmlhttprequest'],
  'image/gif': ['image'],
  'image/png': ['image'],
  'text/css': ['stylesheet'],
  'text/html': ['sub_frame', 'subdocument'],
  'text/xml': ['xhr', 'xmlhttprequest', 'other'],
  'application/xml': ['xhr', 'xmlhttprequest', 'other'],
  'audio/mp3': ['media', 'xhr', 'xmlhttprequest', 'other'],
  'video/mp4': ['media', 'xhr', 'xmlhttprequest', 'other'],
});

function matchEntryForDataUrl(redirect) {
  const raw = typeof redirect === 'string' ? redirect : redirect?.dataUrl;
  if (typeof raw !== 'string' || raw.length > 16384 || !raw.startsWith('data:')) return null;
  const m = /^data:([^;,]+)(;charset=[^;,]+)?(;base64)?,(.*)$/is.exec(raw);
  if (!m) return null;
  const mime = m[1].toLowerCase();
  let body;
  try {
    body = m[3] ? Buffer.from(m[4], 'base64') : Buffer.from(decodeURIComponent(m[4]));
  } catch {
    return null;
  }
  const entry = entries.find(e => {
    const entryMime = e.contentType.split(';')[0];
    const mimeOk = entryMime === mime || (entryMime === 'text/xml' && mime === 'application/xml');
    if (!mimeOk) return false;
    const expected = e.contentType.includes('base64') ? Buffer.from(e.body, 'base64') : Buffer.from(e.body);
    return body.equals(expected);
  });
  return entry ? { entry, mime, raw } : null;
}

function safeRedirect(redirect, type) {
  const matched = matchEntryForDataUrl(redirect);
  if (!matched) return null;
  return ALLOWED_REDIRECT_TYPES[matched.mime]?.includes(type) ? matched.raw : null;
}

const protocolSessions = new WeakSet();
const entryByName = new Map(entries.map(e => [e.name, e]));

function registerProtocol(ses) {
  if (!ses?.protocol || typeof ses.protocol.handle !== 'function') return false;
  if (protocolSessions.has(ses)) return true;
  try {
    ses.protocol.handle('sq-res', req => {
      try {
        const u = new URL(req.url);
        if (u.hostname !== 'local') return new Response('Not Found', { status: 404 });
        const name = u.pathname.replace(/^\/+/, '');
        const entry = entryByName.get(name);
        if (!entry) return new Response('Not Found', { status: 404 });
        const mime = entry.contentType.split(';')[0];
        const body = entry.contentType.includes('base64') ? Buffer.from(entry.body, 'base64') : Buffer.from(entry.body, 'utf8');
        return new Response(body, {
          status: 200,
          headers: {
            'Content-Type': mime,
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=3600',
          },
        });
      } catch {
        return new Response('Bad Request', { status: 400 });
      }
    });
    protocolSessions.add(ses);
    return true;
  } catch {
    return false;
  }
}

function protocolRedirectFor(dataUrl) {
  const matched = matchEntryForDataUrl(dataUrl);
  return matched ? 'sq-res://local/' + matched.entry.name : null;
}

const allowedHosts = new Set([
  'www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com',
  'soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com',
  'www.nhaccuatui.com', 'nhaccuatui.com', 'm.nhaccuatui.com',
]);
function hostFor(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && allowedHosts.has(u.hostname) ? u.hostname : null;
  } catch {
    return null;
  }
}

const P = require('./procedural-rules.cjs');
function compileProcedural(text) { return P.compile(text).rules; }
function forPage(rules, url) { const h = hostFor(url); return h ? P.forHost(rules, h) : []; }

module.exports = {
  catalog,
  checksum,
  entries,
  nativeRedirectEntries,
  nativeEntries,
  setupNative,
  setup,
  safeRedirect,
  registerProtocol,
  protocolRedirectFor,
  compileProcedural,
  forPage,
  hostFor,
  scriptlets: Scriptlets,
};
