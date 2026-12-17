'use strict';
const P = require('./policy.cjs');

const WORLD_ID = 1021;

const PROBE_SCRIPT = `(()=>{
  try {
    const media = [...document.querySelectorAll('video,audio')].find(m => !m.paused && !m.ended && m.readyState >= 2 && m.currentTime > 0);
    if (!media) return null;
    const host = location.hostname.toLowerCase();
    if ((host.endsWith('youtube.com')) && document.querySelector('.ad-showing,.ad-interrupting')) return null;
    const txt = sel => (document.querySelector(sel)?.textContent || '').replace(/\\s+/g, ' ').trim();
    let title = '', creator = '', kind = 'video';
    if (host === 'music.youtube.com') {
      kind = 'audio';
      title = txt('ytmusic-player-bar .title.ytmusic-player-bar') || document.title;
      creator = txt('ytmusic-player-bar .byline a') || txt('ytmusic-player-bar .subtitle a') || '';
    } else if (host.endsWith('youtube.com')) {
      kind = 'video';
      title = txt('h1.ytd-watch-metadata yt-formatted-string') || txt('#title h1 yt-formatted-string') || document.title;
      creator = txt('ytd-video-owner-renderer ytd-channel-name a') || txt('#owner #channel-name a') || '';
    } else if (host.endsWith('soundcloud.com')) {
      kind = 'audio';
      title = txt('.playbackSoundBadge__titleLink') || document.title;
      creator = txt('.playbackSoundBadge__lightLink') || '';
    } else if (host.endsWith('nhaccuatui.com')) {
      kind = 'audio';
      title = txt('.name_title') || txt('h1') || document.title;
      creator = txt('.name_singer') || '';
    } else {
      return null;
    }
    return { playing: true, title, creator, kind, url: location.href };
  } catch {
    return null;
  }
})()`;

function cleanText(raw, limit = 200) {
  return String(raw || '')
    .replace(/\s*[-–—|]\s*(YouTube Music|YouTube|SoundCloud|NhacCuaTui)\s*$/i, '')
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

function canonicalUrl(service, rawUrl) {
  const u = P.secureURL(rawUrl);
  if (!u || P.serviceFor(u.href) !== service) return null;
  if (service === 'youtube' || service === 'music') {
    if (u.pathname === '/watch') {
      const v = u.searchParams.get('v');
      if (!/^[\w-]{11}$/.test(v || '')) return null;
      return `${u.origin}/watch?v=${v}`;
    }
    if (/^\/(?:shorts|live)\/[\w-]{11}\/?$/.test(u.pathname)) {
      return `${u.origin}${u.pathname.replace(/\/$/, '')}`;
    }
    return null;
  }
  return `${u.origin}${u.pathname}`;
}

function sanitizeSample(service, raw, seconds = 15) {
  if (!raw || raw.playing !== true) return null;
  const url = canonicalUrl(service, raw.url);
  if (!url) return null;
  const title = cleanText(raw.title, 220);
  if (!title) return null;
  const creator = cleanText(raw.creator, 120);
  const kind = raw.kind === 'audio' ? 'audio' : 'video';
  const secs = Math.max(1, Math.min(300, Math.round(Number(seconds) || 15)));
  return { service, url, title, creator, kind, seconds: secs };
}

function createTracker({ getActive, getWebContents, onTick, intervalMs = 15000 }) {
  let timer = null;
  let busy = false;
  const stepSec = Math.max(5, Math.round(intervalMs / 1000));

  async function probeOnce() {
    if (busy) return;
    const service = getActive?.();
    if (!service || !Object.hasOwn(P.services, service)) return;
    const wc = getWebContents?.(service);
    if (!wc || wc.isDestroyed?.() || wc.isAudioMuted?.()) return;
    busy = true;
    try {
      const raw = await wc.executeJavaScriptInIsolatedWorld?.(WORLD_ID, [{ code: PROBE_SCRIPT }]);
      const sample = sanitizeSample(service, raw, stepSec);
      if (sample) onTick?.(sample);
    } catch {}
    finally {
      busy = false;
    }
  }

  function start() {
    if (timer) return;
    timer = setInterval(() => { void probeOnce(); }, intervalMs);
    timer.unref?.();
  }

  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }

  return { WORLD_ID, start, stop, probeOnce };
}

module.exports = { WORLD_ID, PROBE_SCRIPT, cleanText, canonicalUrl, sanitizeSample, createTracker };
