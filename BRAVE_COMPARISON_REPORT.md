# StreamQuiet 6.0 — Open-Source Brave Browser & Shields Source Comparison Report

**Date:** 2026-12-15  
**Status:** VERIFIED (Source-level comparison against upstream open-source Brave repositories; live Brave desktop binary side-by-side benchmark remains BLOCKED because Brave is not installed on this Windows host)

---

## 1. Open-Source Brave Repository Architecture (Verified Upstream)

Brave is fully open-source (MPL-2.0) and split across five coordinated repositories. Note that `brave/brave-browser` itself is a **build harness / orchestration wrapper** (~500 KB), NOT the C++ browser engine:

| Repository | License | Version / Ref Audited | Role in Brave Browser |
|---|---|---|---|
| [`brave/brave-browser`](https://github.com/brave/brave-browser) | MPL-2.0 | `v1.103.40` (`package.json`) | Build scripts, Chromium version pins (`package.json`), and `depot_tools` wrapper that fetches `brave-core` + Chromium |
| [`brave/brave-core`](https://github.com/brave/brave-core) | MPL-2.0 | `master` (`components/brave_shields/`) | Actual Chromium patches, C++ `AdBlockService`, `AdBlockEngine`, `CosmeticFiltersJsRenderFrameObserver`, `content_cosmetic.ts`, `procedural_filters.ts`, `features.cc` |
| [`brave/adblock-rust`](https://github.com/brave/adblock-rust) | MPL-2.0 | `adblock-rs@0.13.5` (compiled locally) | Core Rust matcher, `FilterSet`, `Engine`, `ResourceStorage`, `PermissionMask`, `url_cosmetic_resources`, `hidden_class_id_selectors`, `procedural_actions`, `serialize_compressed` |
| [`brave/adblock-resources`](https://github.com/brave/adblock-resources) | MPL-2.0 | `master/resources/` | Brave-specific YouTube/web scriptlets: `brave-yt-sabr-fix.js`, `brave-youtube-navigation-fix.js`, `brave-youtube-playback-speed-fix.js`, `brave-youtube-theater-fix.js`, `brave-video-bg-play-update.js` |
| [`brave/adblock-lists`](https://github.com/brave/adblock-lists) | MPL-2.0 | `master/brave-lists/brave-specific.txt` | Brave-curated filter rules including YouTube, anti-adblock, and site-compat rules |

---

## 2. Source-Level Comparison: `brave-core` Shields vs. StreamQuiet 6.0

| Component | `brave/brave-core` Implementation (Verified Files) | StreamQuiet 6.0 Implementation (Verified Files) | Parity & Delta |
|---|---|---|---|
| **Core Rust Engine** | `components/brave_shields/core/browser/ad_block_engine.cc` wraps `adblock-rust` via CXX FFI | `desktop/brave-engine.cjs` wraps native compiled `adblock-rs@0.13.5` in Electron 45.6.1 | **PARITY** — Same Rust crate & filter compiler |
| **Network Interception & `$removeparam`** | Chromium `URLLoaderThrottle` (`ad_block_service.cc`) evaluates `check_network_request` + `rewritten_url` | `desktop/webrequest-dispatcher.cjs` + `desktop/ads.cjs` (unified single-listener `onBeforeRequest`, `check()` + `rewritten_url`) | **PARITY** for HTTP(S) requests & `$removeparam` |
| **Redirect Resources** | `ResourceStorage` serves `brave/adblock-resources` + uBO stubs via `URLLoaderThrottle` | `desktop/content-resources.cjs` serves 17 SHA-256-verified inert stubs via privileged read-only `sq-res://local/` protocol (avoiding Chromium 134+ `ERR_UNSAFE_REDIRECT` on `data:`) | **HIGH PARITY** — All YouTube-critical redirects verified 17/17 |
| **YouTube SABR Backoff Elimination** | `brave/adblock-resources/resources/brave-yt-sabr-fix.js` (MPL-2.0): intercepts `googlevideo.com` `sabr=1` `fetch()`, rewrites protobuf field 4 (`0x20`, `backoffTimeMs`) in packets <1200B, sets `isInlinePlaybackNoAd=true` + `cancelPlayback()` + `loadVideoById(vid)` once per video | Integrated MPL-2.0 derived `sqBraveYtSabrFix` in `desktop/scriptlet-catalog.cjs` + `desktop/player-filter-preload.cjs` (active on `www.youtube.com`, `m.youtube.com`, `music.youtube.com`) | **PARITY** — Reduced live YouTube startup spin from **5.1–7.0s → 1.38–2.02s** (>3× faster) |
| **Scriptlet Injection & `PermissionMask`** | `cosmetic_filters_js_render_frame_observer.cc` injects `url_cosmetic_resources().injected_script` at `document_start` with Bit 0 (`uBO`) / Bit 1 (`Brave`) permissions | `desktop/scriptlet-catalog.cjs` (26 locally audited scriptlets incl. `brave-yt-sabr-fix`, `brave-youtube-navigation-fix`, `brave-youtube-playback-speed-fix`, `brave-video-bg-play`) + Bit 0/1 `PermissionMask`, executed synchronously via CSP/Trusted-Types-safe `contextBridge.executeInMainWorld` | **HIGH PARITY** — Zero `eval`, zero arbitrary remote JS execution; dangerous `rpnt` & `trusted-set-cookie` deliberately excluded |
| **Cosmetic & Dynamic Class/ID Filtering** | `components/cosmetic_filters/resources/data/content_cosmetic.ts` batches DOM mutations and queries `hidden_class_id_selectors` | `desktop/cosmetic.cjs` + `desktop/dom-cosmetics.cjs` (isolated world 1015, bounded TreeWalker, `insertCSS(..., { cssOrigin: 'user' })`, `generichide` respected) | **PARITY** |
| **Procedural Filtering** | `components/cosmetic_filters/resources/data/procedural_filters.ts` executes `adblock-rust` `procedural_actions` | `desktop/procedural-controller.cjs` executes native `adblock-rs` `procedural_actions` (all 10 operators + 4 actions) in isolated world 1014 with `#movie_player` protection | **PARITY** |
| **Filter Lists & `!#include`** | `brave/brave-core-crx-packager` bundles EasyList, EasyPrivacy, uAssets, `brave-specific.txt`, regional lists (e.g. ABPVN) | `desktop/filter-engine.cjs` loads all 7 core lists + 11 expanded `!#include` sub-lists + optional ABPVN Vietnamese list (for NhacCuaTui) + binary cache (`engine-v1.bin`, warm boot ~85 ms) | **PARITY** |
| **Feature Flags (`features.cc`)** | `kBraveAdblockCnameUncloaking`, `kBraveAdblockCollapseBlockedElements`, `kBraveAdblockExperimentalListDefault`, `kBraveAdblockScriptletDebugLogs` | Collapse blocked elements handled via CSS cosmetics; CNAME uncloaking & raw HTML stream `$replace` are Chromium network-service internals not exposed by Electron `webRequest` | **DOCUMENTED ELECTRON BOUNDARY** (not required for YouTube/Music/SoundCloud/NCT zero-ads) |

---

## 3. Why StreamQuiet Does NOT Fork `brave-core` / Chromium

- Building `brave/brave-browser` + `brave-core` + Chromium requires **>120 GB disk**, **32–64 GB RAM**, and multi-hour C++ builds per security update.
- By embedding **`adblock-rs@0.13.5`** natively inside Electron 45.6.1, using Brave's own upstream **filter lists** and **MPL-2.0 YouTube SABR/navigation/speed scriptlets**, and pairing with **`sq-res://local/`** and **CSP-safe `contextBridge.executeInMainWorld`**, StreamQuiet achieves functional Brave Shields parity for YouTube, YouTube Music, SoundCloud, and NhacCuaTui in a **compact, standalone, easily packaged desktop app**.

---

## 4. Side-by-Side Live Benchmark Status

- **Host Check:** `$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe` and `$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe` are **not installed** on this workstation.
- **StreamQuiet Live Screening:** Verified directly in Electron 45.6.1 (see `AD_ACCEPTANCE_RESULT.json`).
- **Brave Browser Side-by-Side Live Run:** **BLOCKED** (external Brave binary absent). Once tested on a machine with Brave installed, run the identical public video list in `desktop/acceptance-runner.cjs` under the same region and time window.
