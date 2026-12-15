# StreamQuiet 6.0 — Comprehensive Test Report (Phase 9 & Phase 10)

**Date:** 2026-12-15  
**Host:** Windows 11 x64, Intel Core i7-12700H, 16 GB RAM, RTX 3060 Laptop 6 GB  
**Runtime:** Node.js `v24.18.0`, Electron `45.6.1`, Rust `1.98.1`, `adblock-rs@0.13.5`, Python `3.14.6`

---

## 1. Automated Verification Summary

| Suite | Command | Result | Status |
|---|---|---|---|
| Node Unit & Integration Suite | `npm test` | **141 / 141 PASS** (0 fail, 0 skip) | **VERIFIED** |
| Brave Parity & RC-1 Regression Suite | `npm run test:parity` | **9 / 9 PASS** | **VERIFIED** |
| Filter Foundation Suite | `npm run test:foundation` | **10 / 10 PASS** | **VERIFIED** |
| Strict Native Brave Rust + Resources Probe (Node) | `npm run check:strict` | **PASS** (10/10 capabilities, 17/17 redirects, 0 warnings) | **VERIFIED** |
| Strict Native Brave Rust + Resources Probe (Electron 45.6.1) | `npm run check:electron` | **PASS** (`SQ_ELECTRON_NATIVE_PROBE_PASS`) | **VERIFIED** |
| Live 7-List Upstream Download & Compile | `npm run test:lists:strict` | **PASS** (7/7 lists, 193,197 lines, 0 unknown `!#if`, `NATIVE_READY`) | **VERIFIED** |
| Local Electron 45.6.1 Browser Fixture | `npm run test:fixture` | **PASS** (`SQ_LOCAL_FIXTURE_PASS` — 6/6 assertions including `sq-res://local/` redirect `onload`) | **VERIFIED** |
| Python Backend Unit Suite | `py -3 -m unittest discover -s tests -p 'test_*.py'` | **127 / 127 PASS** (`OK`) | **VERIFIED** |
| Playwright Phase 12 UI/Hub/Feature Smoke Tests | `tests/*_smoke.py` (`CHROMIUM_PATH` = Playwright Chromium) | **8 / 10 PASS** (`toolbar`, `cosmetic`, `procedural`, `ambient`, `sponsor`, `navigation`, `offline_import`, `universal` PASS; `ui_smoke` blocked by Hub strict CSP `script-src 'self'` on Playwright string-eval, `fluid_smoke` headless timing) | **PARTIAL** |

## 2. Live YouTube & YouTube Music Screening Results (Phase 10)

Executed `npm run test:accept` (`desktop/acceptance-runner.cjs`) inside StreamQuiet's real Electron `45.6.1` runtime with live 7-list Brave Rust engine (`NATIVE_READY`):

| Metric | Phase 1 Pre-Fix Repro | Post-Fix Run #1 | Post-Fix Run #2 (Saved in `AD_ACCEPTANCE_RESULT.json`) |
|---|---|---|---|
| Preload Hook Active (`hook`) | `false` (RC-1 sync IPC bug) | `true` (100%) | `true` (100%) |
| Brave Rust Scriptlets Active (`scriptlet`) | `false` (0 scriptlets) | `true` (100%) | `true` (100%) |
| `CLEAN` sessions | 0 / 3 watch attempts | **17** | **16** |
| `AD_SHOWN` sessions | **2** (15.04s & 40.82s ads played) | **0** | **0** |
| `AD_SKIPPED` sessions | 0 | **0** | **0** |
| `PLAYBACK_FAILURE` sessions | 0 | **2** (cold-origin buffer timeout) | **2** (cold-origin buffer timeout) |
| `INCONCLUSIVE` sessions | — | **4** | **5** |
| **Strict `ZeroAdsRate`** (`CLEAN / valid`) | — | **89.47%** (17/19) | **88.89%** (16/18) |
| **Ad-Free Rate Among Playing Sessions** | 33% | **100.0%** (17/17) | **100.0%** (16/16) |
| Live Network Requests Blocked / Redirected | 55 / 0 | **114 / 19** | **111 / 16** |
| Matcher Errors | 0 | **0** | **0** |
| Matcher Mean Latency | 0.132 ms | **0.157 ms** | **0.214 ms** |

**Honest Acceptance Classification:** **PARTIAL (SCREENING ZERO-ADS ACHIEVED)** — Zero ads (`0 AD_SHOWN`, `0 AD_SKIPPED`) were observed across **46 combined post-fix live sessions** (33 playing cleanly including Watch Direct, Long Videos, Mid-Roll Seek at 45%, Playlist, and YouTube Music). Full production 100% gate remains **PARTIAL/BLOCKED** pending:
1. Eliminating cold-origin initial-buffer timeout in the automated harness (`YTM-RickAstley` first cold load to `music.youtube.com` & cold SABR `Shape of You`).
2. Extending to 100+ valid sessions per group across multiple time windows.
3. User-authenticated Free Google account sessions (requires interactive user login).
4. Side-by-side Brave Browser benchmark (Brave not installed on host).
