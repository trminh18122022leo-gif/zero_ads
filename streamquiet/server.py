"""Loopback-only StreamQuiet UI; official embeds, local files and external engines."""
from __future__ import annotations
import argparse, hashlib, json, secrets, os, sys, subprocess, shutil, tempfile, webbrowser, sqlite3
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlsplit, parse_qs
from .core import Store, Coordinator, PROVIDERS, search_url, normalize_url, data_dir
from .live import Live, ProviderError, watch_ids
from . import archive, ingest, enhance, catalog, native, storage, lyrics, feeds, recap

WEB=Path(__file__).resolve().parent/'web'
MAX_BODY=5*1024*1024
_STATIC_CACHE={}

def _static_asset(filename):
    p=WEB/filename
    st=p.stat()
    key=(filename,st.st_mtime_ns,st.st_size)
    cached=_STATIC_CACHE.get(filename)
    if cached and cached[0]==key: return cached[1], cached[2]
    data=p.read_bytes()
    etag='"'+hashlib.sha256(data).hexdigest()[:16]+'"'
    _STATIC_CACHE[filename]=(key,data,etag)
    return data, etag

def dispatch(store, action, d):
    c=Coordinator(store)
    if action=='state':
        profiles=[dict(r) for r in store.profiles()]; p=int(d.get('profile') or profiles[0]['id'])
        if p not in [r['id'] for r in profiles]: p=profiles[0]['id']
        return {'profile':p,'profiles':profiles,'items':[dict(r) for r in store.items(p)],'history':[dict(r) for r in store.history(p)],'historyTotal':store.history_count(p),'events':[dict(r) for r in store.events()], 'engines':[{'key':k,'name':v['name'],'version':v['version'],'path':store.get('engine.'+k),'repo':v['repo'],'status':status} for (k,v),(_,status) in zip(PROVIDERS.items(),c.diagnostics())], 'historyEnabled':store.get('history','1')=='1','theme':store.get('theme','light'),'googleConfig':store.google_config()}
    if action=='google_config_get': return store.google_config()
    if action=='profile': store.add_profile(d['name']); return {'ok':True}
    if action=='configure': c.configure(d['engine'],d['path']); return {'ok':True}
    if action=='launch': c.launch(d['engine']); return {'ok':True}
    if action=='settings':
        if 'historyEnabled' in d: store.set('history','1' if d['historyEnabled'] is True else '0')
        if 'theme' in d:
            if d['theme'] not in ('light','dark'): raise ValueError('Theme không hợp lệ')
            store.set('theme',d['theme'])
        return {'ok':True}
    if action=='search':
        if d['service'] not in ('youtube','music','soundcloud','nhaccuatui'): raise ValueError('Dịch vụ không còn hỗ trợ.')
        return {'url':search_url(d['service'],d['query'])}
    p=int(d['profile'])
    if p not in [r['id'] for r in store.profiles()]: raise ValueError('Profile không tồn tại')
    if action=='catalog_search': return catalog.search(store,p,d['query'],d.get('offset',0))
    if action=='search_record': catalog.record(store,p,d['service'],d['query']);return {'ok':True}
    if action=='search_suggest': return {'items':catalog.suggestions(store,p,d.get('query',''),d.get('service','youtube'))}
    if action=='related': return {'items':catalog.related(store,p,d['title'])}
    if action=='providers': return catalog.PROVIDERS
    if action=='followed_get': return {'channels':catalog.followed(store,p)}
    if action=='followed_set': return {'channels':catalog.followed(store,p,d['channels'])}
    if action=='channel_rss': return feeds.channel_rss(d.get('channel',''))
    if action=='oembed_title': return feeds.oembed_title(d.get('url',''))
    if action=='lyrics_lookup': return lyrics.search(store,d.get('title',''),d.get('artist',''),d.get('duration'),bool(d.get('force')))
    if action=='recap_log': return recap.log_session(store,p,d.get('service',''),d.get('url',''),d.get('title',''),d.get('seconds',0),d.get('creator',''),d.get('kind',''))
    if action=='recap_status': return recap.status(store,p)
    if action=='recap_summary': return recap.summary(store,p,d.get('scope','monthly'),d.get('year'),d.get('month'))
    if action=='recap_dismiss': return recap.dismiss(store,p,d.get('scope','monthly'),d.get('periodKey',''))
    if action=='recap_save_playlist': return recap.save_playlist_to_library(store,p,d.get('scope','monthly'),d.get('year'),d.get('month',0))
    if action=='match_local': return {'items':catalog.match_local(store,p,d['title'],d.get('artist',''))}
    if action=='native_capabilities': return native.capabilities()
    if action=='native_play': return native.play(store,p,d['id'])
    if action=='native_stop': return native.stop(p)
    if action=='native_measure':
        item=archive.row(store,p,int(d['id']))
        cached=enhance.loudness(store,item['digest'])
        if cached and not d.get('force'): return cached
        measured=native.measure(store,p,d['id'])
        enhance.loudness(store,item['digest'],measured)
        return {**measured,'cached':False}
    if action=='recommendations': return {'items':enhance.recommendations(store,p)}
    if action=='progress_get': return enhance.progress(store,p,d['id'])
    if action=='progress_set': return enhance.progress(store,p,d['id'],d['position'],d['duration'])
    if action=='transfer_export': return enhance.transfer_export(store,p)
    if action=='transfer_import': return enhance.transfer_import(store,p,d['transfer'])
    if action=='archive_list': return archive.list_items(store,p,d.get('query',''),d.get('offset',0))
    if action=='archive_stats': return archive.stats(store,p)
    if action=='archive_add_volume': return archive.add_volume(store,p,d['path'])
    if action=='archive_reattach':
        archive.init(store);storage.reattach(store,d['volume'],d['path']);return {'volumes':storage.volumes(store)}
    if action=='archive_move': return archive.relocate(store,p,int(d['id']),d['volume'])
    if action=='archive_update': return archive.update_item(store,p,int(d['id']),d.get('title'),d.get('source'))
    if action=='archive_delete': return archive.delete_item(store,p,int(d['id']))
    if action=='archive_lookup': return archive.lookup(store,p,d['url'])
    if action=='archive_import_link':
        service,url,source=ingest.reference(d['url'])
        if service=='spotify': raise ValueError('Spotify đã ngừng hỗ trợ.')
        result=archive.lookup(store,p,source)
        title=d.get('title','') or (result['item']['title'] if result['item'] else url)
        if not store.db.execute('SELECT 1 FROM items WHERE profile=? AND url=? AND category=?',(p,url,ingest.CATEGORY)).fetchone():store.save(p,title,url,ingest.CATEGORY)
        return {**result,'url':url,'service':service}
    if action=='archive_import_bulk': return ingest.bulk(store,p,d['links'],allowed=('youtube','music','soundcloud','nhaccuatui'))
    if action=='archive_health': return ingest.health(store,p,d.get('after',0))
    if action=='watchlist_get': return {'ids':store.get('watchlist.'+str(p),'')}
    if action=='watchlist_set':
        raw=d.get('ids','');ids=','.join(watch_ids(raw)) if raw else '';store.set('watchlist.'+str(p),ids);return {'ids':ids}
    if action=='save':
        if normalize_url(d['url'])[0]=='spotify': raise ValueError('Spotify đã ngừng hỗ trợ.')
        store.save(p,d.get('title',''),d['url'],d.get('category','Yêu thích'))
    elif action=='delete': store.delete(p,int(d['id']))
    elif action=='clear_history':
        store.clear_history(p);catalog.init(store);recap.clear_profile(store,p)
        with store.db:store.db.execute('DELETE FROM search_history WHERE profile=?',(p,))
    elif action=='record':
        service,url=normalize_url(d['url']);store.record(p,service,url)
    elif action=='export': return {'format':'streamquiet.library.v1','items':[{k:r[k] for k in ('title','url','category')} for r in store.items(p)]}
    elif action=='import':
        # The core validates the entire file before opening a transaction.
        with tempfile.TemporaryDirectory() as t:
            f=Path(t)/'import.json'; f.write_text(json.dumps(d['library'],ensure_ascii=False),encoding='utf-8'); count=store.import_library(p,f)
        return {'count':count}
    else: raise ValueError('Thao tác không hợp lệ')
    return {'ok':True}

