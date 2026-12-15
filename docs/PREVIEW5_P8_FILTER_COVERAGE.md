# P8 — Filter Readiness & Rule Coverage

## Scope
The user has successfully installed Ghostery but still observes YouTube pre-roll ads. A loaded engine and a blocked-request counter do not establish ad-free playback. This release improves the filter path without changing V18/Optical Glass, zoom 85%, two online workspaces, local library or database. No media CDN blocking, DRM changes, credential extraction or remote JavaScript execution. The existing native mpv bridge remains optional and external; this is not a full native YouTube client.

## Changes
- Core EasyList + EasyPrivacy plus uBlock Ads, Privacy and Unbreak. The additional sources are selected from lists used by Brave, not a complete Brave Shields port. Conditional blocks are omitted rather than interpreted with incorrect browser flags. No external includes or remote scriptlets executed.
- Per-list cache v2; reads legacy v1 cache. Failed list downloads retain prior valid copies. Core lists required; additional lists can be missing with stale/degraded status. Update is coalesced and last valid engine is retained on compilation failure. HTTPS fixed URLs, bounded bytes/time, no redirects or credentials.
- Filter initialization exposes loading state; online navigation can wait up to 2.5 seconds if no engine has loaded yet. A newer target supersedes an older pending target. Offline pages never wait. No automatic reload of a playing video.
- Request context uses initiating frame/referrer before fallback view URL. Counters distinguish evaluated, matched and protected requests; these are not numbers of ads. The request hook uses a constant-time engine-ready check. Protected media/auth/localhost remain unchanged.
- Engine cosmetic queries allow hide-only CSS, no script execution or URL resources. Existing local sponsored-card CSS is retained. Revision changes replace the old style and switching off removes the style. Engine-derived CSS applies to eligible YouTube web pages (not arbitrary sites). YT Music retains network filtering.
- Shield diagnostics show engine, list availability, matcher errors, CSS errors and protected request count. Stale state shows degradation. `test:lists` checks real network downloads and compilation; nonzero if required engine missing or any list absent. It does not play videos.

## Windows
Extract to a new directory, close old app, keep local library data.

```powershell
npm.cmd install --no-audit --no-fund
npm.cmd run test:filters
npm.cmd run test:lists
npm.cmd start
```

`test:filters` requires actual Ghostery; optional Brave can be installed using `npm.cmd run setup:brave` with Rust/MSVC toolchain (see P7). Right-click the shield; check Advanced, engine, 5/5 sources, matcher errors, and last update. Refresh lists if necessary, then reload the YouTube page manually. If playback breaks, switch to Basic or disable filtering and reload. Premium setting is self-declared; check that it has not disabled filtering for a Free account. Do not delete user data or run npm audit fix --force merely to fix ad filtering.

## Evidence / limitations
126 Python PASS, 91 Node PASS, 2 SKIP (actual dependencies unavailable). The actual list diagnostic exits 1 here because neither required Ghostery nor optional Brave is installed; registry DNS fails. New tests use controlled fixtures for list downloads and engine behavior. No current Chromium or Electron Windows live run; no live ads or playback verified. Ad acceptance result remains NO_EVIDENCE. No scriptlet execution, arbitrary resource replacement, full Brave browser integration, or embedded libmpv implemented in P8. No 95–100% claim. The remaining issue may include first-party or in-stream ads that cannot be resolved by these changes alone.

## References
- https://github.com/brave/brave-browser/wiki/Blocking-goals-and-policy (lists)
- https://github.com/brave/adblock-rust (engine)
- https://github.com/ghostery/adblocker/blob/master/packages/adblocker-electron/src/index.ts (integration API)
- https://github.com/uBlockOrigin/uAssets (upstream list authors and licenses; rules fetched at runtime, not bundled)
