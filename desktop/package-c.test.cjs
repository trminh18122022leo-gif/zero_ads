'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createRequire } = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const DeArrow = require('./dearrow.cjs');
const AudioOnly = require('./audio-only.cjs');
const DiscordRpc = require('./discord-rpc.cjs');
const RecapTracker = require('./recap-tracker.cjs');
const Policy = require('./policy.cjs');

test('dearrow prefix, response parsing, lookup cache and controller', async () => {
  assert.equal(DeArrow.prefix('dQw4w9WgXcQ').length, 4);
  assert.match(DeArrow.prefix('dQw4w9WgXcQ'), /^[0-9a-f]{4}$/);
  assert.throws(() => DeArrow.prefix('bad'));

  const parsed = DeArrow.parse({
    dQw4w9WgXcQ: {
      titles: [
        { title: 'Low votes', votes: 1, locked: false, original: false },
        { title: 'Clean Community Title\nLine', votes: 5, locked: true, original: false },
        { title: 'Negative votes', votes: -3, locked: false, original: false },
      ],
    },
  }, 'dQw4w9WgXcQ');
  assert.equal(parsed, 'Clean Community Title Line');

  // Original title flag should not replace
  assert.equal(DeArrow.parse({
    dQw4w9WgXcQ: { titles: [{ title: 'Original', votes: 9, locked: true, original: true }] },
  }, 'dQw4w9WgXcQ'), null);

  let fetches = 0;
  const lookup = DeArrow.createLookup(async url => {
    fetches++;
    assert.match(url, new RegExp('/api/branding/' + DeArrow.prefix('dQw4w9WgXcQ') + '$'));
    return new Response(JSON.stringify({
      dQw4w9WgXcQ: { titles: [{ title: 'Better Title', votes: 2, locked: false, original: false }] },
    }), { status: 200 });
  });
  const calls = [];
  const wc = {
    isDestroyed: () => false,
    getURL: () => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    executeJavaScriptInIsolatedWorld: (world, scripts) => {
      calls.push({ world, code: scripts[0].code });
      return Promise.resolve({ state: 'ready' });
    },
  };
  const ctrl = DeArrow.createController(lookup);
  const st = await ctrl.apply(wc, true);
  assert.equal(st, 'Đã chuẩn hóa tiêu đề');
  assert.equal(fetches, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].world, DeArrow.WORLD_ID);
  assert.match(calls[0].code, /Better Title/);

  // Cache hit on same video ID
  assert.equal(await lookup('dQw4w9WgXcQ'), 'Better Title');
  assert.equal(fetches, 1);

  ctrl.disable(wc);
  assert.equal(calls.length, 2);
});

