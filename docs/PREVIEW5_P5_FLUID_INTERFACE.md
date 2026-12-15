# Preview 5 — Fluid Interface & Compact Chrome

## Sources and design choices
Reviewed [Apple Design Skill](https://github.com/dickwu/apple-design-skill), its [Liquid Glass guide](https://github.com/dickwu/apple-design-skill/blob/main/references/hig/liquid-glass.md), [Motion](https://github.com/dickwu/apple-design-skill/blob/main/references/hig/motion.md), [Toolbars](https://github.com/dickwu/apple-design-skill/blob/main/references/hig/toolbars.md), [Accessibility](https://github.com/dickwu/apple-design-skill/blob/main/references/hig/accessibility.md), [Popovers](https://github.com/dickwu/apple-design-skill/blob/main/references/hig/popovers.md), [Scroll views](https://github.com/dickwu/apple-design-skill/blob/main/references/hig/scroll-views.md) and cross-platform/tokens/web-build. The two-layer material principle and purposeful, cancellable motion inform this design. StreamQuiet's palette, timing, spring constants and dimensions are implementation choices, not official Apple values. No Apple skill code copied; no Apple fonts/assets bundled. Windows uses CSS approximations, not native Liquid Glass. Existing manual theme switch intentionally retained.

## Implementation
- Toolbar: one line 64 logical CSS px (55 DIP at zoom .85 instead of 65 DIP); 94 CSS px only when mpv runs. Top buttons use symbols with accessible names, tooltips, ellipsis menu. Filter is a shield with state; request count and account plan moved to native menu/tooltip. Error/loading indicator appears only as needed. On narrow layout, secondary navigation remains available in More. Native menu coordinates are anchored to trigger and scaled to Electron DIPs; OS renders menu above WebContentsView. Hub and provider content remain separate surfaces; provider website layout is unchanged.
- `fluid-motion.js`: bounded substep damped spring preserves position and velocity when the target changes. Shared selection marker in both docks; no frame loop after settling. Modal uses a small offset from activation point, native dialog semantics, Escape, focus restoration and reversible spring. Native menus/message boxes remain OS rendered; no custom spring on those.
- Elastic wheel edge is opt-in by context: only Hub, actual scroll edge, max 10 CSS px displacement, passive event, no scroll interception, excluded watch page/nested scrollables/modals/Ctrl+wheel. Not native touch rubber-banding on YouTube.
- Static glass blur on functional layers; opaque regular material for reading cards; theme-aware contrast tokens. Hero color shift follows hover/focus without continuous wallpaper animation. Reduced Motion disables transitions, snaps spring and removes edge displacement. Contrast fallback and unsupported blur fallback.
- Keep 8 dock destinations, local storage, existing audio and ambient pipeline, SponsorBlock/filter, two providers and zoom 85%. No dependency/database changes.

## Acceptance
1. Run `npm.cmd install --no-audit --no-fund`, then `npm.cmd start` in separate extracted directory.
2. Compare top bar at 720/1440 window widths; use ellipsis and shield, keyboard Ctrl+K, theme.
3. Click dock rapidly; verify marker follows target and never blocks navigation. Open save dialog and cancel/Escape. Check Hub overscroll at top/bottom and with OS Reduce Motion.
4. Open mpv when installed; verify native controls expand content inset and disappear when stopped. Verify Hub recovery indicator when backend unavailable.
5. Profile GPU/FPS on actual Windows with online playback; inspect menus at 85% zoom. No claims of measured FPS in this release.

Tests: see TEST_REPORT.md.
