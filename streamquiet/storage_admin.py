"""Offline storage administration. Close StreamQuiet first."""
import argparse, json
from .core import Store
from . import archive, storage

def move_batch(store,source,target,limit=50):
    if source==target or not 1<=int(limit)<=500:raise ValueError('Choose distinct volumes and a batch size 1–500.')
    archive.init(store);storage.root_for(store,source);storage.root_for(store,target)
    rows=store.db.execute('''SELECT i.profile,i.id FROM storage_locations l JOIN archive_items i ON i.digest=l.digest
        WHERE l.volume=? AND i.id=(SELECT MIN(j.id) FROM archive_items j WHERE j.digest=l.digest) ORDER BY i.id LIMIT ?''',(source,int(limit))).fetchall()
    completed=0;retained=0;error=None
    for r in rows:
        try:
            result=archive.relocate(store,r['profile'],r['id'],target);completed+=int(result['moved']);retained+=int(result['retained_old'])
        except (ValueError,OSError) as exc:error=str(exc);break
    remaining=store.db.execute('SELECT COUNT(*) FROM storage_locations WHERE volume=?',(source,)).fetchone()[0]
    return {'moved':completed,'remaining':remaining,'old_copies_retained':retained,'error':error}

def main():
    p=argparse.ArgumentParser(description='Stop the app before offline storage administration.');p.add_argument('--data',required=True)
    sub=p.add_subparsers(dest='command',required=True);sub.add_parser('list')
    m=sub.add_parser('move-batch');m.add_argument('source');m.add_argument('target');m.add_argument('--limit',type=int,default=50);m.add_argument('--confirm',action='store_true')
    r=sub.add_parser('reattach');r.add_argument('volume');r.add_argument('path')
    a=p.parse_args();s=Store(a.data)
    try:
        archive.init(s)
        if a.command=='list':result=storage.volumes(s)
        elif a.command=='reattach':result={'volume':storage.reattach(s,a.volume,a.path)}
        else:
            if not a.confirm:p.error('move-batch requires --confirm; old copies are removed after verification.')
            result=move_batch(s,a.source,a.target,a.limit)
        print(json.dumps(result,ensure_ascii=False,indent=2))
    finally:s.close()
    if isinstance(result,dict) and result.get('error'):raise SystemExit(1)
if __name__=='__main__':main()
