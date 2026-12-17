"""Local-first listening/watching Recap & Monthly/Yearly duration playlists.

- Tracks active playback duration per profile in SQLite (respecting historyEnabled).
- Hidden during normal days; surfaces notifications & Recap automatically at end of each month
  (last 3 days of month or first 5 days of next month) and end of each year (Dec 25–31 / Jan 1–15).
- Monthly playlists are retained throughout the current calendar year and completely reset
  when entering a new year. Yearly playlists are preserved per year.
"""
from __future__ import annotations
import calendar, re, threading
from datetime import date, datetime, timedelta
from .core import normalize_url, utc

LOCK = threading.RLock()
SERVICES = {'youtube', 'music', 'soundcloud', 'nhaccuatui', 'local'}
KINDS = {'audio', 'video'}
_ARCHIVE_MEDIA_RE = re.compile(r'^/archive/media/[^/]+/\d+/(\d+)$')


def init(store):
    with LOCK:
        store.db.executescript(
            '''CREATE TABLE IF NOT EXISTS listening_sessions(
                id INTEGER PRIMARY KEY,
                profile INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
                service TEXT NOT NULL,
                url TEXT NOT NULL,
                title TEXT NOT NULL,
                creator TEXT NOT NULL DEFAULT '',
                kind TEXT NOT NULL DEFAULT 'video',
                seconds INTEGER NOT NULL,
                year INTEGER NOT NULL,
                month INTEGER NOT NULL,
                day TEXT NOT NULL,
                hour INTEGER NOT NULL,
                created TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_ls_prof_ym ON listening_sessions(profile, year, month);
            CREATE INDEX IF NOT EXISTS idx_ls_prof_y ON listening_sessions(profile, year);
            CREATE TABLE IF NOT EXISTS recap_playlists(
                id INTEGER PRIMARY KEY,
                profile INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
                scope TEXT NOT NULL,
                year INTEGER NOT NULL,
                month INTEGER NOT NULL DEFAULT 0,
                title TEXT NOT NULL,
                url TEXT NOT NULL,
                service TEXT NOT NULL,
                creator TEXT NOT NULL DEFAULT '',
                seconds INTEGER NOT NULL,
                rank INTEGER NOT NULL,
                created TEXT NOT NULL,
                UNIQUE(profile, scope, year, month, rank)
            );
            CREATE INDEX IF NOT EXISTS idx_rp_prof_scope ON recap_playlists(profile, scope, year, month);
            CREATE TABLE IF NOT EXISTS recap_notices(
                profile INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
                scope TEXT NOT NULL,
                period_key TEXT NOT NULL,
                dismissed INTEGER NOT NULL DEFAULT 0,
                seen_at TEXT NOT NULL,
                PRIMARY KEY(profile, scope, period_key)
            );'''
        )


def _clean_text(raw, limit=200):
    s = re.sub(r'[\r\n\t\x00-\x1f\x7f]+', ' ', str(raw or ''))
    s = re.sub(r'\s+', ' ', s).strip()
    return s[:limit]


def _sanitize_url(service, raw_url):
    raw = str(raw_url or '').strip()
    if service == 'local':
        m = _ARCHIVE_MEDIA_RE.match(raw)
        if m:
            return f'archive://{m.group(1)}'
        if raw.startswith('archive://') and re.fullmatch(r'archive://\d+', raw):
            return raw
        return 'local://' + _clean_text(raw.rsplit('/', 1)[-1], 160)
    svc, clean = normalize_url(raw)
    if svc == 'spotify':
        raise ValueError('Spotify đã ngừng hỗ trợ.')
    return clean[:1024]


def _infer_creator_and_title(title, creator):
    clean_title = _clean_text(title, 240)
    clean_creator = _clean_text(creator, 140)
    if not clean_creator:
        for sep in (' - ', ' – ', ' — '):
            if sep in clean_title:
                left, right = clean_title.split(sep, 1)
                if 1 <= len(left.strip()) <= 80 and right.strip():
                    clean_creator = left.strip()
                    break
    return clean_title, clean_creator


