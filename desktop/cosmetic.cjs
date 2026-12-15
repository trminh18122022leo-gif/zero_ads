'use strict';
// Local, narrowly scoped presentation rules for explicitly designated sponsored/ad containers.
// Never touches video, audio, #movie_player, auth, or remote CSS.
const CSS = [
  'ytd-ad-slot-renderer',
  'ytd-promoted-sparkles-web-renderer',
  'ytd-promoted-video-renderer',
  'ytd-display-ad-renderer',
  'ytd-in-feed-ad-layout-renderer',
  'ytd-banner-promo-renderer',
  'ytd-statement-banner-renderer',
  'ytd-player-legacy-desktop-watch-ads-renderer',
  'ytd-action-companion-ad-renderer',
  'ytd-companion-slot-renderer',
  'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"]',
  'ytd-rich-item-renderer:has(> #content > ytd-ad-slot-renderer)',
  'ytd-rich-item-renderer:has(> ytd-ad-slot-renderer)',
  'ytmusic-ad-slot-renderer',
  'ytmusic-promoted-shelf-renderer',
  'ytmusic-mealbar-promo-renderer',
  '.ytp-ad-overlay-container',
  '.ytp-ad-message-container',
  '.l-product-banners',
  '.visualAudibleAd',
  '.streamAd',
  '.banner_ads',
  '.ads_top',
  '.box_ads_300',
  '[id^="div-gpt-ad"]',
].join(', ') + ' { display: none !important; }';

const ELIGIBLE_HOSTS = new Set([
  'www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com',
  'soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com',
  'www.nhaccuatui.com', 'nhaccuatui.com', 'm.nhaccuatui.com',
]);

function eligible(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && ELIGIBLE_HOSTS.has(u.hostname) && !u.username && !u.password;
  } catch {
    return false;
  }
}

function create({ extraCss = () => '', revision = () => 0 } = {}) {
  const states = new WeakMap();
  function sync(wc, enabled) {
    if (!wc || wc.isDestroyed?.() || wc.isLoadingMainFrame?.() || typeof wc.insertCSS !== 'function' || typeof wc.removeInsertedCSS !== 'function') {
      return Promise.resolve();
    }
    const wanted = !!enabled && eligible(wc.getURL());
    const key = wanted ? String(revision()) + '|' + wc.getURL() : 'off';
    let s = states.get(wc);
    if (!s) {
      s = { wanted: null, key: null, token: null, queue: Promise.resolve(), generation: 0 };
      states.set(wc, s);
    }
    if (s.key === key) return s.queue;
    s.wanted = wanted;
    s.key = key;
    const generation = s.generation;
    s.queue = s.queue.catch(() => {}).then(async () => {
      if (wc.isDestroyed?.() || s.generation !== generation) return;
      if (s.key !== key) return;
      if (s.wanted && eligible(wc.getURL())) {
        try {
          if (s.token) {
            const old = s.token;
            s.token = null;
            await wc.removeInsertedCSS(old).catch(() => {});
          }
          const extra = extraCss(wc.getURL()) || '';
          const css = extra ? CSS + '\n' + extra : CSS;
          const token = await wc.insertCSS(css, { cssOrigin: 'user' });
          if (s.generation !== generation || s.key !== key || !s.wanted || !eligible(wc.getURL())) {
            await wc.removeInsertedCSS(token).catch(() => {});
          } else {
            s.token = token;
          }
        } catch {
          s.wanted = null;
          s.key = null;
        }
      } else if ((!s.wanted || !eligible(wc.getURL())) && s.token) {
        const token = s.token;
        s.token = null;
        try { await wc.removeInsertedCSS(token); } catch {}
      }
    });
    return s.queue;
  }
  function invalidate(wc) {
    const s = states.get(wc);
    if (s) {
      s.generation++;
      s.token = null;
      s.wanted = null;
      s.key = null;
    }
  }
  return { sync, invalidate };
}

module.exports = { create, eligible, CSS };
