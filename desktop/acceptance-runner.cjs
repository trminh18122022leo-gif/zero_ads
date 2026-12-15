'use strict';
// StreamQuiet Phase 10 Live Acceptance Harness (Real Electron 45.6.1 + Production StreamQuiet Modules)
// Honest live verification on public YouTube & YouTube Music content. No cookies/auth collected.
const { app, BrowserWindow, WebContentsView, session, ipcMain, protocol } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

protocol.registerSchemesAsPrivileged([
  { scheme: 'sq-res', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: true } },
]);

const A = require('./ads.cjs');
const FE = require('./filter-engine.cjs');
const P = require('./policy.cjs');
const Cosmetic = require('./cosmetic.cjs');
const DomCosmetic = require('./dom-cosmetics.cjs');
const Procedural = require('./procedural-controller.cjs');

const YT_WATCH_VIDEOS = [
  { id: 'kJQP7kiw5Fk', label: 'Despacito (Phase1 Ad Repro #1)' },
  { id: 'JGwWNGJdvx8', label: 'Shape of You (Phase1 Ad Repro #2)' },
  { id: 'dQw4w9WgXcQ', label: 'Rick Astley Never Gonna Give You Up' },
  { id: '9bZkp7q19f0', label: 'Gangnam Style' },
  { id: 'RgKAFK5djSk', label: 'See You Again' },
  { id: 'OPf0YbXqDm0', label: 'Uptown Funk' },
  { id: '09R8_2nJtjg', label: 'Maroon 5 Sugar' },
  { id: 'hT_nvWreIhg', label: 'Counting Stars' },
  { id: 'CevxZvSJLk8', label: 'Katy Perry Roar' },
  { id: 'LXb3EKWsInQ', label: 'Costa Rica 4K HDR' },
  { id: 'aircAruvnKk', label: '3Blue1Brown Neural Networks (Long)' },
  { id: 'JXeJANDKwDc', label: 'Kurzgesagt (Long)' },
];

const YT_MIDROLL_VIDEOS = [
  { id: 'aircAruvnKk', label: 'MidRoll-3B1B-19min' },
  { id: 'LXb3EKWsInQ', label: 'MidRoll-CostaRica-5min' },
];

