"""Durable, content-addressed archive for media the user may store and play.
No URL downloader; provider links are references, not archived copies.
"""
from __future__ import annotations
import hashlib, os, re, shutil, tempfile, threading
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from .core import normalize_url, utc
from . import storage, metadata

TYPES={'.mp4':'video/mp4','.webm':'video/webm','.wav':'audio/wav','.mp3':'audio/mpeg','.ogg':'audio/ogg','.m4a':'audio/mp4','.flac':'audio/flac'}
CHUNK=1024*1024
LOCK=threading.RLock()

def canonical(raw):
    service,url=normalize_url(raw)
    p=urlsplit(url)
    if service in ('youtube','music'):
        vid=parse_qs(p.query).get('v',[''])[0] if p.path=='/watch' else (re.fullmatch(r'/(?:shorts|live)/([\w-]{11})/?',p.path).group(1) if re.fullmatch(r'/(?:shorts|live)/([\w-]{11})/?',p.path) else '')
        if not re.fullmatch(r'[A-Za-z0-9_-]{11}',vid):raise ValueError('Cần link một video YouTube cụ thể.')
        return 'https://www.youtube.com/watch?v='+vid
    if service=='soundcloud':
        clean=p.path.rstrip('/')
        if not clean or clean in ('/discover','/feed','/search','/signin'):raise ValueError('Cần link bài hát hoặc playlist SoundCloud cụ thể.')
        return 'https://soundcloud.com'+clean
    if service=='nhaccuatui':
        clean=p.path.rstrip('/')
        if not clean or clean in ('/tim-kiem',):raise ValueError('Cần link bài hát, playlist hoặc video NhacCuaTui cụ thể.')
        return 'https://www.nhaccuatui.com'+clean
    if not re.fullmatch(r'/(track|episode)/[A-Za-z0-9]+/?',p.path):raise ValueError('Cần link bài hát hoặc tập podcast cụ thể.')
    return 'https://open.spotify.com'+p.path.rstrip('/')

def archive_root(store):
    return Path(os.environ.get('SQ_ARCHIVE_DIR',str(store.root/'archive-media'))).expanduser().resolve()

def capacity():
    raw=os.environ.get('SQ_ARCHIVE_MAX_BYTES')
    return max(1,int(raw)) if raw else None

def init(store):
    with LOCK:
        store.db.executescript('''CREATE TABLE IF NOT EXISTS archive_objects(digest TEXT PRIMARY KEY,bytes INTEGER NOT NULL,mime TEXT NOT NULL,created TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS archive_items(id INTEGER PRIMARY KEY,profile INTEGER NOT NULL REFERENCES profiles(id),digest TEXT NOT NULL REFERENCES archive_objects(digest),title TEXT NOT NULL,source TEXT NOT NULL DEFAULT '',rights TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(profile,digest));
        CREATE INDEX IF NOT EXISTS archive_source ON archive_items(profile,source);
        CREATE TABLE IF NOT EXISTS archive_aliases(profile INTEGER NOT NULL,source TEXT NOT NULL,item INTEGER NOT NULL REFERENCES archive_items(id),PRIMARY KEY(profile,source));''')
        storage.init(store,archive_root(store))

def validate_profile(store,p):
    if not any(r['id']==p for r in store.profiles()):raise ValueError('Profile không tồn tại')

def object_path(store,digest):
    if not re.fullmatch(r'[0-9a-f]{64}',digest):raise ValueError('Digest không hợp lệ')
    return storage.path_for(store,storage.location(store,digest),digest)

def digest_file(fp):
    h=hashlib.sha256()
    for chunk in iter(lambda:fp.read(CHUNK),b''):h.update(chunk)
    return h.hexdigest()

def check_header(mime,h):
    if mime in ('video/mp4','audio/mp4'):return len(h)>=12 and h[4:8]==b'ftyp'
    if mime=='video/webm':return h.startswith(b'\x1a\x45\xdf\xa3')
    if mime=='audio/wav':return h[:4]==b'RIFF' and h[8:12]==b'WAVE'
    if mime=='audio/ogg':return h.startswith(b'OggS')
    if mime=='audio/flac':return h.startswith(b'fLaC')
    if mime=='audio/mpeg':return h.startswith(b'ID3') or (len(h)>=2 and h[0]==255 and h[1]&224==224)
    return False

