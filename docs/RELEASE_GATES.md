# Phase gates

| Phase | State | Remaining acceptance evidence |
|---|---|---|
| 01 Hub & SQLite | PASS backend | Windows smoke / migration with backup |
| 02 Upstream audit/build | BLOCKED | Git source + pinned commit + licenses + dependency review + reproducible Windows build |
| 03 Integrated player | PARTIAL | Official embed/local player source exists; real media test; select native engine and integrate via supported interfaces |
| 04 YouTube features | PARTIAL | Search, history, URL library; actual feed/comments/live/chat/account and full parity |
| 05 Music | PARTIAL | Link/official embed; lyrics, equalizer, crossfade, queue behavior and quality verification |
| 06 Spotify | PARTIAL | Official embed/web; verify authorized integration and service constraints; no guarantee of ad removal |
| 07 Profiles/library | PASS backend / PARTIAL | UI, migrations, backup/restore, sync; no upstream account syncing |
| 08 UI/UX | IMPLEMENTED source, UNVERIFIED | Desktop viewport, mobile viewport, keyboard, dark/light, no clipped text, visual review |
| 09 Security/performance | PARTIAL | Local HTTP hardening tested; dependency, auth storage, performance, updates/signing audit |
| 10 Release | BLOCKED | Actual Windows smoke, signed installer, user playback acceptance, regression and rollback |

## Windows verification checklist
- Run source, verify localhost binds only to 127.0.0.1; open each navigation screen in 1366x768 and 1920x1080, dark/light; use keyboard Tab.
- Save and delete link, create two profiles, switch and verify separate libraries, export/import, close/reopen and confirm persistence.
- Use an authorized public embeddable video, official Spotify content, and local WAV/MP4 owned by tester; verify start, pause, seek, next, speed, error handling, full screen. Record actual ad observations separately; never infer ad-free from mock tests.
- Configure installed upstream EXEs from official releases; verify independent launch, track version, confirm each feature in real client; never copy login token or cookie into hub.
- Check CPU/GPU/RAM, startup, media rebuffer, crash recovery and system audio. Record OS, app/engine version, browser, video type, timestamp, test result and logs; redact credentials.
- Build hub EXE using provided script if PyInstaller is installed; inspect SHA256 and verify on a clean Windows user account. Sign installer before public distribution.

## Architectural decisions
The previous plan named Rust/Tauri/React/libmpv, but those upstream builds are unavailable in this environment (Git DNS failure; no cargo detected). This increment uses standard-library Python + HTML/CSS/JS and system Chromium app mode rather than inventing an untested native integration. The existing core database schema stays compatible. No upstream source is copied. Treat the new UI as a functional hub, not a fork.
