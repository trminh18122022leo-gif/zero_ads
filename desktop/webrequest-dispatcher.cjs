'use strict';
// Unified Electron WebRequest dispatcher per session partition.
// Electron only invokes the LAST registered listener for each webRequest event on a Session.
// Routing all onBeforeRequest consumers through this single dispatcher guarantees no module
// can silently overwrite or disable content filtering.

const sessions = new WeakMap();

function getDispatcher(ses) {
  let state = sessions.get(ses);
  if (state) return state;

  const handlers = new Map();
  let attached = false;
  let totalCalls = 0;
  let errorCount = 0;

  function ensureAttached() {
    if (attached || !ses?.webRequest || typeof ses.webRequest.onBeforeRequest !== 'function') return;
    attached = true;
    ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
      totalCalls++;
      let decision = { cancel: false };
      for (const entry of handlers.values()) {
        try {
          const out = entry.fn(details);
          if (!out || typeof out !== 'object') continue;
          if (out.cancel === true) {
            decision = { cancel: true };
            break;
          }
          if (typeof out.redirectURL === 'string' && out.redirectURL) {
            decision = { cancel: false, redirectURL: out.redirectURL };
            break;
          }
        } catch {
          errorCount++;
        }
      }
      callback(decision);
    });
  }

  state = {
    register(id, fn) {
      if (typeof id !== 'string' || !id || typeof fn !== 'function') throw Error('Invalid webRequest handler');
      if (handlers.has(id)) return false;
      handlers.set(id, { id, fn });
      ensureAttached();
      return true;
    },
    unregister(id) {
      return handlers.delete(id);
    },
    has(id) {
      return handlers.has(id);
    },
    snapshot() {
      return {
        attached,
        handlers: [...handlers.keys()],
        totalCalls,
        errorCount,
      };
    },
  };

  sessions.set(ses, state);
  return state;
}

module.exports = { getDispatcher };
