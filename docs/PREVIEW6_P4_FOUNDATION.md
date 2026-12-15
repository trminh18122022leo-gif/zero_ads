# StreamQuiet 6.0 Preview 4 — Advanced Filter Foundation

## Implementation
- Built on P3 without replacing UI, offline library, account routing, media runtime, SponsorBlock or Ambient.
- Filter preprocessor supports bounded boolean expressions, parentheses, nesting, exceptions between branches. Unknown conditions skip both branches; remote includes intentionally not expanded; malformed lists do not replace working filters.
- Two-generation filter cache, SHA-256 corruption detection, atomic writes, previous-cache recovery, manual rollback from filter dialog. No automatic playback-health rollback; no signed upstream component updates.
- Expanded local redirect catalog from 4 to 8 entries, exact-byte and MIME/type checks. No arbitrary remote executable code. The official full Brave resource catalog could not be downloaded in this environment.
- Typed local procedural registry: text containment, child selector, attribute equality; scoped exceptions, deduplication, bounded rule count and dynamic DOM observer. Does not implement general upstream scriptlet names, XPath or arbitrary regex.
- DOM-assisted cosmetic rules from observed classes/IDs, bounded scan of active provider tab; CSS-only engine output, removable CSS, isolated execution world. Native hostname cosmetics used only when exposed by binding, otherwise companion fallback. Full frame injection not implemented.
- Player preload extends P3 with early direct initial-response assignment and XHR JSON player responses on exact endpoint. Preserves content, login and playback permissions; experimental and not live-verified.
- Request diagnostics: counts by outcome, source context, type, matcher latency and unsupported redirects, without storing URLs. Media/auth/CDN guards retained; no CNAME uncloaking or response-header filtering.
- `npm run audit:rules -- <local-list.txt>` provides coverage inventory for local scriptlet/redirect registry. Counts are not engine compatibility or ad-free results.
- Strict native capability probes: first-party/exception behavior and local resource inventory; inventory reports each tested resource separately. Strict gates require native matcher/context and existing noop.js native resource probe. Not all resource capabilities are mandatory. No fake native binary.
- Windows CI workflow provisions Rust and records source/Electron probe evidence after build. Not executed in this cloud. No repository was created or modified remotely.

## Run on Windows (source)
Use a new extracted directory; keep old user data/profile. Install Node LTS and Python, plus Rust/MSVC if native compilation requires it.

```powershell
npm.cmd install --include=optional --foreground-scripts --no-audit --no-fund
npm.cmd run setup:brave
npm.cmd run check:strict
npm.cmd run check:electron
npm.cmd run test:lists:strict
npm.cmd start
```

If any strict check fails, do not interpret fallback as Brave. Record full error. Build instructions: BUILD_DESKTOP.md. To use GitHub Actions, add this source to your own repository and manually dispatch Windows desktop build; the build workflow is supplied but not run. No Brave Browser installation required.

## Remaining gap
Full official resource/scriptlet catalog and generic interpreter, advanced first-party/network and frame-level integration, CNAME, regional/custom filter management, signed component update, packed native runtime validation, production installer and live acceptance remain incomplete. Source tests are not ad-block metrics. Use AD_ACCEPTANCE_TEMPLATE.csv and AD_ACCEPTANCE_RESULT.json for live comparison with Brave.
