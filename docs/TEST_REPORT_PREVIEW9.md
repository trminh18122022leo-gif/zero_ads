# Preview 9 — Test report

Source baseline: StreamQuiet_3.0_preview8.zip. Changes: local storage volumes, path registry, reserve/capacity, safe relocate, offline batch relocation, marker-based reattach, restore, device storage UI. No upstream source copied.

## Executed in this session
- `python -m unittest discover -s tests -p 'test_*.py'`: 85 PASS, 0 failures (70 baseline + 15 new storage tests).
- `node --test desktop/*.test.cjs`: 18 PASS, 0 failures.
- `node --check streamquiet/web/app.js` and `python -m compileall -q streamquiet`: PASS.
- `PYTHONPATH=. SQ_TEST_BRIDGE=1 SQ_STORAGE_SCREENSHOT=screenshots/10_device_storage.png python tests/ui_smoke.py`: PASS, including actual local backend API calls, added volume, move media, updated per-volume usage, existing watchlist, profile isolation, import/search and local WAV playback. Bridge renders HTML/CSS/JS in Chromium, routes API calls through Python; it is not an Electron or real online player test, does not validate browser CSP/origin. Media and provider responses are fixtures.
- Raw logs: PYTHON_TEST_PREVIEW9.txt, NODE_TEST_PREVIEW9.txt, UI_TEST_PREVIEW9.txt.

Storage tests include default hardware capacity, legacy migration, same-device deduplication of free space, simulated disk pressure, reserved capacity, relocation and failure preservation, offline drive, unsafe roots, backup and verified restore, tampered backup rejection, marker-based path reattach/rejection, bounded batch resume, dispatch API. Two directories on same filesystem used for integration; different drive capacity simulated. No real NAS or USB disconnection benchmark.

103 total automated Python/JS tests, plus UI integration. No full feature parity or live ad-blocking proof, no verified Windows executable, no guarantee of 15-second provider freshness, no multi-user server deployment. Do not mark production ready.
