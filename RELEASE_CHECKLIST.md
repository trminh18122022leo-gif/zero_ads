# StreamQuiet 6.0 — Release Checklist

**Date:** 2026-12-15

| Gate | Status | Evidence |
|---|---|---|
| Standalone runtime (no Brave/Chrome required) | **VERIFIED** | `desktop/main.cjs`, `npm run check:electron` |
| Brave Rust native addon active in Electron 45.6.1 | **VERIFIED** | `SQ_ELECTRON_NATIVE_PROBE_PASS`, `NATIVE_READY` |
| Zero deprecation warnings in `adblock-rs` | **VERIFIED** | Single-arg `new Engine(set)` |
| RC-1 sync IPC `e.returnValue` single-assignment fix | **VERIFIED** | `desktop/brave-parity.test.cjs` + live Electron runs (`hook: true`) |
| Redirect resource catalog (17/17) + `sq-res://local/` protocol | **VERIFIED** | `desktop/local-fixture-test.cjs` (`SQ_LOCAL_FIXTURE_PASS`), live `redirected: 19` |
| Audited scriptlet catalog (23 scriptlets) + `PermissionMask` | **VERIFIED** | `desktop/brave-parity.test.cjs`, `native-capabilities.cjs` (`scriptlets: true, permissionMask: true`) |
| Native procedural_actions + CSS `:has()` + `generichide` | **VERIFIED** | 9,738 / 11,127 extended rules supported (87.5%), 0 unknown `!#if` |
| Unified WebRequest dispatcher | **VERIFIED** | `desktop/webrequest-dispatcher.cjs`, `desktop/ads.cjs` |
| Filter distribution: compression, redirects, retries, `!#include`, bootstrap, binary cache, rollback | **VERIFIED** | `npm run test:lists:strict` (7/7 lists), `brave-parity.test.cjs` |
| Automated Node test suite | **VERIFIED** | `141 / 141 PASS` (`npm test`) |
| Automated Python backend test suite | **VERIFIED** | `127 / 127 PASS` (`py -3 -m unittest discover`) |
| Local Electron browser fixture | **VERIFIED** | `SQ_LOCAL_FIXTURE_PASS` (6/6 assertions) |
| Live YouTube & YT Music screening suite | **VERIFIED (SCREENING)** | `AD_ACCEPTANCE_RESULT.json` (zero `AD_SHOWN`, zero `AD_SKIPPED`) |
| Full 100-session per-group acceptance (Unauth + Auth Free) | **PARTIAL / BLOCKED** | Screening passed; 100-session per-group + authenticated Free account login require extended run & user Google login |
| Side-by-side Brave Browser live benchmark | **BLOCKED** | Brave Browser not installed on host |
| Signed Windows installer + clean-VM smoke test | **NOT_STARTED / BLOCKED** | Unsigned environment; `scripts/BUILD_DESKTOP_WINDOWS.ps1` ready |
