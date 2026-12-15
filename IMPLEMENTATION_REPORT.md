# StreamQuiet 6.0 — Implementation Report

**Date:** 2026-12-15  
**Baseline Commit:** `81194bf` (`chore: baseline checkpoint StreamQuiet 6.0 preview 4`)  
**Status:** VERIFIED (Core engineering complete; all automated tests & live screening verified)

---

## 1. Summary of Root Causes Fixed

| ID | Severity | Defect | Fix Implemented |
|---|---|---|---|
| **RC-1** | Showstopper | `desktop/main.cjs:36` assigned `e.returnValue` twice in sync IPC `sq:player-filter-policy`; Electron 45 commits on first write, permanently locking `{enabled: false}` in real runtime. | Single `e.returnValue` assignment computing `{ enabled, scriptletCalls, generation }` before committing; added strict single-write trap regression test in `desktop/brave-parity.test.cjs`. |
| **RC-2** | Critical | Brave Rust `injected_script` unused (`length: 0`); 0 scriptlets registered; no `PermissionMask` support. | Created audited local `desktop/scriptlet-catalog.cjs` (23 scriptlets, `0`/`1`/`2` `PermissionMask`), registered in `adblock-rs` `ResourceStorage`, and dispatched CSP/Trusted-Types-safe typed calls in `player-filter-preload.cjs` at `document_start`. |
| **RC-3** | Critical | `desktop/filter-preprocessor.cjs` omitted Chromium capability flags (`cap_html_filtering`, `ext_ubol`, `env_mv3`, etc.), dropping 71 lines of `quick-fixes.txt` and ignoring 11 `!#include` sub-lists. | Added full Chromium/Electron capability `ENV` (0 unknown `!#if` across all 7 live lists) and safe same-origin `!#include` expansion (`193,197` total filter lines loaded). |
| **RC-4** | High | `desktop/player-filter-preload.cjs` only pruned exact `/youtubei/v1/player` non-array JSON, missing `/get_watch` arrays, `Response.text()`, XHR `responseText`, `ytInitialData`, Shorts, and hidden iframe bypasses. | Upgraded `installPlayerFilter()` to handle `/get_watch` arrays, `/player`, `/resolve_url`, `/reel_watch_sequence`, `/next`, `Response.text()`, XHR `responseText`, `ytInitialData`, and `Node.prototype.appendChild`/`insertBefore` iframe defense while preserving DRM/auth/non-OK responses. |
| **RC-5** | High | `procedural-rules.cjs` rejected 3,345/3,345 rules (`0` supported); native `adblock-rs` `procedural_actions` and `hiddenClassIdSelectors` unused. | Wired native `adblock-rs` `urlCosmeticResources().procedural_actions` (all 10 operators + 4 actions) into isolated world `1014` (`procedural-controller.cjs`), wired native `hiddenClassIdSelectors` respecting `generichide`/`exceptions`, and synced on SPA `did-navigate-in-page`. |
| **RC-6** | High | Duplicate Ghostery engine compiled in RAM; deprecated 2nd `Engine` arg warning; only 8 redirect stubs (`noop.xml` failed); missing `fetch`/`beacon` mapping and `$removeparam` support. | Removed duplicate Ghostery compilation; fixed `new Engine(set)` (0 warnings); expanded redirect catalog to 17/17 passing stubs (`text/xml`, `mp3`, `mp4`, `png`, `ad_status.js`, `adsbygoogle.js`, etc.); wired `rewritten_url` and `fetch`/`beacon`; added `engine-cache-v1.bin` native binary serialization cache (`3.4x` faster warm start). |
| **RC-7** | Medium | `bounded-http.cjs` rejected gzip/br and HTTPS redirects, lacked retries, and had no offline cold-start bootstrap. | Added bounded gzip/deflate/br decompression (zip-bomb safe), safe HTTPS-only redirects (max 3), exponential retry, and bundled `desktop/bootstrap-filters.txt`. |
| **RC-8** | Critical | Sequential `sqSetConstant` traps on `ytInitialPlayerResponse.*` overwrote each other's property descriptors. | Chained `prevGet`/`prevSet` descriptors in `sqSetConstant` across both `scriptlet-catalog.cjs` and `player-filter-preload.cjs`. |
| **RC-9** | High | Chromium 134+/Electron 45 rejected `https://` -> `data:` redirects with `ERR_UNSAFE_REDIRECT`. | Registered read-only privileged local scheme `sq-res://local/<name>` in `main.cjs`, `content-resources.cjs`, and `ads.cjs`; verified `onload` & `window.google_ad_status === 1` in real Electron 45.6.1. |
| **Bonus (Win11)** | Medium | `streamquiet/server.py` `do_POST` returned `403` without draining small request bodies, causing intermittent Windows Winsock `WinError 10053` in `test_archive.py` / `test_server.py`. | Drained up to 64 KiB before replying 403 -> **127/127 Python unit tests pass cleanly on Windows**. |

## 2. Files Created / Modified

- **New Modules:**
  - `desktop/scriptlet-catalog.cjs` — 23 clean-room audited scriptlets + `PermissionMask` + CSP-safe `extractTypedCalls()`
  - `desktop/webrequest-dispatcher.cjs` — Unified per-session `onBeforeRequest` dispatcher
  - `desktop/bootstrap-filters.txt` — Bundled offline initial core rules
  - `desktop/brave-parity.test.cjs` — 9 targeted regression & parity tests
  - `desktop/local-fixture-test.cjs` — Real Electron 45.6.1 local browser fixture test
  - `desktop/acceptance-runner.cjs` — Automated live YouTube & YT Music acceptance harness
- **Modified Modules:**
  - `desktop/brave-engine.cjs`, `desktop/content-resources.cjs`, `desktop/filter-engine.cjs`, `desktop/filter-preprocessor.cjs`, `desktop/filter-diagnostics.cjs`, `desktop/ads.cjs`, `desktop/cosmetic.cjs`, `desktop/procedural-rules.cjs`, `desktop/procedural-controller.cjs`, `desktop/player-filter-preload.cjs`, `desktop/main.cjs`, `desktop/native-capabilities.cjs`, `desktop/bounded-http.cjs`, `desktop/catalog-audit.cjs`, `package.json`, `streamquiet/server.py`
- **Preserved Features (Phase 12):** Apple Liquid Glass UI, Fluid Motion, Adaptive Ambient Light, Zoom 85%, YouTube + YouTube Music (no Spotify), Hub Discovery/Search (no API key), Accounts, Library/Archive/Backup/Restore, EQ, SponsorBlock, Audio Focus, and Accessibility were all preserved intact without regressions.
