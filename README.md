# StreamQuiet

StreamQuiet (`6.0.0-preview.4`) is a standalone desktop media client and local-first library hub built with Electron 45, a local Python/SQLite backend, and a native Brave Rust (`adblock-rs`) filtering engine. It integrates **YouTube**, **YouTube Music**, **SoundCloud**, and **NhacCuaTui** alongside local media playback in isolated Chromium sessions without requiring external browsers or manual extensions.

## Key Features

- **Native Content Filtering:** Uses the Brave Rust (`adblock-rs` 0.13.5) engine with resource replacement (17 local redirect resources), 32 audited local scriptlets, cosmetic and procedural filtering, two-generation list caching with automatic rollback, and `@ghostery/adblocker` fallback. Ad filtering is best-effort and does not bypass DRM, account authentication, or paywalls.
- **Multi-Provider Workspace:** Runs isolated Electron session partitions (`persist:sq-youtube` shared by YouTube and YouTube Music, with dedicated partitions for SoundCloud and NhacCuaTui). Includes a unified Glassy Sidebar & topbar, active-tab Audio Focus, Adaptive Ambient Light, Always-on-Top Mini-Player (`Alt+M`), and a Command Palette (`Ctrl+Shift+P`).
- **Local-First Media Hub & Player:** Content-addressed local archive (`MP4`, `WebM`, `MP3`, `WAV`, `OGG`, `M4A`, `FLAC`) with SHA-256 deduplication, multi-drive/NAS volume management, automatic ID3v2/Vorbis/MP4 metadata tagging, a 10-band WebAudio Equalizer with presets and optional spectrum visualizer, FFmpeg LUFS loudness measurement, smart crossfade, synced LRCLIB lyrics with offline SQLite caching, Windows SMTC (`navigator.mediaSession`), and optional `mpv` playback.
- **API-Key-Free Discovery & Opt-in Tools:** Reads public YouTube Atom/RSS channel feeds and oEmbed titles without requiring API keys, with optional SQLite storage (Windows DPAPI encrypted) for YouTube Data API v3 keys. Opt-in integrations (all disabled by default) include SponsorBlock, DeArrow title normalization, YouTube Audio-Only focus mode, Discord Rich Presence via named-pipe IPC, and global media keys.
- **Monthly & Yearly Recap:** Tracks local listening/watching duration per profile (respecting history settings), stays hidden during the month, and reveals end-of-month and end-of-year summaries with top artists, top channels, peak hours, and duration-ranked playlists (monthly playlists persist within the calendar year and reset automatically at the start of a new year).

## Requirements

- **Node.js LTS** (v20+ / v24+)
- **Python 3.10+**
- **Rust toolchain** (only required when compiling `adblock-rs` from source; packaged Windows builds bundle precompiled binaries)

## Quick Start (Windows / From Source)

```powershell
npm.cmd install --include=optional --foreground-scripts --no-audit --no-fund
npm.cmd run setup:brave
npm.cmd run check:strict
npm.cmd start
```

- Back up `%LOCALAPPDATA%\StreamQuiet` and any registered local media volumes before upgrading across preview builds.
- Switching filtering modes (`basic` / `advanced`) or toggling providers requires reloading the active tab for scriptlet changes to take effect.

## Testing & Verification

```powershell
# Node unit & integration suite (152 tests)
npm.cmd test

# Native Brave Rust matcher & resource checks (Node + Electron)
npm.cmd run check:strict
npm.cmd run check:electron

# Python Hub & storage suite (142 tests)
$env:PYTHONPATH = '.'
py -3 -m unittest discover -s tests -p "test_*.py"
```

## Build & Packaging

See [`BUILD_DESKTOP.md`](BUILD_DESKTOP.md) for Python Hub bundling and installer details. To build Windows NSIS and Portable artifacts after running preflight checks:

```powershell
npm.cmd run dist:win
```

## Security & Privacy Boundaries

- All Electron `BrowserWindow` and `WebContentsView` instances enforce `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, and `webSecurity: true`.
- The local Python Hub binds strictly to loopback (`127.0.0.1`), validates a per-session bearer token on every request, and serves a strict Content Security Policy (`default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'`).
- Cookies, login tokens, and credentials are isolated per service partition and never exported or logged.
- External community integrations (SponsorBlock, DeArrow, Discord RPC, global media shortcuts) are strictly opt-in and off by default.
