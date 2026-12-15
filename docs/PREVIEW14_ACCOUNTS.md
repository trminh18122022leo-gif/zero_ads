# Preview 14 — Provider workspace and account sessions

Base: existing intermediate Preview 13 source, which extends Preview 11. Main search routes a keyword to the official service website inside its WebContentsView; known service URLs override selected service. Outer V18 rail remains. Provider layout is the actual website, not a rebuilt native UI. Hub/API discovery and the existing authorized local media archive remain separate. No API key needed for main website search; online playback depends on provider availability, account and Electron compatibility.

New: explicit account session reset after confirmation. YouTube/Music share a partition; Spotify separate. Close the affected views, clear website storage and cache, reset the selected group's locally declared plan to unknown and disable its filter, then reopen if needed. No server-side account deletion, no access to passwords, no cookie transfer to/from system browser, no change to Hub data. Hub Spotify OAuth session is separate: disconnect in Live Data if desired. Live session reset requires Windows/Electron acceptance; unit tests verify the grouping and plan logic only.

Account plan selection is **self-declared**, not verified entitlement. Declared Premium disables the inherited limited host filter; Free enables it, Unknown allows manual choice. Do not equate blocked requests with ads. No new ad rules or ad/DRM/age-access circumvention. No automatic sponsor skipping. Provider terms constrain playback modifications. Official account login may be rejected inside Electron; open official site in system browser if necessary (that session does not automatically migrate). Google OAuth must use an approved external user agent. YouTube Data API supports authorized subscriptions/playlists, but not full watch history; user-authorized export/portability is a potential future path, not implemented. Spotify dev-mode profile product field removed in 2026; cannot infer tier from ads or missing field. API read access and playback rights are distinct. Account data visible on the provider's own site is not synced into the Hub.

Acceptance: see LOCAL_WINDOWS.md and TEST_REPORT.md. Verify website search without key, old/new public results, actual playback, sign-in with a permitted account, plan selection persistence, session reset in each partition, and Windows build. Never weaken browser security to force login or playback.

References:
- https://developers.google.com/identity/protocols/oauth2/policies
- https://developers.google.com/youtube/data/revision_history
- https://developers.google.com/youtube/data/guides/implementation/subscriptions
- https://developers.google.com/data-portability/schema-reference/youtube
- https://developer.spotify.com/documentation/web-api/references/changes/february-2026
- https://developers.google.com/youtube/terms/developer-policies
