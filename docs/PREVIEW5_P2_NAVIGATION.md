# StreamQuiet 5.0 Preview 2 — YouTube & Navigation

## Changed
- Only YouTube and YouTube Music have active provider workspaces. Removed Spotify from both docks, search sources, universal discovery, live-data and connection actions. The old Spotify URL parser/database compatibility remains so previous library exports, backup metadata and archived media are not destroyed. New Spotify online search, authentication and normal/bulk link ingestion are disabled. Already archived files continue to play from the user's hardware. Existing Spotify references are labelled legacy; no new streaming integration.
- All 14 Hub routes can be clicked even while the Python backend starts. The latest requested route is queued until the backend is available. Switching back to an online provider cancels that pending route. Hub failures are reported in the toolbar with an explicit recovery action rather than silently disabling icons.
- On Windows the source launch attempts `py -3`, `python`, then `python3`; uses UTF-8 for the child process and an ASCII-only ready handshake. Probes the library database before reporting readiness; stderr is classified into concise error descriptions without logging session URLs or secrets. Automatic retries remain bounded. Manual recovery available.
- Compact top-right area: theme icon, Chế độ menu, and filter status/toggle. Native Electron menu groups Ambient, SponsorBlock, mpv, account, browser, filter settings/update and recovery. Native transport stays in status row when playing. Removed redundant visible buttons, not the features. Native menu is designed to avoid being covered by WebContentsView. Hub visual CSS unchanged; 85% zoom remains.

## Run on Windows
Use a fresh folder, e.g. `C:\StreamQuiet5-P2`. Close old StreamQuiet instances. Keep existing data, typically `%LOCALAPPDATA%\StreamQuiet`; do not delete it. Back up library before updating. Install Python 3 (3.10+ recommended) with launcher or PATH and Node.js. Run:

```powershell
cd C:\StreamQuiet5-P2
npm.cmd install --no-audit --no-fund
npm.cmd start
```

If only the provider views open, click Home or Archive and observe the top status. If `Hub lỗi` appears, choose `Thử lại Hub`. Check Python in a separate PowerShell:

```powershell
py -3 --version
python --version
```

At least one real Python 3 interpreter must run. Avoid the Microsoft Store alias if Python is not installed. If a Hub error persists, run `py -3 -u -m streamquiet.server --no-open` (or `python -u -m streamquiet.server --no-open`) from the source root, after closing the app. The first line should report `StreamQuiet Hub ready:`; Ctrl+C stops it. Share only error text, not the local session URL/token, if reporting a problem. Check the configured data directory and any `SQ_HUB_PORT` conflict. Do not delete library data to fix startup.

## Test
`py -3 -m unittest discover -s tests -p "test_*.py"` and `npm.cmd test`. `npm.cmd run test:filters` requires real Ghostery package. See TEST_REPORT.md. Direct localhost navigation by Chromium is restricted in the test environment; HTTP calls were bridged to the real local test server. Electron native popup, actual Windows startup and online playback still require local acceptance. No changes to ad-block effectiveness or promises of 100% ad-free.
