# YouTube + YouTube Music: acceptance checklist

The new tabs load the official service pages, not a reconstructed YouTube frontend. Every service-side feature depends on browser compatibility, account, age, region, plan and website availability. None of the following service-side features have been live-tested in Preview 3.

| Area | Expected route / mechanism | Gate |
|---|---|---|
| YouTube Home, Explore, search and filters | Official page | NOT VERIFIED |
| Watch, quality, speed, captions, chapters, theater | Official player | NOT VERIFIED |
| Shorts | Official page | NOT VERIFIED |
| Live streams and chat | Official page | NOT VERIFIED |
| Channels, community, notifications | Official page | NOT VERIFIED |
| Comments, likes, subscriptions | Official page, permitted account | NOT VERIFIED |
| Playlist, history, Watch Later | Official page, permitted account | NOT VERIFIED |
| Upload and creator tools | System browser when external | NOT VERIFIED |
| Premium or account-only features | Official eligibility only | NOT VERIFIED |
| Music home, songs, artists, albums, mixes | Official Music tab | NOT VERIFIED |
| Music lyrics, playlists, queue, repeat, shuffle | Official Music tab | NOT VERIFIED |
| Music and YouTube session | Shared Electron partition only, authentication not guaranteed | POLICY TEST ONLY |
| Spotify | Separate official tab | NOT VERIFIED |
| Hub: local library, profiles, Live Data | Existing Python backend | REGRESSION PASS (mock) |
| Apple-inspired toolbar and service tabs | Electron shell | SOURCE IMPLEMENTED; GUI NOT VERIFIED |
| No ads / full parity with Flow, Stream Tube, PureTube | Narrow hostname filter, default on; no complete parity | LIVE UNVERIFIED |
| Under 15s source-to-UI | No source timestamp/SLA available | OPEN |

Do not confuse access to a service page with feature implementation or guaranteed compatibility. No cookie transfer, age restriction bypass or DRM modification. The shell now cancels requests to selected advertising hostnames; effectiveness is unverified.
