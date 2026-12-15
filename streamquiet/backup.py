"""Offline verified archive backup. Stop the app before copying. No overwrite."""
from __future__ import annotations
import argparse, json, shutil, sqlite3, tempfile, os, uuid
from pathlib import Path
from .core import Store, utc
from . import archive, storage

def verify(root):
    root=Path(root);manifest=json.loads((root/'manifest.json').read_text(encoding='utf-8'))
    if manifest.get('format')!='streamquiet.backup.v1':raise ValueError('Invalid manifest')
    with (root/'library.sqlite3').open('rb') as fp:
        if archive.digest_file(fp)!=manifest['database_sha256']:raise ValueError('Database hash mismatch')
    db=sqlite3.connect(f'{(root/"library.sqlite3").resolve().as_uri()}?mode=ro',uri=True)
    try:
        if db.execute('PRAGMA integrity_check').fetchone()[0]!='ok':raise ValueError('Database integrity failure')
        rows=db.execute('SELECT digest,bytes FROM archive_objects').fetchall()
    finally:db.close()
    for digest,n in rows:
        if not __import__('re').fullmatch(r'[0-9a-f]{64}',digest):raise ValueError('Invalid object digest')
        f=root/'media'/digest[:2]/digest
        if f.stat().st_size!=n:raise ValueError('Object size mismatch '+digest)
        with f.open('rb') as fp:
            if archive.digest_file(fp)!=digest:raise ValueError('Object hash mismatch '+digest)
    return {'objects':len(rows),'bytes':sum(n for _,n in rows)}

def create(source,destination,base=None):
    src=Path(source).resolve();dest=Path(destination).resolve()
    if not (src/'library.sqlite3').is_file():raise FileNotFoundError('Source database missing')
    if dest.exists():raise FileExistsError('Destination already exists')
    if dest.is_relative_to(src):raise ValueError('Destination must be outside source')
    dest.parent.mkdir(parents=True,exist_ok=True)
    base=Path(base).resolve() if base else None
    if base:
        if dest.is_relative_to(base) or base.is_relative_to(dest):raise ValueError('Snapshots must be separate directories')
        verify(base)
    store=Store(src);temp=None
    try:
        archive.init(store)
        if any(dest.is_relative_to(Path(x['path'])) for x in storage.volumes(store)):raise ValueError('Destination must be outside media directories')
        temp=Path(tempfile.mkdtemp(prefix='.sq-backup-',dir=dest.parent))
        with archive.LOCK:
            db=sqlite3.connect(temp/'library.sqlite3')
            try:
                store.db.backup(db)
                # Strip local API/OAuth secrets from offline backups and reclaim freelist pages.
                db.execute('PRAGMA secure_delete=ON')
                db.execute("DELETE FROM settings WHERE key IN ('google.api_key','google.oauth_client_id','google.oauth_client_secret')")
                db.commit()
                db.execute('VACUUM')
                rows=db.execute('SELECT digest,bytes FROM archive_objects').fetchall()
            finally:db.close()
            for digest,n in rows:
                f=archive.object_path(store,digest);target=temp/'media'/digest[:2]/digest;target.parent.mkdir(parents=True,exist_ok=True)
                prior=base/'media'/digest[:2]/digest if base else None
                if prior and prior.is_file() and prior.stat().st_size==n:
                    # Validate source as well as the previous snapshot.
                    with f.open('rb') as fp:
                        if f.stat().st_size!=n or archive.digest_file(fp)!=digest:raise ValueError('Source object hash mismatch')
                    try:os.link(prior,target)
                    except OSError:shutil.copyfile(prior,target)
                else:shutil.copyfile(f,target)
            with (temp/'library.sqlite3').open('rb') as fp:db_hash=archive.digest_file(fp)
            (temp/'manifest.json').write_text(json.dumps({'format':'streamquiet.backup.v1','created':utc(),'database_sha256':db_hash},indent=2),encoding='utf-8')
            result=verify(temp)
        if dest.exists():raise FileExistsError('Destination already exists')
        temp.rename(dest);temp=None;return result
    finally:
        store.close()
        if temp:shutil.rmtree(temp,ignore_errors=True)

def restore(source,destination):
    """Verify first, restore into a NEW data directory; never overwrite existing data."""
    src=Path(source).resolve();dest=Path(destination).resolve()
    if dest.exists():raise FileExistsError('Destination already exists')
    if dest.is_relative_to(src):raise ValueError('Destination must be outside backup')
    result=verify(src);dest.parent.mkdir(parents=True,exist_ok=True)
    if shutil.disk_usage(dest.parent).free<result['bytes']+(src/'library.sqlite3').stat().st_size:raise OSError('Not enough space to restore')
    temp=Path(tempfile.mkdtemp(prefix='.sq-restore-',dir=dest.parent))
    try:
        shutil.copyfile(src/'library.sqlite3',temp/'library.sqlite3')
        db=temp/'library.sqlite3'
        with db.open('rb') as f:
            if archive.digest_file(f)!=json.loads((src/'manifest.json').read_text(encoding='utf-8'))['database_sha256']:raise ValueError('Copied database hash mismatch')
        conn=sqlite3.connect(db)
        try:
            for digest,n in conn.execute('SELECT digest,bytes FROM archive_objects'):
                f=temp/'archive-media'/digest[:2]/digest
                f.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src/'media'/digest[:2]/digest,f)
                with f.open('rb') as fp:
                    if f.stat().st_size!=n or archive.digest_file(fp)!=digest:raise ValueError('Copied media hash mismatch')
            conn.execute('DROP TABLE IF EXISTS storage_locations');conn.execute('DROP TABLE IF EXISTS storage_volumes')
            conn.execute('CREATE TABLE storage_volumes(id TEXT PRIMARY KEY,path TEXT UNIQUE NOT NULL)')
            conn.execute('CREATE TABLE storage_locations(digest TEXT PRIMARY KEY REFERENCES archive_objects(digest),volume TEXT NOT NULL REFERENCES storage_volumes(id))')
            identity=uuid.uuid4().hex
            conn.execute('INSERT OR REPLACE INTO settings VALUES(?,?)',('storage.default_identity',identity))
            conn.execute('INSERT INTO storage_volumes VALUES(?,?)',('default',str(dest/'archive-media')))
            conn.execute("INSERT INTO storage_locations SELECT digest,'default' FROM archive_objects")
            conn.commit()
        finally:conn.close()
        (temp/'archive-media').mkdir(exist_ok=True)
        (temp/'archive-media'/storage.MARKER).write_text(identity+'\n',encoding='ascii')
        if dest.exists():raise FileExistsError('Destination already exists')
        temp.rename(dest);return result
    finally:
        if temp.exists():shutil.rmtree(temp,ignore_errors=True)

def main():
    p=argparse.ArgumentParser(description='Stop StreamQuiet before offline backup.');sub=p.add_subparsers(dest='cmd',required=True)
    c=sub.add_parser('create');c.add_argument('source');c.add_argument('destination');c.add_argument('--base',help='Verified earlier immutable snapshot (hardlink reuse when possible)');v=sub.add_parser('verify');v.add_argument('destination');r=sub.add_parser('restore');r.add_argument('source');r.add_argument('destination');a=p.parse_args()
    print(json.dumps(create(a.source,a.destination,a.base) if a.cmd=='create' else restore(a.source,a.destination) if a.cmd=='restore' else verify(a.destination),indent=2))
if __name__=='__main__':main()
