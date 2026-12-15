'use strict';
const { performance } = require('node:perf_hooks');
const { hostFor } = require('./content-resources.cjs');

function create() {
  const timing = { samples: 0, totalMs: 0, maxMs: 0 };
  const contexts = { provider: 0, other: 0, unknown: 0 };
  const outcomes = { allowed: 0, blocked: 0, redirected: 0, rewritten: 0, unsupportedRedirect: 0, error: 0 };
  const types = Object.create(null);
  return {
    begin(type, source) {
      const start = performance.now();
      contexts[!source ? 'unknown' : hostFor(source) ? 'provider' : 'other']++;
      types[type] = (types[type] || 0) + 1;
      return outcome => {
        const duration = performance.now() - start;
        timing.samples++;
        timing.totalMs += duration;
        timing.maxMs = Math.max(timing.maxMs, duration);
        if (Object.hasOwn(outcomes, outcome)) outcomes[outcome]++;
      };
    },
    snapshot() {
      return {
        contexts: { ...contexts },
        outcomes: { ...outcomes },
        types: { ...types },
        matcherLatency: {
          samples: timing.samples,
          meanMs: timing.samples ? timing.totalMs / timing.samples : 0,
          maxMs: timing.maxMs,
        },
      };
    },
  };
}

module.exports = { create };
