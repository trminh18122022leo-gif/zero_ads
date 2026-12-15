"""Original StreamQuiet desktop coordinator; no third-party source is embedded."""
from __future__ import annotations
import json, os, sqlite3, subprocess, sys, webbrowser, re, threading
from pathlib import Path
from urllib.parse import urlsplit, urlencode, parse_qs, quote
from datetime import datetime, timezone
from . import dpapi

_SCHEMA_LOCK = threading.Lock()
_SCHEMA_READY = set()

PROVIDERS = {
    'flow': {'name':'Flow Desktop','repo':'https://github.com/Flow-Tube/Flow-Desktop','license':'GPL-3.0','version':'v0.1.0-beta4','names':('flow.exe','flow-desktop.exe','Flow.exe','flow','flow-desktop')},
    'stream': {'name':'Stream Tube','repo':'https://github.com/Avaneesh-Inamdar/Stream-Tube-Desktop','license':'MIT','version':'v1.0.4','names':('streamtube.exe','StreamTube.exe','streamtube')},
}
SERVICES={
    'youtube':'https://www.youtube.com/',
    'music':'https://music.youtube.com/',
    'soundcloud':'https://soundcloud.com/',
    'nhaccuatui':'https://www.nhaccuatui.com/',
    'spotify':'https://open.spotify.com/',
}

def mask_secret(raw):
    s=str(raw or '').strip()
    if not s: return ''
    if len(s)<=10: return '••••'
    return s[:4]+'…'+s[-4:]

def _clean_secret(val, label):
    if val is None: return None
    s=str(val).strip()
    if len(s)>256 or any(c.isspace() for c in s):
        raise ValueError(f'{label} không hợp lệ (không chứa khoảng trắng, tối đa 256 ký tự).')
    return s

def utc(): return datetime.now(timezone.utc).isoformat(timespec='seconds')
def data_dir():
    if os.environ.get("SQ_DATA_DIR"): return Path(os.environ["SQ_DATA_DIR"]).expanduser().resolve()
    if os.name=='nt': return Path(os.environ.get('LOCALAPPDATA', str(Path.home()/'AppData'/'Local')))/'StreamQuiet'
    return Path(os.environ.get('XDG_DATA_HOME',str(Path.home()/'.local'/'share')))/'streamquiet'

def normalize_url(raw):
    if not isinstance(raw,str): raise ValueError('Nhập URL nội dung.')
    raw=raw.strip()
    if not raw: raise ValueError('Nhập URL nội dung.')
    if '://' not in raw: raw='https://'+raw
    p=urlsplit(raw)
    if p.scheme!='https' or p.username or p.password or p.port not in (None,443): raise ValueError('Chỉ chấp nhận HTTPS công khai.')
    host=(p.hostname or '').lower()
    if host in ('youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be'):
        service='music' if host=='music.youtube.com' else 'youtube'
        if host=='youtu.be':
            vid=p.path.strip('/')
            if not re.fullmatch(r'[A-Za-z0-9_-]{11}',vid): raise ValueError('Video ID không hợp lệ.')
            return service,'https://www.youtube.com/watch?'+urlencode({'v':vid})
        if p.path.startswith('/watch') and p.path!='/watch': raise ValueError('Đường dẫn YouTube không hợp lệ.')
        if p.path=='/watch':
            v=parse_qs(p.query).get('v',[''])[0]
            if not re.fullmatch(r'[A-Za-z0-9_-]{11}',v): raise ValueError('Video ID không hợp lệ.')
        return service,'https://'+host+p.path+('?' + p.query if p.query else '')
    if host in ('soundcloud.com','www.soundcloud.com','m.soundcloud.com','on.soundcloud.com'):
        return 'soundcloud','https://'+host+p.path+('?' + p.query if p.query else '')
    if host in ('nhaccuatui.com','www.nhaccuatui.com','m.nhaccuatui.com'):
        return 'nhaccuatui','https://'+host+p.path+('?' + p.query if p.query else '')
    if host=='open.spotify.com': return 'spotify','https://open.spotify.com'+p.path+('?' + p.query if p.query else '')
    raise ValueError('Chỉ hỗ trợ URL YouTube, YouTube Music, SoundCloud và NhacCuaTui.')

