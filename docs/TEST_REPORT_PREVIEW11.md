# Preview 11 — Verification
- Python: 100/100 passed (`PYTHON_TEST_PREVIEW11.txt`), including 6 discovery tests, filters/date bounds/validation, cache/quota, pagination, YT Music search URL.
- Node: 22/22 passed (`NODE_TEST_PREVIEW11.txt`), including four new tests for pasted URL routing.
- Chromium offline fixture with real local backend: PASS (`UI_TEST_PREVIEW11.txt`); updated smoke assertions include online results, next-page token and official fallback. Existing local audio, storage, library, queue, EQ, LRC, UI operations regressions retained. Provider calls are mocked; no remote playback or login tested. Offline bridge does not validate browser CSP/origin. 
- `node --check streamquiet/web/app.js`: PASS.
- Fixed-port feature configured in source, not tested with a live Spotify application. Windows, Electron, installer, API quota and live latency still require acceptance. No production certification.
