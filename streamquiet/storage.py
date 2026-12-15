"""Device-local managed volumes; no automatic network sharing or eviction.
Roots are explicitly selected and identified by a marker to avoid writing to an
unmounted external drive's former path. Archive mutations share archive.LOCK.
"""
from __future__ import annotations
import os, shutil, uuid, re
from pathlib import Path

MARKER='.streamquiet-volume'

def init(store,legacy_root):
    store.db.execute('CREATE TABLE IF NOT EXISTS storage_volumes(id TEXT PRIMARY KEY,path TEXT UNIQUE NOT NULL)')
    store.db.execute('CREATE TABLE IF NOT EXISTS storage_locations(digest TEXT PRIMARY KEY REFERENCES archive_objects(digest),volume TEXT NOT NULL REFERENCES storage_volumes(id))')
    store.db.execute('CREATE INDEX IF NOT EXISTS storage_location_volume ON storage_locations(volume)')
    if not store.db.execute("SELECT 1 FROM storage_volumes WHERE id='default'").fetchone():
        root=Path(legacy_root).resolve();root.mkdir(parents=True,exist_ok=True)
        marker=root/MARKER
        identity=store.get('storage.default_identity') or uuid.uuid4().hex
        if marker.exists() and (marker.is_symlink() or marker.read_text(encoding='ascii').strip()!=identity):raise ValueError('Thư mục đã thuộc một kho khác.')
        if not marker.exists():
            with marker.open('x',encoding='ascii') as f:f.write(identity+'\n')
        store.db.execute('INSERT OR REPLACE INTO settings VALUES(?,?)',('storage.default_identity',identity))
        store.db.execute('INSERT INTO storage_volumes VALUES(?,?)',('default',str(root)))
        store.db.execute("INSERT OR IGNORE INTO storage_locations SELECT digest,'default' FROM archive_objects")
    store.db.commit()

def root_for(store,volume):
    r=store.db.execute('SELECT path FROM storage_volumes WHERE id=?',(volume,)).fetchone()
    if not r:raise ValueError('Ổ lưu trữ không tồn tại.')
    root=Path(r[0]);marker=root/MARKER
    identity=store.get('storage.default_identity') if volume=='default' else volume
    try:
        if root.resolve()!=root or not root.is_dir() or marker.is_symlink() or marker.read_text(encoding='ascii').strip()!=identity or not identity:raise OSError('Ổ lưu trữ chưa kết nối hoặc sai nhận dạng.')
    except (OSError,UnicodeError) as e:raise OSError('Ổ lưu trữ chưa kết nối hoặc sai nhận dạng: '+str(root)) from e
    return root

def add(store,path):
    raw=Path(str(path)).expanduser()
    if not raw.is_absolute():raise ValueError('Nhập đường dẫn tuyệt đối đến thư mục riêng của kho.')
    root=raw.resolve();dbroot=store.root.resolve()
    if root==Path(root.anchor) or root==dbroot or dbroot.is_relative_to(root) or root.is_relative_to(dbroot):raise ValueError('Không chọn thư mục gốc ổ đĩa hoặc thư mục chứa database.')
    for r in store.db.execute('SELECT id,path FROM storage_volumes'):
        other=Path(r['path'])
        if root==other:return r['id']
        if root.is_relative_to(other) or other.is_relative_to(root):raise ValueError('Không chọn thư mục lồng trong một kho khác.')
    root.mkdir(parents=True,exist_ok=True)
    if any(root.iterdir()):raise ValueError('Chọn thư mục trống dành riêng cho StreamQuiet.')
    ident=uuid.uuid4().hex
    marker=root/MARKER
    with marker.open('x',encoding='ascii') as f:f.write(ident+'\n')
    try:
        with store.db:store.db.execute('INSERT INTO storage_volumes VALUES(?,?)',(ident,str(root)))
    except Exception:
        marker.unlink(missing_ok=True);raise
    return ident

def reserve(total):
    return max(0,int(os.environ.get('SQ_ARCHIVE_RESERVE_BYTES',str(min(5*1024**3,max(1024**3,total//20))))))

def volumes(store):
    out=[]
    for r in store.db.execute('''SELECT v.id,v.path,COUNT(o.digest) AS objects,COALESCE(SUM(o.bytes),0) AS bytes
      FROM storage_volumes v LEFT JOIN storage_locations l ON l.volume=v.id LEFT JOIN archive_objects o ON o.digest=l.digest GROUP BY v.id,v.path ORDER BY v.id'''):
        x=dict(r)
        try:
            root=root_for(store,x['id']);usage=shutil.disk_usage(root);reserved=reserve(usage.total)
            x.update(online=True,total=usage.total,free=usage.free,reserve=reserved,available=max(0,usage.free-reserved),device=str(root.stat().st_dev))
        except OSError:x.update(online=False,total=0,free=0,reserve=0,available=0,device=None)
        out.append(x)
    return out

def available_total(rows):
    # Multiple directories on a single volume do not multiply free space.
    unique={}
    for x in rows:
        if x['online']:unique[x['device']]=max(unique.get(x['device'],0),x['available'])
    return sum(unique.values())

def choose(store,n):
    eligible=[x for x in volumes(store) if x['online'] and x['available']>=n]
    if not eligible:raise ValueError('Không đủ dung lượng an toàn. Thêm ổ hoặc giải phóng dung lượng.')
    x=max(eligible,key=lambda x:(x['available'],x['id']=='default'));return x['id'],root_for(store,x['id'])

def location(store,digest):
    r=store.db.execute('SELECT volume FROM storage_locations WHERE digest=?',(digest,)).fetchone()
    return r[0] if r else 'default'

def path_for(store,volume,digest):
    if not re.fullmatch(r'[0-9a-f]{64}',digest):raise ValueError('Digest không hợp lệ')
    root=root_for(store,volume);p=root/digest[:2]/digest
    if p.is_symlink() or p.parent.is_symlink():raise OSError('Không hỗ trợ liên kết tượng trưng trong kho.')
    return p

def reattach(store,volume,path):
    """Relink an existing disconnected volume after drive-letter change."""
    if not store.db.execute('SELECT 1 FROM storage_volumes WHERE id=?',(volume,)).fetchone():raise ValueError('Ổ không tồn tại.')
    raw=Path(str(path)).expanduser()
    if not raw.is_absolute():raise ValueError('Đường dẫn phải tuyệt đối.')
    root=raw.resolve();identity=store.get('storage.default_identity') if volume=='default' else volume
    marker=root/MARKER
    if not identity or marker.is_symlink() or marker.read_text(encoding='ascii').strip()!=identity:raise ValueError('Sai mã nhận dạng kho.')
    for r in store.db.execute('SELECT id,path FROM storage_volumes WHERE id<>?',(volume,)):
        other=Path(r['path'])
        if root.is_relative_to(other) or other.is_relative_to(root):raise ValueError('Trùng hoặc lồng vị trí kho khác.')
    with store.db:store.db.execute('UPDATE storage_volumes SET path=? WHERE id=?',(str(root),volume))
    return volume
