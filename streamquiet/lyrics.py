"""Offline-cached lyrics lookup via public LRCLIB API (no API key, no cookies)."""
from __future__ import annotations
import json, re, threading
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from .core import utc

LOCK = threading.RLock()
MAX_BYTES = 512 * 1024
TIMEOUT = 6
_EXT_RE = re.compile(r'\.(?:mp3|flac|m4a|wav|ogg|webm|mp4)$', re.IGNORECASE)
_NOISE_RE = re.compile(
    r'[\[(]\s*(?:official\s*(?:music\s*)?(?:video|audio|mv|lyric(?:s)?(?:\s*video)?)|lyrics?|mv|hd|4k|hq|visualizer|audio\s*only|remastered(?:\s*\d{4})?)\s*[\])]',
    re.IGNORECASE,
)
_TS_RE = re.compile(r'\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]')


def init(store):
    with LOCK:
        store.db.execute(
            '''CREATE TABLE IF NOT EXISTS lyrics_cache(
                query_key TEXT PRIMARY KEY,
                synced TEXT NOT NULL DEFAULT '',
                plain TEXT NOT NULL DEFAULT '',
                track TEXT NOT NULL DEFAULT '',
                artist TEXT NOT NULL DEFAULT '',
                created TEXT NOT NULL
            )'''
        )


def clean_title(raw):
    s = _EXT_RE.sub('', str(raw or '').strip())
    s = _NOISE_RE.sub(' ', s)
    s = re.sub(r'\s*[|•]\s*.*$', '', s)
    s = re.sub(r'[_]+', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip(' -–—')
    return s[:220]


def parse_lrc(raw):
    cues = []
    for line in str(raw or '').splitlines():
        matches = list(_TS_RE.finditer(line))
        if not matches:
            continue
        text = _TS_RE.sub('', line).strip()
        if not text:
            continue
        for m in matches:
            mins = int(m.group(1))
            secs = int(m.group(2))
            frac = m.group(3) or '0'
            ms = int(frac.ljust(3, '0')[:3]) / 1000.0
            cues.append([round(mins * 60 + secs + ms, 3), text])
    cues.sort(key=lambda item: item[0])
    return cues[:600]


def _default_fetch(url):
    if not str(url).startswith('https://lrclib.net/'):
        raise ValueError('Nguồn lời bài hát không hợp lệ.')
    req = Request(
        url,
        headers={
            'User-Agent': 'StreamQuiet/6.0 (+https://localhost)',
            'Accept': 'application/json',
        },
    )
    with urlopen(req, timeout=TIMEOUT) as resp:
        data = resp.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError('Phản hồi lời bài hát vượt quá giới hạn dung lượng.')
        return json.loads(data.decode('utf-8'))


def _split_artist_title(text):
    for sep in (' - ', ' – ', ' — '):
        if sep in text:
            left, right = text.split(sep, 1)
            if left.strip() and right.strip():
                return left.strip(), right.strip()
    return '', text


def _pick_best(rows, duration=None):
    if not isinstance(rows, list):
        return None
    valid = [r for r in rows if isinstance(r, dict) and (r.get('syncedLyrics') or r.get('plainLyrics'))]
    if not valid:
        return None

    def score(row):
        has_synced = 1 if row.get('syncedLyrics') else 0
        dur = row.get('duration')
        dur_bonus = 0
        if duration and isinstance(dur, (int, float)) and dur > 0:
            diff = abs(float(dur) - float(duration))
            if diff <= 3:
                dur_bonus = 3
            elif diff <= 8:
                dur_bonus = 2
            elif diff <= 20:
                dur_bonus = 1
        return (has_synced, dur_bonus)

    valid.sort(key=score, reverse=True)
    return valid[0]


def search(store, title, artist='', duration=None, force=False, fetcher=None):
    init(store)
    cleaned = clean_title(title)
    if not cleaned:
        raise ValueError('Cần tên bài hát để tìm lời.')
    clean_artist = str(artist or '').strip()[:120]
    inferred_artist, inferred_track = _split_artist_title(cleaned)
    if not clean_artist and inferred_artist:
        clean_artist = inferred_artist
        track_q = inferred_track
    else:
        track_q = cleaned

    key = f'{track_q.lower()}|{clean_artist.lower()}'
    if not force:
        cached = store.db.execute(
            'SELECT synced, plain, track, artist FROM lyrics_cache WHERE query_key=?',
            (key,),
        ).fetchone()
        if cached:
            synced = cached['synced']
            plain = cached['plain']
            return {
                'cached': True,
                'found': bool(synced or plain),
                'track': cached['track'] or track_q,
                'artist': cached['artist'] or clean_artist,
                'synced': synced,
                'plain': plain,
                'cues': parse_lrc(synced),
            }

    params = {'q': f'{clean_artist} {track_q}'.strip() if clean_artist else track_q}
    if clean_artist:
        params['artist_name'] = clean_artist
    url = 'https://lrclib.net/api/search?' + urlencode(params)
    fetch_fn = fetcher or _default_fetch
    rows = fetch_fn(url)
    best = _pick_best(rows, duration=duration)
    synced = str(best.get('syncedLyrics') or '').strip() if best else ''
    plain = str(best.get('plainLyrics') or '').strip() if best else ''
    track_out = str(best.get('trackName') or track_q).strip() if best else track_q
    artist_out = str(best.get('artistName') or clean_artist).strip() if best else clean_artist

    with LOCK:
        with store.db:
            store.db.execute(
                '''INSERT INTO lyrics_cache(query_key, synced, plain, track, artist, created)
                   VALUES(?,?,?,?,?,?)
                   ON CONFLICT(query_key) DO UPDATE SET
                     synced=excluded.synced,
                     plain=excluded.plain,
                     track=excluded.track,
                     artist=excluded.artist,
                     created=excluded.created''',
                (key, synced, plain, track_out, artist_out, utc()),
            )

    return {
        'cached': False,
        'found': bool(synced or plain),
        'track': track_out,
        'artist': artist_out,
        'synced': synced,
        'plain': plain,
        'cues': parse_lrc(synced),
    }
