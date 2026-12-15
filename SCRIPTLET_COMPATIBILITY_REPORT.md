# StreamQuiet 6.0 — Scriptlet Compatibility Report (Phase 4)

**Status:** VERIFIED (23 locally authored, audited scriptlets registered in Brave Rust `ResourceStorage` with `PermissionMask` enforcement)

---

## 1. Security Model

- **Zero remote code execution:** Filter lists can NEVER inject arbitrary JavaScript into StreamQuiet.
- **Native Rust `PermissionMask` enforcement:**
  - `0` (`STANDARD`): EasyList, EasyPrivacy, untrusted/custom rules.
  - `1` (`UBO_TRUSTED`): Verified `uBlockOrigin/uAssets/master/filters/*` lists.
  - `2` (`BRAVE_TRUSTED`): Verified `brave/adblock-lists/master/brave-lists/brave-specific.txt`.
- **CSP & Trusted-Types safe delivery:** `adblock-rs` compiles matched scriptlet rules into `injected_script`; `scriptlet-catalog.cjs` parses only verified local function calls (`extractTypedCalls`) into typed `{ fn, args }` tuples executed synchronously at `document_start` via `contextBridge.executeInMainWorld` (zero `eval`, zero inline `<script>` tags).
- **Intentionally excluded unsafe scriptlets:** `rpnt` (arbitrary inline script text injection) and `trusted-set-cookie` are deliberately NOT registered.

## 2. Registered Scriptlet Inventory (`desktop/scriptlet-catalog.cjs`)

| Scriptlet Name | Aliases | Permission Level | YouTube Relevant | Verified |
|---|---|---|---|---|
| `set-constant.js` | `set.js` | `0` (Standard) | Yes (`ytInitialPlayerResponse.*`) | VERIFIED |
| `json-prune.js` | — | `0` (Standard) | Yes (`adPlacements`, `adSlots`, `playerAds`, Shorts `isAd`) | VERIFIED |
| `json-prune-fetch-response.js` | — | `0` (Standard) | Yes (`/player`, `/get_watch`, `/playlist`, `/resolve_url`, `/reel_watch_sequence`) | VERIFIED |
| `json-prune-xhr-response.js` | — | `0` (Standard) | Yes (`/player`, `/get_watch`) | VERIFIED |
| `json-edit-fetch-response.js` | — | `0` (Standard) | Yes (`/get_watch` `adSlotRenderer`) | VERIFIED |
| `nano-setTimeout-booster.js` | `nano-stb.js` | `0` (Standard) | Yes (17000ms anti-adblock delay) | VERIFIED |
| `nano-setInterval-booster.js` | `nano-sib.js` | `0` (Standard) | General | VERIFIED |
| `no-setTimeout-if.js` | `nostif.js`, `setTimeout-defuser.js` | `0` (Standard) | General | VERIFIED |
| `no-setInterval-if.js` | `nosiif.js`, `setInterval-defuser.js` | `0` (Standard) | General | VERIFIED |
| `abort-on-property-read.js` | `aopr.js` | `0` (Standard) | General | VERIFIED |
| `abort-on-property-write.js` | `aopw.js` | `0` (Standard) | General | VERIFIED |
| `abort-current-script.js` | `acs.js`, `abort-current-inline-script.js` | `0` (Standard) | General | VERIFIED |
| `addEventListener-defuser.js` | `aeld.js` | `0` (Standard) | General | VERIFIED |
| `no-window-open-if.js` | `nowoif.js` | `0` (Standard) | General | VERIFIED |
| `no-fetch-if.js` | — | `0` (Standard) | General | VERIFIED |
| `no-xhr-if.js` | — | `0` (Standard) | General | VERIFIED |
| `remove-attr.js` | `ra.js` | `0` (Standard) | General | VERIFIED |
| `remove-class.js` | `rc.js` | `0` (Standard) | General | VERIFIED |
| `remove-node-text.js` | `rmnt.js` | `0` (Standard) | Yes (`window,"fetch"`) | VERIFIED |
| `trusted-replace-fetch-response.js` | `trusted-rpfr.js` | `1` (uBO Trusted) | Yes (`"adPlacements"`/`"adSlots"` -> `"no_ads"`) | VERIFIED |
| `trusted-replace-xhr-response.js` | — | `1` (uBO Trusted) | Yes (`/player`, `/playlist`, `/watch`) | VERIFIED |
| `trusted-prevent-dom-bypass.js` | — | `1` (uBO Trusted) | Yes (`Node.prototype.appendChild` `fetch`/`Request`) | VERIFIED |
| `brave-video-bg-play.js` | — | `2` (Brave Trusted) | Yes (YouTube Music) | VERIFIED |

## 3. Coverage Across Live 7-List Corpus (193,197 Filter Lines)

- **Scriptlet rules supported natively:** **7,326 / 8,715 (84.1%)** across all 7 live lists (up from **0 / 3,162 (0.0%)** in P4).
- **YouTube active ad-blocking scriptlets supported:** All primary YouTube ad-pruning, fetch/XHR replacement, iframe bypass defense, and timer boost scriptlets are active and verified.
