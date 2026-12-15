# Preview 8 — Archive Operations

Built from Preview 7. Import one link or 1–500 links (one per line). Supported single-media URLs: YouTube watch, shorts, live and youtu.be; YouTube Music watch; Spotify track and episode. No playlist/series expansion. Canonical lookup removes tracking parameters and unifies YouTube video IDs across service views; saved references preserve the original YouTube Music service. Same URL repeated within a batch is reported as duplicate; saved links are not overwritten. Media hits only count if the file exists and size matches. Misses save a reference, not a copy of the original video. Results show individual outcomes and playback buttons. No fetching audiovisual bytes from provider URLs. Local archive playback inserts no ads; official provider playback may include ads.

Archive health: scan up to 100 records per page for missing files, size mismatch or read errors. Full SHA-256 integrity checking is provided by offline backup/verify; health does not hash file contents. Duplicate uploads now check existing object SHA-256 and reject conflicting source aliases. No existing database records are deleted or migrated destructively.

## Backup for large archives
Stop all StreamQuiet processes and other writers before using the CLI. Use a separate physical drive if possible. Use the same SQ_ARCHIVE_DIR setting as the running application, if customized. Backup includes all profiles and stored media; protect the destination with filesystem access controls. It is not encrypted. Source is the data directory containing library.sqlite3, not the project directory. Example in PowerShell from project root:

```powershell
$env:SQ_ARCHIVE_DIR = 'D:\StreamQuietArchive' # only if this was the configured archive
py -3 -m streamquiet.backup create "$env:LOCALAPPDATA\StreamQuiet" 'E:\SQ-backup-2026-12-06'
py -3 -m streamquiet.backup verify 'E:\SQ-backup-2026-12-06'
```

The command copies a SQLite snapshot and every referenced object into a temporary directory, checks database integrity and all hashes, then publishes the backup. It rejects existing destinations. Needs sufficient free disk; failed backups normally remove temporary copy. To recover, keep the original intact, verify the backup, copy library.sqlite3 to a separate test data directory, copy media/ to another directory, configure SQ_ARCHIVE_DIR to that directory and run Hub using a test data location (on Windows set LOCALAPPDATA for the test process, with database under its StreamQuiet subdirectory). Do not overwrite a running database. No automatic restore or encryption; offline procedure not tested on Windows. Full backups consume a second copy of the media; no incremental backup yet. SHA-256 detects corruption, not malicious modifications to both manifest and data.

## Open production gates
Cloud storage deployment, multi-user cloud authentication and sharing, server-side media rights, load test for TB/PB scale, backup disaster recovery, signed Windows EXE, real provider sessions/playback/ad filtering, provider API quota and live data SLA, all-feature parity and native media engine remain open. No claim of full YouTube parity or ad-free playback for arbitrary links. Existing Electron shell, V18, Live Data and profile features retained.
