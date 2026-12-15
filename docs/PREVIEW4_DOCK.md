# Preview 4 — Dock cleanup and honest playback status

- Removed independent Shorts entry from both desktop rail and Hub navigation. YouTube website retains its own Shorts navigation; existing Shorts URL import and routing preserved.
- Preserved zoom 85%, V18 CSS, ambient, account sessions, exclusive audio focus and storage.
- Renamed ad control to host filter; tooltip explains scope. Existing limited host rules unchanged. Session reset restores default enabled host filter rather than leaving it disabled. Premium declaration still disables the filter; the declaration is not verified entitlement.
- StreamQuiet online playback still uses provider web views. It does not implement Flow or Stream Tube native online player. Spotify Free remains ad-supported; no claim of ad-free Spotify or YouTube.
- Run npm.cmd install --no-audit --no-fund and npm.cmd start in extracted new directory. Close old instance first and back up data.
- Acceptance: verify three branded services and no standalone Shorts dock icon in Hub and provider shell; open Shorts within YouTube; inspect host filter label and manual account mode; test real playback separately.
- Windows runtime, actual provider playback, ads and DRM not tested here.
