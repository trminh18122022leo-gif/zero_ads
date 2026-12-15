# Test report — StreamQuiet 6.0 Preview 4

Verdict: PARTIAL / source implementation only. NO_EVIDENCE for live ad-free acceptance.

Environment: Linux container, Node 22.16.0, npm 10.9.2, Python 3.13.5. No Rust toolchain, installed real Ghostery/adblock-rs/Electron packages, or successful DNS resolution for npm registry. Chromium is installed but browser fixture reruns did not finish within execution limits.

| Gate | Result | Evidence |
|---|---|---|
| Complete JavaScript suite | 129 PASS, 0 FAIL, 3 SKIP (132 total) | NODE_TEST_6_PREVIEW4.txt |
| Acceptance evaluator Python tests | 7 PASS, 0 FAIL | AD_ACCEPTANCE_TEST_6_PREVIEW4.txt |
| Full Python regression | INCOMPLETE, timed out | PYTHON_TEST_6_PREVIEW4_INCOMPLETE.txt |
| Chromium procedural and player fixtures | INCOMPLETE, timed out; player driver EPIPE after termination | CHROMIUM_PLAYER_6_PREVIEW4_INCOMPLETE.txt |
| Actual Ghostery and Rust bindings | NOT VERIFIED | 3 package-dependent tests skipped |
| Windows Electron, NSIS, signing | NOT RUN | Workflow supplied only, not executed |
| Real filter lists / YouTube / YT Music / Google login | NOT RUN | No live evidence |
| Brave Shields parity and 95–100% ad-free | NOT ACCEPTED | AD_ACCEPTANCE_RESULT.json = NO_EVIDENCE |

P3 test reports remain historical only. All new native capability probes are code, not evidence of actual Rust behavior. The 8 local redirect resources and 3 local procedural operations are bounded implementations, not a full upstream Brave catalog. Cache checksum detects corruption, not publisher authenticity. Media/auth/CDN guard remains conservative. No Brave Browser dependency. No installer or binary media runtime included.
