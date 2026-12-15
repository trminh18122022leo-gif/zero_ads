# StreamQuiet 6.0 — Project State (Phase 0 Baseline Audit)

**Date:** 2026-12-15  
**Workspace:** `C:\Users\Admin\Downloads\StreamQuiet_P4\StreamQuiet_6.0_preview4`  
**Git Baseline Checkpoint:** `81194bf` (`chore: baseline checkpoint StreamQuiet 6.0 preview 4`)  
**Status:** VERIFIED (Baseline audit complete; active engineering underway)

---

## 1. Verified Host & Runtime Environment

| Component | Verified Value | Status |
|---|---|---|
| OS | Windows 11 x64 | VERIFIED |
| Node.js | `v24.18.0` | VERIFIED |
| npm | `11.16.0` | VERIFIED |
| Electron | `45.6.1` | VERIFIED |
| Rust Toolchain | `rustc 1.98.1 (48a229cea 2026-09-01)` / `cargo 1.98.1` (`x86_64-pc-windows-msvc`) | VERIFIED |
| Native Addon | `adblock-rs@0.13.5` (`node_modules/adblock-rs/js/index.node`) | VERIFIED |
| Fallback Engine | `@ghostery/adblocker@2.20.3` | VERIFIED |
| Python | `3.14.6` (`pytest` available, 23/23 core + acceptance tests PASS) | VERIFIED |
| Playwright | Installed in Node environment | VERIFIED |
| External Brave Browser | Not installed (`Program Files` / `LocalAppData` absent) | VERIFIED |

## 2. Baseline Verification Results (Pre-Fix)

- `npm run check:strict`: PASS (`Brave Rust`, format `text`, native resource replacement PASS; `noop.xml: false`, deprecation warning on `new Engine(set, false)`).
- `npm run check:electron`: PASS (`SQ_ELECTRON_NATIVE_PROBE_PASS` in Electron 45.6.1).
- `npm test`: **131/132 PASS**, **1 FAIL** (`desktop/main-focus.test.cjs` — `navigation-gate.cjs` held URL navigation pending while `filterEngine` was downloading live lists in temp dir).
- `py -3 -m pytest -q tests/test_core.py tests/test_ad_acceptance.py`: **23/23 PASS**.
- UserData path: `C:\Users\Admin\AppData\Roaming\StreamQuiet`
  - `ad-preferences.json`: `{"enabled":{"youtube":true,"spotify":true},"modes":{"youtube":"advanced","spotify":"advanced"},"plans":{"youtube":"unknown","spotify":"unknown"}}`
  - `content-filters/filter-lists-v2.json`: 4.85 MB, 6/6 lists available.

## 3. Architecture Inventory

- **Main process (`desktop/main.cjs`)**: Manages `BrowserWindow` toolbar + `WebContentsView` tabs (`hub`, `youtube`, `music`), IPC (`sq:command`, `sq:player-filter-policy`, `sq:player-filter-status`, `sq:hub-*`), audio focus, ambient controller, SponsorBlock, mpv native playback, and filter controllers.
- **Session partitions (`desktop/policy.cjs`)**:
  - `hub` -> `sq-hub`
  - `youtube` and `music` -> shared `persist:sq-youtube`
- **Network filtering (`desktop/ads.cjs`, `desktop/filter-engine.cjs`, `desktop/brave-engine.cjs`)**:
  - Single `onBeforeRequest` listener attached per session partition via WeakSet.
  - Wraps `adblock-rs` 0.13.5 with a full Ghostery companion instance parsed in parallel (duplicate memory & compilation cost).
- **Preload / Renderer (`desktop/player-filter-preload.cjs`, `desktop/cosmetic.cjs`, `desktop/dom-cosmetics.cjs`, `desktop/procedural-controller.cjs`)**:
  - Sandboxed preload (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`).
  - `cosmetic.cjs` inserts static + hostname CSS via `webContents.insertCSS(..., { cssOrigin: 'user' })`.
  - `dom-cosmetics.cjs` polls DOM classes/IDs in isolated world `1015`.
  - `procedural-controller.cjs` runs a tiny local hide script in isolated world `1014` (currently receives `0` rules).

## 4. Security Boundaries Preserved

- `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false`, `webviewTag: false`.
- No external browser invocation, no cookie import/export, no DRM/auth bypass, no arbitrary remote JS execution from filter lists.
