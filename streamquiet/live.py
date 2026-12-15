"""Original, read-only official API adapters. Credentials and remote data stay in memory.
No scraping, private API, DRM or player modification. Polling is demand-driven.
"""
from __future__ import annotations
import base64, hashlib, json, os, re, secrets, threading, time
from datetime import datetime, timezone, timedelta
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError

class ProviderError(Exception):
    def __init__(self, message, retry=30):
        super().__init__(message); self.retry=retry

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

OPENER=build_opener(NoRedirect())

def request_json(url, headers=None, form=None):
    req=Request(url,headers={'Accept':'application/json',**(headers or {})},data=urlencode(form).encode() if form is not None else None)
    try:
        with OPENER.open(req,timeout=4) as r:
            raw=r.read(2_000_001)
            if len(raw)>2_000_000: raise ProviderError('Phản hồi quá lớn.')
            return json.loads(raw) if raw else {}
    except HTTPError as e:
        if e.code==429:
            try: delay=max(10,min(86400,int(e.headers.get('Retry-After','60'))))
            except ValueError: delay=60
            raise ProviderError('HTTP 429 — đang giới hạn request.',delay) from None
        if e.code==401: raise ProviderError('HTTP 401 — cần kết nối lại tài khoản.',60) from None
        if e.code==403: raise ProviderError('HTTP 403 — kiểm tra quyền, quota hoặc cấu hình API.',300) from None
        raise ProviderError(f'HTTP {e.code} — dịch vụ từ chối yêu cầu.',30) from None
    except (URLError,TimeoutError,OSError,ValueError): raise ProviderError('Không kết nối được dịch vụ hoặc phản hồi không hợp lệ.',30) from None

SCOPES='user-read-playback-state user-read-currently-playing user-read-recently-played playlist-read-private playlist-read-collaborative user-library-read'

def watch_ids(raw):
    if not isinstance(raw,str) or len(raw)>650: raise ValueError('Danh sách video không hợp lệ.')
    ids=sorted(set(re.split(r'[,\s]+',raw.strip()))) if raw.strip() else []
    if not 1<=len(ids)<=50 or any(not re.fullmatch(r'[A-Za-z0-9_-]{11}',v) for v in ids):
        raise ValueError('Nhập 1–50 Video ID (11 ký tự), cách nhau bằng dấu phẩy hoặc khoảng trắng.')
    return ids

def pacific_day(timestamp):
    # Windows may not include the IANA tz database. US Pacific rules since 2007.
    t=datetime.fromtimestamp(timestamp,timezone.utc);year=t.year
    march=datetime(year,3,1,10,tzinfo=timezone.utc);nov=datetime(year,11,1,9,tzinfo=timezone.utc)
    start=march+timedelta(days=(6-march.weekday())%7+7);end=nov+timedelta(days=(6-nov.weekday())%7)
    return (t-timedelta(hours=7 if start<=t<end else 8)).date().isoformat()

