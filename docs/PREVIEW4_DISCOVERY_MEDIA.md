# StreamQuiet 4.0 Preview 1 — scope and evidence

Base: exact uploaded StreamQuiet_3.0_preview15.zip. No source copied from third-party repos. UI shell, CSS, assets, provider views and motion kept. New panels use existing V18 styles. No live provider acceptance, no signed binary. This is not full 4.0 completion.

## Implemented and tested in this increment
- FTS5 external-content indexes for own library and archive metadata; migration rebuild, update/delete triggers, prefix and accent-insensitive search (Unicode61; not all Vietnamese spelling variants), 30 results per source/page. Index contains locally saved titles/URLs/categories, not transcripts or whole internet. Alias matching remains available in original archive lookup/search.
- Per-profile local search history/suggestions, opt-out with existing history switch and clearing with clear history. Local related items via BM25, candidate matching via title/artist tokens and version flags (cover/live/remix); user selects, no automatic substitution. Home search and original provider web search coexist.
- Public channel watch panel: 5 explicitly selected channels, opt-in, 60s when visible Home, cached official uploads endpoint. Stop when panel gone. Source indexing may delay result; no promise of 15s or all new videos.
- Separate local estimates for YouTube search and other endpoints, 90/8000 conservative session caps, Pacific date rollover. Existing request dedup/cache/backoff and official web fallback retained. Actual quota belongs to provider; local counters not persistent, not a quota oracle. No rotating keys.
- Local playback: existing WebAudio 5-band EQ with additional presets and conservative headroom; FFmpeg loudness analysis on stored authorized audio and apply bounded gain in flat-EQ mode; original file unchanged. Optional external mpv invocation with auto-safe hwdec request, command tested via mock. Actual mpv/GPU not tested. Browser PiP and fullscreen retained, no gapless/crossfade engine.
- Local subtitle sponsorship cue candidates (keyword only, exact cue boundaries, possible false positives/negatives). JSON intervals validated/merged; opt-in auto seek over confirmed ranges in own local media. Not an ad detection engine for streaming providers.
- Encrypted library transfer using Web Crypto AES-256-GCM, PBKDF2-SHA256 600,000 iterations, random salt/IV. Roundtrip, wrong password and tampering tested in Node. Manual import/export UI; no network replication, full E2E UI encryption on actual Electron still unverified.
- Incremental offline backup reuses verified prior snapshot objects with hardlinks when supported, copy fallback. Independent DB snapshot, verify and restore. Same inode shared across snapshots; do not modify backup contents; second physical copy recommended. No cloud server.
- Built-in provider capability registry/diagnostics UI. This is not a general plugin SDK or sandbox. Detached Ed25519 signed manifest + size/hash verification CLI tested with synthetic data, no trusted release key/auto installer. Optional Windows build signing gate requires real certificate and acceptance.

## Requirement matrix
| Area | Status | Remaining |
|---|---|---|
| Platform home/recommendations | Existing official web workspace, local recommendations/related/matching improved | native reproduction of provider feeds, live test; ranking not identical |
| Video/music/artist/album search | official web tabs, optional API YouTube filters and pagination; new local FTS | real catalog coverage, Spotify/YTM online test |
| Suggestions/history | local search suggestions implemented | provider-native suggestions only inside website; no full history import |
| Trending/Shorts/Live/Podcast | provider tabs, existing API popular/live; channel feed | actual provider acceptance; no independent native implementation of all |
| Main search without API key | official web route retained | online Electron acceptance |
| Own player | browser local + optional external mpv | embedded libmpv, hardware verification, extended codecs/HDR |
| PiP/miniplayer | existing browser PiP and floating local bar | Windows runtime verification, full provider support |
| Gapless/crossfade | NOT implemented | dual playback engine, timing validation |
| AutoEQ/EQ | five bands and presets | AutoEQ headphone database and parametric import |
| Lyrics | LRC local, VTT subtitles | multi-source licensed lyrics integration |
| Normalization | FFmpeg real analysis, UI gain | real Windows playback and broad corpus testing |
| Provider plugin SDK | registry only | signed extension packages, permission model, sandbox, update/rollback |
| Multiple accounts | existing local profiles, provider sessions separated by service only | independent multiple provider accounts, OAuth live, entitlement detection |
| Playlist sync | existing Spotify read, manual library transfer | supported write sync, Google OAuth, conflicts and permissions |
| Compatibility | local capability UI, existing fallback | live compatibility monitor |
| Cross-source match | local saved candidates | remote metadata matching under provider permissions, precision benchmark |
| Quota | independent session caps, cache/backoff | actual quota metrics, shared use, real provider testing |
| Storage | existing multi-drive/archive import/bulk; incremental snapshots | TB/NAS/USB stress, rights/recovery testing |
| Index | FTS5 metadata | transcript index, semantic search, large corpus benchmark |
| Encrypted device sync | manual encrypted transfer | authenticated P2P, conflict handling and measurement |
| Release | offline manifest verifier, optional signing gate | trusted key, signed installer, live auto-update, rollback protection, Windows clean machine |
| Ads | unchanged narrow existing filter; confirmed local segment skip | no 100% guarantee, no online proof, no DRM/entitlement bypass |

## Sources and implementation choices
Architectural ideas reviewed in previous audit: Flow Desktop (local recommendations, storage), Stream Tube (native player), PureTube (web workspaces), SimpMusic (music features), Nuclear (provider abstraction), Kaset (Apple UI), InnerTune (music discovery), spotDL (title matching concept only), Flow Sync (device data exchange). Implementation is original and deliberately keeps Electron/Python instead of replacing it with Rust/Tauri in one unverified rewrite. GPL/AGPL source not bundled. Provider constraints: https://developers.google.com/youtube/data/determine_quota_cost ; https://developers.google.com/youtube/terms/developer-policies-guide ; https://developer.spotify.com/documentation/web-api/concepts/rate-limits .
