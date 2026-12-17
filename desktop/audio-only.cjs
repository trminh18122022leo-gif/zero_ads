'use strict';

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);

// Keep video element non-zero opacity (0.01) so Chromium continues audio playback smoothly
// while hiding visual video clutter, endscreens, and sidebar recommendations.
const AUDIO_ONLY_CSS = `
.html5-video-player {
  background: #0d1016 !important;
}
.html5-video-player .html5-video-container {
  opacity: 0.01 !important;
  pointer-events: none !important;
}
.html5-video-player .ytp-ce-element,
.html5-video-player .ytp-endscreen-content,
.html5-video-player .ytp-cards-teaser,
ytd-watch-flexy #secondary,
ytd-watch-flexy #related,
ytd-watch-next-secondary-results-renderer {
  display: none !important;
}
ytd-watch-flexy[flexy] #primary.ytd-watch-flexy {
  max-width: 920px !important;
  margin-left: auto !important;
  margin-right: auto !important;
}
`.trim();

function isYouTubeUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ''));
    return u.protocol === 'https:' && YOUTUBE_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function createController() {
  const keys = new WeakMap();

  async function disable(wc) {
    if (!wc || wc.isDestroyed()) return false;
    const key = keys.get(wc);
    if (!key) return false;
    keys.delete(wc);
    try {
      await wc.removeInsertedCSS(key);
    } catch {}
    return true;
  }

  async function apply(wc, enabled) {
    if (!wc || wc.isDestroyed()) return false;
    if (!enabled || !isYouTubeUrl(wc.getURL())) {
      await disable(wc);
      return false;
    }
    if (keys.has(wc)) return true;
    try {
      const key = await wc.insertCSS(AUDIO_ONLY_CSS, { cssOrigin: 'author' });
      if (!wc.isDestroyed()) keys.set(wc, key);
      return true;
    } catch {
      return false;
    }
  }

  return { apply, disable, has: wc => keys.has(wc) };
}

module.exports = { AUDIO_ONLY_CSS, isYouTubeUrl, createController };