def row(store,p,id):
    init(store);validate_profile(store,p)
    r=store.db.execute('SELECT i.*,o.bytes,o.mime FROM archive_items i JOIN archive_objects o USING(digest) WHERE i.profile=? AND i.id=?',(p,id)).fetchone()
    if not r:raise FileNotFoundError('Không tìm thấy media trong hồ sơ')
    return {**dict(r),'volume':storage.location(store,r['digest'])}

def list_items(store,p,q='',offset=0):
    init(store);validate_profile(store,p)
    q=str(q)[:300];offset=max(0,int(offset))
    pattern='%'+q.replace('\\','\\\\').replace('%','\\%').replace('_','\\_')+'%'
    rows=store.db.execute("SELECT i.*,o.bytes,o.mime,COALESCE(l.volume,'default') AS volume FROM archive_items i JOIN archive_objects o USING(digest) LEFT JOIN storage_locations l ON l.digest=i.digest WHERE i.profile=? AND (i.title LIKE ? ESCAPE '\\' OR i.source LIKE ? ESCAPE '\\' OR EXISTS(SELECT 1 FROM archive_aliases a WHERE a.item=i.id AND a.profile=i.profile AND a.source LIKE ? ESCAPE '\\')) ORDER BY i.id DESC LIMIT 51 OFFSET ?",(p,pattern,pattern,pattern,offset)).fetchall()
    return {'items':[dict(r) for r in rows[:50]],'more':len(rows)>50,'offset':offset}

def stats(store,p):
    init(store);validate_profile(store,p)
    r=store.db.execute('SELECT COUNT(*),COALESCE(SUM(bytes),0) FROM archive_objects').fetchone()
    own=store.db.execute('SELECT COUNT(*) FROM archive_items WHERE profile=?',(p,)).fetchone()[0]
    rows=storage.volumes(store);free=storage.available_total(rows);cap=capacity()
    usable=max(0,min(free,cap-r[1])) if cap is not None else free
    return {'objects':r[0],'bytes':r[1],'items':own,'capacity':r[1]+usable,'free':usable,'root':next(x['path'] for x in rows if x['id']=='default'),'volumes':rows,'explicit_cap':cap}

def lookup(store,p,raw):
    init(store);validate_profile(store,p);source=canonical(raw)
    r=store.db.execute('SELECT i.*,o.bytes,o.mime FROM archive_items i JOIN archive_objects o USING(digest) WHERE i.profile=? AND (i.source=? OR EXISTS(SELECT 1 FROM archive_aliases a WHERE a.item=i.id AND a.profile=i.profile AND a.source=?)) ORDER BY i.id DESC LIMIT 1',(p,source,source)).fetchone()
    try:
        f=object_path(store,r['digest']) if r else None
        available=bool(f and f.is_file() and f.stat().st_size==r['bytes'])
    except OSError: available=False
    return {'source':source,'item':{**dict(r),'volume':storage.location(store,r['digest'])} if available else None}