def purge_old_monthly_playlists(store, profile, current_year):
    """Reset all monthly playlists from previous years when entering a new year."""
    init(store)
    with LOCK:
        with store.db:
            cur = store.db.execute(
                "DELETE FROM recap_playlists WHERE profile=? AND scope='monthly' AND year<?",
                (profile, int(current_year)),
            )
            return cur.rowcount


def rebuild_playlist(store, profile, scope, year, month=0):
    init(store)
    if scope not in ('monthly', 'yearly'):
        raise ValueError('Phạm vi playlist không hợp lệ.')
    year = int(year)
    month = int(month) if scope == 'monthly' else 0
    limit = 25 if scope == 'monthly' else 50
    if scope == 'monthly':
        rows = store.db.execute(
            '''SELECT url, service, MAX(title) AS title, MAX(creator) AS creator,
                      SUM(seconds) AS total_seconds, COUNT(*) AS plays
               FROM listening_sessions
               WHERE profile=? AND year=? AND month=?
               GROUP BY url, service
               ORDER BY total_seconds DESC, plays DESC, MAX(id) DESC
               LIMIT ?''',
            (profile, year, month, limit),
        ).fetchall()
    else:
        rows = store.db.execute(
            '''SELECT url, service, MAX(title) AS title, MAX(creator) AS creator,
                      SUM(seconds) AS total_seconds, COUNT(*) AS plays
               FROM listening_sessions
               WHERE profile=? AND year=?
               GROUP BY url, service
               ORDER BY total_seconds DESC, plays DESC, MAX(id) DESC
               LIMIT ?''',
            (profile, year, limit),
        ).fetchall()
    now_iso = utc()
    with LOCK:
        with store.db:
            store.db.execute(
                'DELETE FROM recap_playlists WHERE profile=? AND scope=? AND year=? AND month=?',
                (profile, scope, year, month),
            )
            for idx, r in enumerate(rows, start=1):
                store.db.execute(
                    '''INSERT INTO recap_playlists(profile, scope, year, month, title, url, service, creator, seconds, rank, created)
                       VALUES(?,?,?,?,?,?,?,?,?,?,?)''',
                    (profile, scope, year, month, r['title'], r['url'], r['service'], r['creator'], int(r['total_seconds']), idx, now_iso),
                )
    return len(rows)


def log_session(store, profile, service, url, title, seconds, creator='', kind='', now=None):
    init(store)
    if store.get('history', '1') != '1':
        return {'ok': True, 'recorded': False}
    svc = str(service or '').strip().lower()
    if svc not in SERVICES:
        raise ValueError('Dịch vụ không hợp lệ.')
    secs = int(round(float(seconds or 0)))
    if secs < 1:
        return {'ok': True, 'recorded': False}
    secs = min(secs, 3600)
    clean_url = _sanitize_url(svc, url)
    clean_title, clean_creator = _infer_creator_and_title(title or clean_url, creator)
    if not clean_title:
        clean_title = clean_url
    clean_kind = str(kind or '').strip().lower()
    if clean_kind not in KINDS:
        clean_kind = 'audio' if svc in ('music', 'soundcloud', 'nhaccuatui') else 'video'

    dt = now or datetime.now()
    y, m, h = dt.year, dt.month, dt.hour
    day_str = f'{y:04d}-{m:02d}-{dt.day:02d}'

    purge_old_monthly_playlists(store, profile, y)
    with LOCK:
        with store.db:
            store.db.execute(
                '''INSERT INTO listening_sessions(profile, service, url, title, creator, kind, seconds, year, month, day, hour, created)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?)''',
                (profile, svc, clean_url, clean_title, clean_creator, clean_kind, secs, y, m, day_str, h, utc()),
            )
    rebuild_playlist(store, profile, 'monthly', y, m)
    rebuild_playlist(store, profile, 'yearly', y, 0)
    return {'ok': True, 'recorded': True, 'seconds': secs, 'year': y, 'month': m}


def recap_windows(now=None):
    """Determine active end-of-month and end-of-year reveal windows."""
    dt = now or datetime.now()
    last_day = calendar.monthrange(dt.year, dt.month)[1]
    if dt.day >= last_day - 2:
        monthly = (dt.year, dt.month)
    elif dt.day <= 5:
        monthly = (dt.year - 1, 12) if dt.month == 1 else (dt.year, dt.month - 1)
    else:
        monthly = None

    if dt.month == 12 and dt.day >= 25:
        yearly = dt.year
    elif dt.month == 1 and dt.day <= 15:
        yearly = dt.year - 1
    else:
        yearly = None

    return {'monthly': monthly, 'yearly': yearly, 'year': dt.year, 'month': dt.month, 'day': dt.day}