class Live:
    def __init__(self,transport=request_json,clock=time.time,yt_key=None,spotify_client=None,google_client_id=None):
        self.transport=transport;self.clock=clock
        self.yt_key=yt_key if yt_key is not None else os.getenv('SQ_YOUTUBE_API_KEY','').strip()
        self.client=spotify_client if spotify_client is not None else os.getenv('SQ_SPOTIFY_CLIENT_ID','').strip()
        self.google_client_id=google_client_id if google_client_id is not None else os.getenv('SQ_GOOGLE_CLIENT_ID','').strip()
        self.guard=threading.RLock();self.cache={};self.pending={};self.tokens={};self.locks={};self.counts={};self.generation={};self.provider_backoff={}
    def set_youtube_key(self,key):
        with self.guard:
            self.yt_key=str(key or '').strip()
            self.provider_backoff.pop('youtube',None)
            for k in list(self.cache):
                if k[1].startswith('youtube'): self.cache.pop(k,None)
    def set_google_oauth(self,client_id):
        with self.guard:
            self.google_client_id=str(client_id or '').strip()
    def status(self,p):
        with self.guard:return {'youtubeConfigured':bool(self.yt_key),'googleOAuthConfigured':bool(self.google_client_id),'spotifyConfigured':bool(self.client),'spotifyConnected':p in self.tokens,'pollSeconds':10,'staleAfterSeconds':15,'youtubeSessionUsage':dict(self.counts),'youtubeSessionLimits':{'search':90,'other':8000},'credentials':'local sqlite / environment / session memory'}
    def authorize(self,p,origin):
        if not self.client: raise ValueError('Cần SQ_SPOTIFY_CLIENT_ID.')
        verifier=secrets.token_urlsafe(48); challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=');state=secrets.token_urlsafe(32)
        redirect=origin+'/oauth/spotify'
        with self.guard:
            self.pending={k:v for k,v in self.pending.items() if v[3]>self.clock() and v[0]!=p}
            self.pending[state]=(p,verifier,redirect,self.clock()+300,self.generation.get(p,0))
        return 'https://accounts.spotify.com/authorize?'+urlencode({'client_id':self.client,'response_type':'code','redirect_uri':redirect,'scope':SCOPES,'state':state,'code_challenge_method':'S256','code_challenge':challenge})
    def callback(self,state,code):
        with self.guard: pending=self.pending.pop(state,None)
        if not pending or pending[3]<self.clock() or not code: raise ValueError('Phiên xác thực không hợp lệ hoặc hết hạn.')
        p,verifier,redirect,_,generation=pending
        data=self.transport('https://accounts.spotify.com/api/token',form={'client_id':self.client,'grant_type':'authorization_code','code':code,'redirect_uri':redirect,'code_verifier':verifier})
        if not data.get('access_token'):raise ProviderError('Spotify không cấp token.')
        with self.guard:
            if self.generation.get(p,0)!=generation:raise ValueError('Phiên đã ngắt.')
            self.disconnect(p); self.tokens[p]=dict(data,expires=self.clock()+int(data.get('expires_in',3600)))
    def disconnect(self,p):
        with self.guard:
            self.generation[p]=self.generation.get(p,0)+1
            self.tokens.pop(p,None)
            self.pending={k:v for k,v in self.pending.items() if v[0]!=p}
            for k in list(self.cache):
                if k[0]==p and k[1].startswith('spotify'):self.cache.pop(k)
    def spotify(self,p,path,params):
        with self.guard:
            t=self.tokens.get(p);gen=self.generation.get(p,0)
        if not t:raise ProviderError('Chưa kết nối Spotify.',10)
        if t['expires']<=self.clock()+30:
            if not t.get('refresh_token'):raise ProviderError('Phiên hết hạn — kết nối lại.',60)
            data=self.transport('https://accounts.spotify.com/api/token',form={'client_id':self.client,'grant_type':'refresh_token','refresh_token':t['refresh_token']})
            if not data.get('access_token'):raise ProviderError('Không làm mới được phiên.',60)
            t=dict(t,**data);t['expires']=self.clock()+int(data.get('expires_in',3600))
            with self.guard:
                if self.generation.get(p,0)!=gen:raise ProviderError('Phiên đã ngắt.',10)
                self.tokens[p]=t
        return self.transport('https://api.spotify.com/v1/'+path+('?' +urlencode(params) if params else ''),headers={'Authorization':'Bearer '+t['access_token']})
    def youtube(self,path,params):
        if not self.yt_key:raise ProviderError('Cần SQ_YOUTUBE_API_KEY.',10)
        # Conservative session quota. Provider is authoritative; restart does not reset remote quota.
        bucket='search' if path=='search' else 'other';day=pacific_day(self.clock())
        with self.guard:
            if self.counts.get('date')!=day:self.counts={'date':day,'search':0,'other':0}
            if self.counts[bucket]>=(90 if bucket=='search' else 8000):raise ProviderError('Đã đạt ngân sách request của phiên.',3600)
            self.counts[bucket]+=1
        return self.transport('https://www.googleapis.com/youtube/v3/'+path+'?'+urlencode(params),headers={'X-Goog-Api-Key':self.yt_key})
    def read(self,p,kind,arg=''):
        if kind=='youtube_discover':
            from .discovery import canonical
            arg=canonical(arg)
        elif kind=='youtube_watchlist':arg=','.join(watch_ids(arg))
        elif not isinstance(arg,str) or len(arg)>160:raise ValueError('Tham số không hợp lệ.')
        arg=arg.strip()
        if kind in ('youtube_video','youtube_comments') and not re.fullmatch(r'[\w-]{11}',arg,re.ASCII):raise ValueError('Video ID không hợp lệ.')
        if kind=='youtube_uploads' and not re.fullmatch(r'UC[\w-]{22}',arg,re.ASCII):raise ValueError('Channel ID phải bắt đầu UC, 24 ký tự.')
        if kind in ('youtube_search','spotify_search') and not arg:raise ValueError('Nhập từ khóa.')
        if kind not in TTL:raise ValueError('Module đồng bộ không tồn tại.')
        key=(p,kind,arg);now=self.clock()
        with self.guard:
            cached=self.cache.get(key)
            if cached and now<cached['next_at']:return self.present(cached,now)
            # Never duplicate in-flight calls for same key, nor pile up calls per provider/profile.
            provider='spotify' if kind.startswith('spotify') else 'youtube'
            until=self.provider_backoff.get(provider,0)
            if now<until:
                e={'data':cached['data'] if cached else None,'fetched_at':cached['fetched_at'] if cached else None,'next_at':until,'error':'Nhà cung cấp đang giới hạn request.','request_ms':0}
                return self.present(e,now)
            group=(p,provider)
            lock=self.locks.setdefault(group,threading.Lock());gen=self.generation.get(p,0)
        if not lock.acquire(blocking=False):
            return self.present(cached,now) if cached else {'status':'busy','data':None,'age_seconds':None,'retry_in':2,'fetched_at':None,'error':'Đang có yêu cầu khác.'}
        try:
            with self.guard:
                cached=self.cache.get(key);now=self.clock()
                if cached and now<cached['next_at']:return self.present(cached,now)
            try:
                data=self.fetch(p,kind,arg);end=self.clock();entry={'data':data,'fetched_at':end,'next_at':now+TTL[kind],'error':None,'request_ms':round((end-now)*1000)}
            except ProviderError as e:
                end=self.clock()
                if str(e).startswith(('HTTP 429','HTTP 403')):
                    with self.guard:self.provider_backoff[provider]=max(self.provider_backoff.get(provider,0),end+e.retry)
                entry={'data':cached['data'] if cached else None,'fetched_at':cached['fetched_at'] if cached else None,'next_at':end+e.retry,'error':str(e),'request_ms':round((end-now)*1000)}
            with self.guard:
                if kind.startswith('spotify') and self.generation.get(p,0)!=gen: return {'status':'error','data':None,'fetched_at':None,'age_seconds':None,'retry_in':10,'error':'Phiên đã ngắt.'}
                self.cache[key]=entry
                # Memory-only bounded cache, no persistent provider data.
                if len(self.cache)>128:self.cache.pop(next(iter(self.cache)))
            return self.present(entry,end)
        finally:lock.release()
    def present(self,e,now):
        age=None if e['fetched_at'] is None else max(0,now-e['fetched_at']);status='error' if e['error'] and age is None else 'stale' if e['error'] or age is None or age>=15 else 'fresh'
        return {'status':status,'data':e['data'],'age_seconds':round(age,2) if age is not None else None,'fetched_at':e['fetched_at'],'retry_in':round(max(0,e['next_at']-now),2),'error':e['error'],'request_ms':e['request_ms']}
    def fetch(self,p,kind,arg):
        if kind=='youtube_discover':
            from .discovery import fetch
            return fetch(self,arg)
        if kind=='youtube_search':
            d=self.youtube('search',{'part':'snippet','type':'video','q':arg,'safeSearch':'strict','maxResults':20,'regionCode':'VN'});return yt_items(d)
        if kind=='youtube_popular':return yt_items(self.youtube('videos',{'part':'snippet,statistics','chart':'mostPopular','regionCode':'VN','maxResults':20}))
        if kind=='youtube_uploads':return yt_items(self.youtube('playlistItems',{'part':'snippet','playlistId':'UU'+arg[2:],'maxResults':20}))
        if kind in ('youtube_video','youtube_watchlist'):return yt_items(self.youtube('videos',{'part':'snippet,statistics,contentDetails','id':arg}))
        if kind=='youtube_comments':
            d=self.youtube('commentThreads',{'part':'snippet','videoId':arg,'textFormat':'plainText','order':'time','maxResults':20});return [{'title':str(t.get('authorDisplayName','')),'description':str(t.get('textOriginal',t.get('textDisplay','')))[:3000]} for x in d.get('items',[]) if (t:=x.get('snippet',{}).get('topLevelComment',{}).get('snippet',{}))]
        if kind=='spotify_search':return sp_items(self.spotify(p,'search',{'q':arg,'type':'track','limit':10}).get('tracks',{}))
        if kind=='spotify_playlists':return sp_items(self.spotify(p,'me/playlists',{'limit':20}))
        if kind=='spotify_saved':return sp_items(self.spotify(p,'me/tracks',{'limit':20}))
        if kind=='spotify_recent':return sp_items(self.spotify(p,'me/player/recently-played',{'limit':20}))
        if kind=='spotify_playback':
            d=self.spotify(p,'me/player',{});item=d.get('item') or {};rows=sp_items({'items':[item]});return {'playing':bool(d.get('is_playing')),'progress_ms':d.get('progress_ms'),'provider_timestamp':d.get('timestamp'),'device':(d.get('device') or {}).get('name'),'item':rows[0] if rows else None}
        raise ValueError('Không hỗ trợ.')

