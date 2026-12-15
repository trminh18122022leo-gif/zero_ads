'use strict';
// Network filter controller backed by unified WebRequest dispatcher + Brave Rust engine.
// Deliberately preserves media CDN streams, mainFrame navigation, and auth/DRM hosts.
const { protectedRequest } = require('./filter-engine.cjs');
const { getDispatcher } = require('./webrequest-dispatcher.cjs');
const Resources = require('./content-resources.cjs');

const rules = Object.freeze({
  youtube: Object.freeze(['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com', 'pagead.l.google.com']),
  soundcloud: Object.freeze(['promoted.soundcloud.com', 'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com', 'ads.pubmatic.com']),
  nhaccuatui: Object.freeze(['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com', 'admicro.vn', 'adtima.vn', 'eclick.vn', 'ants.vn', 'vads.vn', 'ambientdigitalgroup.com']),
  spotify: Object.freeze(['ads.spotify.com', 'adservice.spotify.com', 'adstudio.spotify.com', 'ads-fa.spotify.com']),
});

const defaults = () => ({ youtube: true, soundcloud: true, nhaccuatui: true, spotify: true });
function matchHost(host, domain) { return host === domain || host.endsWith('.' + domain); }

function classify(service, details) {
  if (!details || details.resourceType === 'mainFrame') return null;
  try {
    const u = new URL(details.url);
    if (!['https:', 'http:'].includes(u.protocol)) return null;
    return (rules[service] || []).find(domain => matchHost(u.hostname, domain)) || null;
  } catch {
    return null;
  }
}

function normalize(raw) {
  const d = defaults();
  for (const k of Object.keys(d)) if (typeof raw?.[k] === 'boolean') d[k] = raw[k];
  return d;
}

function createController(initial, onChange = () => {}, options = {}) {
  const enabled = normalize(initial);
  const counts = { youtube: 0, soundcloud: 0, nhaccuatui: 0, spotify: 0 };
  const redirected = { youtube: 0, soundcloud: 0, nhaccuatui: 0, spotify: 0 };
  const rewritten = { youtube: 0, soundcloud: 0, nhaccuatui: 0, spotify: 0 };
  const guarded = { youtube: 0, soundcloud: 0, nhaccuatui: 0, spotify: 0 };
  const byHost = { youtube: Object.create(null), soundcloud: Object.create(null), nhaccuatui: Object.create(null), spotify: Object.create(null) };
  const registered = new WeakSet();
  const dispatchers = new Map();
  const advanced = options.engine;
  const modes = { youtube: 'advanced', soundcloud: 'advanced', nhaccuatui: 'advanced', spotify: 'advanced' };
  for (const k of Object.keys(modes)) {
    if (['basic', 'advanced'].includes(options.modes?.[k])) modes[k] = options.modes[k];
  }

  function snapshot() {
    const dispatcherStatus = {};
    for (const [svc, disp] of dispatchers.entries()) dispatcherStatus[svc] = disp.snapshot();
    return {
      enabled: { ...enabled },
      modes: { ...modes },
      counts: { ...counts },
      redirected: { ...redirected },
      rewritten: { ...rewritten },
      guarded: { ...guarded },
      byHost: {
        youtube: { ...byHost.youtube },
        soundcloud: { ...byHost.soundcloud },
        nhaccuatui: { ...byHost.nhaccuatui },
        spotify: { ...byHost.spotify },
      },
      dispatcher: dispatcherStatus,
      engine: advanced?.snapshot() || { state: 'basic', ready: false },
    };
  }

  function set(service, value) {
    if (!Object.hasOwn(enabled, service) || typeof value !== 'boolean') return false;
    enabled[service] = value;
    onChange();
    return true;
  }

  function setMode(service, value) {
    if (!Object.hasOwn(modes, service) || !['basic', 'advanced'].includes(value)) return false;
    modes[service] = value;
    onChange();
    return true;
  }

  function attach(ses, service) {
    if (!Object.hasOwn(enabled, service) || registered.has(ses)) return;
    const hasSqRes = Resources.registerProtocol(ses);
    const dispatcher = getDispatcher(ses);
    const handlerId = 'sq-adblock:' + service;
    dispatcher.register(handlerId, d => {
      let host = null, redirectURL = null, isRewrite = false;
      try {
        const protectedMedia = protectedRequest(d);
        if (enabled[service] && protectedMedia) guarded[service]++;
        if (enabled[service] && !protectedMedia) {
          if (modes[service] === 'advanced' && (advanced?.isReady?.() ?? advanced?.snapshot().ready)) {
            const result = advanced.decide
              ? advanced.decide(d, options.sourceFor?.(d))
              : { cancel: advanced.match(d, options.sourceFor?.(d)) };
            if (result.cancel) host = new URL(d.url).hostname;
            if (result.redirectURL) {
              isRewrite = result.rewritten === true;
              if (!isRewrite && hasSqRes && result.redirectURL.startsWith('data:')) {
                redirectURL = Resources.protocolRedirectFor(result.redirectURL) || result.redirectURL;
              } else {
                redirectURL = result.redirectURL;
              }
            }
          } else {
            host = classify(service, d);
          }
        }
      } catch {}
      const cancel = Boolean(host);
      if (cancel) {
        counts[service]++;
        const bucket = Object.hasOwn(byHost[service], host) || Object.keys(byHost[service]).length < 200 ? host : 'other';
        byHost[service][bucket] = (byHost[service][bucket] || 0) + 1;
      } else if (redirectURL) {
        if (isRewrite) rewritten[service]++;
        else redirected[service]++;
      }
      if (cancel || redirectURL) onChange();
      return redirectURL ? { cancel: false, redirectURL } : { cancel };
    });
    dispatchers.set(service, dispatcher);
    registered.add(ses);
  }

  return { snapshot, set, setMode, attach };
}

module.exports = { rules, defaults, classify, normalize, createController };
