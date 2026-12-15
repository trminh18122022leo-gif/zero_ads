# Preview 15 — V18 Motion & Single Shell

## Reference and scope
Compared the user's 1440×1200-ish archive screenshot with eight sampled frames of the supplied 7.97-second Dashboard V18 screen recording. Preserve the existing lavender light palette, charcoal rounded icon dock, rounded cards, top search and floating local player, rather than replacing the layout. All provider websites remain unmodified, with their own layouts, inside the desktop shell.

## Changes
- Hub uses the whole client area; no redundant outer toolbar/dock around the Hub. Starts on Hub when backend becomes ready unless user has selected another service. Backend failure falls back to YouTube as before.
- Provider workspace reserves a matching single icon dock and top toolbar; direct Hub route buttons return to home/archive/library/etc. Trusted main process passes only an allowlisted page name to Hub. Provider pages have no added preload. Official provider page playback and cookie isolation unchanged.
- Hub's YouTube, Shorts, YouTube Music and Spotify dock icons open the official destinations in the corresponding provider view. Hub search and local storage retained.
- CSS navigation entrance (300 ms), small staggered panel effects, dock width transition (280 ms), button press/hover/focus feedback and card lift. Avoid reanimating on ordinary refresh. Stable navigation DOM, focus and active-state semantics. Reduced motion respected.
- Responsive archive statistics at narrower widths. Provider shell and Hub support light and dark themes separately; theme preference is not synchronized between the two shells yet.
- Local player remains floating in Hub; provider tabs use the provider's own player controls, not an overlay. Switching Electron views is not a crossfade; native window timing must be evaluated on Windows.

## Evidence
- screenshots/15_archive.png: actual Hub screenshot using a synthetic WAV and real local storage statistics in the test environment.
- screenshots/15_home.png: actual Hub screenshot using test library data.
- screenshots/15_provider_shell.png: toolbar/dock rendering with simulated Electron IPC; empty provider area, not a live website capture.
- 100 Python and 31 Node tests passed. Chromium Hub with offline bridge to real local HTTP backend and toolbar smoke with simulated IPC passed. Reduced-motion checks, persistent dock DOM, official-link navigation intents and Hub route command tested. No performance/FPS measurement or live Electron playback measurement.

## Local acceptance on Windows
1. Extract to a new directory. Back up existing user data and media before trying the new version.
2. In PowerShell run `npm.cmd install --no-audit --no-fund`, `py -3 -m unittest discover -s tests -p "test_*.py"`, `npm.cmd test`, `npm.cmd start`.
3. Check Hub starts, only one dock appears, clicking Archive matches the reference, menu expands/collapses, keyboard Ctrl+K, focus states, dark/light, resize to 720px, and reduced-motion system setting.
4. Click YouTube/Shorts/YT Music/Spotify, test online search/playback; click Archive/Home in the provider dock, confirm Hub returns without duplicate chrome. Test rapid tab switching, backend recovery, fullscreen/exit, and confirm local storage remains intact. Inspect DevTools performance locally if needed; no measured 60 FPS claim.
5. Run `BUILD_APP.cmd` after acceptance. Windows installer and portable output are not included or verified.

## Limitations
No live Electron, Google/Spotify sign-in, DRM, provider rendering, ad-blocking efficacy, or Windows build has been verified. Provider login and playback depend on supported provider mechanisms; no guarantee of universal ad removal. No additional automatic Premium detection or account sync in this UX release. No change to permanent archive scope (authorized media only); no copying video from provider without rights.
