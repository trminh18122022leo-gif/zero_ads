# Test report — StreamQuiet 6.0 Preview 3

Verdict: PARTIAL / source implementation only. NO_EVIDENCE for live ad-free acceptance.

Environment: Linux container; Node 22.16.0, npm 10.9.2; Chromium available; no Rust compiler, no installed real Ghostery / adblock-rs / Electron packages. `npm view adblock-rs@0.13.5 version` failed EAI_AGAIN registry.npmjs.org. Direct Chromium YouTube navigation blocked by administrator; local synthetic fixture used instead. No Windows build, Google login or real playback tested.

- Python unittest discovery: 127 passed, 0 failed.
- Node suite: see NODE_TEST_6_PREVIEW3.txt, including fixture tests for native adapter/resource contract, player preload, policy and main integration. Real package tests skipped.
- Chromium: 3 synthetic-origin local fixture cases passed, no actual Electron bridge or YouTube page. See CHROMIUM_TEST_6_PREVIEW3.txt.
- Live list download, real Rust native resource, Electron ABI/loading and real ad avoidance: BLOCKED/not tested. Existing user P2 logs are not P3 evidence.
- No full resource/scriptlet parity or guarantees of 95–100% ad-free. No installer/production release.

Run the Windows instructions in PREVIEW6_P3_NATIVE_FILTER.md. Keep AD_ACCEPTANCE_RESULT.json as NO_EVIDENCE until real observations are entered. Request counts, auto-skip counts and unit tests cannot substitute for observed ad-free completed sessions.
