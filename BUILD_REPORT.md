# StreamQuiet 6.0 — Build & Packaging Report (Phase 14)

**Date:** 2026-12-15  
**Status:** PARTIAL (Source build & native Electron 45.6.1 runtime verified; installer build ready via `scripts/BUILD_DESKTOP_WINDOWS.ps1`, unsigned, optional media binaries not staged)

---

## 1. Packaging Configuration Audit (`package.json`)

- **App ID:** `app.streamquiet.desktop`
- **Electron Runtime:** `45.6.1` (`x64`)
- **Packager:** `electron-builder@26.0.12` (NSIS installer + Portable x64)
- **Native Addon Unpacking (`asarUnpack`):**
  - `**/*.node`
  - `**/adblock-rs/**` (ensures `index.node` loads outside ASAR on end-user machines without Rust/Cargo/MSVC installed)
- **Bundled Filter Assets Included (`files`):**
  - `desktop/**/*` — includes `bootstrap-filters.txt`, `scriptlet-catalog.cjs`, `content-resources.cjs`, `webrequest-dispatcher.cjs`, `brave-engine.cjs`, `filter-engine.cjs`, `player-filter-preload.cjs`
  - Excludes test & harness scripts (`!desktop/*.test.cjs`, `!desktop/local-fixture-test.cjs`, `!desktop/acceptance-runner.cjs`)
- **Backend Packaging:** `PyInstaller` (`6.22.3` available on build host) bundles `hub_entry.py` + `streamquiet/web` into `build-backend/StreamQuietHub` -> `extraResources/hub`.

## 2. Dependency & License Summary (SBOM Snapshot)

| Package | Version | Scope | License | Role |
|---|---|---|---|---|
| `adblock-rs` | `0.13.5` | Optional (Primary Native) | MPL-2.0 | Brave Rust adblock engine native addon |
| `@ghostery/adblocker` | `2.20.3` | Dependency (Degraded Fallback) | MPL-2.0 | Fallback matcher if native addon unavailable |
| `electron` | `45.6.1` | Dev / Packaged Runtime | MIT | Desktop Chromium + Node runtime |
| `electron-builder` | `26.0.12` | Dev / Build Tool | MIT | Windows NSIS & Portable packager |
| Total locked npm packages | 352 | `package-lock.json` | Audited | — |

## 3. Signing & Optional Media Status

- **Code Signing:** **UNSIGNED** (no Authenticode certificate provisioned in this environment; never fabricate signatures).
- **Optional Media Binaries (`runtime/media`):** **NOT STAGED** (`mpv` / `yt-dlp` / `ffmpeg` not bundled in source workspace; embedded Chromium YouTube/YT Music and offline library work independently without them).
- **End-User Zero-Prerequisite Guarantee:** Packaged app bundles Electron 45.6.1, compiled `adblock-rs/js/index.node`, local resource/scriptlet catalogs, `bootstrap-filters.txt`, and `StreamQuietHub.exe` — end users do not need Rust, Cargo, MSVC Build Tools, Node.js, Python, Brave, or Chrome.