def search_url(service, query):
    if service not in SERVICES: raise ValueError('Dịch vụ không hợp lệ.')
    if not query.strip(): return SERVICES[service]
    if service=='spotify': return SERVICES[service]+'search/'+quote(query.strip(),safe='')
    if service=='nhaccuatui': return SERVICES[service]+'tim-kiem?'+urlencode({'q':query.strip()})
    return SERVICES[service]+('results?' if service=='youtube' else 'search?')+urlencode({'search_query':query.strip()} if service=='youtube' else {'q':query.strip()})

def executable(path, key):
    if key not in PROVIDERS: raise ValueError('Engine không hợp lệ.')
    raw_path=str(path or '').strip()
    if raw_path.startswith(('\\\\','//')): raise ValueError('Không hỗ trợ đường dẫn mạng UNC.')
    p=Path(raw_path).expanduser().resolve(strict=True)
    if str(p).startswith(('\\\\','//')): raise ValueError('Không hỗ trợ đường dẫn mạng UNC.')
    if not p.is_file() or p.name.lower() not in {n.lower() for n in PROVIDERS[key]['names']}: raise ValueError('Chọn đúng file thực thi của engine.')
    if os.name=='nt' and p.suffix.lower()!='.exe': raise ValueError('Windows yêu cầu file .exe.')
    if os.name!='nt' and not os.access(p,os.X_OK): raise ValueError('File không có quyền thực thi.')
    return p