class LocalServer(ThreadingHTTPServer):
    def __init__(self,root=None,live=None,port=0):
        if live is None:
            st=Store(root)
            try: sec=st.google_secrets()
            finally: st.close()
            self.live=Live(yt_key=sec['youtube_api_key'],spotify_client='',google_client_id=sec['oauth_client_id'])
        else:
            self.live=live
        super().__init__(('127.0.0.1',port),Handler);self.root=root;self.token=secrets.token_urlsafe(32);self.origin=f'http://127.0.0.1:{self.server_port}'

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def reply(self,status,payload,ctype='application/json; charset=utf-8'):
        if not isinstance(payload,bytes): payload=json.dumps(payload,ensure_ascii=False).encode()
        self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(payload)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','strict-origin-when-cross-origin');self.send_header('X-Frame-Options','DENY');self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://i.ytimg.com https://i9.ytimg.com; media-src 'self' blob:; frame-src https://www.youtube.com https://www.youtube-nocookie.com; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");self.end_headers();self.wfile.write(payload)
    def host_ok(self): return self.headers.get('Host')==f'127.0.0.1:{self.server.server_port}'
    def do_GET(self):
        if not self.host_ok(): return self.reply(403,{'error':'Host invalid'})
        path=urlsplit(self.path).path
        if path.startswith('/archive/media/'):
            return self.archive_media(path)
        if path=='/oauth/spotify':
            return self.reply(410,{'error':'Spotify đã ngừng hỗ trợ.'})
        if secrets.compare_digest(path,f'/session/{self.server.token}'):
            raw=(WEB/'index.html').read_text(encoding='utf-8').replace('__SESSION_TOKEN__',self.server.token)
            return self.reply(200,raw.encode(),'text/html; charset=utf-8')
        files={'/fluid-motion.js':('fluid-motion.js','text/javascript; charset=utf-8'),'/media-tools.js':('media-tools.js','text/javascript; charset=utf-8'),'/style.css':('style.css','text/css; charset=utf-8'),'/app.js':('app.js','text/javascript; charset=utf-8')}
        if path in files:
            f,typ=files[path];data,etag=_static_asset(f)
            if self.headers.get('If-None-Match')==etag:
                self.send_response(304);self.send_header('ETag',etag);self.send_header('Cache-Control','private, max-age=0, must-revalidate');self.end_headers();return
            self.send_response(200);self.send_header('Content-Type',typ);self.send_header('Content-Length',str(len(data)));self.send_header('ETag',etag);self.send_header('Cache-Control','private, max-age=0, must-revalidate');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer');self.end_headers();self.wfile.write(data);return
        self.reply(404,{'error':'Not found'})
    def do_POST(self):
        if not self.host_ok() or self.headers.get('Origin')!=self.server.origin or not secrets.compare_digest(self.headers.get('X-StreamQuiet-Token',''),self.server.token):
            try:
                drain=int(self.headers.get('Content-Length','0'))
                if 0<drain<=65536: self.rfile.read(drain)
            except Exception: pass
            return self.reply(403,{'error':'Session invalid'})
        if urlsplit(self.path).path=='/archive/upload': return self.archive_upload()
        if self.path!='/api' or self.headers.get_content_type()!='application/json': return self.reply(400,{'error':'Request invalid'})
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=MAX_BODY: return self.reply(413,{'error':'Request too large'})
            d=json.loads(self.rfile.read(n)); action=d.pop('action'); store=Store(self.server.root)
            try:
                if action=='google_config_set':
                    result=store.set_google_config(
                        api_key=d.get('youtubeApiKey') if 'youtubeApiKey' in d else None,
                        client_id=d.get('oauthClientId') if 'oauthClientId' in d else None,
                        client_secret=d.get('oauthClientSecret') if 'oauthClientSecret' in d else None,
                    )
                    sec=store.google_secrets()
                    self.server.live.set_youtube_key(sec['youtube_api_key'])
                    self.server.live.set_google_oauth(sec['oauth_client_id'])
                elif action in ('live_status','live_read','spotify_authorize','spotify_disconnect','universal_search'):
                    p=int(d.get('profile') or 0)
                    if p not in [r['id'] for r in store.profiles()]: raise ValueError('Profile không tồn tại')
                    if action.startswith('spotify_') or (action=='live_read' and str(d.get('kind','')).startswith('spotify_')): raise ValueError('Spotify đã ngừng hỗ trợ.')
                    if action=='live_status': result=self.server.live.status(p)
                    elif action=='live_read': result=self.server.live.read(p,d['kind'],d.get('arg',''))
                    elif action=='universal_search':
                        from .universal import request
                        result=request(store,self.server.live,p,d['query'],d.get('sources'),d.get('offset',0))
                    else: raise ValueError('Dịch vụ không còn hỗ trợ.')
                else:result=dispatch(store,action,d)
            finally: store.close()
            self.reply(200,result)
        except (ValueError,TypeError,KeyError,AttributeError,RuntimeError,OSError,sqlite3.Error,ProviderError) as e: self.reply(400,{'error':str(e)[:300]})

    def archive_upload(self):
        store=Store(self.server.root)
        try:
            q=parse_qs(urlsplit(self.path).query);get=lambda k,d='':q.get(k,[d])[0]
            self.connection.settimeout(60)
            n=int(self.headers.get('Content-Length','0'))
            if self.headers.get('Transfer-Encoding'):raise ValueError('Cần Content-Length cố định.')
            result=archive.put(store,int(get('profile')),self.rfile,n,get('filename'),get('title'),get('source'),get('rights'))
            self.reply(200,result)
        except (ValueError,OSError,sqlite3.Error) as e:self.reply(400,{'error':str(e)[:300]})
        finally:store.close()
    def archive_media(self,path):
        parts=path.split('/')
        if len(parts)!=6 or not secrets.compare_digest(parts[3],self.server.token):return self.reply(403,{'error':'Session invalid'})
        store=Store(self.server.root)
        headers_sent=False
        try:
            r=archive.row(store,int(parts[4]),int(parts[5]));f=archive.object_path(store,r['digest']);n=f.stat().st_size
            if n!=r['bytes']:raise OSError('File size mismatch')
            try:start,end,partial=archive.byte_range(self.headers.get('Range'),n)
            except ValueError:
                self.send_response(416);self.send_header('Content-Range',f'bytes */{n}');self.send_header('Content-Length','0');self.end_headers();return
            with f.open('rb') as fp:
                self.send_response(206 if partial else 200);self.send_header('Content-Type',r['mime']);self.send_header('Content-Length',str(end-start+1));self.send_header('Accept-Ranges','bytes');self.send_header('Cache-Control','private, no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer')
                if partial:self.send_header('Content-Range',f'bytes {start}-{end}/{n}')
                self.end_headers();headers_sent=True;fp.seek(start);left=end-start+1
                while left:
                    data=fp.read(min(archive.CHUNK,left))
                    if not data:break
                    self.wfile.write(data);left-=len(data)
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):pass
        except (ValueError,OSError,sqlite3.Error):
            if not headers_sent: self.reply(404,{'error':'Media không khả dụng'})
        finally:store.close()

