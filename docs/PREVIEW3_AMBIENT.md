# StreamQuiet 4.0 Preview 3 — Adaptive Ambient

## Scope
Original implementation inspired by https://github.com/WesselKroos/youtube-ambilight (MIT), not a bundled copy of the extension or its WebGL implementation. Previous P2 source, 85% zoom, brand icons, V18 Hub and exclusive audio focus retained. `streamquiet/web/style.css` unchanged. Three new narrowly scoped dedicated advertising hosts referenced from https://github.com/Ardaozhan/pure_tube/blob/main/lib/services/adblock_filter.dart. No wholesale source copied. The prior local segment engine is retained. No online ad-timing detector, stream extraction, Premium spoofing, DRM bypass, embedded libmpv, or native Spotify engine added.

## Controls
- YouTube/YT Music/Spotify workspace: click ✧ beside Account; choose mode in native dialog.
- Hub: Settings → Giao diện → ✧ Ambient Visual Engine. Requires Electron desktop, not standalone browser Hub.
- The mode is shared across the app, persisted in `ambient-preferences.json` in Electron userData, not in profile data. Dialog reports last measured update rate and mean work cost where available, not video FPS.

| Mode | Update target cap | Sample size | Notes |
|---|---:|---|---|
| Off | 0 | none | no scheduled effect |
| Eco | 12/s | 24×14 | low work budget |
| Balanced | 24/s | 32×18 | can fall back to Eco |
| Ultra | 60/s | 48×28 | can fall back to Balanced/Eco |
| Adaptive | 12–60/s | selected automatically | starts Balanced, starts Eco for <=4 logical cores or <=4 GB reported device memory; weak device ceiling Balanced |

Actual rates are lower when scheduling, video frame rate and rendering load limit throughput. No forced changes to video resolution, decoder, provider playback or user quality selection. Uses Canvas 2D tiny samples, four edge averages, heuristic symmetric dark-border detection, exponential color smoothing and CSS box shadow. Compositing acceleration depends on Chromium/OS. Not direct WebGL or external TV LED control. No frame upload/storage. Three consecutive expensive samples, late updates, or elevated dropped frames reduce tier; 120 good observations can raise the tier up to its ceiling. Reduced motion uses a static video color; pausing hides video glow; static artwork updates slowly if selected. Hidden tabs and minimized windows stop scheduling. Protected media or CORS may use brand-color fallback, no repeated read attempts for same source; missing artwork selector shows no effect. Fullscreen or almost-fullscreen viewport: suppress glow to avoid obscuring player. No forced overlay over controls; shadow may be occluded by provider UI. Provider-specific DOM can change.

## Network filter change and caveat
- Existing opt-out and self-reported Free/Premium choices kept; Premium disables filter. Added `adservice.google.com`, `pagead.l.google.com`, `ads-fa.spotify.com` to dedicated-host rules. No generic path filters, blocking media CDN or authentication endpoints. Hover request count in toolbar to inspect per-host counts. Counts are session-only; host labels only, no full URLs. No claims about actual ads prevented. If playback breaks, disable filter and reload. YouTube API policies prohibit blocking ads through API services: https://developers.google.com/youtube/terms/developer-policies-guide. Check provider terms before distributing; neither this nor upstream claims establish 100% ad-free playback. No actual online ad test in this environment.

## Local acceptance
1. Back up existing library/config; extract into separate folder, `npm.cmd install --no-audit --no-fund`, `npm.cmd start`. See LOCAL_WINDOWS.md for requirements. If dependency install fails, record exact error; no verified lockfile/Windows installer delivered.
2. On YouTube watch page, select Adaptive and play both bright and dark scenes; check that glow does not obstruct controls, and inspect diagnostic dialog. Switch to Eco/Ultra, compare Windows Task Manager CPU/GPU and actual player dropped frames for 60 s each; do not infer GPU load from sample work time.
3. Repeat for YT Music and Spotify now-playing artwork, local MP4; cross-origin fallback/no effect is an expected limitation. Test pause, switch tabs, minimize/restore, off, reduced motion and fullscreen. Verify zoom stays 85%, old tabs stay silent, provider URLs preserved.
4. Test network filter ON/OFF with same account and several videos; record preroll/midroll/banner/audio ads observed, failures, and request counts separately. The app must not claim no ads just because blocked-request counts increase. Compare against supported ad-free account benefits; do not share credentials/logs containing sensitive URLs.
5. Validate native Windows build/installer and online login, DRM, stability separately. `BUILD_APP.cmd` remains existing packaging configuration, not an accepted release.

## Evidence
113 Python tests + 47 Node tests = 160 passed. Chromium Hub and toolbar regression, actual Chromium synthetic-video Canvas 2D sampling, color transition, pause, inactive, reduced motion, artwork and simulated CORS denial passed. Main.cjs mocked Electron test checks mode persistence, active/inactive configure, minimize/restore. Measured fixture sample update ~20/s and ~3.8ms mean work on headless Chromium; not a hardware or Windows/provider benchmark. Logs in docs. Screenshots `4_preview3_ambient_fixture.png` (synthetic video), `4_preview3_provider_shell.png` (mock IPC); previous images historical. No live Electron, no online account/DRM, no GPU acceleration verification, no live ad-rate test.
