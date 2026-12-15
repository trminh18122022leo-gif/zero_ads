# Preview 9 — Network Stability Hotfix

## Incident
Windows screenshot: main process `ERR_ASSERTION`, `assert(!this.paused)`, `Parser.finish`, `TLSSocket.onHttpSocketEnd` in bundled Undici. Matches upstream https://github.com/nodejs/undici/issues/5360. Source inspection identifies two production paths using global Node fetch (list refresh and SponsorBlock); exact failing request not known from stack alone.

## Changes
- `bounded-http.cjs`: Node HTTPS (normal TLS validation, fixed callers, no credentials/cookies/redirects, identity encoding, max byte budget, absolute deadline, reject truncated or aborted transfers, close unsuccessful responses). The test injection seam retains a bounded fetch fixture; production does not call global fetch here.
- `filter-engine.cjs`: use the reader for all five lists; retain last-known-good cache on failure, settle readiness as soon as a cached engine is ready, wake pending waiters on failure/close.
- `sponsor.cjs`: same reader, 404 treated as no segments, 1 MiB / 5 seconds limit.
- `navigation-gate.cjs`, `main.cjs`: first provider navigation waits up to 22 seconds (network deadline 20 seconds); opens immediately with usable cache, reports degraded mode if unavailable; stale navigation cannot overwrite latest request. No automatic reload during video playback.
- No UI layout, DB migration, media/CDN rules, or new ad blocking algorithm. Brave adapter and Ghostery requirements retained.

## Windows acceptance
1. Close existing StreamQuiet. Back up library and app data. Extract P9 separately. Do not clear cookies, app data, or library to repair this incident.
2. From folder containing package.json: `npm.cmd install --no-audit --no-fund` then `npm.cmd run test:filters`, `npm.cmd run test:lists` and `npm.cmd start`.
3. Inspect filter state via right-click shield; ready/stale with usable cache is different from merely having a package installed. 5/5 available and zero matcher errors is desirable. If degraded, update lists, then reload the page when not playing. No automatic reload.
4. Reopen three times with normal network and test an interrupted/slow connection. Hub must remain usable, no main-process assertion. Cold YouTube page may wait up to 22 seconds; warm cache should open immediately. Test first and later videos independently and record pre/mid/post-roll ads using existing CSV template. If the assertion reappears, provide stack and `npm.cmd ls electron @ghostery/adblocker`; do not assume Node installed on the PC is the Electron bundled runtime.

## Evidence and limits
Node v22.16.0 loopback HTTP fixture exercises the transport logic via injected request (not Windows Electron or real TLS). 102 JS pass, 2 skip (actual Brave and Ghostery unavailable), 126 Python pass. No live YouTube/Windows reproduction, no real filter-list download verification, no new UI benchmark. This removes the identified production Undici paths but cannot establish the assertion is eliminated in all runtime/dependency paths. First-video ads may persist with a fully ready engine; no claim of 95–100% ad-free.