test('audio-only focus mode scopes strictly to HTTPS YouTube and cleans up CSS', async () => {
  assert.equal(AudioOnly.isYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(AudioOnly.isYouTubeUrl('https://soundcloud.com/a/b'), false);
  assert.equal(AudioOnly.isYouTubeUrl('http://127.0.0.1:8080/session/abc'), false);

  let inserted = 0, removed = 0;
  const wc = {
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    isDestroyed: () => false,
    getURL() { return this.url; },
    async insertCSS(css) {
      assert.match(css, /opacity:\s*0\.01/);
      inserted++;
      return 'css-key-1';
    },
    async removeInsertedCSS(key) {
      assert.equal(key, 'css-key-1');
      removed++;
    },
  };
  const ctrl = AudioOnly.createController();
  assert.equal(await ctrl.apply(wc, false), false);
  assert.equal(inserted, 0);

  assert.equal(await ctrl.apply(wc, true), true);
  assert.equal(inserted, 1);
  assert.equal(ctrl.has(wc), true);

  // Idempotent while active
  assert.equal(await ctrl.apply(wc, true), true);
  assert.equal(inserted, 1);

  assert.equal(await ctrl.apply(wc, false), false);
  assert.equal(removed, 1);
  assert.equal(ctrl.has(wc), false);
});

test('discord-rpc frame codec, privacy sanitization, and safe opt-in IPC lifecycle', () => {
  const buf = DiscordRpc.encodeFrame(DiscordRpc.OP_HANDSHAKE, { v: 1, client_id: '123' });
  const dec = DiscordRpc.decodeFrame(buf);
  assert.equal(dec.op, DiscordRpc.OP_HANDSHAKE);
  assert.deepEqual(dec.data, { v: 1, client_id: '123' });

  const act = DiscordRpc.buildActivity({
    service: 'music',
    title: 'Midnight Jazz https://music.youtube.com/watch?v=secret12345 - YouTube Music',
    since: 1700000000,
  });
  assert.equal(act.details, 'YouTube Music');
  assert.equal(act.state, 'Midnight Jazz');
  assert.ok(!act.state.includes('http'));

  const written = [];
  class FakeSocket extends EventEmitter {
    constructor() { super(); this.destroyed = false; }
    setTimeout() {}
    write(chunk) { written.push(DiscordRpc.decodeFrame(chunk)); }
    destroy() { this.destroyed = true; }
  }
  let sock = null;
  const client = DiscordRpc.createClient({
    clientId: '999',
    connector: () => {
      sock = new FakeSocket();
      queueMicrotask(() => sock.emit('connect'));
      return sock;
    },
  });

  // Default OFF: update does not connect
  assert.equal(client.isEnabled(), false);
  client.update({ service: 'youtube', title: 'Test Video' });
  assert.equal(sock, null);

  // Enable -> handshake sent -> READY -> activity sent
  client.setEnabled(true);
  return new Promise(resolve => {
    setTimeout(() => {
      assert.ok(sock);
      assert.equal(written.length, 1);
      assert.equal(written[0].op, DiscordRpc.OP_HANDSHAKE);
      sock.emit('data', DiscordRpc.encodeFrame(DiscordRpc.OP_FRAME, { evt: 'READY', data: {} }));
      assert.equal(client.isConnected(), true);
      assert.equal(written.length, 2);
      assert.equal(written[1].data.cmd, 'SET_ACTIVITY');
      assert.equal(written[1].data.args.activity.state, 'Test Video');
      client.dispose();
      assert.equal(client.isConnected(), false);
      resolve();
    }, 10);
  });
});

test('policy mini-player layout & main.cjs opt-in defaults + mini/palette commands', async () => {
  const mini = Policy.layout(440, 310, false, 'youtube', 0.85, false, false, true);
  assert.equal(mini.x, Math.ceil(6 * 0.85));
  assert.equal(mini.y, Math.ceil(44 * 0.85));
  assert.ok(mini.width > 400 && mini.height > 250);

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sqpkgc-'));
  const ipcMain = new EventEmitter();
  const app = new EventEmitter();
  const sessions = new Map();
  const all = [];
  const registeredShortcuts = [];
  let win, p;
  const local = 'http://127.0.0.1:8766/session/' + 'y'.repeat(43);

  class WC extends EventEmitter {
    constructor() {
      super();
      this.url = '';
      this.messages = [];
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false };
    }
    isDestroyed() { return !!this.closed; }
    getURL() { return this.url; }
    getTitle() { return 'StreamQuiet Test'; }
    isLoading() { return false; }
    isLoadingMainFrame() { return false; }
    setWindowOpenHandler() {}
    setAudioMuted() {}
    setZoomFactor() {}
    insertCSS() { return Promise.resolve('k1'); }
    removeInsertedCSS() { return Promise.resolve(); }
    executeJavaScriptInIsolatedWorld() { return Promise.resolve(1); }
    loadURL(u) { this.url = u; this.emit('did-finish-load'); return Promise.resolve(); }
    send(...a) { this.messages.push(a); }
    close() { this.closed = true; }
    focus() {}
  }
  class View {
    constructor(o) { this.options = o; this.webContents = new WC(); all.push(this); }
    setBounds(b) { this.bounds = b; }
    setVisible(v) { this.visible = v; }
  }
  class Window extends EventEmitter {
    constructor() {
      super();
      win = this;
      this.webContents = new WC();
      this.bounds = { x: 100, y: 80, width: 1440, height: 900 };
      this.alwaysOnTop = false;
      this.minSize = [720, 520];
      this.contentView = { addChildView: () => {}, removeChildView: () => {} };
    }
    getBounds() { return { ...this.bounds }; }
    setBounds(b) { this.bounds = { ...b }; }
    setMinimumSize(w, h) { this.minSize = [w, h]; }
    setAlwaysOnTop(v) { this.alwaysOnTop = !!v; }
    getContentSize() { return [this.bounds.width, this.bounds.height]; }
    isDestroyed() { return false; }
    setFullScreen() {}
    loadFile(f) { this.webContents.url = pathToFileURL(f).href; this.webContents.emit('did-finish-load'); return Promise.resolve(); }
  }

  app.getPath = () => temp;
  app.requestSingleInstanceLock = () => true;
  app.whenReady = () => Promise.resolve();
  app.quit = () => {};
  app.isPackaged = false;

  const session = {
    fromPartition(k) {
      if (!sessions.has(k)) {
        sessions.set(k, {
          webRequest: { onBeforeRequest: () => {} },
          setPermissionRequestHandler: () => {},
          setPermissionCheckHandler: () => {},
        });
      }
      return sessions.get(k);
    },
  };
  const globalShortcut = {
    register(k) { registeredShortcuts.push(k); },
    unregister() {},
    unregisterAll() { registeredShortcuts.length = 0; },
  };
  const electron = {
    Menu: { buildFromTemplate: () => ({ popup() {} }) },
    app,
    BrowserWindow: Window,
    WebContentsView: View,
    ipcMain,
    session,
    globalShortcut,
    shell: { openExternal: () => Promise.resolve() },
    dialog: { showMessageBox: async () => ({ response: 0 }) },
  };
  function spawn() {
    p = new EventEmitter();
    p.stdout = new EventEmitter();
    p.kill = () => {};
    return p;
  }

  const f = path.join(__dirname, 'main.cjs');
  const req = createRequire(f);
  const custom = k => (k === 'electron' ? electron : k === 'node:child_process' ? { spawn } : req(k));

  try {
    vm.runInNewContext(fs.readFileSync(f, 'utf8'), { require: custom, __dirname, process, URL, console, setTimeout, clearTimeout, Buffer }, { filename: f });
    await new Promise(r => setImmediate(r));

    // Verify opt-in defaults: global media keys NOT stolen by default!
    assert.equal(registeredShortcuts.length, 0);
    const lastStatus = () => win.webContents.messages.filter(m => m[0] === 'sq:status').at(-1)?.[1];
    assert.equal(lastStatus().globalMediaKeysEnabled, false);
    assert.equal(lastStatus().dearrowEnabled, false);
    assert.equal(lastStatus().audioOnlyEnabled, false);
    assert.equal(lastStatus().discordRpcEnabled, false);
    assert.equal(lastStatus().miniMode, false);

    p.stdout.emit('data', Buffer.from(local + '\n'));
    const hub = all[0];
    assert.equal(hub.visible, true);

    const cmd = msg => ipcMain.emit('sq:command', { sender: win.webContents, senderFrame: { url: win.webContents.url } }, msg);

    // Command Palette open hides child view cleanly so Z-order is never occluded
    cmd({ action: 'palette', open: true });
    assert.equal(hub.visible, false);
    cmd({ action: 'palette', open: false });
    assert.equal(hub.visible, true);

    // Mini-Player mode shrinks to 440x310 floating & restores exact previous bounds on exit
    cmd({ action: 'toggleMini' });
    assert.equal(lastStatus().miniMode, true);
    assert.equal(win.alwaysOnTop, true);
    assert.equal(win.bounds.width, 440);
    assert.equal(win.bounds.height, 310);

    cmd({ action: 'toggleMini' });
    assert.equal(lastStatus().miniMode, false);
    assert.equal(win.alwaysOnTop, false);
    assert.deepEqual(win.bounds, { x: 100, y: 80, width: 1440, height: 900 });

    // Opt-in global media keys registers only when explicitly enabled
    cmd({ action: 'globalMediaKeys', enabled: true });
    assert.equal(lastStatus().globalMediaKeysEnabled, true);
    assert.equal(registeredShortcuts.length, 3);
  } finally {
    win?.emit('closed');
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('recap-tracker canonicalizes URLs, ignores paused/muted/hub and emits active playback ticks', async () => {
  assert.equal(
    RecapTracker.canonicalUrl('youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RD&pp=tracking'),
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
  );
  assert.equal(RecapTracker.canonicalUrl('youtube', 'https://evil.example/watch?v=dQw4w9WgXcQ'), null);

  const sample = RecapTracker.sanitizeSample('music', {
    playing: true,
    title: 'Nocturne - YouTube Music',
    creator: 'Chopin',
    kind: 'audio',
    url: 'https://music.youtube.com/watch?v=abcdefghijk&si=xyz',
  }, 15);
  assert.deepEqual(sample, {
    service: 'music',
    url: 'https://music.youtube.com/watch?v=abcdefghijk',
    title: 'Nocturne',
    creator: 'Chopin',
    kind: 'audio',
    seconds: 15,
  });

  const ticks = [];
  let active = 'youtube';
  let muted = false;
  const wc = {
    isDestroyed: () => false,
    isAudioMuted: () => muted,
    executeJavaScriptInIsolatedWorld: async (world) => {
      assert.equal(world, RecapTracker.WORLD_ID);
      return { playing: true, title: 'Live Session - YouTube', creator: 'Acoustic Lab', kind: 'video', url: 'https://www.youtube.com/watch?v=zzzzzzzzzzz' };
    },
  };
  const tracker = RecapTracker.createTracker({
    getActive: () => active,
    getWebContents: () => wc,
    onTick: s => ticks.push(s),
    intervalMs: 15000,
  });

  await tracker.probeOnce();
  assert.equal(ticks.length, 1);
  assert.equal(ticks[0].creator, 'Acoustic Lab');

  // Muted view is ignored
  muted = true;
  await tracker.probeOnce();
  assert.equal(ticks.length, 1);

  // Hub view is ignored
  muted = false;
  active = 'hub';
  await tracker.probeOnce();
  assert.equal(ticks.length, 1);
});