TTL={'youtube_discover':60,'youtube_search':60,'youtube_popular':120,'youtube_uploads':60,'youtube_video':10,'youtube_watchlist':10,'youtube_comments':30,'spotify_search':60,'spotify_playlists':60,'spotify_saved':60,'spotify_recent':30,'spotify_playback':10}
def yt_items(data):
    out=[]
    for x in data.get('items',[]):
        s=x.get('snippet',{});vid=x.get('id');vid=vid.get('videoId') if isinstance(vid,dict) else vid;vid=s.get('resourceId',{}).get('videoId',vid)
        if not isinstance(vid,str) or not re.fullmatch(r'[\w-]{11}',vid,re.ASCII):continue
        out.append({'title':str(s.get('title','')),'url':'https://www.youtube.com/watch?v='+vid,'service':'youtube','subtitle':str(s.get('channelTitle','')),'published':s.get('publishedAt'),'statistics':x.get('statistics',{}),'thumbnail':(s.get('thumbnails',{}).get('medium') or {}).get('url')})
    return out

def sp_items(data):
    out=[]
    for raw in data.get('items',[]):
        x=raw.get('track') or raw.get('item') or raw;url=(x.get('external_urls') or {}).get('spotify','');p=urlsplit(url)
        if p.scheme!='https' or p.netloc!='open.spotify.com' or not re.fullmatch(r'/(track|album|playlist|artist|episode|show)/[A-Za-z0-9]+',p.path):continue
        if x.get('explicit') is True:continue
        out.append({'title':str(x.get('name','')),'url':url,'service':'spotify','subtitle':', '.join(a.get('name','') for a in x.get('artists',[])),'duration_ms':x.get('duration_ms')})
    return out