def browser_app(url):
    candidates=[]
    if os.name=='nt':
        for root in (os.environ.get('PROGRAMFILES(X86)'),os.environ.get('PROGRAMFILES'),os.environ.get('LOCALAPPDATA')):
            if root:
                for sub in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'): candidates.append(Path(root)/sub)
    else:
        candidates.extend(Path(p) for name in ('chromium','google-chrome','microsoft-edge') if (p:=shutil.which(name)))
    for exe in candidates:
        if exe.is_file():
            try: return subprocess.Popen([str(exe),'--app='+url,'--user-data-dir='+str(data_dir()/'ui-browser')],shell=False)
            except OSError: continue
    webbrowser.open(url);return None

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--browser',action='store_true');parser.add_argument('--no-open',action='store_true');args=parser.parse_args();probe=Store();probe.close();s=LocalServer(port=int(os.getenv('SQ_HUB_PORT','0')));url=s.origin+'/session/'+s.token
    print('StreamQuiet Hub ready:',url,flush=True)
    if not args.no_open: print('Press Ctrl+C to stop the server.',flush=True)
    if not args.no_open:
        if args.browser: webbrowser.open(url)
        else: browser_app(url)
    try:s.serve_forever()
    except KeyboardInterrupt:pass
    finally:native.stop_all();s.server_close()
if __name__=='__main__':main()
