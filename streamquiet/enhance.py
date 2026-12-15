"""Private on-device recommendations and archive playback checkpoints."""
import math
from collections import Counter
from . import archive
from .core import utc

def init(store):
    store.db.executescript('''CREATE TABLE IF NOT EXISTS playback_progress(
        profile INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        digest TEXT NOT NULL, position REAL NOT NULL, duration REAL NOT NULL,
        updated TEXT NOT NULL, PRIMARY KEY(profile,digest));
    CREATE TABLE IF NOT EXISTS archive_loudness(
        digest TEXT PRIMARY KEY, integrated_lufs REAL NOT NULL, true_peak_dbtp REAL NOT NULL,
        gain_db REAL NOT NULL, target_lufs REAL NOT NULL, limited INTEGER NOT NULL, updated TEXT NOT NULL);''')
    store.db.commit()

def loudness(store, digest, measurement=None):
    init(store)
    if measurement is not None:
        with store.db:
            store.db.execute('''INSERT INTO archive_loudness VALUES(?,?,?,?,?,?,?)
                ON CONFLICT(digest) DO UPDATE SET integrated_lufs=excluded.integrated_lufs,
                true_peak_dbtp=excluded.true_peak_dbtp,gain_db=excluded.gain_db,
                target_lufs=excluded.target_lufs,limited=excluded.limited,updated=excluded.updated''',
                (digest,float(measurement['integrated_lufs']),float(measurement['true_peak_dbtp']),
                 float(measurement['gain_db']),float(measurement.get('target_lufs',-16)),
                 1 if measurement.get('limited') else 0,utc()))
    r=store.db.execute('SELECT integrated_lufs,true_peak_dbtp,gain_db,target_lufs,limited FROM archive_loudness WHERE digest=?',(digest,)).fetchone()
    if not r: return None
    return {'integrated_lufs':r['integrated_lufs'],'true_peak_dbtp':r['true_peak_dbtp'],'gain_db':r['gain_db'],'target_lufs':r['target_lufs'],'limited':bool(r['limited']),'cached':True}

def progress(store, p, item_id, position=None, duration=None):
    item=archive.row(store,p,int(item_id));init(store)
    if position is not None:
        if isinstance(position,bool) or isinstance(duration,bool):raise ValueError('Invalid playback time')
        t,d=float(position),float(duration)
        if not (math.isfinite(t) and math.isfinite(d) and 0<=t<=d and 0<d<=31_536_000):raise ValueError('Invalid playback time')
        if d-t<=min(5,d*.03):t=0
        with store.db:store.db.execute('INSERT INTO playback_progress VALUES(?,?,?,?,?) ON CONFLICT(profile,digest) DO UPDATE SET position=excluded.position,duration=excluded.duration,updated=excluded.updated',(p,item['digest'],t,d,utc()))
    r=store.db.execute('SELECT position,duration,updated FROM playback_progress WHERE profile=? AND digest=?',(p,item['digest'])).fetchone()
    return dict(r) if r else {'position':0,'duration':0,'updated':None}

def recommendations(store,p):
    if store.get('history','1')!='1':return []
    history=store.history(p); counts=Counter(r['service'] for r in history)
    seen=Counter(r['url'] for r in history); unique={}
    for row in store.items(p):
        r=dict(row); score=counts[r['service']]*3+seen[r['url']]*2+(3 if r['category']=='Yêu thích' else 0)
        if r['url'] not in unique or score>unique[r['url']][0]:unique[r['url']]=(score,r)
    return [r for _,r in sorted(unique.values(),key=lambda x:(x[0],x[1]['id']),reverse=True)[:12]]

def transfer_export(store,p):
    # Deliberately excludes credentials, history, paths, media and tokens.
    return {'format':'streamquiet.transfer.v1','items':[{k:r[k] for k in ('title','url','category')} for r in store.items(p)],'watchlist':store.get('watchlist.'+str(p),'')}

def transfer_import(store,p,data):
    from .live import watch_ids
    from .core import normalize_url
    if not isinstance(data,dict) or data.get('format')!='streamquiet.transfer.v1':raise ValueError('Định dạng chuyển thư viện không hợp lệ')
    rows=data.get('items'); raw=data.get('watchlist','')
    if not isinstance(rows,list) or len(rows)>10000 or not isinstance(raw,str):raise ValueError('Dữ liệu không hợp lệ')
    incoming=watch_ids(raw) if raw else []
    old=store.get('watchlist.'+str(p),''); ids=list(dict.fromkeys((watch_ids(old) if old else [])+incoming))
    if len(ids)>50:raise ValueError('Danh sách hợp nhất vượt 50 video; không thay đổi dữ liệu')
    valid=[]
    for row in rows:
        if not isinstance(row,dict) or not all(isinstance(row.get(k),str) for k in ('title','url','category')):raise ValueError('Mục không hợp lệ')
        service,url=normalize_url(row['url']);title=row['title'].strip() or url; cat=row['category'].strip() or 'Yêu thích'
        if len(title)>300 or len(cat)>80:raise ValueError('Dữ liệu quá dài')
        valid.append((p,title,service,url,cat,utc()))
    with store.db:
        before=store.db.execute('SELECT COUNT(*) FROM items WHERE profile=?',(p,)).fetchone()[0]
        store.db.executemany('INSERT OR IGNORE INTO items(profile,title,service,url,category,created) VALUES(?,?,?,?,?,?)',valid)
        added=store.db.execute('SELECT COUNT(*) FROM items WHERE profile=?',(p,)).fetchone()[0]-before
        store.db.execute('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',('watchlist.'+str(p),','.join(ids)))
    return {'added':added,'watchlist':','.join(ids)}