def _period_seconds(store, profile, year, month=None):
    if month is not None:
        r = store.db.execute(
            'SELECT COALESCE(SUM(seconds), 0) FROM listening_sessions WHERE profile=? AND year=? AND month=?',
            (profile, int(year), int(month)),
        ).fetchone()
    else:
        r = store.db.execute(
            'SELECT COALESCE(SUM(seconds), 0) FROM listening_sessions WHERE profile=? AND year=?',
            (profile, int(year)),
        ).fetchone()
    return int(r[0] or 0)


def _is_dismissed(store, profile, scope, period_key):
    r = store.db.execute(
        'SELECT dismissed FROM recap_notices WHERE profile=? AND scope=? AND period_key=?',
        (profile, scope, period_key),
    ).fetchone()
    return bool(r and r['dismissed'])


def status(store, profile, now=None):
    init(store)
    dt = now or datetime.now()
    purge_old_monthly_playlists(store, profile, dt.year)
    win = recap_windows(dt)
    pending = []
    active_monthly = None
    active_yearly = None

    if win['monthly']:
        my, mm = win['monthly']
        secs = _period_seconds(store, profile, my, mm)
        if secs > 0:
            pkey = f'{my:04d}-{mm:02d}'
            mins = max(1, round(secs / 60))
            active_monthly = {'year': my, 'month': mm, 'periodKey': pkey, 'totalSeconds': secs, 'totalMinutes': mins}
            if not _is_dismissed(store, profile, 'monthly', pkey):
                pending.append({
                    'scope': 'monthly',
                    'year': my,
                    'month': mm,
                    'periodKey': pkey,
                    'label': f'Recap tháng {mm}/{my}',
                    'totalMinutes': mins,
                })

    if win['yearly']:
        yy = win['yearly']
        secs = _period_seconds(store, profile, yy, None)
        if secs > 0:
            pkey = f'{yy:04d}'
            mins = max(1, round(secs / 60))
            active_yearly = {'year': yy, 'periodKey': pkey, 'totalSeconds': secs, 'totalMinutes': mins}
            if not _is_dismissed(store, profile, 'yearly', pkey):
                pending.append({
                    'scope': 'yearly',
                    'year': yy,
                    'month': 0,
                    'periodKey': pkey,
                    'label': f'Recap năm {yy}',
                    'totalMinutes': mins,
                })

    monthly_rows = store.db.execute(
        '''SELECT month, COUNT(*) AS tracks, SUM(seconds) AS total_seconds
           FROM recap_playlists
           WHERE profile=? AND scope='monthly' AND year=?
           GROUP BY month
           ORDER BY month DESC''',
        (profile, dt.year),
    ).fetchall()
    yearly_rows = store.db.execute(
        '''SELECT year, COUNT(*) AS tracks, SUM(seconds) AS total_seconds
           FROM recap_playlists
           WHERE profile=? AND scope='yearly'
           GROUP BY year
           ORDER BY year DESC
           LIMIT 3''',
        (profile,),
    ).fetchall()

    return {
        'visible': bool(active_monthly or active_yearly),
        'inWindow': bool(win['monthly'] or win['yearly']),
        'currentYear': dt.year,
        'currentMonth': dt.month,
        'activeMonthly': active_monthly,
        'activeYearly': active_yearly,
        'pendingNotices': pending,
        'monthlyPlaylists': [
            {'year': dt.year, 'month': int(r['month']), 'tracks': int(r['tracks']), 'totalMinutes': max(1, round(int(r['total_seconds'] or 0) / 60))}
            for r in monthly_rows
        ],
        'yearlyPlaylists': [
            {'year': int(r['year']), 'tracks': int(r['tracks']), 'totalMinutes': max(1, round(int(r['total_seconds'] or 0) / 60))}
            for r in yearly_rows
        ],
    }


