# StreamQuiet 6.0 — Root Cause Analysis (Phase 1 Live Reproduction)

**Date:** 2026-12-15  
**Status:** VERIFIED (Reproduced live inside StreamQuiet Electron 45.6.1 runtime with CDP + IPC instrumentation)

---

## 1. Live Ad Reproduction Evidence

Executed real public YouTube & YouTube Music sessions inside Electron `45.6.1` using StreamQuiet's exact `ads.cjs`, `filter-engine.cjs`, `brave-engine.cjs`, `cosmetic.cjs`, `dom-cosmetics.cjs`, `procedural-controller.cjs`, `player-filter-preload.cjs`, and `main.cjs`'s `playerSender` / `sq:player-filter-policy` IPC handler with the real cached 6-list `filter-lists-v2.json` (`Brave Rust`, `ready: true`, `generation: 1`, `lists: 6/6`).

### Observed Live Failures (Pre-Fix)

| Session | URL / Flow | `hook` (Preload) | `adShowing` | `getPlayerResponse()` Ads | Observed Ad Behavior |
|---|---|---|---|---|---|
| `YT-SPA-3-Despacito` | `https://www.youtube.com/watch?v=kJQP7kiw5Fk` | **`false`** | **`true`** | `adPlacements: true`, `adSlots: true`, `playerAds: true` | **15.04s pre-roll ad played** (`episode: 1`, `skipCount: 0`) |
| `YT-SPA-4-ShapeOfYou` | `https://www.youtube.com/watch?v=JGwWNGJdvx8` | **`false`** | **`true`** | `adPlacements: true`, `adSlots: true`, `playerAds: true` | **40.82s ad played with overlay** (`adOverlay: true`, `time: 5.77/40.82`, `episode: 1`, `skipCount: 0`) |
| `YT-Sidebar-SPA-Real` | Continued watch session | **`false`** | **`true`** | `adPlacements: true`, `adSlots: true`, `playerAds: true` | Same 40.82s ad still playing (`time: 17.92/40.82`) |

---

## 2. Hypothesis Verification Matrix (All 13 Phase-1 Hypotheses)

| # | Hypothesis | Verdict | Runtime Evidence |
|---|---|---|---|
| 1 | WebRequest listener overwritten by another module | **DISPROVED** | Codebase audit confirmed only `desktop/ads.cjs` registers `ses.webRequest.onBeforeRequest` on `persist:sq-youtube`; live capture logged 55 blocked ad requests (`doubleclick.net`, `googlesyndication.com`, `youtube.com/ptracking`, `pagead`). |
| 2 | Filter engine attached to wrong session partition | **DISPROVED** | Both `youtube` and `music` share `persist:sq-youtube`, and `ads.attach(ses, 'youtube')` fired on all requests. |
| 3 | Filter engine initialized after page navigation started | **DISPROVED** (on warm cache) / **PARTIAL** (on cold start) | `navigation-gate.cjs` delays navigation while `state === 'loading'`; on warm cache engine was ready (`generation: 1`) before navigation. |
| 4 | Engine silently fell back to basic or Ghostery in runtime | **DISPROVED** | Live snapshot confirmed `engineName: "Brave Rust"`, `quality: "native"`, `nativeError: ""`. |
| 5 | Persisted settings disabled filter | **DISPROVED** | `ad-preferences.json` has `enabled.youtube: true`, `modes.youtube: "advanced"`, `plans.youtube: "unknown"`. |
| 6 | Incorrect Premium detection | **DISPROVED** | `plans.youtube` was `"unknown"` (not `"premium"`). |
| 7 | Incomplete frame context | **PARTIAL** | Main-frame context works; sub-frames lacked scriptlet/cosmetic injection. |
| 8 | Request type mapping errors | **CONFIRMED (Minor)** | `TYPES` in `filter-engine.cjs` omits `'fetch'` -> `'xmlhttprequest'` and `'beacon'` -> `'ping'`. |
| 9 | Source URL inaccurately determined | **DISPROVED** | Diagnostics showed `contexts: { provider: 373, other: 0, unknown: 0 }`. |
| 10 | Native matcher received wrong inputs / ignored results | **CONFIRMED (High)** | `brave-engine.cjs` ignored `BlockerResult.rewritten_url` (`$removeparam`), ignored `urlCosmeticResources().injected_script`, `procedural_actions`, `exceptions`, `generichide`, and never called native `engine.hiddenClassIdSelectors()`. |
| 11 | Filter lists loaded but critical rules disabled/dropped | **CONFIRMED (Critical)** | `filter-preprocessor.cjs` omitted `cap_html_filtering`, `ext_ubol`, `env_mv3` etc., causing **71 lines** of `quick-fixes.txt` (including lines 71–88 core YouTube Chromium rules) to be silently discarded, plus all **11 `!#include` sub-lists** in `uAssets` ignored. |
| 12 | Renderer & preload failed to activate at document start | **CONFIRMED (Showstopper — RC-1)** | `main.cjs:36` assigned `e.returnValue` **twice** in sync IPC `sq:player-filter-policy` (`e.returnValue = {enabled: false}` then `e.returnValue = {enabled: true}`). In Electron 45.6.1, the first assignment commits the sync IPC reply immediately (`DOUBLE_SET_GOT={"enabled":false}`, `SINGLE_SET_GOT={"enabled":true}`), permanently disabling the player filter hook AND skip fallback in real runtime! |
| 13 | Cosmetic / procedural / scriptlet rules queried but not applied | **CONFIRMED (Critical — RC-2 & RC-5)** | `injected_script` was empty (`length: 0`) because `content-resources.cjs` registered 0 scriptlets; `procedural-rules.cjs` rejected 3,345/3,345 rules (`supported: 0`); `cosmetic.cjs` did not re-sync reliably on SPA transitions or apply `procedural_actions` / `:style()` actions. |

