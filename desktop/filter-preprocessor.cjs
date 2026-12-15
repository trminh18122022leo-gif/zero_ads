'use strict';
// Bounded conditional filter preprocessor aligned with Chromium/Electron capabilities.
// Unknown conditions conservatively exclude both branches. Relative !#include names are
// collected safely for caller-controlled, same-origin resolution against verified upstream lists.
const ENV = Object.freeze({
  env_chromium: true,
  env_firefox: false,
  env_safari: false,
  env_mobile: false,
  env_edge: false,
  cap_html_filtering: false,
  cap_ipaddress: false,
  ext_ubol: false,
  env_mv3: false,
  ext_devbuild: false,
  adguard: false,
  env_native: false,
  env_experimental: false,
});

const SAFE_INCLUDE_RE = /^[a-z0-9][a-z0-9_.-]{0,80}\.txt$/i;

function predicate(expr, env = ENV) {
  if (typeof expr !== 'string' || expr.length > 512) return null;
  const tokens = expr.match(/&&|\|\||!|\(|\)|[a-zA-Z_][\w]*|\S/g) || [];
  if (tokens.length > 64) return null;
  let i = 0;
  function atom() {
    const t = tokens[i++];
    if (t === '!') {
      const v = atom();
      return v === null ? null : !v;
    }
    if (t === '(') {
      const v = or();
      if (tokens[i++] !== ')') throw Error('unbalanced');
      return v;
    }
    if (!t || !/^\w+$/.test(t)) throw Error('operand');
    return Object.hasOwn(env, t) ? env[t] : null;
  }
  function and() {
    let v = atom();
    while (tokens[i] === '&&') {
      i++;
      const w = atom();
      v = v === null || w === null ? null : v && w;
    }
    return v;
  }
  function or() {
    let v = and();
    while (tokens[i] === '||') {
      i++;
      const w = and();
      v = v === null || w === null ? null : v || w;
    }
    return v;
  }
  try {
    const v = or();
    return i === tokens.length ? v : null;
  } catch {
    return null;
  }
}

function processList(text, env = ENV) {
  const frames = [], out = [], includeFiles = [];
  const stats = { input: 0, emitted: 0, unknownConditions: 0, includes: 0, malformed: 0, excluded: 0 };
  let invalid = false;
  const active = () => frames.every(f => f.value !== null && (f.other ? !f.value : f.value));
  for (const line of text.split(/\r?\n/)) {
    stats.input++;
    const m = /^\s*!#if\s+(.+)$/.exec(line);
    if (m) {
      const value = predicate(m[1], env);
      if (value === null) stats.unknownConditions++;
      frames.push({ value, other: false });
      if (frames.length > 64) { invalid = true; break; }
      continue;
    }
    if (/^\s*!#else\s*$/.test(line)) {
      if (!frames.length || frames.at(-1).other) { invalid = true; break; }
      frames.at(-1).other = true;
      continue;
    }
    if (/^\s*!#endif\s*$/.test(line)) {
      if (!frames.length) { invalid = true; break; }
      frames.pop();
      continue;
    }
    const inc = /^\s*!#include\s+(\S+)\s*$/.exec(line);
    if (inc) {
      stats.includes++;
      if (active() && SAFE_INCLUDE_RE.test(inc[1]) && !inc[1].includes('..') && includeFiles.length < 24) {
        includeFiles.push(inc[1]);
      }
      continue;
    }
    if (/^\s*!#/.test(line)) continue;
    if (active()) {
      out.push(line);
      stats.emitted++;
    } else {
      stats.excluded++;
    }
  }
  if (invalid || frames.length) {
    stats.malformed++;
    throw Object.assign(Error('Unbalanced filter preprocessor directives'), { stats });
  }
  return { text: out.join('\n'), stats, includeFiles };
}

module.exports = { predicate, processList, ENV, SAFE_INCLUDE_RE };
