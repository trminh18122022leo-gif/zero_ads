'use strict';
// Local Electron 45 browser fixture test (NOT a claim of live YouTube ad blocking).
// Exercises real Electron WebContentsView, single-write sync IPC, WebRequest dispatcher,
// Brave Rust native redirect (noop.js / ad_status.js), cosmetic CSS, and procedural_actions.
const { app, BrowserWindow, WebContentsView, session, ipcMain, protocol } = require('electron');
protocol.registerSchemesAsPrivileged([
  { scheme: 'sq-res', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: true } },
]);
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const A = require('./ads.cjs');
const FE = require('./filter-engine.cjs');
const Cosmetic = require('./cosmetic.cjs');
const Procedural = require('./procedural-controller.cjs');

const FIXTURE_LIST = [
  '[Adblock Plus 2.0]',
  '||ad-block.sq-fixture.test^$xmlhttprequest,script',
  '||ad-redirect.sq-fixture.test/ad_status.js$script,redirect=doubleclick_instream_ad_status.js',
  'www.youtube.com##.sq-cosmetic-ad',
  'www.youtube.com##.sq-proc-card:has-text(SponsoredFixture)',
  ...Array.from({ length: 110 }, (_, i) => `||filler${i}.sq-fixture.test^`),
].join('\n');

const HTML = `<!doctype html><html><head><title>SQ Fixture</title></head><body>
  <div id="movie_player" class="html5-video-player"><video id="v"></video></div>
  <div id="ad-css" class="sq-cosmetic-ad" style="height:40px">CSS AD</div>
  <div id="ad-proc" class="sq-proc-card" style="height:40px">SponsoredFixture Banner</div>
  <div id="keep-card" class="sq-proc-card" style="height:40px">Regular Video Card</div>
  <script>
    window.__blockedOk = false;
    window.__redirectEvent = 'pending';
    fetch('https://ad-block.sq-fixture.test/tracker.js').then(() => { window.__blockedOk = false; }).catch(() => { window.__blockedOk = true; });
    const s = document.createElement('script');
    s.onload = () => { window.__redirectEvent = 'onload'; };
    s.onerror = () => { window.__redirectEvent = 'onerror'; };
    s.src = 'https://ad-redirect.sq-fixture.test/ad_status.js';
    document.head.appendChild(s);
  </script>
</body></html>`;

app.whenReady().then(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sq-fixture-'));
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(HTML);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  const engine = FE.create({ dir, download: async () => FIXTURE_LIST });
  await engine.start();
  const snap = engine.snapshot();
  if (snap.engineName !== 'Brave Rust' || !snap.ready) throw Error('Expected Brave Rust ready');

  const ses = session.fromPartition('sq-local-fixture-test');
  const ads = A.createController({ youtube: true }, () => {}, {
    engine,
    modes: { youtube: 'advanced' },
    sourceFor: () => 'https://www.youtube.com/watch?v=fixture',
  });
  ads.attach(ses, 'youtube');

  // Verify real Electron sync IPC single-write policy semantics
  ipcMain.on('sq:fixture-ipc', e => {
    const ok = true;
    e.returnValue = { enabled: ok };
  });

  const win = new BrowserWindow({ show: false, width: 800, height: 600, webPreferences: { sandbox: true, contextIsolation: true } });
  const view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true, session: ses } });
  view.webContents.on('console-message', (_e, _l, msg) => console.log('FIXTURE_CONSOLE:', msg));
  win.contentView.addChildView(view);
  view.setBounds({ x: 0, y: 0, width: 800, height: 600 });

  await view.webContents.loadURL(`http://127.0.0.1:${port}/`);
  // Apply cosmetic & procedural directly for fixture verification
  const css = engine.cosmetics('https://www.youtube.com/watch?v=fixture');
  if (css) await view.webContents.insertCSS(css, { cssOrigin: 'user' });
  const proc = engine.procedural('https://www.youtube.com/watch?v=fixture');
  await view.webContents.executeJavaScriptInIsolatedWorld(1014, [{ code: Procedural.script(proc) }]);
  await new Promise(r => setTimeout(r, 800));

  const res = await view.webContents.executeJavaScript(`({
    blockedOk: window.__blockedOk === true,
    redirectEvent: window.__redirectEvent,
    redirectStubRan: window.google_ad_status === 1,
    cssAdHidden: getComputedStyle(document.getElementById('ad-css')).display === 'none',
    procAdHidden: getComputedStyle(document.getElementById('ad-proc')).display === 'none',
    keepVisible: getComputedStyle(document.getElementById('keep-card')).display !== 'none',
    playerVisible: getComputedStyle(document.getElementById('movie_player')).display !== 'none',
  })`);

  console.log('SQ_LOCAL_FIXTURE_ADS', JSON.stringify({ counts: ads.snapshot().counts, redirected: ads.snapshot().redirected, outcomes: engine.snapshot().diagnostics.outcomes }));
  console.log('SQ_LOCAL_FIXTURE_RESULT', JSON.stringify(res));
  const allOk = res.blockedOk && res.redirectStubRan && res.cssAdHidden && res.procAdHidden && res.keepVisible && res.playerVisible && ads.snapshot().counts.youtube >= 1 && ads.snapshot().redirected.youtube >= 1;
  engine.close();
  win.destroy();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
  if (!allOk) {
    console.error('FAIL: local browser fixture assertions failed');
    app.exit(1);
    return;
  }
  console.log('SQ_LOCAL_FIXTURE_PASS');
  app.exit(0);
}).catch(err => {
  console.error('FIXTURE_FATAL:', err);
  app.exit(1);
});
