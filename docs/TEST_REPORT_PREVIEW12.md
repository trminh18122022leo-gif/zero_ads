# Preview 12 — Test report

| Test | Result |
|---|---|
| Python unittest (100 tests) | PASS |
| Node test (25 tests) | PASS |
| Toolbar Chromium source + simulated IPC | PASS: Hub search, platform selector, tab sync, account command, Ctrl+K, 720px, theme |
| Hub Chromium offline bridge, actual localhost backend | PASS: regression and P12 official navigation intent, archive selection |
| JavaScript syntax check | PASS |
| Electron runtime, live provider, login, DRM, actual ad filtering and Windows EXE | NOT RUN |

Commands: `python -m unittest discover -s tests -p 'test_*.py'`, `npm test`, `PYTHONPATH=. python tests/toolbar_smoke.py`, `SQ_TEST_BRIDGE=1 PYTHONPATH=. python tests/ui_smoke.py`. Browser tests use synthetic fixtures and mocked Electron IPC, not real provider results. The offline bridge does not verify actual browser CSP/origin behavior; Python HTTP regression tests cover local request validation. No end-to-end online playback or Premium claim.
