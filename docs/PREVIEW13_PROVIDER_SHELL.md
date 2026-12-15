# Preview 13 — Provider Workspaces + Vertical Dock

## What changed
- Base: Preview 12 workspace source (inherits Preview 11). Outer Apple/V18 rail, 94 px or 68 px on narrow windows, fixed across provider workspaces and Hub. Top controls 76 px; fullscreen reserves neither rail nor header. Actual provider WebContentsView fills remaining bounds. Provider pages retain original layout and branding, not a native reimplementation or a custom replacement for their player.
- Main search sends official service search URL to the matching embedded tab, without Data API key. Direct HTTPS link routes to appropriate provider. Hub still provides local/archive search and optional advanced API discovery. Existing local storage/backup/media modules unchanged.
- Account dialog: local declaration Unknown / Free / Premium per provider group; YouTube/Music share a group and persistent web partition; Spotify uses separate persistent partition. Free selects existing narrow host filter; Premium turns it off and prevents manual re-enable until plan changed; unknown preserves manual setting. Stored locally, no access token or password in this setting. Old boolean settings migrate. This is **not automatic detection or provider authentication**, not per web account and not proof of subscription rights. Update declaration on account switch. Existing host rules not expanded. No script injection into provider pages, no DRM/age/identity bypass, no automatic sponsor detection, no guarantee of ad-free playback. Request count is not ad count. If playback fails, change declaration to Unknown and turn filter off.
- The website determines rights, ads and available content. YouTube API developer policies prohibit blocking ads in API playback and interfering with player functions. Embedded OAuth may be refused; use official system-browser login, which does not automatically transfer browser cookies to Electron. Spotify PKCE remains independent read-only API access; API data does not grant playback entitlement. The app does not capture account credentials. Google Data API cannot retrieve complete watch history; Spotify recently played is not full historical archive. Spotify 2026 development changes remove product tier from some API responses. No automatic full history/subscriptions/playlists import implemented in this release.
- Existing local media does not contain app-injected ads. To archive provider content only store files you own or are authorized to store. No change to Import Link or storage policy.

## Acceptance status
- Node tests: 29/29; Python regression tests: 100/100; syntax check all desktop JS/CJS; Chromium toolbar mock IPC test and Hub local backend offline bridge passed. Screenshot `screenshots/14_vertical_shell.png` is actual shell rendering, with empty provider area (no remote site loaded), not proof of real website playback.
- Not run: Electron live runtime, Windows build, actual provider login/DRM/ads, actual Premium detection, account data migration, true online end-to-end latency. No full feature parity or absolute ad blocking. Native media crossfade, sync, updater remain open.

## Windows
1. Back up current local archive and database, extract into new folder; do not remove existing user-data folders.
2. Follow LOCAL_WINDOWS.md. `py -3 -m unittest discover -s tests -p "test_*.py"`; `npm.cmd install`; `npm.cmd test`; `npm.cmd start`.
3. Without any API key, click YouTube then search an old video and a recent public video; click result, verify playback, back/forward and fullscreen. Repeat music/Spotify. Verify shell stays visible except fullscreen. On unsupported playback use Web ↗.
4. In each provider, use the official account controls if supported. If authentication goes to a browser, verify whether provider grants an embedded session; do not export or inject browser cookies. Use official website externally if unsupported. Compare history, subscriptions, library displayed by the provider. This is not import into Hub.
5. Click Tài khoản; choose self-declared Free or Premium; verify filter label, shared YouTube/Music preference and Spotify isolation; restart and check persistence. For playback problems turn off existing filter. No guaranteed ad-free online playback.
6. Test archive and import links; verify offline playback only for authorized files. Build `BUILD_APP.cmd` on Windows; check generated installer and portable in `release/` (not yet built).

## References
- https://developers.google.com/identity/protocols/oauth2/policies
- https://developers.google.com/youtube/terms/developer-policies
- https://developers.google.com/youtube/data/revision_history
- https://developer.spotify.com/documentation/web-api/references/changes/february-2026
