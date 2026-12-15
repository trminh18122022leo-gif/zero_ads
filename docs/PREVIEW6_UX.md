# Preview 6 — Design decisions and UX acceptance

## Reference inspected
The user-provided ScreenRecording_12-05-2026 20-36-06_1.mp4 (~8 seconds). Sampled frames at ~1s intervals show Dashboard V18: compact floating charcoal icon rail, lilac hero, white bento cards, pastel media tiles, a profile header and Saved for later with Collections sidebar. The phone/TikTok chrome and code area in the recording are not part of the referenced dashboard. No underlying source or complete interaction spec was supplied.

## Implemented
| Reference trait | StreamQuiet adaptation |
|---|---|
| Floating icon rail | Local SVG paths, active circle, tooltips, expansion, Escape, accessible labels |
| Bento dashboard | Wide hero, 3 metric cards from SQLite, local activity, service panels |
| Pastel thumbnails | Original CSS geometric placeholder art; live YouTube results retain available provider thumbnail |
| Saved for later | Collection filter, platform filter, grid/list, true result count |
| Profile page | Local initial avatar and stats, existing settings and backup |
| Dark/light and pill controls | New default light for fresh settings, retained existing stored theme, responsive breakpoints, reduced motion |
| Floating controls | Existing queue and player actions, compact rounded footer |

## Scope
Hub layout and Electron toolbar only. Keep official websites in service views. Separate theme settings for shell and Hub are preserved. No new Google or Spotify account integration; no copied code from V18, PureTube, Flow or Stream Tube. No fabricated usage statistics. The video shows a design, not exact responsive dimensions or feature behavior; these were adapted for media browsing and the current app architecture.

## Reproduce
`python scripts/render_ui_samples.py` (Chromium, Playwright, Pillow). `SQ_TEST_BRIDGE=1 PYTHONPATH=. python tests/ui_smoke.py` on Linux with Chromium. Standard Python and Node tests unchanged except explicit dark fixture for UI theme transition. Windows build path remains BUILD_APP.cmd. Manual real-world testing is still needed.
