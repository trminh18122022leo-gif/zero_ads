# Feature matrix — Beta 1

DONE = đã triển khai source ở hub (không đồng nghĩa đã xác nhận GUI hoặc playback thật). EXTERNAL = upstream cung cấp theo README/release; dùng trong cửa sổ riêng sau khi cài. PARTIAL = triển khai một phần qua cơ chế chính thức, chưa kiểm chứng thực tế. OPEN = chưa tích hợp. Không coi EXTERNAL là hoàn thành native integration.

| Hạng mục | Hub Beta 1 | Flow | Stream Tube |
|---|---|---|---|
| Home/navigation/search | DONE: local library & official search handoff | EXTERNAL | EXTERNAL |
| Video player | PARTIAL: official embed, local HTML5 | EXTERNAL | EXTERNAL |
| Native libmpv | OPEN | — | EXTERNAL |
| YouTube Music | PARTIAL: link library, YouTube embed | EXTERNAL | Music mode |
| Spotify | PARTIAL: official embed/web | — | — |
| Shorts | PARTIAL: saved shorts & official link | EXTERNAL | EXTERNAL |
| Livestream | PARTIAL: eligible official video embed | EXTERNAL | EXTERNAL |
| Comments/channel/live chat | OPEN in hub; official website handoff | EXTERNAL | EXTERNAL |
| SponsorBlock / DeArrow / RYD | OPEN in hub | EXTERNAL | EXTERNAL |
| Quality/codec/subtitles | PARTIAL: built-in embed controls; no custom decoder | EXTERNAL | EXTERNAL |
| Local playback, speed, volume | DONE code; GUI test blocked | EXTERNAL | Native player |
| Local PiP/fullscreen | PARTIAL: browser support | EXTERNAL | EXTERNAL |
| Background playback | PARTIAL: player DOM persists, not measured | EXTERNAL | EXTERNAL |
| Queue | DONE code: session, manual next for embeds | EXTERNAL | EXTERNAL |
| Multiple playback tabs | OPEN | — | EXTERNAL |
| Playlist/favorites/watch later | DONE: URL categories | EXTERNAL | EXTERNAL |
| Subscriptions | PARTIAL: saved channel links, no feed sync | EXTERNAL | EXTERNAL |
| Account login/sync | OPEN; no credential handling | No account required | EXTERNAL |
| Profiles | DONE: local DB isolation | EXTERNAL | Unverified |
| Local history | DONE: opens, not watch duration | EXTERNAL | EXTERNAL |
| Recap | PARTIAL: counts only | EXTERNAL | — |
| Recommendation engine | OPEN; no fake recommendation feed | EXTERNAL FlowNeuro | EXTERNAL |
| Lyrics/equalizer/crossfade | OPEN | EXTERNAL | Music mode |
| Download manager/media downloads | OPEN | EXTERNAL | EXTERNAL |
| Media files library/scanning | PARTIAL: file picker playback only | EXTERNAL | — |
| Multi-device sync | OPEN | EXTERNAL | — |
| Backup/import/export | DONE: JSON hub library | EXTERNAL | EXTERNAL |
| Theme | DONE: dark/light | EXTERNAL | EXTERNAL |
| Accessibility/responsive | PARTIAL: semantic HTML, focus, CSS; needs real UX test | EXTERNAL | EXTERNAL |
| Engine manager | DONE: configure/launch external executables | — | — |
| Updates | PARTIAL: pinned release links; not auto-update | EXTERNAL | EXTERNAL |
| Browser extension | Preserved legacy zip; not installed or verified | — | Userscript in repo |
| Ad-free playback | NOT VERIFIED; official embeds can include ads | Claimed by upstream | Claimed by upstream |
| EXE | OPEN; build script only | EXTERNAL release | EXTERNAL release |
| Installer/signing | OPEN | EXTERNAL release | EXTERNAL release |
