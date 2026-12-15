"""Local full-text index, private search history, and explicit provider routes.
No remote catalog mirroring; only user library and archive metadata are indexed.
"""
import re, unicodedata, sqlite3
from . import archive
from .core import search_url, utc, SERVICES

PROVIDERS = {
    'youtube': {'label':'YouTube','home':SERVICES['youtube'],'search':'web + optional API','playback':'provider','routes':{'subscriptions':'https://www.youtube.com/feed/subscriptions','shorts':'https://www.youtube.com/shorts/','live':'https://www.youtube.com/feed/live','history':'https://www.youtube.com/feed/history'}},
    'music': {'label':'YouTube Music','home':SERVICES['music'],'search':'web','playback':'provider','routes':{'explore':'https://music.youtube.com/explore','library':'https://music.youtube.com/library'}},
    'soundcloud': {'label':'SoundCloud','home':SERVICES['soundcloud'],'search':'web','playback':'provider','routes':{'discover':'https://soundcloud.com/discover','feed':'https://soundcloud.com/feed','library':'https://soundcloud.com/you/library','likes':'https://soundcloud.com/you/likes'}},
    'nhaccuatui': {'label':'NhacCuaTui','home':SERVICES['nhaccuatui'],'search':'web','playback':'provider','routes':{'charts':'https://www.nhaccuatui.com/bai-hat/top-20.nhac-viet.html','playlist':'https://www.nhaccuatui.com/playlist/index.html'}},
}

def tokens(q):
    if not isinstance(q,str) or len(q)>300:raise ValueError('Từ khóa tối đa 300 ký tự')
    return re.findall(r'[^\W_]+',unicodedata.normalize('NFC',q),re.UNICODE)[:20]

def init(store):
    archive.init(store)
    db=store.db
    db.execute('CREATE TABLE IF NOT EXISTS search_history(profile INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,service TEXT NOT NULL,query TEXT NOT NULL,touched TEXT NOT NULL,PRIMARY KEY(profile,service,query))')
    # External-content indexes use table IDs; triggers maintain them after every write.
    if db.execute("SELECT 1 FROM sqlite_master WHERE name='sq_library_fts'").fetchone():return
    try:
        db.executescript('''BEGIN IMMEDIATE;
        CREATE VIRTUAL TABLE IF NOT EXISTS sq_library_fts USING fts5(title, url, category, content='items', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
        CREATE VIRTUAL TABLE IF NOT EXISTS sq_archive_fts USING fts5(title, source, content='archive_items', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
        CREATE TRIGGER IF NOT EXISTS sq_lib_ai AFTER INSERT ON items BEGIN INSERT INTO sq_library_fts(rowid,title,url,category) VALUES(new.id,new.title,new.url,new.category); END;
        CREATE TRIGGER IF NOT EXISTS sq_lib_ad AFTER DELETE ON items BEGIN INSERT INTO sq_library_fts(sq_library_fts,rowid,title,url,category) VALUES('delete',old.id,old.title,old.url,old.category); END;
        CREATE TRIGGER IF NOT EXISTS sq_lib_au AFTER UPDATE ON items BEGIN INSERT INTO sq_library_fts(sq_library_fts,rowid,title,url,category) VALUES('delete',old.id,old.title,old.url,old.category); INSERT INTO sq_library_fts(rowid,title,url,category) VALUES(new.id,new.title,new.url,new.category); END;
        CREATE TRIGGER IF NOT EXISTS sq_arc_ai AFTER INSERT ON archive_items BEGIN INSERT INTO sq_archive_fts(rowid,title,source) VALUES(new.id,new.title,new.source); END;
        CREATE TRIGGER IF NOT EXISTS sq_arc_ad AFTER DELETE ON archive_items BEGIN INSERT INTO sq_archive_fts(sq_archive_fts,rowid,title,source) VALUES('delete',old.id,old.title,old.source); END;
        CREATE TRIGGER IF NOT EXISTS sq_arc_au AFTER UPDATE ON archive_items BEGIN INSERT INTO sq_archive_fts(sq_archive_fts,rowid,title,source) VALUES('delete',old.id,old.title,old.source); INSERT INTO sq_archive_fts(rowid,title,source) VALUES(new.id,new.title,new.source); END;
        INSERT INTO sq_library_fts(sq_library_fts) VALUES('rebuild');
        INSERT INTO sq_archive_fts(sq_archive_fts) VALUES('rebuild'); COMMIT;''')
    except sqlite3.Error:
        if db.in_transaction:db.rollback()
        raise

def record(store,p,service,q):
    if service not in (*SERVICES,'archive','all'):raise ValueError('Nguồn không hợp lệ')
    tokens(q);q=q.strip()
    if not q or store.get('history','1')!='1':return
    init(store)
    with store.db:
        store.db.execute('INSERT INTO search_history VALUES(?,?,?,?) ON CONFLICT(profile,service,query) DO UPDATE SET touched=excluded.touched',(p,service,q,utc()))
        store.db.execute('DELETE FROM search_history WHERE profile=? AND rowid NOT IN (SELECT rowid FROM search_history WHERE profile=? ORDER BY touched DESC,rowid DESC LIMIT 200)',(p,p))