def put(store,p,stream,n,filename,title,source,rights):
    validate_profile(store,p);init(store)
    if rights not in ('owned','licensed'):raise ValueError('Cần xác nhận quyền lưu trữ media.')
    mime=TYPES.get(Path(filename).suffix.lower())
    if not mime or n<12 or (capacity() is not None and n>capacity()):raise ValueError('Định dạng hoặc dung lượng file không hợp lệ.')
    raw_title=str(title).strip()
    if raw_title and len(raw_title)>300:raise ValueError('Tiêu đề tối đa 300 ký tự.')
    source=canonical(source) if source else ''
    with LOCK:
        st=stats(store,p);volume,root=storage.choose(store,n)
    fd,tmp=tempfile.mkstemp(prefix='upload-',suffix='.part',dir=root);h=hashlib.sha256()
    try:
        with os.fdopen(fd,'wb') as out:
            remaining=n;first=True
            while remaining:
                part=stream.read(min(CHUNK,remaining))
                if not part:raise ValueError('Upload chưa hoàn tất.')
                if first and not check_header(mime,part):raise ValueError('Nội dung không khớp định dạng media.')
                first=False;remaining-=len(part);h.update(part);out.write(part)
            out.flush();os.fsync(out.fileno())
        title=raw_title or metadata.suggest_title(tmp,mime) or Path(filename).name
        if not 1<=len(title)<=300:raise ValueError('Tiêu đề tối đa 300 ký tự.')
        digest=h.hexdigest()
        with LOCK:
            st=stats(store,p)
            if source:
                alias=store.db.execute('SELECT i.digest FROM archive_aliases a JOIN archive_items i ON i.id=a.item WHERE a.profile=? AND a.source=?',(p,source)).fetchone()
                if alias and alias[0]!=digest:raise ValueError('Link đã gắn với media khác trong hồ sơ.')
            old=store.db.execute('SELECT bytes,mime FROM archive_objects WHERE digest=?',(digest,)).fetchone()
            if old and old['mime']!=mime:raise ValueError('File đã lưu dưới định dạng khác.')
            if not old and capacity() is not None and st['bytes']+n>capacity():raise ValueError('Đã đạt giới hạn dung lượng kho.')
            if old:volume=storage.location(store,digest)
            dest=storage.path_for(store,volume,digest)
            dest.parent.mkdir(parents=True,exist_ok=True)
            if dest.exists() and dest.stat().st_size!=n:raise OSError('File trong kho sai dung lượng. Cần kiểm tra tính toàn vẹn.')
            if dest.exists():
                with dest.open('rb') as check:
                    actual=hashlib.file_digest(check,'sha256').hexdigest() if hasattr(hashlib,'file_digest') else digest_file(check)
                if actual!=digest:raise OSError('File trong kho sai SHA-256. Cần phục hồi từ bản sao lưu.')
            else:
                if old:raise OSError('File đã đăng ký nhưng bị mất. Hãy phục hồi từ bản sao lưu.')
                os.replace(tmp,dest)
            with store.db:
                store.db.execute('INSERT OR IGNORE INTO archive_objects VALUES(?,?,?,?)',(digest,n,mime,utc()))
                store.db.execute('INSERT OR IGNORE INTO storage_locations VALUES(?,?)',(digest,volume))
                store.db.execute('INSERT OR IGNORE INTO archive_items(profile,digest,title,source,rights,created) VALUES(?,?,?,?,?,?)',(p,digest,title,source,rights,utc()))
                item=store.db.execute('SELECT id FROM archive_items WHERE profile=? AND digest=?',(p,digest)).fetchone()[0]
                if source:store.db.execute('INSERT OR IGNORE INTO archive_aliases VALUES(?,?,?)',(p,source,item))
            return {'item':row(store,p,item),'duplicate':old is not None}
    finally:
        Path(tmp).unlink(missing_ok=True)

def byte_range(header,n):
    if not header:return (0,n-1,False)
    m=re.fullmatch(r'bytes=(\d*)-(\d*)',header)
    if not m or not any(m.groups()):raise ValueError('Range invalid')
    a,b=m.groups()
    if not a:
        if int(b)<=0:raise ValueError('Range invalid')
        start=max(0,n-int(b));end=n-1
    else:
        start=int(a);end=min(n-1,int(b)) if b else n-1
    if start>=n or end<start:raise ValueError('Range invalid')
    return start,end,True

def add_volume(store,p,path):
    validate_profile(store,p)
    with LOCK:
        init(store)
        return {'id':storage.add(store,path),'volumes':storage.volumes(store)}

