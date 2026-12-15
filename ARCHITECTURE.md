# StreamQuiet 6.0 — Content Filtering & Standalone Architecture

**Status:** VERIFIED (Implemented & verified in Node v24.18.0 and Electron 45.6.1)

---

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                      Electron Main Process (main.cjs)                   │
│                                                                         │
│  ┌─────────────────────┐      ┌──────────────────────────────────────┐  │
│  │ Toolbar Window      │ IPC  │ WebContentsView Tabs                 │  │
│  │ (toolbar.html/js)   │◄────►│ - hub (partition: sq-hub)            │  │
│  │ Zoom 85% / Liquid   │      │ - youtube (persist:sq-youtube)       │  │
│  └─────────────────────┘      │ - music   (persist:sq-youtube)       │  │
│                               └───────────────┬──────────────────────┘  │
│                                               │                         │
│  ┌────────────────────────────────────────────▼──────────────────────┐  │
│  │ Unified WebRequest Dispatcher (webrequest-dispatcher.cjs)         │  │
│  │  • Single authoritative onBeforeRequest per Session               │  │
│  │  • Priority handler chain (no accidental listener overwrite)      │  │
│  │  • sq-res://local/<resource> privileged read-only protocol        │  │
│  └────────────────────────────┬──────────────────────────────────────┘  │
│                               │                                         │
│  ┌────────────────────────────▼──────────────────────────────────────┐  │
│  │ Filter Engine (filter-engine.cjs)                                 │  │
│  │  • Brave Rust Native Primary (brave-engine.cjs → adblock-rs)      │  │
│  │  • Ghostery Explicit Degraded Fallback (@ghostery/adblocker)      │  │
│  │  • Per-source PermissionMask (0: EasyList, 1: uAssets, 2: Brave)  │  │
│  │  • Fast Native Binary Cache (engine-cache-v1.bin, SHA-256 keyed)  │  │
│  │  • Bundled Bootstrap Fallback (bootstrap-filters.txt)             │  │
│  │  • Preprocessor + Safe !#include Resolver                         │  │
│  │  • Atomic 2-Generation Cache + Manual/Automatic Rollback          │  │
│  └──────────────┬─────────────────────────┬──────────────────────────┘  │
│                 │                         │                             │
│  ┌──────────────▼──────────────┐  ┌───────▼──────────────────────────┐  │
│  │ Local Resource Catalog      │  │ Cosmetic & Procedural Pipeline   │  │
│  │ • 17 Inert Redirects        │  │ • cosmetic.cjs (user CSS)        │  │
│  │ • 23 Audited Scriptlets     │  │ • dom-cosmetics.cjs (world 1015, │  │
│  │ • SHA-256 Verified          │  │   honors generichide/exceptions) │  │
│  └─────────────────────────────┘  │ • procedural-controller.cjs      │  │
│                                   │   (world 1014, native adblock-rs │  │
│                                   │   procedural_actions)            │  │
│                                   └──────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
                                    │ Sync IPC (single e.returnValue commit)
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│        Sandboxed Preload (player-filter-preload.cjs, document_start)    │
│  • contextIsolation: true, sandbox: true, nodeIntegration: false        │
│  • contextBridge.executeInMainWorld (CSP & Trusted-Types safe, no eval) │
│    1. installPlayerFilter() — ytInitialPlayerResponse, ytInitialData,   │
│       JSON.parse, Response.json/text, XHR response/responseText,        │
│       /get_watch arrays, /player, /resolve_url, /reel_watch_sequence,   │
│       hidden iframe appendChild/insertBefore bypass defense             │
│    2. runBraveScriptletCalls() — executes strictly typed {fn, args}     │
│       calls authorized by Brave Rust adblock-rs + PermissionMask        │
└─────────────────────────────────────────────────────────────────────────┘
```

## 2. Key Architectural Decisions

1. **Single-Write Sync IPC (`sq:player-filter-policy`)**: Electron 45 commits `Event.returnValue` on the first assignment. `main.cjs` computes the complete policy (`{ enabled, scriptletCalls, generation }`) and assigns `e.returnValue` exactly once.
2. **CSP & Trusted-Types Safe Scriptlet Execution**: Instead of injecting inline `<script>` tags (blocked by YouTube's nonce CSP & Trusted Types) or calling `eval()`, `adblock-rs` resolves domain matching, exceptions, dependencies, and `PermissionMask` natively in Rust, then `extractTypedCalls()` extracts strictly typed `{ fn, args }` tuples dispatched inside `contextBridge.executeInMainWorld`.
3. **Privileged Read-Only `sq-res://local/` Protocol**: Chromium 134+/Electron 45 rejects `https://` -> `data:` subresource redirects in `webRequest.onBeforeRequest` with `ERR_UNSAFE_REDIRECT`. `sq-res://local/<name>` serves only exact SHA-256-verified local inert stubs from `content-resources.cjs` with zero overhead on normal HTTPS or video media traffic.
4. **Native Brave Rust Single-Engine Ownership**: Removed parallel Ghostery engine compilation when Brave Rust is active, cutting compilation time to ~325ms (cold) and ~15ms (warm binary deserialization) while preserving Ghostery solely as a clearly labeled `DEGRADED` fallback.
5. **Security Boundaries Preserved**: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, zero remote JS execution, zero cookie/token logging, zero DRM/auth tampering, and strict `#movie_player` / `video` / `audio` / `googlevideo.com` protection.
