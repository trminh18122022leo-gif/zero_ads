# StreamQuiet 6.0 — Next Session Handoff

**Date:** 2026-12-15  
**Current Branch / Commit:** `master` (clean checkpoint committed with all fixes & reports)

---

## 1. What Is Complete & Verified

- **Root causes reproduced live and fixed:**
  - **RC-1:** Fixed Electron 45 sync IPC `e.returnValue` double-assignment in `desktop/main.cjs:36` (`hook: false` -> `true`).
  - **RC-2 & RC-8:** Built 23 clean-room audited local scriptlets (`desktop/scriptlet-catalog.cjs`) registered into Brave Rust `adblock-rs` with native `PermissionMask` (`0`/`1`/`2`), chained `sqSetConstant` property descriptors, and CSP/Trusted-Types-safe `contextBridge.executeInMainWorld` delivery at `document_start`.
  - **RC-3:** Added full Chromium/Electron capability flags to `desktop/filter-preprocessor.cjs` (0 unknown `!#if`) and safe `!#include` expansion (7/7 live lists, 193,197 lines).
  - **RC-4:** Upgraded `desktop/player-filter-preload.cjs` for `/get_watch` arrays, `Response.text()`, XHR `responseText`, `ytInitialData`, Shorts, and hidden iframe bypass defense.
  - **RC-5:** Wired native `adblock-rs` `procedural_actions` (world 1014) and native `hiddenClassIdSelectors` respecting `generichide`/`exceptions` + SPA `did-navigate-in-page` re-sync.
  - **RC-6 & RC-9:** Removed duplicate Ghostery RAM overhead, fixed deprecated `new Engine(set)`, expanded redirect catalog to 17/17 passing stubs, added read-only privileged `sq-res://local/` protocol fixing Chromium `ERR_UNSAFE_REDIRECT`, and added SHA-256-keyed `engine-cache-v1.bin` binary serialization cache (`3.4x` faster warm boot).
  - **RC-7:** Added bounded gzip/deflate/br decompression, safe HTTPS redirects, exponential retry, bundled `desktop/bootstrap-filters.txt`, and UI `Xuất chẩn đoán…` sanitized export.
- **Verification Status:** `141/141` Node tests PASS, `127/127` Python tests PASS, `check:strict` PASS, `check:electron` PASS, `test:lists:strict` PASS, `test:fixture` PASS, `0 AD_SHOWN` / `0 AD_SKIPPED` across 46 live post-fix YouTube & YouTube Music screening sessions.

## 2. Immediate Next Steps for Production Release

1. **Investigate Cold-Origin First-Load Buffering (`Shape of You` / cold `music.youtube.com`):**
   - Inspect CDP network/console events specifically on the first cold navigation to `music.youtube.com` and cold SABR `JGwWNGJdvx8` to verify whether any filter rule or autoplay policy delays initial `readyState` transition, and verify 100% `ZeroAdsRate` (`CLEAN / valid === 1.0`) in `npm run test:accept`.
2. **Real SPA Sidebar Selector Tuning in `desktop/acceptance-runner.cjs`:**
   - Capture live DOM selectors on watch pages (`yt-lockup-view-model a`, `ytd-compact-video-renderer a`) to ensure all 4 SPA sidebar clicks navigate and measure `/youtubei/v1/get_watch` live.
3. **Extended 100-Session Acceptance & Authenticated Free Testing:**
   - Run batched `npm run test:accept` runs across multiple time windows to reach 100 valid sessions per unauthenticated group.
   - Sign in interactively with a Free Google account inside StreamQuiet (`npm start`) and record observations using `docs/AD_ACCEPTANCE_TEMPLATE.csv` + `Xuất chẩn đoán…`.
4. **Optional Side-by-Side Brave Benchmark & Windows Installer Build:**
   - Optionally install Brave Browser on a test workstation for side-by-side comparison.
   - Run `scripts/BUILD_DESKTOP_WINDOWS.ps1` (provision Authenticode cert + optional `runtime/media` staging if required) and smoke-test the packaged `.exe` on a clean Windows machine without Rust/Node/Python/Brave.
