# StreamQuiet 6.0 — Security Audit Report

**Status:** VERIFIED (Security boundaries audited and tested)

---

## 1. Electron Process & Renderer Isolation

| Control | Setting / Enforcement | Status |
|---|---|---|
| `nodeIntegration` | `false` across all `BrowserWindow` and `WebContentsView` instances | VERIFIED |
| `contextIsolation` | `true` across all views and preload scripts | VERIFIED |
| `sandbox` | `true` across all views and preload scripts | VERIFIED |
| `webSecurity` | `true` | VERIFIED |
| `allowRunningInsecureContent` | `false` | VERIFIED |
| `webviewTag` | `false` | VERIFIED |
| Preload Page Bridge (`player-filter-preload.cjs`) | Zero `exposeInMainWorld` IPC exposure; no `eval()`, no `Function()`, no inline `<script>` injection | VERIFIED |
| IPC Sender Validation (`main.cjs`) | Strict `playerSender(e)` verifies `mainFrame` processId/routingId, view ownership, and exact HTTPS origin allowlist (`P.serviceFor`) | VERIFIED |
| Permission Handlers | `ses.setPermissionRequestHandler` and `ses.setPermissionCheckHandler` deny by default | VERIFIED |

## 2. Content Filtering & Scriptlet Security

- **Zero Arbitrary Remote JS Execution:** Filter lists are treated strictly as untrusted data. Scriptlets are locally authored, audited, SHA-256-checksummed in `desktop/scriptlet-catalog.cjs`, and invoked only via strictly typed `{ fn, args }` tuples extracted from `adblock-rs` `ResourceStorage` with `PermissionMask` gating (`0` = EasyList, `1` = verified uAssets, `2` = verified Brave).
- **Unsafe Scriptlets Blocked:** `rpnt` (raw script rewriting) and `trusted-set-cookie` are excluded from the catalog.
- **Privileged `sq-res://local/` Protocol:** Strictly read-only, serves ONLY canonical local filenames present in `content-resources.cjs`'s `entryByName` map; rejects path traversal, unknown hosts, or arbitrary paths with HTTP `404`.
- **Decompression Bomb Protection:** `bounded-http.cjs` tracks actual decompressed bytes on `gunzip`/`inflate`/`brotli` streams and aborts immediately if `total > maxBytes`.
- **Privacy & Redaction:** Diagnostics (`exportDiagnostics`, `filter-diagnostics.cjs`, `AD_ACCEPTANCE_RESULT.json`) NEVER log cookies, Google auth tokens, passwords, or private query URLs.
- **No Auth/DRM/Paywall Tampering:** `protectedRequest()` preserves `accounts.google.com`, `oauth2.googleapis.com`, `www.googleapis.com`, `googlevideo.com`, and `mainFrame`/`media` requests; `installPlayerFilter()` strictly skips any response where `playabilityStatus.status !== 'OK'`.
