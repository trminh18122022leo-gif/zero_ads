# StreamQuiet 4.0 Preview 5 — Native Playback Bridge (experimental)

## What changed
- Desktop can launch an independent mpv process for a selected YouTube/YouTube Music video, using the mpv built-in yt-dlp integration. It is a separate window, NOT embedded libmpv, and is not the default playback route. Only canonical video IDs are passed; playlists/tracking parameters are stripped. Use only content you are permitted to play this way. No cookies, account credentials, DRM or paid-content workaround is supplied. Availability, platform terms, region and extractor compatibility still apply. No media is automatically downloaded to the archive.
- Browser playback is paused/muted before native launch; changing tabs or navigating stops the process, and focus returns when the process exits. On failure, the original web page remains available; no silent automatic fallback. The optional existing local archive mpv player remains independent.
- Optional SponsorBlock lookup for the active YouTube or YouTube Music web view. Off by default: enable once from toolbar Sponsor button. Only a four-character SHA-256 prefix is sent to sponsor.ajay.app; no account data. In-memory cache 30 minutes; request timeout 5s, max response 1 MiB. Only matching video ID, sponsor category and skip action are accepted; missing or inconsistent duration is not auto-skipped. The engine attempts not to seek during a platform ad. Data is community-submitted and may be incomplete or wrong. No SponsorBlock integration into the external mpv process yet. Not a platform-ad filter.
- Existing host filter unchanged; no claim of 100% ad removal. No standalone Shorts dock item, V18 layout, zoom 85%, Ambient and archive retained.

## Windows setup
1. Close all StreamQuiet sessions; back up your library, extract Preview 5 into a separate folder. Install Node and Python per LOCAL_WINDOWS.md.
2. Obtain mpv from https://mpv.io/installation/ and yt-dlp from https://github.com/yt-dlp/yt-dlp/releases. Extract to trusted local folders (no auto-download, no custom patched binaries). Follow the yt-dlp official setup for any additional runtime dependencies required by the current release.
3. From PowerShell at the project root, adjust actual paths:

```powershell
$env:SQ_MPV_EXE = 'C:\Tools\mpv\mpv.exe'
$env:SQ_YT_DLP_EXE = 'C:\Tools\yt-dlp\yt-dlp.exe'
& $env:SQ_MPV_EXE --version
& $env:SQ_YT_DLP_EXE --version
npm.cmd install --no-audit --no-fund
npm.cmd start
```

Both executables may also be found on PATH. The native button is enabled on watch/shorts/live video URLs in supported tabs; it will explain missing dependencies. Search from the existing YouTube/YT Music tab, open a permitted public video, select mpv and confirm. Verify actual picture/audio, not just that a window opened. Switch to Spotify or Hub and confirm external mpv stops. If playback fails, close mpv and explicitly resume the original provider view. Spotify continues to use the official web player; no Free/Premium bypass.

## Acceptance gates (not yet passed)
- Windows real Electron playback, actual mpv and yt-dlp availability and native playback with permitted public samples; embedded libmpv, native catalog UI and full account parity remain unimplemented.
- Real SponsorBlock API and actual website segment behavior; opt-in off/disabled state and no unrelated skips. Native mpv sponsor skipping remains unimplemented.
- Real ad tests: select permitted public test content, record mode/account/date/region, initial, midroll, end, and sponsor separately; count actual ad impressions and playback failures separately. No claims of coverage from blocked requests, and even a zero-ad finite sample cannot prove 100% for future sessions. Spotify Free is not an ad-free service. Spotify Web Playback SDK requires Premium.
- Signed Windows installer and hardware decoder/performance remain unverified.

References: https://mpv.io/manual/stable/ ; https://github.com/yt-dlp/yt-dlp ; https://github.com/ajayyy/SponsorBlock/wiki/API-Docs ; https://github.com/ajayyy/SponsorBlock/wiki/K-Anonymity ; https://developer.spotify.com/documentation/web-playback-sdk/tutorials/getting-started . No third-party project code bundled by this change.
