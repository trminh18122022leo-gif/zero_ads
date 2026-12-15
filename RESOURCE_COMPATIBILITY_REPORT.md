# StreamQuiet 6.0 — Resource Compatibility Report (Phase 4)

**Status:** VERIFIED (17/17 local redirect resources verified in Brave Rust + real Electron 45.6.1 `sq-res://local/` protocol)

---

## 1. Redirect Resource Registry (`desktop/content-resources.cjs`)

All redirect resources are original, clean-room, locally stored, SHA-256-verified inert payloads. No external executable code is downloaded.

| Canonical Name | Aliases | MIME Type | Allowed Request Types | Brave Rust Probe |
|---|---|---|---|---|
| `noop.js` | `noopjs`, `noop-js`, `MIME_TYPE_STUB.js`, `empty.js` | `application/javascript` | `script` | PASS |
| `noop.txt` | `nooptext`, `empty`, `MIME_TYPE_STUB.txt` | `text/plain` | `xhr`, `xmlhttprequest`, `other`, `ping` | PASS |
| `noop.json` | `noopjson`, `MIME_TYPE_STUB.json` | `application/json` | `xhr`, `xmlhttprequest` | PASS |
| `empty.json` | `empty-json` | `application/json` | `xhr`, `xmlhttprequest` | PASS |
| `noop.css` | `noopcss`, `MIME_TYPE_STUB.css` | `text/css` | `stylesheet` | PASS |
| `noop.html` | `empty.html`, `noopframe`, `noop-frame` | `text/html` | `sub_frame`, `subdocument` | PASS |
| `noop.xml` | `empty.xml` | `text/xml` | `xhr`, `xmlhttprequest`, `other` | PASS (Fixed from `application/xml`) |
| `noop-vmap1.0.xml` | `noopvmap-1.0`, `noopvmap-1.0.xml` | `text/xml` | `xhr`, `xmlhttprequest`, `other` | PASS |
| `1x1.gif` | `1x1-transparent.gif`, `MIME_TYPE_STUB.gif` | `image/gif` | `image` | PASS |
| `2x2.png` | `2x2-transparent.png`, `32x32.png`, `32x32-transparent.png` | `image/png` | `image` | PASS |
| `noop-0.1s.mp3` | `noopmp3-0.1s`, `noop-0.5s.mp3` | `audio/mp3` | `media`, `xhr`, `xmlhttprequest`, `other` | PASS |
| `noop-1s.mp4` | `noopmp4-1s`, `blank-mp4` | `video/mp4` | `media`, `xhr`, `xmlhttprequest`, `other` | PASS |
| `doubleclick_instream_ad_status.js` | `ad_status.js` | `application/javascript` | `script` | PASS (`window.google_ad_status = 1`) |
| `googlesyndication_adsbygoogle.js` | `adsbygoogle.js` | `application/javascript` | `script` | PASS |
| `googletagmanager_gtm.js` | `gtm.js` | `application/javascript` | `script` | PASS |
| `google-analytics_analytics.js` | `analytics.js` | `application/javascript` | `script` | PASS |
| `google-analytics_ga.js` | `ga.js` | `application/javascript` | `script` | PASS |

## 2. Chromium 134+/Electron 45 `ERR_UNSAFE_REDIRECT` Fix

- **Finding:** Electron `45.6.1` blocks `webRequest.onBeforeRequest` redirects from `https://` to `data:` URLs with `ERR_UNSAFE_REDIRECT` (`onerror` on `<script>`).
- **Solution:** Registered read-only privileged protocol `sq-res://local/<name>` (`registerProtocol(ses)`), serving strictly canonical entries from `content-resources.cjs` with `Access-Control-Allow-Origin: *`.
- **Evidence:** `desktop/local-fixture-test.cjs` verified `redirectEvent: "onload"` and `redirectStubRan: true` (`window.google_ad_status === 1`) in real Electron 45.6.1.