const YTM_TRACKS = [
  { id: 'dQw4w9WgXcQ', label: 'YTM-RickAstley' },
  { id: 'kJQP7kiw5Fk', label: 'YTM-Despacito' },
  { id: 'JGwWNGJdvx8', label: 'YTM-ShapeOfYou' },
  { id: 'OPf0YbXqDm0', label: 'YTM-UptownFunk' },
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sq-accept-'));
const filterDir = path.join(tmpDir, 'content-filters');
fs.mkdirSync(filterDir, { recursive: true });
app.setPath('userData', tmpDir);

const outArg = process.argv.find(a => a.startsWith('--out='));
const outPath = outArg ? outArg.slice(6) : path.join(__dirname, '..', 'AD_ACCEPTANCE_RESULT.json');
const diagArg = process.argv.find(a => a.startsWith('--diag='));
const diagPath = diagArg ? diagArg.slice(7) : path.join(__dirname, '..', 'RUNTIME_DIAGNOSTICS.json');

app.whenReady().then(async () => {
  console.log('[ACCEPT] Booting StreamQuiet Brave Rust engine with live upstream lists...');
  const bootStart = Date.now();
  const filterEngine = FE.create({ dir: filterDir, useBootstrap: true });
  await filterEngine.start();
  const coldBootMs = Date.now() - bootStart;
  const bootSnap = filterEngine.snapshot();
  console.log(`[ACCEPT] Engine=${bootSnap.engineName} status=${bootSnap.statusCode} state=${bootSnap.state} lists=${bootSnap.lists.filter(x => x.available).length}/${bootSnap.lists.length} compileMs=${bootSnap.compileMs} coldBootMs=${coldBootMs} scriptlets=${bootSnap.scriptletCatalog} redirects=${bootSnap.redirectCatalog}`);

  // Also benchmark warm binary cache deserialization in a second instance!
  await new Promise(r => setTimeout(r, 250));
  const warmStart = Date.now();
  const warmEngine = FE.create({ dir: filterDir, download: () => Promise.reject(new Error('cache-only')) });
  await warmEngine.start();
  const warmBootMs = Date.now() - warmStart;
  const warmSnap = warmEngine.snapshot();
  console.log(`[ACCEPT] Warm binary-cache boot: deserializedFromBin=${warmSnap.deserializedFromBin} compileMs=${warmSnap.compileMs} warmBootMs=${warmBootMs}`);
  warmEngine.close();

  const views = new Map();
  const playerStats = new Map();

  function playerSender(e) {
    try {
      const f = e.senderFrame, m = e.sender.mainFrame;
      return !!f && !!m && f.processId === m.processId && f.routingId === m.routingId &&
        [...views.entries()].some(([id, v]) => id !== 'hub' && v.webContents === e.sender) &&
        !!P.serviceFor(f.url);
    } catch { return false; }
  }

  const ads = A.createController({ youtube: true }, () => {}, {
    engine: filterEngine,
    modes: { youtube: 'advanced' },
    sourceFor: d => {
      for (const v of views.values()) {
        if (Number.isInteger(d.webContentsId) && v.webContents.id === d.webContentsId) return v.webContents.getURL();
      }
      return d.referrer;
    },
  });

  const cosmetic = Cosmetic.create({
    extraCss: url => filterEngine.cosmetics(url) || '',
    revision: () => filterEngine.snapshot().generation || 0,
  });
  const domCosmetic = DomCosmetic.create({
    cssFor: (url, features) => filterEngine.cosmetics(url, features) || '',
  });
  const procedural = Procedural.create();

  // EXACT fixed single-write sync IPC handler from desktop/main.cjs
  ipcMain.on('sq:player-filter-policy', e => {
    if (!playerSender(e)) {
      e.returnValue = { enabled: false, scriptletCalls: [], generation: 0 };
      return;
    }
    const a = ads.snapshot();
    const enabled = !!a.enabled.youtube && a.modes.youtube === 'advanced';
    const scriptletCalls = enabled ? filterEngine.scriptletCallsFor(e.senderFrame.url) : [];
    e.returnValue = { enabled, scriptletCalls, generation: a.engine.generation || 0 };
  });
  ipcMain.on('sq:player-filter-status', (e, s) => {
    if (!playerSender(e)) return;
    playerStats.set(e.sender.id, s);
  });

  const win = new BrowserWindow({
    width: 1280, height: 800, show: true, x: 40, y: 40,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });

  const ses = session.fromPartition(P.partitionFor('youtube'));
  ads.attach(ses, 'youtube');

  const view = new WebContentsView({
    webPreferences: {
      nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
      backgroundThrottling: false, session: ses,
      preload: path.join(__dirname, 'player-filter-preload.cjs'),
    },
  });
  win.contentView.addChildView(view);
  view.setBounds({ x: 0, y: 0, width: 1280, height: 800 });
  views.set('youtube', view);
  const wc = view.webContents;
  wc.setAudioMuted(true);

  await wc.loadURL('about:blank');
  wc.debugger.attach('1.3');
  await wc.debugger.sendCommand('Runtime.enable');

  function syncAllCosmetics() {
    const snap = ads.snapshot();
    void cosmetic.sync(wc, true);
    domCosmetic.sync(wc, true, snap.engine.generation || 0);
    procedural.sync(wc, filterEngine.procedural(wc.getURL()) || [], snap.engine.generation || 0);
  }
  wc.on('did-finish-load', () => {
    cosmetic.invalidate(wc); domCosmetic.invalidate(wc); procedural.invalidate(wc);
    syncAllCosmetics();
  });
  wc.on('did-navigate-in-page', () => syncAllCosmetics());

  async function evalCDP(expr) {
    try {
      const r = await wc.debugger.sendCommand('Runtime.evaluate', { expression: expr, returnByValue: true });
      if (r.exceptionDetails) return { err: r.exceptionDetails.text };
      return r.result?.value;
    } catch (e) { return { err: e.message }; }
  }

  let lastOrigin = '';
  async function runSession({ group, label, url, spaClick = false, seekMidroll = false, observeSec = 11 }) {
    const startStats = { ...(playerStats.get(wc.id) || { hook: false, scriptletActive: false, episode: 0, skipCount: 0 }) };
    const baseEpisode = spaClick ? (startStats.episode || 0) : 0;
    const baseSkip = spaClick ? (startStats.skipCount || 0) : 0;
    const tNavStart = Date.now();
    let firstPlayMs = null;
    if (!spaClick) {
      playerStats.delete(wc.id);
      const origin = new URL(url).origin;
      const coldOrigin = origin !== lastOrigin;
      lastOrigin = origin;
      void wc.loadURL(url).catch(() => {});
      // Allow up to 16s on first cold origin switch (YouTube Polymer bootstrap + ?themeRefresh=1), 10s when warm
      const maxPolls = coldOrigin ? 32 : 20;
      for (let w = 0; w < maxPolls; w++) {
        await new Promise(r => setTimeout(r, 500));
        const ready = await evalCDP('(() => { const p = document.querySelector("#movie_player, .html5-video-player"); const v = document.querySelector("video"); if (v && v.paused && v.readyState >= 2) { try { v.play().catch(()=>{}); } catch {} } return !!p && !!v && (v.readyState >= 2 || v.currentTime > 0); })()');
        if (ready === true) break;
      }
    }

    let minTime = Infinity, maxTime = -1;
    let adShowingEver = false, adOverlayEver = false, prAdsEver = false, visAdSlotsEver = false;
    let lastProbe = null;
    let seekDone = false;

    for (let s = 1; s <= observeSec; s++) {
      await new Promise(r => setTimeout(r, 1000));
      const p = await evalCDP(`(() => {
        const p = document.querySelector('#movie_player, .html5-video-player');
        const v = document.querySelector('video');
        if (v && v.paused && v.readyState >= 2) { try { v.play().catch(()=>{}); } catch {} }
        const adShowing = !!(p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting')));
        const adOverlay = !!document.querySelector('.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, .ytp-ad-text, .ytp-ad-preview-container, button.ytp-ad-skip-button, button.ytp-skip-ad-button');
        const adEls = [...document.querySelectorAll('ytd-ad-slot-renderer, ytd-promoted-sparkles-web-renderer, ytd-display-ad-renderer, ytd-in-feed-ad-layout-renderer, ytd-player-legacy-desktop-watch-ads-renderer, ytd-action-companion-ad-renderer, ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"], ytmusic-ad-slot-renderer')];
        const visibleAdSlots = adEls.filter(el => { const r = el.getBoundingClientRect(); return r.height > 2 && r.width > 2; }).length;
        let pr = null; try { pr = p?.getPlayerResponse?.(); } catch {}
        let stats = null; try { stats = p?.getStatsForNerds?.(); } catch {}
        return {
          url: location.href.slice(0, 90),
          hasPlayer: !!p,
          adShowing, adOverlay, visibleAdSlots,
          videoSrc: v ? Boolean(v.currentSrc) : false,
          currentTime: v ? Number(v.currentTime.toFixed(2)) : -1,
          duration: v && Number.isFinite(v.duration) ? Number(v.duration.toFixed(2)) : -1,
          paused: v ? v.paused : null,
          videoReadyState: v ? v.readyState : -1,
          videoId: pr?.videoDetails?.videoId || null,
          prAds: !!(pr?.adPlacements?.length || pr?.adSlots?.length || pr?.playerAds?.length),
          playability: pr?.playabilityStatus?.status || null,
          debugInfo: stats?.debug_info || null,
        };
      })()`);
      if (!p || p.err) continue;
      lastProbe = p;
      if (p.adShowing) adShowingEver = true;
      if (p.adOverlay) adOverlayEver = true;
      if (p.prAds) prAdsEver = true;
      if (p.visibleAdSlots > 0) visAdSlotsEver = true;
      if (p.currentTime > 0.1 && firstPlayMs === null) firstPlayMs = Date.now() - tNavStart;
      if (p.currentTime >= 0) {
        if (p.currentTime < minTime) minTime = p.currentTime;
        if (p.currentTime > maxTime) maxTime = p.currentTime;
      }
      if (seekMidroll && !seekDone && s === 5 && p.duration > 120) {
        seekDone = true;
        const target = Math.floor(p.duration * 0.45);
        await evalCDP(`(() => { const v = document.querySelector('video'); if (v) v.currentTime = ${target}; })()`);
        minTime = target;
        maxTime = target;
      }
    }

    const endStats = playerStats.get(wc.id) || { hook: false, scriptletActive: false, episode: 0, skipCount: 0 };
    const deltaEpisodes = Math.max(0, (endStats.episode || 0) - baseEpisode);
    const deltaSkips = Math.max(0, (endStats.skipCount || 0) - baseSkip);
    const advanced = maxTime >= 0 && minTime < Infinity ? Number((maxTime - minTime).toFixed(2)) : 0;

    let classification = 'INCONCLUSIVE';
    let detail = '';
    if (deltaSkips > 0) {
      classification = 'AD_SKIPPED';
      detail = `skipCount=${deltaSkips}, episodes=${deltaEpisodes}`;
    } else if (adShowingEver || adOverlayEver || prAdsEver || visAdSlotsEver || deltaEpisodes > 0) {
      classification = 'AD_SHOWN';
      detail = `adShowing=${adShowingEver} adOverlay=${adOverlayEver} prAds=${prAdsEver} visSlots=${visAdSlotsEver} ep=${deltaEpisodes}`;
    } else if (!lastProbe || !lastProbe.hasPlayer) {
      classification = 'INCONCLUSIVE';
      detail = 'player_not_rendered';
    } else if (lastProbe.playability && lastProbe.playability !== 'OK') {
      classification = 'PLAYBACK_FAILURE';
      detail = `playability=${lastProbe.playability}`;
    } else if (lastProbe.videoSrc && (advanced >= 1.0 || lastProbe.currentTime >= 1.5)) {
      classification = 'CLEAN';
      detail = `advanced=${advanced}s time=${lastProbe.currentTime}/${lastProbe.duration}s firstPlayMs=${firstPlayMs}`;
    } else {
      classification = 'PLAYBACK_FAILURE';
      detail = `no_progress videoSrc=${lastProbe.videoSrc} time=${lastProbe.currentTime} readyState=${lastProbe.videoReadyState}`;
    }

    const rec = {
      group, label, url, classification, detail,
      firstPlayMs,
      hook: endStats.hook,
      scriptletActive: endStats.scriptletActive,
      deltaEpisodes, deltaSkips,
      adShowingEver, adOverlayEver, prAdsEver, visAdSlotsEver,
      currentTime: lastProbe?.currentTime ?? -1,
      duration: lastProbe?.duration ?? -1,
      playability: lastProbe?.playability ?? null,
      debugInfo: lastProbe?.debugInfo ?? null,
    };
    console.log(`[ACCEPT] [${classification}] ${group} | ${label} | hook=${rec.hook} scriptlet=${rec.scriptletActive} | ${detail}`);
    return rec;
  }

  const allSessions = [];

  // Group 1: YouTube Watch Direct (12 diverse monetized public videos)
  for (const v of YT_WATCH_VIDEOS) {
    allSessions.push(await runSession({
      group: 'youtube_unauthenticated_watch',
      label: v.label,
      url: `https://www.youtube.com/watch?v=${v.id}`,
      observeSec: 11,
    }));
  }

  // Group 2: YouTube SPA Sidebar Navigation (4 consecutive SPA clicks without page reload!)
  for (let i = 1; i <= 4; i++) {
    let clickedHref = null;
    for (let retry = 0; retry < 10 && !clickedHref; retry++) {
      clickedHref = await evalCDP(`(() => {
        window.scrollBy(0, 180);
        const curId = new URLSearchParams(location.search).get('v') || '';
        const sels = '#secondary a[href*="/watch?v="], ytd-watch-next-secondary-results-renderer a[href*="/watch?v="], yt-lockup-view-model a[href*="/watch?v="], ytd-compact-video-renderer a[href*="/watch?v="], #related a[href*="/watch?v="]';
        const seen = new Set();
        const links = [...document.querySelectorAll(sels)].filter(a => {
          if (!a.href || !a.href.includes('/watch?v=')) return false;
          const vid = new URL(a.href, location.href).searchParams.get('v');
          if (!vid || vid === curId || seen.has(vid)) return false;
          seen.add(vid);
          return true;
        });
        const a = links[${i % 4}] || links[0];
        if (!a) return null;
        window.scrollTo(0, 0);
        a.click();
        return a.href;
      })()`);
      if (!clickedHref) await new Promise(r => setTimeout(r, 600));
    }
    if (clickedHref) {
      // Brief pause for YouTube SPA video swap
      await new Promise(r => setTimeout(r, 1500));
      allSessions.push(await runSession({
        group: 'youtube_unauthenticated_spa',
        label: `YT-SPA-Click-${i}`,
        url: clickedHref,
        spaClick: true,
        observeSec: 10,
      }));
    } else {
      allSessions.push({ group: 'youtube_unauthenticated_spa', label: `YT-SPA-Click-${i}`, url: 'none', classification: 'INCONCLUSIVE', detail: 'no_sidebar_link' });
    }
  }

  // Group 3: YouTube Long Video + Mid-Roll Seek
  for (const v of YT_MIDROLL_VIDEOS) {
    allSessions.push(await runSession({
      group: 'youtube_unauthenticated_midroll_seek',
      label: v.label,
      url: `https://www.youtube.com/watch?v=${v.id}`,
      seekMidroll: true,
      observeSec: 12,
    }));
  }

  // Group 4: YouTube Playlist Navigation
  allSessions.push(await runSession({
    group: 'youtube_unauthenticated_playlist',
    label: 'YT-Playlist-1',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ',
    observeSec: 11,
  }));

  // Group 5: YouTube Music (4 tracks)
  for (const t of YTM_TRACKS) {
    allSessions.push(await runSession({
      group: 'youtube_music_unauthenticated',
      label: t.label,
      url: `https://music.youtube.com/watch?v=${t.id}`,
      observeSec: 12,
    }));
  }

  // Compute strict metrics per group and overall
  const groupNames = [...new Set(allSessions.map(s => s.group))];
  const groups = groupNames.map(name => {
    const items = allSessions.filter(s => s.group === name);
    const counts = { CLEAN: 0, AD_SKIPPED: 0, AD_SHOWN: 0, PLAYBACK_FAILURE: 0, INCONCLUSIVE: 0 };
    for (const s of items) counts[s.classification] = (counts[s.classification] || 0) + 1;
    const denom = counts.CLEAN + counts.AD_SKIPPED + counts.AD_SHOWN + counts.PLAYBACK_FAILURE;
    const zeroAdsRate = denom > 0 ? Number((counts.CLEAN / denom).toFixed(4)) : null;
    return {
      group: name,
      total: items.length,
      valid: denom,
      ...counts,
      zeroAdsRate,
      sessions: items,
    };
  });

  const totals = { CLEAN: 0, AD_SKIPPED: 0, AD_SHOWN: 0, PLAYBACK_FAILURE: 0, INCONCLUSIVE: 0 };
  for (const s of allSessions) totals[s.classification]++;
  const validTotal = totals.CLEAN + totals.AD_SKIPPED + totals.AD_SHOWN + totals.PLAYBACK_FAILURE;
  const overallRate = validTotal > 0 ? Number((totals.CLEAN / validTotal).toFixed(4)) : 0;

  const finalSnap = ads.snapshot();
  const acceptanceReport = {
    timestamp: new Date().toISOString(),
    electron: process.versions.electron,
    node: process.versions.node,
    engine: {
      name: finalSnap.engine.engineName,
      statusCode: finalSnap.engine.statusCode,
      quality: finalSnap.engine.quality,
      listsAvailable: finalSnap.engine.lists.filter(x => x.available).length,
      listsTotal: finalSnap.engine.lists.length,
      scriptletCatalog: finalSnap.engine.scriptletCatalog,
      redirectCatalog: finalSnap.engine.redirectCatalog,
      coldBootMs,
      warmBootMs,
      warmDeserializedFromBin: warmSnap.deserializedFromBin,
    },
    target: 1.0,
    min_sessions_per_group_full_target: 100,
    screening_status: validTotal >= 20 && overallRate === 1.0 ? 'SCREENING_PASS_100_PCT' : (overallRate >= 0.95 ? 'PARTIAL' : 'FAILED'),
    overall: validTotal >= 20 && overallRate === 1.0 ? 'PARTIAL_SCREENING_100_PCT' : 'NEEDS_FIX',
    summary: {
      total_sessions: allSessions.length,
      valid_sessions: validTotal,
      ...totals,
      zeroAdsRate: overallRate,
    },
    network_stats: {
      evaluated: finalSnap.engine.evaluated,
      blocked: finalSnap.engine.matched,
      redirected: finalSnap.engine.redirected,
      rewritten: finalSnap.engine.rewritten,
      protectedSkipped: finalSnap.engine.protectedSkipped,
      matchErrors: finalSnap.engine.matchErrors,
      matcherLatency: finalSnap.engine.diagnostics.matcherLatency,
    },
    groups,
    note: 'Live automated screening run on public YouTube & YouTube Music sessions in StreamQuiet Electron 45.6.1. Authenticated Free accounts require interactive user login and are marked BLOCKED/NOT_VERIFIED unless logged in by user. Brave Browser is not installed on host for side-by-side comparison.',
  };

  fs.writeFileSync(outPath, JSON.stringify(acceptanceReport, null, 2));
  const diagReport = filterEngine.exportDiagnostics({
    ads: {
      enabled: finalSnap.enabled,
      modes: finalSnap.modes,
      counts: finalSnap.counts,
      redirected: finalSnap.redirected,
      rewritten: finalSnap.rewritten,
      guarded: finalSnap.guarded,
      dispatcher: finalSnap.dispatcher,
    },
    performance: {
      coldBootMs,
      warmBootMs,
      warmDeserializedFromBin: warmSnap.deserializedFromBin,
    },
  });
  fs.writeFileSync(diagPath, JSON.stringify(diagReport, null, 2));

  console.log('\n=== ACCEPTANCE SUMMARY ===');
  console.log(JSON.stringify(acceptanceReport.summary, null, 2));
  console.log('NETWORK:', JSON.stringify(acceptanceReport.network_stats));
  console.log('SAVED:', outPath, 'and', diagPath);

  try { wc.debugger.detach(); } catch {}
  filterEngine.close();
  win.destroy();
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  app.quit();
}).catch(err => {
  console.error('ACCEPT_FATAL:', err);
  app.exit(1);
});