---

## 3. Ranked Root Causes to Fix

### RC-1 (Showstopper): Sync IPC `e.returnValue` Double Assignment in `desktop/main.cjs:36`
- **Mechanism:** `ipcMain.on('sq:player-filter-policy', e => { e.returnValue = {enabled: false}; if (!playerSender(e)) return; ... e.returnValue = {enabled: ...}; })`.
- **Proof (Electron 45.6.1):** Minimal test harness printed `DOUBLE_SET_GOT={"enabled":false} SINGLE_SET_GOT={"enabled":true}`.
- **Why unit tests missed it:** `main-focus.test.cjs` mocked `e` as a plain JS object where assigning `e.returnValue` twice overwrote the property.
- **Impact:** 100% of real StreamQuiet sessions ran with `policy.enabled === false` -> `hook: false` -> YouTube played full 15s–40s pre-roll ads without pruning or even skip-button assistance.

### RC-2 (Critical): Zero Native Brave Rust Scriptlet Integration
- `adblock-rs` 0.13.5 natively supports `ResourceStorage`, `PermissionMask`, `FilterSet.addFilters(rules, { permissions })`, `Engine.useResources(resources)`, and `Engine.urlCosmeticResources(url).injected_script`.
- StreamQuiet registered 0 scriptlets, passed no permissions for verified uAssets lists, and ignored `injected_script` completely.
- Consequently, all **28 YouTube scriptlets** in `uAssets` (`set`, `json-prune`, `json-prune-fetch-response`, `json-prune-xhr-response`, `json-edit-fetch-response`, `trusted-rpfr`, `trusted-replace-xhr-response`, `trusted-prevent-dom-bypass`, `trusted-edit-inbound-object`, `nano-stb`, `rpnt`, `rmnt`) had zero effect.

### RC-3 (Critical): `filter-preprocessor.cjs` Drops Chromium YouTube Quick-Fixes & All `!#include` Lists
- Unknown flags (`cap_html_filtering`, `ext_ubol`, `env_mv3`, `cap_ipaddress`, `ext_devbuild`, `adguard`, `env_native`) evaluated to `null`, dropping both `!#if` and `!#else` branches.
- In `quick-fixes.txt`, lines 71–88 (`!#if !cap_html_filtering` YouTube `trusted-rpfr` / `trusted-replace-xhr-response` / `rmnt`) were completely excluded.
- All 11 `!#include` directives in `uAssets/filters/filters.txt` and `privacy.txt` were dropped.

### RC-4 (High): Incomplete Player Payload Pruning & Anti-Bypass Defense
- `player-filter-preload.cjs` only inspected exact `/youtubei/v1/player` and rejected JSON arrays and nested `playerResponse` objects.
- Modern YouTube SPA navigation uses `/youtubei/v1/get_watch` (array-wrapped `[{playerResponse: ...}]`), `/youtubei/v1/navigation/resolve_url` (`unserializedPrefetchData.playerResponse`), `/youtubei/v1/reel/reel_watch_sequence`, `Response.prototype.text()`, XHR `responseText`, and hidden `<iframe>` `Node.prototype.appendChild` bypasses to obtain unpatched `fetch`/`Request`/`JSON.parse`.