def suggestions(store,p,q='',service='youtube'):
    tokens(q);init(store)
    if store.get('history','1')!='1':return []
    if service not in (*SERVICES,'archive','all'):raise ValueError('Nguồn không hợp lệ')
    # Bound SQL wildcard input; Unicode casefold happens locally.
    rows=store.db.execute('SELECT query FROM search_history WHERE profile=? AND service=? ORDER BY touched DESC,rowid DESC LIMIT 200',(p,service))
    return [r[0] for r in rows if q.casefold() in r[0].casefold()][:12]

def search(store,p,q,offset=0):
    ts=tokens(q);init(store);offset=int(offset)
    if not 0<=offset<=100000:raise ValueError('Trang không hợp lệ')
    if not ts:return {'library':[],'archive':[],'more':False}
    match=' AND '.join('"'+t+'"*' for t in ts)
    lib=store.db.execute('SELECT i.* FROM sq_library_fts JOIN items i ON i.id=sq_library_fts.rowid WHERE sq_library_fts MATCH ? AND i.profile=? ORDER BY bm25(sq_library_fts),i.id DESC LIMIT 31 OFFSET ?',(match,p,offset)).fetchall()
    media=store.db.execute('SELECT i.*,o.bytes,o.mime FROM sq_archive_fts JOIN archive_items i ON i.id=sq_archive_fts.rowid JOIN archive_objects o USING(digest) WHERE sq_archive_fts MATCH ? AND i.profile=? ORDER BY bm25(sq_archive_fts),i.id DESC LIMIT 31 OFFSET ?',(match,p,offset)).fetchall()
    return {'library':[dict(r) for r in lib[:30]],'archive':[dict(r) for r in media[:30]],'more':len(lib)>30 or len(media)>30}

def related(store,p,title):
    ts=tokens(title);init(store)
    if not ts:return []
    # A local title similarity, not a claim to reproduce YouTube ranking.
    match=' OR '.join('"'+t+'"' for t in ts)
    rows=store.db.execute('SELECT i.* FROM sq_library_fts JOIN items i ON i.id=sq_library_fts.rowid WHERE sq_library_fts MATCH ? AND i.profile=? ORDER BY bm25(sq_library_fts),i.id DESC LIMIT 24',(match,p)).fetchall()
    seen=set();out=[]
    for r in rows:
        if r['url'] not in seen and r['title'].casefold()!=title.casefold():out.append(dict(r));seen.add(r['url'])
    return out[:10]

def followed(store,p,raw=None):
    """Explicit, bounded list of public channel IDs; no background catalog crawl."""
    import json
    key='discovery.followed.'+str(p)
    if raw is not None:
        if not isinstance(raw,list) or len(raw)>5 or any(not isinstance(x,str) or not re.fullmatch(r'UC[A-Za-z0-9_-]{22}',x) for x in raw):raise ValueError('Tối đa 5 Channel ID UC (24 ký tự).')
        store.set(key,json.dumps(list(dict.fromkeys(raw))))
    return json.loads(store.get(key,'[]'))

def match_local(store,p,title,artist=''):
    """Candidate matching only; user selects, never silently substitutes a source."""
    if not isinstance(artist,str) or len(artist)>120:raise ValueError('Nghệ sĩ không hợp lệ')
    ts=tokens(title)
    if not ts:return []
    init(store)
    from difflib import SequenceMatcher
    def norm(x):
        return ' '.join(''.join(c for c in unicodedata.normalize('NFKD',x.casefold()) if not unicodedata.combining(c)).split())
    def words(x):return set(re.findall(r'[^\W_]+',norm(x)))
    query=norm(title);target=words(title);artist_words=words(artist)
    marks={'live','remix','cover','karaoke','instrumental','acoustic','sped','slowed','remaster','nightcore'}
    # Union candidates, bounded. Avoid forcing an exact title match for alternate metadata.
    expr=' OR '.join('"'+t+'"*' for t in ts)
    rows=store.db.execute('SELECT i.* FROM sq_library_fts JOIN items i ON i.id=sq_library_fts.rowid WHERE sq_library_fts MATCH ? AND i.profile=? ORDER BY bm25(sq_library_fts) LIMIT 100',(expr,p)).fetchall()
    out=[];seen=set()
    for r in rows:
        if r['url'] in seen:continue
        seen.add(r['url']);w=words(r['title']);overlap=len(target&w)/max(1,len(target));similar=SequenceMatcher(None,query,norm(r['title'])).ratio();version=bool((w&marks)!=(target&marks));artist_match=bool(artist_words and artist_words<=w)
        score=.6*overlap+.4*similar-(.3 if version else 0)-(.15 if artist_words and not artist_match else 0)
        if score>=.25:out.append({**dict(r),'score':round(score,3),'version_warning':version,'artist_confirmed_by_title':artist_match})
    return sorted(out,key=lambda r:(r['score'],r['id']),reverse=True)[:10]
