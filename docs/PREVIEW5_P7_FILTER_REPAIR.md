# StreamQuiet 5.0 Preview 7 — Filter Runtime Repair & Brave adapter

## Root cause
The supplied Windows screenshot shows `MODULE_NOT_FOUND` for `@ghostery/adblocker`. P6 put this package in optionalDependencies; npm could skip it and START_DESKTOP.cmd only checked Electron. The underlying npm install failure is not known from the screenshot. P7 makes Ghostery 2.20.3 a required dependency, checks real matcher behavior before npm start and before release packaging, and makes degraded Advanced mode visually distinct. Runtime still retains basic fallback so an already-installed app can be used for local media. Do not delete the user library or application data to fix npm.

## Windows repair and start
Close the old app. Extract P7 to a new directory and open PowerShell inside it (the directory containing package.json).

```powershell
npm.cmd config get registry
npm.cmd ping --registry=https://registry.npmjs.org/
npm.cmd install --no-audit --no-fund
npm.cmd run test:filters
npm.cmd start
```

If npm install fails, capture the first npm error code and associated message. Do not use --ignore-scripts or --omit=optional for the native Brave build. No npm lockfile was generated in this environment (registry inaccessible). START_DESKTOP.cmd also checks and attempts to install dependencies if missing. `npm run check:filters` must show PASS for Ghostery; a warning about missing Brave is normal until you install the optional engine.

## Optional official Brave engine
P7 includes a runtime adapter for the official `adblock-rs` Node binding. It selects Brave only after its synthetic block/allow/request-type self-test passes. Otherwise it uses validated Ghostery. It does not fork Brave/Chromium, ship Brave Shields or run remote scriptlets. Both engines use the same two existing EasyList/EasyPrivacy sources, the existing per-session listener, safety exceptions and cache. The existing narrow cosmetic layer remains unchanged. The native library needs Rust/Cargo and on Windows the MSVC C++ build toolchain/Windows SDK; the package compiles at install. Do not install development tools automatically without consent. With the toolchain installed:

```powershell
rustc --version
cargo --version
npm.cmd run setup:brave
npm.cmd run test:filters
npm.cmd start
```

The setup command installs pinned `adblock-rs@0.13.6` into optionalDependencies and then explicitly checks the native matcher. It returns a nonzero exit if the package was skipped or cannot load. Restart after installation. The native package is not included in this ZIP. npm package availability was checked using public sources; the actual install/build was not possible in this runtime. Native Node/Electron compatibility must be verified on the target computer.

Right-click the shield: check engine name, state and last list update. If Advanced is requested but not ready, the shield shows a warning outline and tooltip. Refresh lists if necessary. Basic and Disabled remain available; Premium retains its existing user-declared policy. The engine counts matched requests, not advertisements actually shown.

## References
- https://github.com/brave/adblock-rust (MPL-2.0; official Node binding)
- https://github.com/brave/adblock-rust/blob/master/js/example.mjs (FilterSet / Engine / check)
- https://www.npmjs.com/package/adblock-rs
- https://www.npmjs.com/package/@ghostery/adblocker
- https://github.com/ghostery/adblocker

## Acceptance
126 Python PASS, 81 JavaScript PASS, 2 SKIP (real Ghostery and Brave unavailable). Negative preflight exits nonzero with missing package. No live website or Electron/Windows runtime verification; no proven percentage of ad-free playback. No changes to library database, layout, optical glass, media permissions, playback, SponsorBlock or stored user data. Brave network adapter is not the full Brave browser: no scriptlet/resource replacement integration, no guaranteed pre/mid-roll removal. Media CDN and authentication safeguards remain.
