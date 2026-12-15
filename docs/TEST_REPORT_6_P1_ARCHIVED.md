# StreamQuiet 6.0 Preview 1 — test report

Source based on StreamQuiet 5.0 Preview 9. Current session tested Node v22.16.0 and Python in Linux, not Windows.

- Python unittest: 127 PASS, 0 failures (including separate Brave app/reference acceptance modes).
- Node tests: 108 PASS, 0 failures, 2 SKIP (actual Ghostery and native Brave Rust addon not installed). Total automated PASS: 235.
- Actual main.cjs with mocked Electron: PASS, including default Brave route, untrusted IPC denial, missing Brave without fallback, same isolated profile for both providers, explicit confirmation and persisted audio hold, embedded mode regression.
- Brave launcher unit tests: PASS for path detection, validated URLs, argument array/no shell, spawn failure and state meaning. Browser process mocked; not actual Brave.
- Chromium navigation smoke with real local HTTP backend bridged into page, mocked desktop IPC: PASS, including runtime button, handoff label, 8 destinations, compact layout, themes, reduced motion, two provider intents and no Spotify.
- Registry reachability check: curl reports could not resolve host registry.npmjs.org. No installed Brave or Electron runtime in this environment.
- Online playback, actual Brave Shields, account login, advertisement comparison, CPU/GPU and Windows installer: NOT VERIFIED. AD_ACCEPTANCE_RESULT.json remains NO_EVIDENCE. External window close is confirmed manually by user, not tracked automatically.
- No change to database schema. No new provider-specific ad blocking algorithm; external Brave handles its own filtering.
