# Preview 8 — Test report

- Python 70/70 PASS: 60 regression + 10 new tests for mixed bulk import, canonicalization/service preservation, existing titles, batch bounds, archive health, alias conflict, same-size corruption detection, backup verification/tampering, failed backup cleanup and profile isolation.
- Node 18/18 PASS: retained desktop routing, filter and recovery logic. JS syntax PASS.
- Total unit/API 88/88 PASS. Offline Chromium integration PASS: V18 UI, real loopback API via test bridge, local WAV, mock provider embeds, watchlist, archive search, bulk import mixed outcomes and health. No live website, actual Electron, or browser origin/CSP verification in this offline bridge.
- Screenshot 09_bulk_import.png is a render from source using fixture data, not a live provider session. Earlier screenshots retained.
- Not verified: actual Windows installer, online playback/ad blocking, API quota/live end-to-end latency, NAS and TB/PB scale, cloud services, full parity. This is a source preview, not a production release.
