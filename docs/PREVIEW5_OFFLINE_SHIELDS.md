# StreamQuiet 5.0 Preview 1 — Offline & Content Filters

## Implemented
- Reuses 4.0 P7 and its UI, 85% zoom, local multi-drive archive, FTS5, mpv bridge, SponsorBlock, adaptive ambient and audio focus. No visual redesign.
- Optional `@ghostery/adblocker` 2.20.3 (MPL-2.0). One network request listener per provider partition. Shared matcher, per-provider on/off and basic/advanced mode. YouTube/YouTube Music share preferences and session; Spotify is isolated. Premium preference is user-declared, not provider verified.
- EasyList and EasyPrivacy downloaded over HTTPS from two fixed official URLs, without credentials, redirects, or arbitrary user-supplied lists. 8 MiB per list; timeout; basic validation. Local cache of rule text, refreshed at startup if older than 24h, then periodically (24h). On refresh failure retain last-good rules; without package/list use basic host filtering. No server required. Cache is not a signed update system.
- Protect navigation, media-type requests, common media CDNs, login and official API hosts; match with request type and source context. Advanced engine replaces rather than stacks on narrow rules so exceptions are not overridden. No redirect execution, remote JavaScript, CSP relaxation, DRM or entitlement changes. No CSS/cosmetic or scriptlet engine in this release. Not equivalent to all of Brave Shields.
- Content filter button toggles; right-click or select the status count for basic/advanced/update settings. Counts are network requests, not actual adverts. Reload provider after changes if necessary. If playback breaks, select basic or disable and reload.
- Archive: choose multiple MP4, WebM, MP3, WAV, OGG, M4A files (max 500 per batch), confirm rights, sequential copies to registered hardware. Per-file outcome and stop-after-current; changing profile or navigating away stops subsequent files. SHA-256 dedup; no automatic deletion. Custom title/source only for a single file. Link import remains references unless an authorized local copy is already associated. No bulk URL media downloader, folder watcher or resume-download feature added.

## Windows
Close old StreamQuiet and back up the library; extract to a NEW directory. Keep existing SQ_DATA_DIR/volumes if using old library. Node LTS and Python 3.12 x64 required.

```powershell
npm.cmd install --no-audit --no-fund
npm.cmd run test:filters
npm.cmd test
py -3 -m unittest discover -s tests -p 'test_*.py'
npm.cmd start
```

`test:filters` requires the actual optional package, and must not skip its fixture test. If install fails, the app can still use basic mode; check npm network then install/restart. In a provider tab look for `Nâng cao: Bật`. Right click, choose `Cập nhật danh sách`, inspect status. `Host: Bật` means basic mode or advanced unavailable. Verify separately with real YouTube / YT Music / Spotify sessions. Test playback, search, login, seek, switches, free and premium behavior; compare without filtering. Report results using docs/AD_ACCEPTANCE_TEMPLATE.csv. No 95–100% live ad-free claim.

For local archive: choose Kho lưu trữ, add storage location (SSD/HDD/USB/NAS mount), select several media files, confirm rights, and click Lưu file vào kho. Use Phát từ kho; disconnect Internet to verify offline playback. Do not disconnect the selected storage drive. Link-only entries need network. App does not insert ads into local media, but embedded sponsorships may remain.

## References
- https://github.com/ghostery/adblocker/tree/master/packages/adblocker (FiltersEngine / Request)
- https://github.com/ghostery/adblocker/issues/5347 (multi-session IPC conflict with Electron wrapper; not used here)
- https://github.com/brave/adblock-rust (architectural reference only; not linked in this build)
- https://easylist.to/ (filter lists)
- https://github.com/ajayyy/SponsorBlock (existing API-based segment feature)

## Not verified / not implemented
Registry DNS failed in the build environment; actual Ghostery dependency and real list fetch/match unverified (a package-required test is provided). No live provider ad effectiveness, DRM, real login, Windows/Electron runtime, native mpv, installer or full-client acceptance. No cosmetic/scriptlet/resource-replacement engine, no Brave fork, no Spotify Free entitlement bypass. Full Hub smoke not rerun; focused Chromium UI tests only. See TEST_REPORT.md.
