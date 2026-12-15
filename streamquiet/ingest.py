"""Bulk reference ingest and paged archive health inspection. No media extraction."""
from . import archive
from .core import normalize_url, utc
from pathlib import Path

MAX_LINKS=500
CATEGORY='Liên kết đã nhập'

def reference(raw):
    service, _=normalize_url(raw)
    source=archive.canonical(raw)
    url=source.replace('www.youtube.com','music.youtube.com',1) if service=='music' else source
    return service,url,source

def bulk(store,p,links,allowed=None):
    archive.init(store);archive.validate_profile(store,p)
    if not isinstance(links,list) or not 1<=len(links)<=MAX_LINKS:raise ValueError('Nhập từ 1 đến 500 liên kết mỗi lần.')
    results=[];seen=set();values=[]
    for i,raw in enumerate(links):
        try:
            if not isinstance(raw,str) or len(raw)>2048:raise ValueError('Link không hợp lệ.')
            service,url,source=reference(raw)
            if allowed is not None and service not in allowed: raise ValueError('Dịch vụ không còn hỗ trợ.')
            if url in seen:
                results.append({'line':i+1,'status':'duplicate','url':url});continue
            seen.add(url)
            hit=archive.lookup(store,p,source)['item']
            existing=store.db.execute('SELECT id FROM items WHERE profile=? AND url=? AND category=?',(p,url,CATEGORY)).fetchone()
            results.append({'line':i+1,'url':url,'source':source,'status':'archived' if hit else 'reference','already_saved':bool(existing),'item':hit})
            values.append((p,hit['title'] if hit else url,service,url,CATEGORY,utc()))
        except (ValueError,TypeError,AttributeError) as exc:
            results.append({'line':i+1,'status':'invalid','error':str(exc)[:160]})
    with store.db:
        store.db.executemany('INSERT OR IGNORE INTO items(profile,title,service,url,category,created) VALUES(?,?,?,?,?,?)',values)
    return {'results':results,'counts':{k:sum(r['status']==k for r in results) for k in ('archived','reference','duplicate','invalid')}}

def health(store,p,after=0):
    archive.init(store);archive.validate_profile(store,p)
    after=max(0,int(after))
    rows=store.db.execute('SELECT i.id,i.title,i.digest,o.bytes FROM archive_items i JOIN archive_objects o USING(digest) WHERE i.profile=? AND i.id>? ORDER BY i.id LIMIT 101',(p,after)).fetchall()
    out=[]
    for r in rows[:100]:
        try:
            path=archive.object_path(store,r['digest']); status='ok' if path.is_file() and path.stat().st_size==r['bytes'] else 'missing' if not path.is_file() else 'size_mismatch'
        except OSError:status='unreadable'
        out.append({'id':r['id'],'title':r['title'],'status':status})
    return {'items':out,'next':out[-1]['id'] if len(rows)>100 else None,'counts':{k:sum(r['status']==k for r in out) for k in ('ok','missing','size_mismatch','unreadable')}}
