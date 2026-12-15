# Preview 6 verification

- Python regression: 48/48 PASS (see `PYTHON_TEST_PREVIEW6.txt`).
- Node desktop regression: 18/18 PASS (see `NODE_TEST_PREVIEW6.txt`).
- Chromium UI integration: PASS (see `UI_TEST_PREVIEW6.txt`). Offline source bridge forwards API requests to the actual loopback backend; provider embeds mocked. Verified rail expansion/escape, Ctrl+K, Collections filter, grid/list, no horizontal overflow at 760px, existing 14 routes, save, queue, profile isolation, local WAV decoding, playback speed, theme, watchlist; no uncaught JS errors. This does not test production CSP or Electron rendering.
- 7 source-based screenshots generated via `scripts/render_ui_samples.py`. Synthetic SQLite rows, no live providers. Combined separately rendered toolbar/hub at configured dimensions. `05_saved_for_later.png` replaces previous watchlist image, live data is `03_live_data.png`.
- Not verified: Windows EXE/installer, Electron provider views, provider login/playback, ad-block effectiveness, full parity, <15s upstream freshness. No claims of production readiness or implementation of new provider features in this UX release.

---

Historical report follows (earlier version):

# Preview 5 test report

- Python: 48/48 PASS (43 regression + 5 new).
- Node: 18/18 PASS (14 regression + 4 new).
- Total unit/regression: 66/66. See raw log files.
- JS syntax and Python compilation: PASS.
- Offline Chromium integration: PASS (14 navigation routes, save, queue, mock embeds, WAV decoding/speed, profile switch, theme, batch watchlist). Uses source markup and JS fetch bridge to actual local HTTP server; not live browser navigation, no real remote provider results, no Electron. Browser direct navigation blocked by administrator policy.
- Five UI captures: 4 composite toolbar+Hub source renders with fixtures, 1 Hub watchlist capture with synthetic API responses. No internet thumbnails or actual account data.
- Windows build/installer, OAuth production login, actual ad removal, real playback, true event latency below 15s, full parity: NOT VERIFIED.
