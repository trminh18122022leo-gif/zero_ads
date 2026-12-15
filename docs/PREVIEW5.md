# StreamQuiet 3.0 Desktop Preview 5 — changes and release gates

This is an incremental update to the exact Preview 4 source archive. No upstream code was copied. All existing service views and narrow network filter are retained; no new ad-blocking mechanism is claimed.

## New features
- Live Data > YouTube · Watchlist (10s): paste 1–50 YouTube video IDs, comma/space separated. Save by clicking Lấy dữ liệu. The selection is stored in SQLite settings per Hub profile; empty input clears it. Duplicate IDs are removed and sorted. Batch metadata is fetched via one `videos.list` call per cycle. UI shows compact monitoring rows, views/likes/comment counts when provided and unavailable IDs. IDs are not credentials. Results remain memory-only. Watchlist is demand-driven while Live Data is visible; no background polling or push implementation.
- Sync safeguards: estimated combined session quota ceiling (10000 units, search estimated 100, other 1), existing 90-search/8000-other caps retained. This is a conservative local heuristic, not authoritative provider quota; resets on UTC day/restart. HTTP 403/429 cool down provider requests. Freshness threshold remains 15 seconds since last receipt, not origin event age. One watchlist can contain up to 50 IDs; 24 hours of continuous 10s calls is 8640 calls, so the local 8000-other cap stops it sooner. Search, actual server quotas, network and API caching can reduce effective cadence.
- Hub supervision: 20s startup timeout, two retry attempts (1s/3s), manual retry after exhaustion. A 60s healthy period renews the retry budget. Views keep their previous independent behavior; if the Hub exits, its view is closed and app returns to YouTube. OAuth tokens held in Hub memory are lost on restart; reconnect when needed. Renderer crash shows recovery hint. Recovery state machine tested separately; Electron event wiring not run.
- Windows build preflight: checks for expected versioned Setup and Portable filenames; refuses to overwrite the exact existing targets; publishes nothing automatically; checks size and hashes both. New manual GitHub Actions workflow can be used on a repository containing this source, subject to Actions availability, network access and dependency resolution. Not executed here; no EXE supplied.
- UI: compact Watchlist rows with missing IDs and explicit freshness warning, retained Apple/V18 design.

## Verification and open gates
- Python 48 tests, Node 18 tests; no upstream/online tests. UI integration via offline Chromium DOM, using JS fetch bridge to real loopback HTTP backend. Provider responses are fixtures; remote embeds are mocked or not loaded, not proof of media playback. WAV file decoding and speed change verified. Direct browser navigation blocked by host administrator policy. Bridge deliberately doesn't exercise browser CSP/origin checks (separate server tests exercise header checks).
- No Electron runtime, no Windows EXE, no production login/playback, no live API credentials, no real ad effectiveness, no proof of origin-to-screen <15s. No full YouTube/PureTube/Flow/Stream Tube parity. Google login, Spotify DRM, shared playback/account features depend on platform support. Official tabs retain their platform UI; own design applies to shell/Hub. Upstream engine still external. No native player, synchronized lyrics, advanced music engine or device sync added.

## Build options
1. Windows: use BUILD_APP.cmd with Node.js LTS and Python; internet required for dependencies. See BUILD_DESKTOP.md. Build is unsigned. Never treat old artifacts as new output.
2. Optional manual CI: put source in your own GitHub repository, open Actions > Windows desktop build (manual) > Run workflow. After a successful run, download the unsigned artifact. This workflow is supplied but untested and may consume Actions minutes. Do not commit API keys or userData.

## Next acceptance gates
1. Build Windows installer/portable, launch on clean test VM with no separately installed runtimes.
2. Verify service views, login, switching, playback, crash recovery, app shutdown and profile isolation (Hub profiles are not service account profiles).
3. Configure authorized APIs; measure latency and quota with batch watchlist. Record real data age and origin event timestamps where available.
4. Verify network filtering on real media, with filter on/off and false-positive checks; request counts do not measure ads removed. No claim of removal of same-stream ads.
5. Complete remaining parity functions subject to authorized APIs, platform rights and supported playback.