def relocate(store,p,item,volume):
    """Copy, verify, switch pointer, then remove old copy. Never overwrite data."""
    with LOCK:
        r=row(store,p,item);digest=r['digest'];old=r['volume']
        if old==volume:return {'moved':False,'retained_old':False,'volume':volume}
        src=object_path(store,digest);dest=storage.path_for(store,volume,digest)
        if src.stat().st_size!=r['bytes']:raise OSError('File gốc sai dung lượng.')
        with src.open('rb') as fp:
            if digest_file(fp)!=digest:raise OSError('File gốc sai SHA-256.')
        if not dest.exists():
            root=storage.root_for(store,volume);u=shutil.disk_usage(root)
            if u.free-storage.reserve(u.total)<r['bytes']:raise ValueError('Ổ đích không đủ dung lượng an toàn.')
            dest.parent.mkdir(parents=True,exist_ok=True)
            fd,tmp=tempfile.mkstemp(prefix='relocate-',suffix='.part',dir=root)
            try:
                with os.fdopen(fd,'wb') as out,src.open('rb') as f:
                    shutil.copyfileobj(f,out,CHUNK);out.flush();os.fsync(out.fileno())
                with open(tmp,'rb') as f:
                    if digest_file(f)!=digest:raise OSError('Bản sao không khớp SHA-256.')
                os.replace(tmp,dest)
            finally:Path(tmp).unlink(missing_ok=True)
        else:
            with dest.open('rb') as f:
                if digest_file(f)!=digest:raise OSError('File đích đã tồn tại nhưng không đúng SHA-256.')
        with store.db:store.db.execute('UPDATE storage_locations SET volume=? WHERE digest=?',(volume,digest))
        retained=False
        try:src.unlink()
        except OSError:retained=True
        return {'moved':True,'retained_old':retained,'volume':volume}

def update_item(store,p,item_id,title=None,source=None):
    with LOCK:
        cur=row(store,p,int(item_id))
        new_title=cur['title'] if title is None else str(title).strip()
        if not 1<=len(new_title)<=300:raise ValueError('Tiêu đề dài 1–300 ký tự.')
        new_source=cur['source'] if source is None else (canonical(source) if str(source).strip() else '')
        if new_source:
            clash=store.db.execute('SELECT item FROM archive_aliases WHERE profile=? AND source=?',(p,new_source)).fetchone()
            if clash and clash[0]!=cur['id']:raise ValueError('Link đã gắn với media khác trong hồ sơ.')
        with store.db:
            store.db.execute('UPDATE archive_items SET title=?,source=? WHERE profile=? AND id=?',(new_title,new_source,p,cur['id']))
            if source is not None:
                store.db.execute('DELETE FROM archive_aliases WHERE profile=? AND item=?',(p,cur['id']))
                if new_source:store.db.execute('INSERT OR IGNORE INTO archive_aliases VALUES(?,?,?)',(p,new_source,cur['id']))
        return {'item':row(store,p,cur['id'])}

def delete_item(store,p,item_id):
    with LOCK:
        cur=row(store,p,int(item_id));digest=cur['digest'];volume=cur['volume']
        with store.db:
            store.db.execute('DELETE FROM archive_aliases WHERE profile=? AND item=?',(p,cur['id']))
            store.db.execute('DELETE FROM archive_items WHERE profile=? AND id=?',(p,cur['id']))
            if store.db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='playback_progress'").fetchone():
                store.db.execute('DELETE FROM playback_progress WHERE profile=? AND digest=?',(p,digest))
            refs=store.db.execute('SELECT COUNT(*) FROM archive_items WHERE digest=?',(digest,)).fetchone()[0]
            orphan=refs==0
            if orphan:
                store.db.execute('DELETE FROM storage_locations WHERE digest=?',(digest,))
                store.db.execute('DELETE FROM archive_objects WHERE digest=?',(digest,))
                if store.db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='archive_loudness'").fetchone():
                    store.db.execute('DELETE FROM archive_loudness WHERE digest=?',(digest,))
        removed_file=False
        if orphan:
            try:
                f=storage.path_for(store,volume,digest)
                if f.is_file():f.unlink();removed_file=True
            except OSError:pass
        return {'deleted':True,'orphan_cleaned':orphan,'removed_file':removed_file}
