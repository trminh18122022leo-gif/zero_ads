# StreamQuiet 6.0 — Filter & Procedural Compatibility Report (Phases 5–6)

**Status:** VERIFIED (7/7 live upstream lists + `!#include` expansion + native procedural_actions)

---

## 1. Live Filter Corpus Breakdown (`npm run test:lists:strict`)

| Source List | Permission | Raw Lines | Emitted Lines | `!#include` Expanded | Unknown `!#if` | Status |
|---|---|---|---|---|---|---|
| `easylist.to/easylist/easylist.txt` | `0` (Standard) | 81,843 | 81,843 | 0 | 0 | VERIFIED |
| `easylist.to/easylist/easyprivacy.txt` | `0` (Standard) | 57,851 | 57,851 | 0 | 0 | VERIFIED |
| `uAssets/filters/filters.txt` (+10 includes) | `1` (uBO Trusted) | 42,872 | 41,542 | 10 (`filters-general`, `2020..2026`, `link-shorteners`, `mobile`) | 0 | VERIFIED |
| `uAssets/filters/unbreak.txt` | `1` (uBO Trusted) | 6,103 | 6,032 | 0 | 0 | VERIFIED |
| `uAssets/filters/privacy.txt` (+1 include) | `1` (uBO Trusted) | 3,677 | 3,583 | 1 (`resource-abuse.txt`) | 0 | VERIFIED |
| `uAssets/filters/quick-fixes.txt` | `1` (uBO Trusted) | 672 | 597 | 0 | 0 | VERIFIED |
| `brave/adblock-lists/brave-specific.txt` | `3` (Brave+uBO) | 179 | 179 | 0 | 0 | VERIFIED |
| **Total Live Corpus** | — | **193,197** | **191,627** | **11** | **0** | **VERIFIED** |

## 2. Investigation of the P4 "3,345 Unsupported Procedural Rules"

In P4, `procedural-rules.cjs` used a narrow regex accepting only 3 bespoke `sq-hide-*` names and 8 hardcoded YouTube tag names, misclassifying every upstream `+js(...)` scriptlet and procedural filter across all domains as "unsupported" (`0 supported / 3,345 unsupported`).

With the upgraded Brave Rust native pipeline + full 7-list corpus (11,127 extended rules total):

| Extended Rule Category | Count (7-List Live Corpus) | Handling Engine | Compatibility |
|---|---|---|---|
| Scriptlets (`##+js(...)`) — Supported | **7,326** | Native `adblock-rs` `ResourceStorage` + `PermissionMask` + CSP-safe `runBraveScriptletCalls` | **VERIFIED** |
| Native CSS `:has(...)` | **1,170** | Native Chromium CSS via `adblock-rs` `hide_selectors` + `cosmetic.cjs` | **VERIFIED** |
| Native Procedural Operators & Actions (`:has-text`, `:upward`, `:matches-css`, `:matches-attr`, `:matches-path`, `:min-text-length`, `:xpath`, `:style`, `:remove`, `:remove-attr`, `:remove-class`) | **1,242** | Native `adblock-rs` `procedural_actions` + isolated-world executor `procedural-controller.cjs` (world 1014) | **VERIFIED** |
| Scriptlets — Intentionally Excluded / Long-Tail (`rpnt`, `trusted-set-cookie`, rare non-YT site scriptlets) | **1,389** | Safely skipped (security policy / non-YouTube) | **EXCLUDED BY POLICY** |
| **Total Supported Extended Rules** | **9,738 / 11,127 (87.5%)** | — | **VERIFIED** |

## 3. Distribution & Recovery Hardening

- **Bundled Bootstrap (`desktop/bootstrap-filters.txt`)**: Cold offline installs immediately compile Brave Rust with core YouTube/EasyList/uAssets rules instead of degrading to 5-host basic mode.
- **Compression & Safe Redirects (`desktop/bounded-http.cjs`)**: Supports bounded `gzip`/`deflate`/`br` decompression (zip-bomb capped at `maxBytes`), HTTPS-only redirects (max 3), and exponential backoff retries.
- **Fast Binary Cache (`engine-cache-v1.bin`)**: SHA-256 keyed by all preprocessed list contents + resource catalog checksum; invalidates atomically on any rule or resource update.
- **Atomic 2-Generation Rollback**: Preserves `filter-lists-v2.json.previous` with SHA-256 verification; corrupt caches or failed refreshes never disable active filtering.
