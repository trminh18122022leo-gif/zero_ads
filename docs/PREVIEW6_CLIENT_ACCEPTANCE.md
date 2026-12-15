# StreamQuiet 4.0 Preview 6 — Native controls & acceptance

Status: PARTIAL / NOT PRODUCTION / AD-FREE NOT VERIFIED.

## Changes made on Preview 5
- Native mpv process now has a randomly named private IPC endpoint (Unix mode 0700 directory or Windows named pipe). A bounded connection retry opens a JSON IPC channel, observes playback properties, and cleans it up on process exit. Only pause/play, bounded absolute seek and volume commands are exposed to the trusted toolbar. No arbitrary commands or renderer-supplied IPC addresses. Existing user confirmation and source restrictions are unchanged. mpv is still an external window; controls live in the app. No additional ad-blocking rule, extractor workaround, credential sharing, DRM handling or Premium bypass was added.
- Native status distinguishes requested launch, connection, loaded media and playback properties. A loaded file or progress report is not evidence of absence of advertisements. On IPC failure, the external window controls remain available; close it explicitly before resuming the web player.
- Existing UI V18, dock, 85% zoom, branded icons, Ambient, profiles, archive, search and SponsorBlock are preserved; transport controls appear only while mpv is running. SponsorBlock remains optional for web playback and unverified online. No separate Shorts dock item.
- New `scripts/ad_acceptance.py` measures actual manually observed attempts separately by provider, account plan, playback mode and region. Failed/unknown attempts cannot count as successful ad-free sessions. Reports sponsor observations separately from platform ads. Uses Wilson two-sided 95% confidence interval lower bound to gate a sample, not a guarantee. At least 100 attempts per group and lower bound >=95% are required by default. Even perfect finite samples cannot prove a 100% future success rate.

## Windows test
Follow PREVIEW5_NATIVE.md and LOCAL_WINDOWS.md for trusted mpv and yt-dlp setup. Launch `npm.cmd start` in the extracted project after installing dependencies. Open a permitted public sample; click mpv, confirm and wait for playback. Verify that actual picture/audio plays and that the toolbar position advances. Test pause, seek and volume, switch to another tab while mpv plays and confirm it closes without overlapping audio. If IPC shows an error, test the external window controls, close mpv, and report the error. This version does not embed libmpv or make mpv the default player.

## Collect actual evidence
Copy `docs/AD_ACCEPTANCE_TEMPLATE.csv` to your own test file. Each row is one attempted playback, including failures. Use distinct nonidentifying session IDs, provider (`youtube`, `music`, `spotify`, `local`), plan (`free`, `premium`, `unknown`, `not_applicable`), mode (`web`, `mpv`, `local`, `official_sdk`), content kind (`short`, `long`, `live`, `track`, `podcast`), ISO date, region, `attempted=1`, `completed=1` only if the predefined observation period completed and media playback succeeded. For long/live, define a consistent observation period and report it in notes. Record observed pre/mid/post platform ad counts and sponsor segments separately; use `unknown` if not observed. Avoid selection bias; choose content before testing, include failed runs and old/new content, and keep plan/mode groups separate. Do not enter credentials, cookies, account names, or private video URLs. A failed, stopped, or unobserved session is not clean evidence. Use a representative mix and compare baseline provider behavior in separate groups. Do not count an artificially short failed test as ad-free.

```powershell
py -3 scripts/ad_acceptance.py docs/AD_ACCEPTANCE_TEMPLATE.csv --output ad-report.json
```

The included template is empty: bundled result is NO_EVIDENCE. Fill a copy with actual observations before evaluating. The CSV is manual evidence and not independently validated against a live provider. The report never claims global PASS.

## Acceptance blockers
- Native online YouTube / YouTube Music: actual mpv and yt-dlp, Windows pipe and real provider playback not tested. Native discovery UI and embedded native renderer still absent.
- Spotify Free is not an ad-free service; official Web Playback SDK needs Premium. No bypass provided. Spotify real DRM, account login and full catalog playback unverified.
- Live provider ads not measured. Host filter unchanged. 95–100% cannot be claimed. YouTube API policies prohibit restricting ads and modifying standard playback functions when using its API services.
- Full account history, native recommendations, native sponsor integration, auto-update/installer signing and production performance remain unfinished.
- This environment has Chromium and FFmpeg but no mpv, yt-dlp, Electron runtime or Windows. Regression tests are not live provider acceptance. Hub Chromium suite timed out; not marked pass.

References: https://mpv.io/manual/stable/ ; https://developer.spotify.com/documentation/web-playback-sdk/tutorials/getting-started ; https://developers.google.com/youtube/terms/developer-policies-guide .