def dismiss(store, profile, scope, period_key):
    init(store)
    if scope not in ('monthly', 'yearly'):
        raise ValueError('Phạm vi thông báo không hợp lệ.')
    key = str(period_key or '').strip()
    if not re.fullmatch(r'\d{4}(?:-\d{2})?', key):
        raise ValueError('Kỳ recap không hợp lệ.')
    with LOCK:
        with store.db:
            store.db.execute(
                '''INSERT INTO recap_notices(profile, scope, period_key, dismissed, seen_at)
                   VALUES(?,?,?,1,?)
                   ON CONFLICT(profile, scope, period_key) DO UPDATE SET
                     dismissed=1, seen_at=excluded.seen_at''',
                (profile, scope, key, utc()),
            )
    return {'ok': True}


def _longest_streak(day_strings):
    dates = sorted({date.fromisoformat(d) for d in day_strings if re.fullmatch(r'\d{4}-\d{2}-\d{2}', d or '')})
    if not dates:
        return 0
    best = cur = 1
    for i in range(1, len(dates)):
        if dates[i] - dates[i - 1] == timedelta(days=1):
            cur += 1
            best = max(best, cur)
        else:
            cur = 1
    return best


def _slot_for_hour(h):
    if 5 <= h < 11:
        return 'Sáng (05–11h)'
    if 11 <= h < 17:
        return 'Trưa & Chiều (11–17h)'
    if 17 <= h < 22:
        return 'Tối (17–22h)'
    return 'Đêm (22–05h)'


def summary(store, profile, scope='monthly', year=None, month=None, now=None):
    init(store)
    dt = now or datetime.now()
    purge_old_monthly_playlists(store, profile, dt.year)
    if scope not in ('monthly', 'yearly'):
        raise ValueError('Phạm vi recap không hợp lệ.')
    win = recap_windows(dt)

    if scope == 'monthly':
        default_y, default_m = win['monthly'] if win['monthly'] else (dt.year, dt.month)
        y = int(year or default_y)
        m = int(month or default_m)
        if not (1 <= m <= 12):
            raise ValueError('Tháng không hợp lệ.')
        where = 'profile=? AND year=? AND month=?'
        args = (profile, y, m)
        period_key = f'{y:04d}-{m:02d}'
        label = f'Recap tháng {m}/{y}'
    else:
        default_y = win['yearly'] if win['yearly'] else dt.year
        y = int(year or default_y)
        m = 0
        where = 'profile=? AND year=?'
        args = (profile, y)
        period_key = f'{y:04d}'
        label = f'Recap năm {y}'

    rows = store.db.execute(
        f'SELECT service, url, title, creator, kind, seconds, day, hour FROM listening_sessions WHERE {where}',
        args,
    ).fetchall()

    total_secs = sum(int(r['seconds']) for r in rows)
    total_mins = round(total_secs / 60, 1) if total_secs else 0
    days = {r['day'] for r in rows}
    streak = _longest_streak(days)

    artists = {}
    channels = {}
    items = {}
    services = {}
    slots = {}

    for r in rows:
        sec = int(r['seconds'])
        svc = r['service']
        services[svc] = services.get(svc, 0) + sec
        sl = _slot_for_hour(int(r['hour']))
        slots[sl] = slots.get(sl, 0) + sec

        key = (r['url'], svc)
        if key not in items:
            items[key] = {'title': r['title'], 'creator': r['creator'], 'url': r['url'], 'service': svc, 'kind': r['kind'], 'seconds': 0, 'plays': 0}
        items[key]['seconds'] += sec
        items[key]['plays'] += 1

        cr = (r['creator'] or '').strip()
        if cr:
            if r['kind'] == 'audio' or svc in ('music', 'soundcloud', 'nhaccuatui'):
                ent = artists.setdefault(cr, {'name': cr, 'seconds': 0, 'plays': 0})
                ent['seconds'] += sec
                ent['plays'] += 1
            if svc == 'youtube' or (r['kind'] == 'video' and svc != 'local'):
                ent = channels.setdefault(cr, {'name': cr, 'seconds': 0, 'plays': 0})
                ent['seconds'] += sec
                ent['plays'] += 1

    def rank_creators(bucket):
        ordered = sorted(bucket.values(), key=lambda x: (-x['seconds'], -x['plays'], x['name']))[:5]
        top_s = ordered[0]['seconds'] if ordered else 1
        return [
            {
                'name': x['name'],
                'seconds': x['seconds'],
                'minutes': max(1, round(x['seconds'] / 60)),
                'plays': x['plays'],
                'share': round((x['seconds'] / top_s) * 100),
            }
            for x in ordered
        ]

    top_items = sorted(items.values(), key=lambda x: (-x['seconds'], -x['plays']))[:10]
    for it in top_items:
        it['minutes'] = max(1, round(it['seconds'] / 60))

    by_service = [
        {
            'service': k,
            'seconds': v,
            'minutes': max(1, round(v / 60)),
            'share': round((v / total_secs) * 100) if total_secs else 0,
        }
        for k, v in sorted(services.items(), key=lambda kv: -kv[1])
    ]
    peak_slot = max(slots.items(), key=lambda kv: kv[1])[0] if slots else ''

    # Monthly playlists only exist for the current calendar year (reset on New Year!)
    if scope == 'monthly' and y < dt.year:
        playlist_rows = []
    else:
        if total_secs > 0:
            rebuild_playlist(store, profile, scope, y, m)
        playlist_rows = [
            {
                'rank': int(r['rank']),
                'title': r['title'],
                'url': r['url'],
                'service': r['service'],
                'creator': r['creator'],
                'seconds': int(r['seconds']),
                'minutes': max(1, round(int(r['seconds']) / 60)),
            }
            for r in store.db.execute(
                '''SELECT rank, title, url, service, creator, seconds
                   FROM recap_playlists
                   WHERE profile=? AND scope=? AND year=? AND month=?
                   ORDER BY rank ASC''',
                (profile, scope, y, m),
            ).fetchall()
        ]

    st = status(store, profile, now=dt)
    return {
        'scope': scope,
        'year': y,
        'month': m,
        'periodKey': period_key,
        'label': label,
        'totalSeconds': total_secs,
        'totalMinutes': round(total_secs / 60) if total_secs else 0,
        'exactMinutes': total_mins,
        'sessionCount': len(rows),
        'activeDays': len(days),
        'longestStreak': streak,
        'topArtists': rank_creators(artists),
        'topChannels': rank_creators(channels),
        'topItems': top_items,
        'byService': by_service,
        'peakSlot': peak_slot,
        'playlist': playlist_rows,
        'monthlyPlaylists': st['monthlyPlaylists'],
        'yearlyPlaylists': st['yearlyPlaylists'],
        'currentYear': dt.year,
        'visible': st['visible'],
    }


