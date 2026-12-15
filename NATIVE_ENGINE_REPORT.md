# StreamQuiet 6.0 — Native Engine Report (Phase 3)

**Status:** VERIFIED (Node `v24.18.0` and Electron `45.6.1`)  
**Engine:** `adblock-rs@0.13.5` (MPL-2.0, `x86_64-pc-windows-msvc`, Rust `1.98.1`)

---

## 1. API Audit & Fixes Applied

| Feature | P4 Baseline | Current Implementation | Verification |
|---|---|---|---|
| `new Engine(filterSet)` | Passed deprecated 2nd arg `false` (console warning spam) | Single-arg constructor (`new lib.Engine(set)`) | Zero deprecation warnings in Node & Electron |
| `FilterSet.addFilters(text, opts)` | Single flat string, `permissions: 0` for all lists | Per-source `{ text, permissions }` with native `PermissionMask` (`0`, `1`, `2`) | `permissionMask: true` in `native-capabilities.cjs` & `brave-parity.test.cjs` |
| `Engine.check(url, src, type, method, true)` | Ignored `rewritten_url` (`$removeparam`) | Honors `should_block`, `redirect`, `important`, and `rewritten_url` (guarded) | Verified in `brave-engine.cjs` + `filter-engine.cjs` |
| `Engine.urlCosmeticResources(url)` | Read `hide_selectors` only; discarded `injected_script`, `procedural_actions`, `exceptions`, `generichide` | Full extraction of all 5 fields + URL cache | `cosmetic: true`, `procedural: true`, `scriptlets: true` |
| `Engine.hiddenClassIdSelectors(classes, ids, exceptions)` | Unused (fell back to Ghostery) | Called natively; skipped automatically when `generichide === true` | `domCosmetic: true` |
| `Engine.useResources(resources)` | Loaded 8 inert stubs (`noop.xml` failed due to `application/xml`) | Loads 17 redirect resources (`text/xml` fixed) + 23 scriptlets + shared `fn/javascript` helper | 17/17 redirects + 23/23 scriptlets PASS |
| `Engine.serialize()` / `deserialize()` | Unused | Persisted to `engine-cache-v1.bin` keyed by SHA-256 of lists + catalog | `serialization: true`; warm boot deserializes cleanly |
| Duplicate Ghostery Engine | Parsed full Ghostery engine alongside Brave Rust | Removed when Brave Rust has native cosmetics; Ghostery strictly degraded fallback | Single-engine RAM footprint |

## 2. Verified Capability Probe Output (Electron 45.6.1 & Node 24.18.0)

```json
{
  "matcher": true,
  "exception": true,
  "firstParty": true,
  "domainException": true,
  "cosmetic": true,
  "domCosmetic": true,
  "procedural": true,
  "scriptlets": true,
  "permissionMask": true,
  "serialization": true,
  "resources": {
    "noop.js": true,
    "noop.txt": true,
    "noop.json": true,
    "1x1.gif": true,
    "2x2.png": true,
    "noop.css": true,
    "empty.json": true,
    "noop.html": true,
    "noop.xml": true,
    "noop-vmap1.0.xml": true,
    "noop-0.1s.mp3": true,
    "noop-1s.mp4": true,
    "doubleclick_instream_ad_status.js": true,
    "googlesyndication_adsbygoogle.js": true,
    "googletagmanager_gtm.js": true,
    "google-analytics_analytics.js": true,
    "google-analytics_ga.js": true
  }
}
```
