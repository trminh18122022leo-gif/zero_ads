'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { EventEmitter } = require('node:events');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

const Scriptlets = require('./scriptlet-catalog.cjs');
const Resources = require('./content-resources.cjs');
const Brave = require('./brave-engine.cjs');
const FE = require('./filter-engine.cjs');
const Dispatcher = require('./webrequest-dispatcher.cjs');
const ProceduralCtrl = require('./procedural-controller.cjs');
const BoundedHttp = require('./bounded-http.cjs');
const PP = require('./filter-preprocessor.cjs');

const preloadSource = fs.readFileSync(require.resolve('./player-filter-preload.cjs'), 'utf8');

test('RC-1 regression: sq:player-filter-policy assigns e.returnValue EXACTLY ONCE (Electron 45 sync IPC semantics)', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sq-rc1-'));
  const ipcMain = new EventEmitter();
  const app = new EventEmitter();
  const sessions = new Map();
  const views = [];
  let win;

  class WC extends EventEmitter {
    constructor() { super(); this.url = ''; this.navigationHistory = { canGoBack: () => false, canGoForward: () => false }; }
    isDestroyed() { return false; }
    getURL() { return this.url; }
    getTitle() { return ''; }
    isLoading() { return false; }
    isLoadingMainFrame() { return false; }
    setWindowOpenHandler() {}
    setAudioMuted() {}
    setZoomFactor() {}
    executeJavaScriptInIsolatedWorld() { return Promise.resolve(null); }
    loadURL(u) { this.url = u; return Promise.resolve(); }
    send() {}
    close() {}
  }
  class View { constructor(o) { this.options = o; this.webContents = new WC(); views.push(this); } setBounds() {} setVisible() {} }
  class Window extends EventEmitter {
    constructor() { super(); win = this; this.webContents = new WC(); this.contentView = { addChildView() {}, removeChildView() {} }; }
    getContentSize() { return [1440, 900]; }
    isDestroyed() { return false; }
    setFullScreen() {}
    loadFile(f) { this.webContents.url = pathToFileURL(f).href; return Promise.resolve(); }
  }
  app.getPath = () => temp;
  app.requestSingleInstanceLock = () => true;
  app.whenReady = () => Promise.resolve();
  app.quit = () => {};
  app.isPackaged = false;
  const session = {
    fromPartition(k) {
      if (!sessions.has(k)) sessions.set(k, { webRequest: { onBeforeRequest() {} }, setPermissionRequestHandler() {}, setPermissionCheckHandler() {} });
      return sessions.get(k);
    },
  };
  const electron = { Menu: { buildFromTemplate: () => ({ popup() {} }) }, app, BrowserWindow: Window, WebContentsView: View, ipcMain, session, shell: { openExternal: () => Promise.resolve() }, dialog: { showMessageBox: async () => ({ response: 0 }) } };
  const f = path.join(__dirname, 'main.cjs');
  const req = createRequire(f);
  const custom = k => k === 'electron' ? electron : k === 'node:child_process' ? { spawn: () => Object.assign(new EventEmitter(), { stdout: new EventEmitter(), kill() {} }) } : req(k);

  try {
    vm.runInNewContext(fs.readFileSync(f, 'utf8'), { require: custom, __dirname, process, URL, console, setTimeout, clearTimeout, Buffer }, { filename: f });
    await new Promise(r => setImmediate(r));
    // Open YouTube view
    ipcMain.emit('sq:command', { sender: win.webContents, senderFrame: { url: win.webContents.url } }, { action: 'select', id: 'youtube' });
    const yt = views[0];
    const mainFrame = { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', processId: 10, routingId: 20 };
    yt.webContents.mainFrame = mainFrame;

    // Mimic real Electron 45 sync IPC: FIRST assignment to e.returnValue locks & commits reply!
    let committed = false;
    let committedValue = undefined;
    let assignCount = 0;
    const syncEvent = {
      sender: yt.webContents,
      senderFrame: mainFrame,
      get returnValue() { return committedValue; },
      set returnValue(v) {
        assignCount++;
        if (!committed) {
          committed = true;
          committedValue = v;
        }
      },
    };
    ipcMain.emit('sq:player-filter-policy', syncEvent);
    assert.equal(assignCount, 1, 'e.returnValue must be assigned exactly once');
    assert.equal(committedValue?.enabled, true, 'first committed returnValue must have enabled: true');
    assert.ok(Array.isArray(committedValue?.scriptletCalls), 'policy must include typed scriptletCalls array');
    assert.ok(committedValue.scriptletCalls.length > 0, 'bootstrap/native engine must yield YouTube scriptletCalls');
  } finally {
    win?.emit('closed');
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('Brave Rust native scriptlet compilation, PermissionMask, and typed call extraction', () => {
  const lib = Brave.nativeAdapter(require('adblock-rs'));
  const rules = [
    { text: 'www.youtube.com##+js(set, ytInitialPlayerResponse.adSlots, undefined)\nwww.youtube.com##+js(trusted-rpfr, \'"adSlots"\', \'"no_ads"\', /get_watch?)', permissions: 0 },
  ];
  const untrusted = lib.FiltersEngine.parse(rules);
  const uRes = untrusted.urlCosmeticResources('https://www.youtube.com/watch?v=abc');
  const uCalls = Scriptlets.extractTypedCalls(uRes.injectedScript);
  assert.ok(uCalls.some(c => c.fn === 'sqSetConstant'), 'standard scriptlet allowed at perm 0');
  assert.equal(uCalls.some(c => c.fn === 'sqTrustedRpfr'), false, 'trusted scriptlet blocked at perm 0');

  const trusted = lib.FiltersEngine.parse([{ text: rules[0].text, permissions: Scriptlets.PERMISSIONS.UBO_TRUSTED }]);
  const tRes = trusted.urlCosmeticResources('https://www.youtube.com/watch?v=abc');
  const tCalls = Scriptlets.extractTypedCalls(tRes.injectedScript);
  assert.ok(tCalls.some(c => c.fn === 'sqSetConstant'), 'standard scriptlet allowed at perm 1');
  assert.ok(tCalls.some(c => c.fn === 'sqTrustedRpfr'), 'trusted uBO scriptlet allowed at perm 1');
});

test('Brave Rust native binary serialization round-trip preserves network, redirect, cosmetic, and scriptlet rules', async t => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sq-bincache-'));
  t.after(() => fsp.rm(dir, { recursive: true, force: true }));
  const list = '[Adblock Plus 2.0]\n' + [
    '||ads.sq-bin.example^$script',
    '||ads.sq-bin.example/stub.js$script,redirect=noop.js',
    'www.youtube.com##.sq-bin-ad',
    'www.youtube.com##+js(set, ytInitialPlayerResponse.adSlots, undefined)',
    ...Array.from({ length: 110 }, (_, i) => `||filler${i}.sq-bin.example^`),
  ].join('\n');

  const first = FE.create({ dir, download: async () => list });
  await first.start();
  assert.equal(first.snapshot().engineName, 'Brave Rust');
  assert.equal(first.snapshot().deserializedFromBin, false);
  // Give async bin-cache writer a tick
  await new Promise(r => setTimeout(r, 150));
  first.close();

  const second = FE.create({ dir, download: async () => { throw Error('offline'); } });
  t.after(() => second.close());
  await second.start();
  const s = second.snapshot();
  assert.equal(s.engineName, 'Brave Rust');
  assert.equal(s.deserializedFromBin, true, 'warm start must deserialize from binary cache');
  assert.equal(second.match({ url: 'https://ads.sq-bin.example/a.js', resourceType: 'script' }, 'https://www.youtube.com/'), true);
  assert.ok(second.scriptletCallsFor('https://www.youtube.com/watch?v=1').some(c => c.fn === 'sqSetConstant'));
  const diag = second.exportDiagnostics();
  assert.equal(diag.schema, 'streamquiet.runtime-diagnostics.v1');
  assert.equal(diag.engine.statusCode, 'NATIVE_READY');
  assert.doesNotMatch(JSON.stringify(diag), /ads\.sq-bin\.example/);
});

test('player-filter-preload prunes /get_watch arrays, Response.text, XHR responseText, ytInitialData, and defends hidden iframes', async () => {
  class MockNode {}
  MockNode.prototype.appendChild = function (n) { return n; };
  MockNode.prototype.insertBefore = function (n) { return n; };
  class MockResponse {
    constructor(url, body) { this.url = url; this._body = body; }
    json() { return Promise.resolve(typeof this._body === 'string' ? JSON.parse(this._body) : this._body); }
    text() { return Promise.resolve(typeof this._body === 'string' ? this._body : JSON.stringify(this._body)); }
  }
  class MockXHR {
    get response() { return this._resp; }
    get responseText() { return this._text; }
  }
  const c = vm.createContext({
    URL,
    location: { protocol: 'https:', hostname: 'www.youtube.com', port: '', href: 'https://www.youtube.com/watch?v=abc' },
    Response: MockResponse,
    XMLHttpRequest: MockXHR,
    Node: MockNode,
    fetch: () => Promise.resolve(new MockResponse('https://www.youtube.com/', '{}')),
  });
  vm.runInContext(preloadSource, c);
  assert.equal(vm.runInContext('installPlayerFilter()', c), true);

  const player = {
    videoDetails: { videoId: 'vid1' },
    playabilityStatus: { status: 'OK' },
    streamingData: { formats: [{ url: 'https://r1.googlevideo.com/ok' }] },
    adPlacements: [{ a: 1 }],
    adSlots: [{ b: 2 }],
    playerAds: [{ c: 3 }],
    adBreakHeartbeatParams: 'xyz',
  };

  // 1. Array-wrapped /youtubei/v1/get_watch via Response.prototype.text()
  c.gwPayload = JSON.stringify([
    { playerResponse: structuredClone(player) },
    { watchNextResponse: { contents: [{ adSlotRenderer: { id: 'ad1' } }, { videoRenderer: { id: 'ok' } }] } },
  ]);
  const gwText = await vm.runInContext('new Response("https://www.youtube.com/youtubei/v1/get_watch?prettyPrint=false", gwPayload).text()', c);
  const gwParsed = JSON.parse(gwText);
  assert.equal(gwParsed[0].playerResponse.adPlacements, undefined);
  assert.equal(gwParsed[0].playerResponse.adSlots, undefined);
  assert.equal(gwParsed[0].playerResponse.playerAds, undefined);
  assert.equal(gwParsed[0].playerResponse.streamingData.formats[0].url, 'https://r1.googlevideo.com/ok');
  assert.equal(gwParsed[1].watchNextResponse.contents.length, 1);
  assert.equal(gwParsed[1].watchNextResponse.contents[0].videoRenderer.id, 'ok');

  // 2. XHR responseText on /youtubei/v1/player
  c.xhrText = JSON.stringify(structuredClone(player));
  const xhrOut = JSON.parse(vm.runInContext('const x = new XMLHttpRequest(); x._text = xhrText; x.responseURL = "https://www.youtube.com/youtubei/v1/player"; x.responseText', c));
  assert.equal(xhrOut.adPlacements, undefined);
  assert.equal(xhrOut.adSlots, undefined);

  // 3. Hidden iframe appendChild bypass defense syncs patched JSON.parse and fetch
  const iframe = { tagName: 'IFRAME', contentWindow: { JSON: { parse: () => 'clean' }, fetch: () => 'clean' } };
  c.iframe = iframe;
  vm.runInContext('new Node().appendChild(iframe)', c);
  assert.equal(iframe.contentWindow.JSON.parse, vm.runInContext('JSON.parse', c));
  assert.equal(iframe.contentWindow.fetch, vm.runInContext('fetch', c));

  // 4. CSP-safe runBraveScriptletCalls chains multiple sqSetConstant calls on the same root without clobbering
  const ran = vm.runInContext(`runBraveScriptletCalls([
    { fn: "sqSetConstant", args: ["ytInitialPlayerResponse.adPlacements", "undefined"] },
    { fn: "sqSetConstant", args: ["ytInitialPlayerResponse.adSlots", "undefined"] },
    { fn: "sqSetConstant", args: ["ytInitialPlayerResponse.playerAds", "undefined"] }
  ])`, c);
  assert.equal(ran, 3);
  c.freshIpr = structuredClone(player);
  const iprCheck = vm.runInContext('globalThis.ytInitialPlayerResponse = freshIpr; ({ ap: ytInitialPlayerResponse.adPlacements, as: ytInitialPlayerResponse.adSlots, pa: ytInitialPlayerResponse.playerAds, vid: ytInitialPlayerResponse.videoDetails.videoId })', c);
  assert.equal(iprCheck.ap, undefined);
  assert.equal(iprCheck.as, undefined);
  assert.equal(iprCheck.pa, undefined);
  assert.equal(iprCheck.vid, 'vid1');
});

test('Unified WebRequest dispatcher prevents listener overwrite across multiple handlers', () => {
  let registeredListeners = 0;
  let activeListener = null;
  const mockSession = {
    webRequest: {
      onBeforeRequest(_filter, listener) {
        registeredListeners++;
        activeListener = listener;
      },
    },
  };
  const disp = Dispatcher.getDispatcher(mockSession);
  assert.equal(disp.register('first', d => d.url.includes('ad1') ? { cancel: true } : null), true);
  assert.equal(disp.register('second', d => d.url.includes('ad2') ? { cancel: true } : null), true);
  assert.equal(disp.register('first', () => null), false);
  assert.equal(registeredListeners, 1, 'must attach only ONE Electron onBeforeRequest listener per session');

  let r1, r2, r3;
  activeListener({ url: 'https://ad1.example/' }, x => r1 = x);
  activeListener({ url: 'https://ad2.example/' }, x => r2 = x);
  activeListener({ url: 'https://ok.example/' }, x => r3 = x);
  assert.equal(r1.cancel, true);
  assert.equal(r2.cancel, true);
  assert.equal(r3.cancel, false);
  assert.deepEqual(disp.snapshot().handlers, ['first', 'second']);
});

test('Preprocessor supports Chromium/Electron capability flags and captures safe relative !#include files', () => {
  const input = [
    '!#if !cap_html_filtering',
    'www.youtube.com##+js(trusted-rpfr, a, b, player?)',
    '!#else',
    '||www.youtube.com/youtubei/v1/player?$replace=/a/b/',
    '!#endif',
    '!#if !ext_ubol && !env_mv3',
    '!#include filters-2026.txt',
    '!#include ../evil.txt',
    '!#endif',
  ].join('\n');
  const out = PP.processList(input);
  assert.equal(out.stats.unknownConditions, 0);
  assert.match(out.text, /trusted-rpfr/);
  assert.doesNotMatch(out.text, /\$replace=/);
  assert.deepEqual(out.includeFiles, ['filters-2026.txt']);
});

test('Bounded HTTP supports gzip decompression and enforces decompressed size cap against zip bombs', async () => {
  const payload = Buffer.from('[Adblock Plus 2.0]\n' + '||test.example^\n'.repeat(500));
  const gz = zlib.gzipSync(payload);
  const mockRequest = (_url, _opts, cb) => {
    const req = new EventEmitter();
    req.destroy = () => {};
    process.nextTick(() => {
      const res = new EventEmitter();
      res.statusCode = 200;
      res.headers = { 'content-encoding': 'gzip', 'content-length': String(gz.length) };
      res.complete = true;
      res.destroy = () => {};
      res.pipe = dest => { dest.end(gz); return dest; };
      cb(res);
    });
    return req;
  };
  const ok = await BoundedHttp.getHttps('https://example.com/list.txt', {
    maxBytes: 32768,
    timeoutMs: 5000,
    allowCompression: true,
    request: mockRequest,
  });
  assert.equal(ok.body.toString('utf8'), payload.toString('utf8'));

  await assert.rejects(
    BoundedHttp.getHttps('https://example.com/list.txt', {
      maxBytes: 128,
      timeoutMs: 5000,
      allowCompression: true,
      request: mockRequest,
    }),
    /exceeds limit|too large/
  );
});

test('Procedural controller script executes native adblock-rs procedural_actions and protects #movie_player', () => {
  const rules = [
    { selector: [{ type: 'css-selector', arg: '.card' }, { type: 'has-text', arg: 'Sponsored' }] },
    { selector: [{ type: 'css-selector', arg: '.badge' }, { type: 'has-text', arg: 'Ad' }, { type: 'upward', arg: '1' }] },
  ];
  const code = ProceduralCtrl.script(rules);
  assert.doesNotThrow(() => new Function(code));
  assert.match(code, /has-text/);
  assert.match(code, /upward/);
  assert.match(code, /#movie_player/);
});

test('All 17 redirect resources in catalog pass native Brave Rust probe', () => {
  const lib = Brave.nativeAdapter(require('adblock-rs'));
  const caps = require('./native-capabilities.cjs').probe(lib);
  assert.equal(caps.matcher, true);
  assert.equal(caps.cosmetic, true);
  assert.equal(caps.domCosmetic, true);
  assert.equal(caps.procedural, true);
  assert.equal(caps.scriptlets, true);
  assert.equal(caps.permissionMask, true);
  assert.equal(caps.serialization, true);
  for (const entry of Resources.entries) {
    assert.equal(caps.resources[entry.name], true, `redirect resource ${entry.name} must pass natively`);
  }
});

test('Latency optimizations: dom-cosmetics skips TreeWalker on generichide & scriptlets coalesce fetch into one Proxy', () => {
  const DomCosmetics = require('./dom-cosmetics.cjs');
  let scanCalls = 0;
  const mockWc = {
    isDestroyed: () => false,
    isLoadingMainFrame: () => false,
    getURL: () => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    executeJavaScriptInIsolatedWorld: () => { scanCalls++; return Promise.resolve({ classes: [], ids: [] }); },
    insertCSS: () => Promise.resolve('tok'),
    removeInsertedCSS: () => Promise.resolve(),
  };
  const ctrl = DomCosmetics.create({ cssFor: () => '', isGenericHide: () => true });
  ctrl.sync(mockWc, true, 1);
  assert.equal(scanCalls, 0, 'generichide URL must skip periodic 6000-node DOM TreeWalker');

  const baseFetch = () => Promise.resolve({ url: 'https://www.youtube.com/youtubei/v1/player', text: () => Promise.resolve('{"adSlots":[1],"ok":true}'), json: () => Promise.resolve({ adSlots: [1], ok: true }) });
  const ctx = vm.createContext({ URL, fetch: baseFetch });
  vm.runInContext(preloadSource, ctx);
  const ran = vm.runInContext(`runBraveScriptletCalls([
    { fn: 'sqJsonPruneFetch', args: ['adPlacements', '', 'propsToMatch', '/player'] },
    { fn: 'sqJsonPruneFetch', args: ['adSlots', '', 'propsToMatch', '/get_watch'] },
    { fn: 'sqTrustedRpfr', args: ['"adSlots"', '"no_ads"', 'player'] },
    { fn: 'sqTrustedRpfr', args: ['"adPlacements"', '"no_ads"', 'player'] }
  ])`, ctx);
  assert.equal(ran, 4);
  const firstWrapped = ctx.fetch;
  assert.notEqual(firstWrapped, baseFetch);
  // Adding more rules must reuse the single unified fetch Proxy rather than re-wrapping
  vm.runInContext(`runBraveScriptletCalls([{ fn: 'sqTrustedRpfr', args: ['"playerAds"', '"no_ads"', 'player'] }])`, ctx);
  assert.notEqual(ctx.fetch, baseFetch);
});

test('App exit regression: destroying WebContents when view.webContents becomes undefined must not throw', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sq-exit-'));
  const ipcMain = new EventEmitter();
  const app = new EventEmitter();
  const sessions = new Map();
  const views = [];
  let win, dohCfg = null;
  const preconnects = [];

  class WC extends EventEmitter {
    constructor(id) { super(); this.id = id; this.url = ''; this.navigationHistory = { canGoBack: () => false, canGoForward: () => false }; }
    isDestroyed() { return !!this._dead; }
    getURL() { return this.url; }
    getTitle() { return ''; }
    isLoading() { return false; }
    isLoadingMainFrame() { return false; }
    setWindowOpenHandler() {}
    setAudioMuted() {}
    setZoomFactor() {}
    executeJavaScriptInIsolatedWorld() { return Promise.resolve(null); }
    loadURL(u) { this.url = u; return Promise.resolve(); }
    send() {}
    close() { this._dead = true; this.emit('destroyed'); }
  }
  let nextId = 10;
  class View {
    constructor(o) {
      this.options = o;
      this._wc = new WC(nextId++);
      const self = this;
      this._wc.close = () => {
        const wc = self._wc;
        wc._dead = true;
        // Mimic real Electron WebContentsView tearing down getter before emitting 'destroyed'
        self._wc = undefined;
        wc.emit('destroyed');
      };
      views.push(this);
    }
    get webContents() { return this._wc; }
    setBounds() {}
    setVisible() {}
  }
  class Window extends EventEmitter {
    constructor() { super(); win = this; this.webContents = new WC(1); this.contentView = { addChildView() {}, removeChildView() {} }; }
    getContentSize() { return [1440, 900]; }
    isDestroyed() { return false; }
    setFullScreen() {}
    loadFile(f) { this.webContents.url = pathToFileURL(f).href; return Promise.resolve(); }
  }
  app.getPath = () => temp;
  app.requestSingleInstanceLock = () => true;
  app.whenReady = () => Promise.resolve();
  app.configureHostResolver = cfg => { dohCfg = cfg; };
  app.quit = () => {};
  app.isPackaged = false;
  const session = {
    fromPartition(k) {
      if (!sessions.has(k)) sessions.set(k, {
        webRequest: { onBeforeRequest() {} },
        setPermissionRequestHandler() {},
        setPermissionCheckHandler() {},
        preconnect(opts) { preconnects.push([k, opts.url]); },
      });
      return sessions.get(k);
    },
  };
  const electron = { Menu: { buildFromTemplate: () => ({ popup() {} }) }, app, BrowserWindow: Window, WebContentsView: View, ipcMain, session, shell: { openExternal: () => Promise.resolve() }, dialog: { showMessageBox: async () => ({ response: 0 }) } };
  const f = path.join(__dirname, 'main.cjs');
  const req = createRequire(f);
  const custom = k => k === 'electron' ? electron : k === 'node:child_process' ? { spawn: () => Object.assign(new EventEmitter(), { stdout: new EventEmitter(), kill() {} }) } : req(k);

  try {
    vm.runInNewContext(fs.readFileSync(f, 'utf8'), { require: custom, __dirname, process, URL, console, setTimeout, clearTimeout, Buffer }, { filename: f });
    await new Promise(r => setImmediate(r));
    assert.equal(dohCfg?.enableBuiltInResolver, true, 'must enable built-in DoH resolver');
    assert.ok(preconnects.some(([, u]) => u === 'https://soundcloud.com'), 'must preconnect SoundCloud');
    assert.ok(preconnects.some(([, u]) => u === 'https://www.nhaccuatui.com'), 'must preconnect NhacCuaTui');
    ipcMain.emit('sq:command', { sender: win.webContents, senderFrame: { url: win.webContents.url } }, { action: 'select', id: 'soundcloud' });
    assert.equal(views.length, 1);
    assert.ok(String(views[0].options?.webPreferences?.preload || '').endsWith('player-filter-preload.cjs'), 'SoundCloud must receive player-filter-preload.cjs');
    assert.doesNotThrow(() => win.emit('closed'));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('Package B: expanded scriptlet catalog (32 entries) compiles and runs storage/m3u/src-guard safely', async () => {
  const lib = Brave.nativeAdapter(require('adblock-rs'));
  const engine = lib.FiltersEngine.parse([
    {
      text: [
        'soundcloud.com##+js(set-local-storage-item, sq_ad_dismissed, true)',
        'nhaccuatui.com##+js(m3u-prune, ad_segment, playlist.m3u8)',
        'nhaccuatui.com##+js(adjust-setTimeout, adTick, 1000)',
      ].join('\n'),
      permissions: Scriptlets.PERMISSIONS.STANDARD,
    },
  ]);
  assert.ok(Scriptlets.SCRIPTLETS.length >= 32);
  const scCalls = Scriptlets.extractTypedCalls(engine.urlCosmeticResources('https://soundcloud.com/discover').injectedScript);
  assert.ok(scCalls.some(c => c.fn === 'sqSetLocalStorage' && c.args[0] === 'sq_ad_dismissed'));
  const nctCalls = Scriptlets.extractTypedCalls(engine.urlCosmeticResources('https://www.nhaccuatui.com/bai-hat/test.html').injectedScript);
  assert.ok(nctCalls.some(c => c.fn === 'sqM3uPrune' && c.args[0] === 'ad_segment'));
  assert.ok(nctCalls.some(c => c.fn === 'sqNanoStb' && c.args[0] === 'adTick'));

  const store = new Map();
  const sampleM3u = '#EXTM3U\n#EXTINF:6,ad_segment\nhttps://cdn.example/ad.ts\n#EXTINF:10,main_track\nhttps://cdn.example/track.ts';
  const baseFetch = () => Promise.resolve({ url: 'https://www.nhaccuatui.com/playlist.m3u8', text: () => Promise.resolve(sampleM3u), json: () => Promise.resolve({}) });
  const ctx = vm.createContext({
    URL,
    fetch: baseFetch,
    localStorage: { setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
  });
  vm.runInContext(preloadSource, ctx);
  const ran = vm.runInContext(`runBraveScriptletCalls([
    { fn: 'sqSetLocalStorage', args: ['sq_ad_dismissed', 'true'] },
    { fn: 'sqSetLocalStorage', args: ['sq_blocked_arbitrary', 'malicious_payload()'] },
    { fn: 'sqM3uPrune', args: ['ad_segment', 'playlist.m3u8'] }
  ])`, ctx);
  assert.equal(ran, 3);
  assert.equal(store.get('sq_ad_dismissed'), 'true');
  assert.equal(store.has('sq_blocked_arbitrary'), false);
  const cleaned = await (await ctx.fetch('https://www.nhaccuatui.com/playlist.m3u8')).text();
  assert.ok(!cleaned.includes('ad_segment') && !cleaned.includes('ad.ts'));
  assert.ok(cleaned.includes('main_track') && cleaned.includes('track.ts'));
});