class Store:
    def __init__(self, root=None):
        self.root=Path(root or data_dir()); self.root.mkdir(parents=True,exist_ok=True)
        db_path=(self.root/'library.sqlite3').resolve()
        self.db=sqlite3.connect(db_path,timeout=5.0)
        self.db.row_factory=sqlite3.Row
        self.db.execute('PRAGMA busy_timeout=5000')
        self.db.execute('PRAGMA secure_delete=ON')
        self.db.execute('PRAGMA foreign_keys=ON')
        key=str(db_path)
        has_schema=key in _SCHEMA_READY and bool(self.db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='profiles'").fetchone())
        if not has_schema:
            with _SCHEMA_LOCK:
                if not self.db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='profiles'").fetchone():
                    self.db.execute('PRAGMA journal_mode=WAL')
                    self.db.execute('PRAGMA synchronous=NORMAL')
                    self.db.executescript('''CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
                    CREATE TABLE IF NOT EXISTS profiles(id INTEGER PRIMARY KEY,name TEXT UNIQUE NOT NULL);
                    CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY,profile INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, title TEXT NOT NULL, service TEXT NOT NULL,url TEXT NOT NULL, category TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(profile,url,category));
                    CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,profile INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, service TEXT NOT NULL,url TEXT NOT NULL,created TEXT NOT NULL);
                    CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,message TEXT NOT NULL,created TEXT NOT NULL);''')
                    self.db.execute("INSERT OR IGNORE INTO profiles(name) VALUES('Mặc định')"); self.db.commit()
                _SCHEMA_READY.add(key)
    def close(self): self.db.close()
    def get(self,key,default=''):
        r=self.db.execute('SELECT value FROM settings WHERE key=?',(key,)).fetchone(); return r[0] if r else default
    def set(self,key,value):
        with self.db: self.db.execute('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',(key,str(value)))
    def delete_setting(self,key):
        with self.db: self.db.execute('DELETE FROM settings WHERE key=?',(key,))
    def google_secrets(self):
        raw_api=self.get('google.api_key','').strip()
        raw_cid=self.get('google.oauth_client_id','').strip()
        raw_csec=self.get('google.oauth_client_secret','').strip()
        db_api=dpapi.unprotect(raw_api).strip()
        db_cid=dpapi.unprotect(raw_cid).strip()
        db_csec=dpapi.unprotect(raw_csec).strip()
        env_api=os.getenv('SQ_YOUTUBE_API_KEY','').strip()
        env_cid=os.getenv('SQ_GOOGLE_CLIENT_ID','').strip()
        env_csec=os.getenv('SQ_GOOGLE_CLIENT_SECRET','').strip()
        return {
            'youtube_api_key': db_api or env_api,
            'youtube_api_key_source': 'db' if db_api else ('env' if env_api else 'none'),
            'oauth_client_id': db_cid or env_cid,
            'oauth_client_id_source': 'db' if db_cid else ('env' if env_cid else 'none'),
            'oauth_client_secret': db_csec or env_csec,
            'oauth_client_secret_source': 'db' if db_csec else ('env' if env_csec else 'none'),
            'dpapi_protected': any(x.startswith(dpapi.PREFIX) for x in (raw_api, raw_cid, raw_csec)),
        }
    def google_config(self):
        sec=self.google_secrets()
        return {
            'dbPath': str(self.root/'library.sqlite3'),
            'dpapiAvailable': dpapi.available(),
            'dpapiProtected': sec['dpapi_protected'],
            'youtubeApiKeyConfigured': bool(sec['youtube_api_key']),
            'youtubeApiKeySource': sec['youtube_api_key_source'],
            'youtubeApiKeyMasked': mask_secret(sec['youtube_api_key']),
            'oauthClientIdConfigured': bool(sec['oauth_client_id']),
            'oauthClientIdSource': sec['oauth_client_id_source'],
            'oauthClientIdMasked': mask_secret(sec['oauth_client_id']),
            'oauthClientSecretConfigured': bool(sec['oauth_client_secret']),
            'oauthClientSecretSource': sec['oauth_client_secret_source'],
            'oauthClientSecretMasked': mask_secret(sec['oauth_client_secret']),
        }
    def set_google_config(self, api_key=None, client_id=None, client_secret=None):
        updates=[
            ('google.api_key', _clean_secret(api_key, 'YouTube API Key')),
            ('google.oauth_client_id', _clean_secret(client_id, 'Google OAuth Client ID')),
            ('google.oauth_client_secret', _clean_secret(client_secret, 'Google OAuth Client Secret')),
        ]
        changed=False
        for k,v in updates:
            if v is None: continue
            if v: self.set(k,dpapi.protect(v))
            else: self.delete_setting(k)
            changed=True
        if changed: self.log('google_config','Cập nhật cấu hình Google API/OAuth cục bộ ('+('DPAPI' if dpapi.available() else 'ẩn key')+')')
        return self.google_config()
    def profiles(self): return list(self.db.execute('SELECT * FROM profiles ORDER BY id'))
    def add_profile(self,name):
        name=name.strip()
        if not name or len(name)>60: raise ValueError('Tên profile dài 1–60 ký tự.')
        with self.db: self.db.execute('INSERT INTO profiles(name) VALUES(?)',(name,))
    def save(self,profile,title,raw,category='Yêu thích'):
        service,url=normalize_url(raw); title=title.strip() or url
        category=category.strip() or 'Yêu thích'
        if len(title)>300 or len(category)>80: raise ValueError('Tiêu đề hoặc tên danh sách quá dài.')
        with self.db: self.db.execute('INSERT INTO items(profile,title,service,url,category,created) VALUES(?,?,?,?,?,?) ON CONFLICT(profile,url,category) DO UPDATE SET title=excluded.title',(profile,title,service,url,category,utc()))
    def items(self,profile): return list(self.db.execute('SELECT * FROM items WHERE profile=? ORDER BY created DESC,id DESC',(profile,)))
    def delete(self,profile,id):
        with self.db: self.db.execute('DELETE FROM items WHERE profile=? AND id=?',(profile,id))
    def record(self,profile,service,url):
        if self.get('history','1')=='1':
            with self.db: self.db.execute('INSERT INTO history(profile,service,url,created) VALUES(?,?,?,?)',(profile,service,url,utc()))
    def history(self,profile): return list(self.db.execute('SELECT * FROM history WHERE profile=? ORDER BY id DESC LIMIT 250',(profile,)))
    def history_count(self,profile): return self.db.execute('SELECT COUNT(*) FROM history WHERE profile=?',(profile,)).fetchone()[0]
    def clear_history(self,profile):
        with self.db: self.db.execute('DELETE FROM history WHERE profile=?',(profile,))
    def log(self,kind,message):
        with self.db:
            self.db.execute('INSERT INTO events(kind,message,created) VALUES(?,?,?)',(kind,str(message)[:400],utc()))
            self.db.execute('DELETE FROM events WHERE id NOT IN (SELECT id FROM events ORDER BY id DESC LIMIT 200)')
    def events(self): return list(self.db.execute('SELECT kind,message,created FROM events ORDER BY id DESC LIMIT 100'))
    def export_library(self,profile,path):
        rows=[{k:r[k] for k in ('title','url','category')} for r in self.items(profile)]
        Path(path).write_text(json.dumps({'format':'streamquiet.library.v1','items':rows},ensure_ascii=False,indent=2),encoding='utf-8')
    def import_library(self,profile,path):
        p=Path(path)
        if p.stat().st_size>5*1024*1024: raise ValueError('File quá lớn (tối đa 5 MB).')
        d=json.loads(p.read_text(encoding='utf-8'))
        if not isinstance(d,dict) or d.get('format')!='streamquiet.library.v1' or not isinstance(d.get('items'),list) or len(d['items'])>10000: raise ValueError('Định dạng thư viện không hợp lệ.')
        valid=[]
        for row in d['items']:
            if not isinstance(row,dict) or not all(isinstance(row.get(k),str) for k in ('title','url','category')): raise ValueError('Dữ liệu mục không hợp lệ.')
            service,url=normalize_url(row['url']); title=row['title'].strip() or url; cat=row['category'].strip() or 'Yêu thích'
            if len(title)>300 or len(cat)>80: raise ValueError('Dữ liệu quá dài.')
            valid.append((profile,title,service,url,cat,utc()))
        with self.db: self.db.executemany('INSERT INTO items(profile,title,service,url,category,created) VALUES(?,?,?,?,?,?) ON CONFLICT(profile,url,category) DO UPDATE SET title=excluded.title',valid)
        return len(valid)

class Coordinator:
    def __init__(self,store,opener=webbrowser.open,launcher=subprocess.Popen): self.store=store; self.opener=opener; self.launcher=launcher
    def configure(self,key,path):
        p=executable(path,key); self.store.set('engine.'+key,str(p)); self.store.log('engine',PROVIDERS[key]['name']+' configured'); return p
    def launch(self,key):
        p=executable(self.store.get('engine.'+key),key)
        proc=self.launcher([str(p)],cwd=str(p.parent),shell=False)
        self.store.log('launch',PROVIDERS[key]['name']+' process started'); return proc
    def open_link(self,profile,raw):
        service,url=normalize_url(raw)
        if not self.opener(url): raise RuntimeError('Không mở được trình duyệt mặc định.')
        self.store.record(profile,service,url); return url
    def open_release(self,key):
        if not self.opener(PROVIDERS[key]['repo']+'/releases/tag/'+PROVIDERS[key]['version']): raise RuntimeError('Không mở được trình duyệt.')
    def diagnostics(self):
        out=[]
        for key,p in PROVIDERS.items():
            value=self.store.get('engine.'+key)
            try: executable(value,key); status='Đã cấu hình đường dẫn (chưa xác minh playback)'
            except (OSError,ValueError): status='Chưa cấu hình hoặc file không còn tồn tại'
            out.append((p['name'],status))
        return out
