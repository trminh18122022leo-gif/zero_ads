'use strict';
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const OP_HANDSHAKE = 0;
const OP_FRAME = 1;
const OP_CLOSE = 2;
const OP_PING = 3;
const OP_PONG = 4;

// Public Discord application ID override via SQ_DISCORD_CLIENT_ID if user configures their own app.
const DEFAULT_CLIENT_ID = process.env.SQ_DISCORD_CLIENT_ID || '1289456120491745280';

const SERVICE_NAMES = {
  hub: 'StreamQuiet Hub',
  youtube: 'YouTube',
  music: 'YouTube Music',
  soundcloud: 'SoundCloud',
  nhaccuatui: 'NhacCuaTui',
};

function encodeFrame(op, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

function decodeFrame(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8) return null;
  const op = buf.readInt32LE(0);
  const len = buf.readInt32LE(4);
  if (len < 0 || len > 1024 * 1024 || buf.length < 8 + len) return null;
  const data = JSON.parse(buf.subarray(8, 8 + len).toString('utf8'));
  return { op, len, data, rest: buf.subarray(8 + len) };
}

function sanitizeLabel(raw, maxLen = 120) {
  let s = String(raw || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s*[-–—|]\s*(YouTube Music|YouTube|SoundCloud|NhacCuaTui|StreamQuiet)\s*$/i, '')
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > maxLen) s = s.slice(0, maxLen - 1) + '…';
  return s;
}

function buildActivity({ service = 'hub', title = '', since = Math.floor(Date.now() / 1000) } = {}) {
  const details = SERVICE_NAMES[service] || 'StreamQuiet';
  const state = sanitizeLabel(title) || 'Đang phát trên StreamQuiet';
  return {
    details,
    state,
    timestamps: { start: since },
    instance: false,
  };
}

function pipePaths(platform = process.platform, env = process.env) {
  const paths = [];
  if (platform === 'win32') {
    for (let i = 0; i < 10; i++) paths.push(`\\\\?\\pipe\\discord-ipc-${i}`);
    return paths;
  }
  const base = env.XDG_RUNTIME_DIR || env.TMPDIR || env.TMP || env.TEMP || os.tmpdir();
  for (let i = 0; i < 10; i++) paths.push(path.join(base, `discord-ipc-${i}`));
  return paths;
}

function createClient({ clientId = DEFAULT_CLIENT_ID, connector = net.createConnection, now = Date.now } = {}) {
  let enabled = false;
  let socket = null;
  let ready = false;
  let connecting = false;
  let nextRetryAt = 0;
  let lastPayload = null;
  let rx = Buffer.alloc(0);

  function closeSocket() {
    ready = false;
    connecting = false;
    rx = Buffer.alloc(0);
    if (!socket) return;
    const s = socket;
    socket = null;
    try { s.removeAllListeners(); } catch {}
    try { s.destroy(); } catch {}
  }

  function sendFrame(op, payload) {
    if (!socket || socket.destroyed) return false;
    try {
      socket.write(encodeFrame(op, payload));
      return true;
    } catch {
      closeSocket();
      return false;
    }
  }

  function flushActivity() {
    if (!enabled || !ready || !lastPayload) return;
    sendFrame(OP_FRAME, {
      cmd: 'SET_ACTIVITY',
      args: { pid: process.pid, activity: buildActivity(lastPayload) },
      nonce: crypto.randomUUID(),
    });
  }

  function tryConnect(idx = 0, candidates = pipePaths()) {
    if (!enabled || ready || connecting || now() < nextRetryAt) return;
    if (idx >= candidates.length) {
      connecting = false;
      nextRetryAt = now() + 30000;
      return;
    }
    connecting = true;
    let s;
    try {
      s = connector(candidates[idx]);
    } catch {
      connecting = false;
      tryConnect(idx + 1, candidates);
      return;
    }
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      connecting = false;
      try { s.removeAllListeners(); s.destroy(); } catch {}
      tryConnect(idx + 1, candidates);
    };
    s.setTimeout?.(1500, fail);
    s.once('error', fail);
    s.once('connect', () => {
      if (!enabled) {
        try { s.destroy(); } catch {}
        connecting = false;
        return;
      }
      settled = true;
      s.setTimeout?.(0);
      socket = s;
      connecting = false;
      s.on('error', () => { closeSocket(); nextRetryAt = now() + 30000; });
      s.on('close', () => { closeSocket(); });
      s.on('data', chunk => {
        rx = Buffer.concat([rx, chunk]);
        while (rx.length >= 8) {
          let frame;
          try { frame = decodeFrame(rx); } catch { closeSocket(); return; }
          if (!frame) break;
          rx = frame.rest;
          if (frame.op === OP_PING) sendFrame(OP_PONG, frame.data || {});
          if (frame.op === OP_CLOSE) { closeSocket(); return; }
          if (frame.op === OP_FRAME && frame.data?.evt === 'READY') {
            ready = true;
            flushActivity();
          }
        }
      });
      sendFrame(OP_HANDSHAKE, { v: 1, client_id: String(clientId) });
    });
  }

  return {
    isEnabled: () => enabled,
    isConnected: () => ready,
    setEnabled(next) {
      enabled = Boolean(next);
      if (!enabled) {
        if (ready) {
          sendFrame(OP_FRAME, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: null }, nonce: crypto.randomUUID() });
        }
        closeSocket();
        return;
      }
      nextRetryAt = 0;
      tryConnect();
    },
    update(info) {
      lastPayload = info ? { service: info.service, title: info.title, since: info.since || Math.floor(now() / 1000) } : null;
      if (!enabled) return;
      if (ready) {
        flushActivity();
      } else {
        tryConnect();
      }
    },
    dispose() {
      enabled = false;
      lastPayload = null;
      closeSocket();
    },
  };
}

module.exports = {
  OP_HANDSHAKE,
  OP_FRAME,
  OP_CLOSE,
  encodeFrame,
  decodeFrame,
  sanitizeLabel,
  buildActivity,
  pipePaths,
  createClient,
};