### RC-5 (High): Native `procedural_actions` & `hiddenClassIdSelectors` Unused; Toy Regex Caused `0 / 3,345` Procedural Rules
- `procedural-rules.cjs` checked only 3 bespoke `sq-hide-*` names and 8 tags, marking 3,345 upstream scriptlet/procedural lines as `unsupported`.
- `adblock-rs` natively parses all 10 procedural operators (`css-selector`, `has-text`, `matches-attr`, `matches-css`, `matches-css-before`, `matches-css-after`, `matches-path`, `min-text-length`, `upward`, `xpath`) and 4 actions (`remove`, `style`, `remove-attr`, `remove-class`), plus native `hiddenClassIdSelectors(classes, ids, exceptions)` respecting `generichide`.

### RC-6 (High): Undersized Resource Catalog, Duplicate Ghostery Engine Overhead, & Network Layer Gaps
- Only 8 stub redirects loaded (`noop.xml` failing in `adblock-rs` due to MIME type mismatch); missing `noop-1s.mp4`, `noop-0.1s.mp3`, `2x2.png`, `32x32.png`, `doubleclick_instream_ad_status.js`, `googlesyndication_adsbygoogle.js`, `googletagmanager_gtm.js`, `google-analytics_analytics.js`, `noopvmap-1.0.xml`, etc.
- Live capture showed `redirected: 0`, `unsupportedRedirect: 1`, and `static.doubleclick.net/instream/ad_status.js` cancelled rather than redirected.
- `brave-engine.cjs` compiled a full duplicate Ghostery engine alongside Brave Rust (wasting RAM & startup CPU) and passed a deprecated 2nd arg to `new Engine(set, false)`.

### RC-7 (Medium): Filter Distribution & HTTP Resilience
- `bounded-http.cjs` rejects gzip/br encoding and safe 301/302 HTTPS redirects, lacks retry with exponential backoff, and StreamQuiet has no bundled bootstrap filter list for offline cold starts.

---

## 4. Additional Live-Discovered Root Causes (Found During Verification Loop)

### RC-8 (Critical — Found in Post-Fix Live Acceptance Run #1): Multiple `set-constant` Scriptlets Clobbered Shared Root Property Descriptor
- **Mechanism:** `uAssets` registers 3 separate `##+js(set, ytInitialPlayerResponse.<field>, undefined)` rules (`playerAds`, `adPlacements`, `adSlots`). Calling `Object.defineProperty(globalThis, 'ytInitialPlayerResponse', ...)` sequentially without chaining the previous getter/setter caused the 3rd rule (`playerAds`) to overwrite `installPlayerFilter()`'s `prune()` setter AND the `adPlacements` / `adSlots` traps.
- **Evidence:** Live CDP inspection of `9bZkp7q19f0` showed `iprPlayerAdsDesc.hasGet === true` while `iprPlaceDesc.hasGet === false` and `iprLens.ap === 1`.
- **Fix:** Chained `prevGet` / `prevSet` descriptors in `sqSetConstant` (`desktop/scriptlet-catalog.cjs` and `desktop/player-filter-preload.cjs`) and added a dedicated regression test in `desktop/brave-parity.test.cjs`. Re-inspection confirmed `iprLens: { ap: null, as: null, pa: null }` and `adShowing: false`.

### RC-9 (High — Found in Real Electron 45.6.1 Browser Fixture): Chromium `ERR_UNSAFE_REDIRECT` on `https://` -> `data:` Redirects
- **Mechanism:** Chromium 134+/Electron 45 blocks `webRequest.onBeforeRequest` redirects from `https://` subresources to `data:` URLs (`s.onerror`, `redirectStubRan: false`), preventing `doubleclick_instream_ad_status.js` and `noop.js` redirects from executing in real pages.
- **Fix:** Registered read-only privileged local protocol `sq-res://local/<name>` in `desktop/main.cjs`, `desktop/content-resources.cjs`, and `desktop/ads.cjs`. Verified `redirectEvent: "onload"` and `redirectStubRan: true` in `desktop/local-fixture-test.cjs` and `redirected: 19` in live YouTube sessions.

