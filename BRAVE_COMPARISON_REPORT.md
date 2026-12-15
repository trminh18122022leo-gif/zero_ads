# StreamQuiet 6.0 — Brave Comparison Report (Phase 10)

**Date:** 2026-12-15  
**Status:** PARTIAL (Host does not have external Brave Browser installed for side-by-side runtime benchmarking; engine/rule parity verified directly against Brave's `adblock-rust` 0.13.5 core and `brave/adblock-lists`)

---

## 1. Host Environment Check

- Checked `$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe`: **Not installed**
- Checked `$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe`: **Not installed**
- Per Non-Negotiable Requirements #1–#5, StreamQuiet runs completely standalone and does not require or invoke Brave Browser.

## 2. Architectural & Capability Comparison (Brave Shields vs. StreamQuiet 6.0)

| Dimension | Brave Shields (Desktop) | StreamQuiet 6.0 (Current) | Parity Assessment |
|---|---|---|---|
| Core Rust Engine | `brave/adblock-rust` (C++/Rust FFI in `brave-core`) | `adblock-rs@0.13.5` (Node native addon inside Electron 45.6.1) | **PARITY** |
| Network Blocking & Exceptions | `Engine::check_network_request` + `important` + `$removeparam` | `engine.check(url, src, type, method, true)` + `rewritten_url` + unified WebRequest dispatcher | **PARITY** |
| Resource Redirects | `ResourceStorage` (`brave/adblock-resources` + uBO resources) via `URLLoaderThrottle` | 17 local SHA-256-verified inert redirects via `sq-res://local/` privileged read-only protocol | **HIGH PARITY** (YouTube-critical stubs covered) |
| Scriptlets & `PermissionMask` | `ResourceStorage` + Bit 0 (uBO trusted) / Bit 1 (Brave trusted) injected at `document_start` | 23 audited local scriptlets + Bit 0/1 `PermissionMask` executed via CSP-safe `contextBridge.executeInMainWorld` at `document_start` | **HIGH PARITY** (unsafe `rpnt`/`trusted-set-cookie` intentionally excluded) |
| Cosmetic & Generic DOM Rules | `url_cosmetic_resources().hide_selectors` + `hidden_class_id_selectors` + `generichide` | Native `urlCosmeticResources` + `hiddenClassIdSelectors` + `generichide` + `cosmetic.cjs` user CSS | **PARITY** |
| Procedural Filtering | `adblock-rust` `procedural_actions` in renderer content script | Native `adblock-rs` `procedural_actions` (all 10 operators, 4 actions) in isolated world 1014 | **PARITY** |
| Filter Lists | EasyList + EasyPrivacy + uAssets (with includes) + Brave Lists | Same 7 upstream lists including 11 expanded `!#include` sub-lists + `brave-specific.txt` | **PARITY** |
| CNAME Uncloaking / `$replace` HTML Filtering | Native DNS CNAME uncloaking in network service | Not available in Electron `webRequest` API (documented Electron boundary) | **ELECTRON LIMIT** (not required for YouTube ad blocking) |

## 3. Side-by-Side Live Benchmark Status

- **StreamQuiet Live Screening:** Verified directly in Electron 45.6.1 (`AD_ACCEPTANCE_RESULT.json`).
- **Brave Browser Side-by-Side Run:** **BLOCKED** — Brave Browser binary is not installed on this machine. Once Brave is installed on a test workstation, run the same public video list (`YT_WATCH_VIDEOS`, `YT_MIDROLL_VIDEOS`, `YTM_TRACKS` from `desktop/acceptance-runner.cjs`) in the same region and time window to complete side-by-side statistical comparison.
