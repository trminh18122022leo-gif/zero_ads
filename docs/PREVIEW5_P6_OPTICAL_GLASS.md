# StreamQuiet 5.0 Preview 6 — Optical Glass & Content Diagnostics

## UX
- Shared `attachDepth` in both Hub and shell spring engines, with stable button hit targets. Hover moves the icon up to ~3 CSS px and scales up to ~14%; press moves it inward and scales down. Velocity preserved during retargeting. Pointer-local radial reflection on glass; bounded spring settles and stops; reduced motion, blur and hidden-page resets.
- Stronger localized optical rim, layered shadows, translucent 18px dock and 22px control glass. Content cards remain stable. No animation of backdrop blur; no additional dependency. This is CSS glass, not native macOS Liquid Glass; separate provider WebContentsView pixels are not composited underneath the shell glass.
- Keep 8 destinations, compact toolbar, 85% app zoom, offline storage, Ambient, SponsorBlock and YouTube/YT Music only.

## Filter changes and limits
- `desktop/cosmetic.cjs` adds a local CSS layer for specified YouTube sponsored card containers on allowed HTTPS YouTube origins. Advanced only, disabled with Basic or filter off; no injection of third-party scripts, changes to media, DRM, CSP or authentication. CSS state is tracked per view, invalidated on full navigation, retained for in-page navigation, removed on disable. It does not cover all possible layouts or YouTube Music.
- `desktop/filter-engine.cjs` counts matching exceptions; previously matching exceptions were silently swallowed. Network filter lists and protected media/auth requests unchanged. The shield and config dialog show the matcher error count. Request count is NOT ads prevented.
- Ghostery remains optional dependency. To verify it on Windows run `npm.cmd install --no-audit --no-fund`, then `npm.cmd run test:filters`. Open YouTube, right click shield, select Advanced, update list, reload. If site breaks switch Basic or disable and reload. Do not interpret `Advanced` as proof of ad-free video.
- Ads inserted into the actual media stream and sponsorship without a community segment remain limitations. No measured ad-free ratio; no live provider, Windows FPS, or installer test.

## References
- Apple-inspired guidance: https://github.com/dickwu/apple-design-skill/blob/main/references/hig/liquid-glass.md and motion.md (from P5 design research).
- Ghostery core API: https://github.com/ghostery/adblocker/blob/master/packages/adblocker/README.md
- Electron integration known limitations: https://github.com/ghostery/adblocker/issues
