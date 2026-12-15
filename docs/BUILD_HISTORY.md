# StreamQuiet 5.0 Preview 2

Current version 5.0.0-preview.2. See [Windows startup and acceptance](docs/PREVIEW5_P2_NAVIGATION.md). Windows build/signing not verified here. Old Spotify instructions are obsolete.

# 5.0 Preview 1

See [current Windows setup and filter acceptance](docs/PREVIEW5_OFFLINE_SHIELDS.md). Run `npm.cmd run test:filters` after install to require actual Ghostery package. Build remains unverified on Windows. Previous content below is historical.

# StreamQuiet 4.0 Preview 5 — Windows x64

Current version 4.0.0-preview.5. Follow [native setup](docs/PREVIEW5_NATIVE.md) and `BUILD_APP.cmd`. Optional mpv and yt-dlp are not bundled. No Windows installer built or signed in this environment. Prior sections historical.

# StreamQuiet 4.0 Preview 4 — Windows x64

Use [P2 retest](docs/PREVIEW2_UX_PLAYBACK.md), then `BUILD_APP.cmd`. Current target 4.0.0-preview.4. See [P3 ambient acceptance](docs/PREVIEW3_AMBIENT.md). No EXE built here. Older versions and instructions below are historical.

# StreamQuiet 4.0 Preview 1 — Windows x64

Follow [docs/LOCAL_WINDOWS.md](docs/LOCAL_WINDOWS.md). Target version 4.0.0-preview.1, no Windows EXE produced in this environment. `SQ_REQUIRE_SIGNED=1` requests signing and verifies Authenticode, requires maintainer certificate; no signed release produced. Prior content below is historical.

# Preview 15 — Windows x64

Hướng dẫn hiện hành: [docs/LOCAL_WINDOWS.md](docs/LOCAL_WINDOWS.md). Version 3.0.0-preview.15. Chưa có EXE build thực tế. Phần dưới là tài liệu lịch sử.

# Preview 7 build

Use the existing Preview 5 build workflow with package version `3.0.0-preview.6`. Target artifacts: `StreamQuiet-3.0.0-preview.6-Setup-x64.exe` and `StreamQuiet-3.0.0-preview.6-Portable-x64.exe`. These names describe intended build outputs only. No Windows executable or installer was built in this environment. The prior notes below describe historical versions.

# Preview 5 build addendum

New manual workflow `.github/workflows/windows-build.yml`; see [docs/PREVIEW5.md](docs/PREVIEW5.md). Windows script now checks exact versioned output files and refuses stale same-version artifacts. No CI run or EXE has been verified here.

# StreamQuiet Desktop — Preview 4 (Windows x64)

This source package is configured to produce a standalone Windows desktop application. It is **not** an already built EXE. The Electron and Python runtimes are bundled at build time. End users of the resulting installer or portable package should not need separate runtimes. No build or playback on Windows has been verified here.

## Build from source
1. On Windows x64 install Node.js LTS and Python 3.10–3.13 with the Python launcher (`py`). Internet access is required during the build. Review the pinned dependencies before installing them.
2. Extract the complete source ZIP to a writable folder. Run `BUILD_APP.cmd` (or `powershell -NoProfile -File scripts/BUILD_DESKTOP_WINDOWS.ps1`). The script uses the existing PowerShell execution policy; it does not override security controls. If scripts are restricted, use a trusted development environment with an appropriate policy.
3. It creates a virtual environment, installs the pinned PyInstaller and npm dependencies, runs regression tests, freezes the Hub, then invokes electron-builder for NSIS and portable targets. Look in `release/` for `StreamQuiet-3.0.0-preview.4-Setup-x64.exe`, `StreamQuiet-3.0.0-preview.4-Portable-x64.exe`, and `SHA256SUMS.txt` if the build succeeds. Names are configured targets, not verified output files. The builder configuration and dependency availability are unverified on Windows.
4. Test installer, portable mode, Hub startup, account login, playback, tab switching, security boundaries and shutdown on Windows. Unsigned packages are not production-ready; do not bypass security warnings. No automatic updates are included.

## Screenshot evidence
Four images in `screenshots/` are 1440 × 1080 pixel renders of the actual local toolbar and Hub HTML/CSS/JS in Chromium. The two view captures are combined at the shell's configured bounds; this is not an Electron runtime screenshot. The Hub uses a temporary real SQLite store with synthetic library rows and a test adapter for API calls. No external requests or actual provider feeds were used. All sample media links are placeholders. The harness is `scripts/render_ui_samples.py` (requires Chromium, Playwright, Pillow). Production source CSP is unchanged.

## Scope and validation
- 43 Python tests and 14 Node tests passed in this environment. Four local UI views rendered without JS page errors in the offline harness.
- This does not establish installer success, Google login, Spotify playback, advertisement blocking efficacy or <15s end-to-end synchronization.
- YouTube / YouTube Music / Spotify service tabs remain official web views, not independent feature-complete clients. External Flow and Stream Tube engines are optional and not bundled. No claim of full feature parity is made.
- Preview 3 network-filter defaults are preserved; same-stream ads are not solved.
