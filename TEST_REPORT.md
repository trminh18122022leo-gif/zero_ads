# StreamQuiet 6.0 — Comprehensive Test Report (Phase 9 & Phase 10)

**Date:** 2026-12-15  
**Host:** Windows 11 x64, Intel Core i7-12700H, 16 GB RAM, RTX 3060 Laptop 6 GB  
**Runtime:** Node.js `v24.18.0`, Electron `45.6.1`, Rust `1.98.1`, `adblock-rs@0.13.5`, Python `3.14.6`

---

## 1. Automated Verification Summary

| Suite | Command | Result | Status |
|---|---|---|---|
| Node Unit & Integration Suite | `npm test` | **144 / 144 PASS** (0 fail, 0 skip — incl. `providers.test.cjs` & `brave-parity.test.cjs`) | **VERIFIED** |
| Brave Parity & RC-1 Regression Suite | `npm run test:parity` | **9 / 9 PASS** | **VERIFIED** |
| Filter Foundation Suite | `npm run test:foundation` | **10 / 10 PASS** | **VERIFIED** |
| Strict Native Brave Rust + Resources Probe (Node) | `npm run check:strict` | **PASS** (10/10 capabilities, 17/17 redirects, 26 scriptlets, 0 warnings) | **VERIFIED** |
| Strict Native Brave Rust + Resources Probe (Electron 45.6.1) | `npm run check:electron` | **PASS** (`SQ_ELECTRON_NATIVE_PROBE_PASS`) | **VERIFIED** |
| Live 8-List Upstream Download & Compile (incl. ABPVN) | `npm run test:lists:strict` | **PASS** (8/8 lists incl. `abpvn.txt`, 0 unknown `!#if`, `NATIVE_READY`) | **VERIFIED** |
| Local Electron 45.6.1 Browser Fixture | `npm run test:fixture` | **PASS** (`SQ_LOCAL_FIXTURE_PASS` — 6/6 assertions including `sq-res://local/` redirect `onload`) | **VERIFIED** |
| Python Backend Unit Suite (incl. Google SQLite DB & SC/NCT) | `py -3 -m unittest discover -s tests -p 'test_*.py'` | **129 / 129 PASS** (`OK`) | **VERIFIED** |
| Playwright Toolbar Smoke (4 providers, 0 Spotify) | `tests/toolbar_smoke.py` | **PASS** (4 provider icons: YT, YTM, SC, NCT; 10 rail buttons; 0 Spotify) | **VERIFIED** |
| Live SoundCloud & NhacCuaTui Electron Smoke | `scratch/smoke_sc_nct.cjs` | **PASS** (SoundCloud loaded & blocked 9 ad hosts incl. `adswizz`/`doubleclick`; NhacCuaTui loaded cleanly with ABPVN 8/8) | **VERIFIED** |

## 2. Live YouTube & YouTube Music Screening Results (Phase 10 — Post Brave SABR Fix)

Executed `npm run test:accept` (`desktop/acceptance-runner.cjs`) inside StreamQuiet's real Electron `45.6.1` runtime with live Brave Rust engine (`NATIVE_READY`, 26 scriptlets incl. MPL-2.0 `brave-yt-sabr-fix`):

| Metric | Phase 1 Pre-Fix | Post RC-1..RC-9 (Before SABR Fix) | Post Brave SABR Fix (`AD_ACCEPTANCE_RESULT.json`) |
|---|---|---|---|
| Preload Hook + Scriptlets Active | `false` / `false` | `true` / `true` | **`true` / `true` (100%)** |
| `CLEAN` sessions | 0 / 3 | 17 / 19 | **19 / 19** |
| `AD_SHOWN` sessions | **2** (15.04s & 40.82s ads) | **0** | **0** |
| `AD_SKIPPED` sessions | 0 | **0** | **0** |
| `PLAYBACK_FAILURE` sessions | 0 | 2 (cold-origin timeout) | **0** |
| `INCONCLUSIVE` sessions | — | 4 | 4 (SPA unauth sidebar) |
| **Strict `ZeroAdsRate`** (`CLEAN / valid`) | — | 89.47% | **100.0% (19 / 19)** |
| YouTube Startup Spin (player mount → play) | — | 5,100–7,000 ms (SABR backoff) | **1,383–2,017 ms (>3× faster)** |
| YouTube Music `firstPlayMs` (full nav → play) | — | 1 timeout + ~4–5s | **2,661–3,987 ms (4/4 CLEAN)** |
| Live Network Blocked / Redirected / Errors | 55 / 0 / 0 | 114 / 19 / 0 | **173 / 20 / 0** |
| Matcher Mean Latency | 0.132 ms | 0.157 ms | **0.126 ms** |

**Honest Acceptance Classification:** **PARTIAL_SCREENING_100_PCT** — **100.0% `ZeroAdsRate` (19/19 valid sessions CLEAN, 0 `AD_SHOWN`, 0 `AD_SKIPPED`, 0 `PLAYBACK_FAILURE`)** achieved across YouTube Watch (12/12), Mid-Roll Seek at 45% (2/2), Playlist (1/1), and YouTube Music (4/4). Full Phase 10 production gate still notes:
1. Scaling to 100+ valid sessions per group across multiple time windows.
2. Authenticated Free Google account sessions (requires interactive user sign-in inside the app).
3. Side-by-side live Brave Browser binary run (Brave is not installed on this workstation).
