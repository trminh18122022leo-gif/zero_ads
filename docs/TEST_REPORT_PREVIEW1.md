# Test report — StreamQuiet 3.0 Preview 1

- 43/43 unit & loopback HTTP tests PASS: 27 regression + 16 new live-provider tests.
- New tests: request cadence with injected clock, stale threshold, backoff, search budget, input validation, PKCE/state/replay/expiry, refresh, profile isolation, disconnect, filtering explicit tracks, comments, concurrent dedup, loopback HTTP dispatch.
- JavaScript syntax: PASS (`node --check`). Python compilation: PASS.
- Provider calls in tests use fake transport and clock; not actual Google/Spotify data or OAuth. 200ms in fake clock is not measured production latency.
- GUI interactive / real browser, provider authentication, actual platform data freshness, Windows packaging, network disruptions and actual playback: NOT VERIFIED. No credentials used. No claim of 15s end-to-end SLA, no ad-block success claim, no production parity claim.
- Existing `ui_smoke.py` is a historical test script and was not rerun for this release.