def save_playlist_to_library(store, profile, scope, year, month=0, now=None):
    init(store)
    dt = now or datetime.now()
    purge_old_monthly_playlists(store, profile, dt.year)
    y = int(year)
    m = int(month) if scope == 'monthly' else 0
    if scope == 'monthly' and y < dt.year:
        raise ValueError('Playlist tháng của năm trước đã được làm mới khi sang năm mới.')
    rows = store.db.execute(
        '''SELECT title, url, service FROM recap_playlists
           WHERE profile=? AND scope=? AND year=? AND month=?
           ORDER BY rank ASC''',
        (profile, scope, y, m),
    ).fetchall()
    if not rows:
        raise ValueError('Playlist này chưa có nội dung để lưu.')
    category = f'Recap tháng {m:02d}/{y}' if scope == 'monthly' else f'Recap năm {y}'
    saved = 0
    for r in rows:
        if r['service'] == 'local' or not str(r['url']).startswith('https://'):
            continue
        exists = store.db.execute(
            'SELECT 1 FROM items WHERE profile=? AND url=? AND category=?',
            (profile, r['url'], category),
        ).fetchone()
        if not exists:
            store.save(profile, r['title'], r['url'], category)
            saved += 1
    return {'ok': True, 'category': category, 'saved': saved}


def clear_profile(store, profile):
    init(store)
    with LOCK:
        with store.db:
            store.db.execute('DELETE FROM listening_sessions WHERE profile=?', (profile,))
            store.db.execute('DELETE FROM recap_playlists WHERE profile=?', (profile,))
            store.db.execute('DELETE FROM recap_notices WHERE profile=?', (profile,))
