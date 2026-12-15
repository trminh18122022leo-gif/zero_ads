import json, tempfile, threading, unittest, urllib.request, urllib.error
from urllib.parse import urlsplit,parse_qs
from streamquiet.live import Live,ProviderError,sp_items
from streamquiet.server import LocalServer

VID='abcdefghijk'
class Fake:
    def __init__(self):self.now=1000.;self.calls=[];self.failure=None;self.duration=.2
    def clock(self):return self.now
    def call(self,url,headers=None,form=None):
        self.calls.append((url,headers,form));self.now+=self.duration
        if self.failure:raise self.failure
        if 'accounts.spotify.com' in url:return {'access_token':'test-secret','refresh_token':'test-refresh','expires_in':3600}
        if '/me/player' in url:return {'is_playing':True,'progress_ms':1000,'timestamp':123,'device':{'name':'Test device'},'item':{'name':'Test song','external_urls':{'spotify':'https://open.spotify.com/track/abc'},'artists':[]}}
        if 'commentThreads' in url:return {'items':[{'snippet':{'topLevelComment':{'snippet':{'authorDisplayName':'Test','textOriginal':'Plain comment'}}}}]}
        return {'items':[{'id':VID,'snippet':{'title':'Test video','channelTitle':'Test channel'},'statistics':{'viewCount':'123'}}]}
class LiveTests(unittest.TestCase):
    def setUp(self):self.f=Fake();self.l=Live(self.f.call,self.f.clock,'key','client')
    def connect(self,p=1):
        url=self.l.authorize(p,'http://127.0.0.1:1234');q=parse_qs(urlsplit(url).query);self.l.callback(q['state'][0],'code');return q
    def test_poll_10_seconds(self):
        r=self.l.read(1,'youtube_video',VID);self.assertEqual(r['status'],'fresh');self.assertEqual(r['request_ms'],200)
        self.f.now+=8;self.l.read(1,'youtube_video',VID);self.assertEqual(len(self.f.calls),1)
        self.f.now+=2;self.l.read(1,'youtube_video',VID);self.assertEqual(len(self.f.calls),2)
    def test_stale_after_15(self):
        self.l.read(1,'youtube_popular');self.f.now+=16;r=self.l.read(1,'youtube_popular');self.assertEqual(r['status'],'stale');self.assertEqual(r['age_seconds'],16)
    def test_429_keep_cache(self):
        self.l.read(1,'youtube_video',VID);self.f.now+=10;self.f.failure=ProviderError('429',60);r=self.l.read(1,'youtube_video',VID);self.assertEqual(r['status'],'stale');self.assertTrue(r['data']);self.assertEqual(r['retry_in'],60);self.f.now+=20;self.l.read(1,'youtube_video',VID);self.assertEqual(len(self.f.calls),2)
    def test_search_safety_and_header(self):
        self.l.read(1,'youtube_search','test');u,h,_=self.f.calls[-1];self.assertEqual(parse_qs(urlsplit(u).query)['safeSearch'],['strict']);self.assertEqual(h['X-Goog-Api-Key'],'key');self.assertNotIn('key=',u)
    def test_quota(self):
        self.l.read(1,'youtube_search','one');self.l.counts['search']=90;r=self.l.read(1,'youtube_search','two');self.assertEqual(r['status'],'error');self.assertEqual(len(self.f.calls),1)
    def test_bad_id(self):
        with self.assertRaises(ValueError):self.l.read(1,'youtube_video','bad/path')
    def test_pkce(self):
        q=self.connect();self.assertEqual(q['code_challenge_method'],['S256']);self.assertTrue(self.l.status(1)['spotifyConnected']);self.assertNotIn('test-secret',str(self.l.status(1)))
        with self.assertRaises(ValueError):self.l.callback(q['state'][0],'replay')
    def test_oauth_bad_state(self):
        with self.assertRaises(ValueError):self.l.callback('bad','x')
        self.assertFalse(self.f.calls)
    def test_oauth_expired(self):
        q=parse_qs(urlsplit(self.l.authorize(1,'http://127.0.0.1:1234')).query);self.f.now+=301
        with self.assertRaises(ValueError):self.l.callback(q['state'][0],'code')
    def test_profile_isolation(self):
        self.connect(1);self.assertEqual(self.l.read(2,'spotify_playback')['status'],'error');self.assertTrue(self.l.read(1,'spotify_playback')['data']['playing']);self.assertFalse(self.l.status(2)['spotifyConnected'])
    def test_disconnect_clears(self):
        self.connect();self.l.read(1,'spotify_playback');self.l.disconnect(1);self.assertFalse(self.l.status(1)['spotifyConnected']);self.assertEqual(self.l.read(1,'spotify_playback')['data'],None)
    def test_refresh_token(self):
        self.connect();self.f.now+=3601;self.l.read(1,'spotify_playback');self.assertEqual(self.f.calls[-2][2]['grant_type'],'refresh_token')
    def test_filter_explicit(self):
        self.assertEqual(sp_items({'items':[{'explicit':True,'external_urls':{'spotify':'https://open.spotify.com/track/abc'}}]}),[])
    def test_comment_text(self):self.assertEqual(self.l.read(1,'youtube_comments',VID)['data'][0]['description'],'Plain comment')
    def test_concurrent_dedup(self):
        started=threading.Event();release=threading.Event()
        def slow(*a,**k):started.set();release.wait(2);return self.f.call(*a,**k)
        self.l.transport=slow;t=threading.Thread(target=lambda:self.l.read(1,'youtube_video',VID));t.start();self.assertTrue(started.wait(1));self.assertEqual(self.l.read(1,'youtube_video',VID)['status'],'busy');release.set();t.join();self.assertEqual(len(self.f.calls),1)
    def test_http_endpoint(self):
        with tempfile.TemporaryDirectory() as d:
            s=LocalServer(d,self.l);t=threading.Thread(target=s.serve_forever,daemon=True);t.start()
            def api(action,**payload):
                req=urllib.request.Request(s.origin+'/api',data=json.dumps({'action':action,**payload}).encode(),headers={'Origin':s.origin,'X-StreamQuiet-Token':s.token,'Content-Type':'application/json'})
                with urllib.request.urlopen(req,timeout=3) as r:return json.load(r)
            try:
                p=api('state')['profile'];self.assertTrue(api('live_status',profile=p)['youtubeConfigured']);r=api('live_read',profile=p,kind='youtube_video',arg=VID);self.assertEqual(r['data'][0]['title'],'Test video');self.assertNotIn('key',r)
                with self.assertRaises(urllib.error.HTTPError):api('live_read',profile=999,kind='youtube_video',arg=VID)
            finally:s.shutdown();s.server_close();t.join()
    def test_set_youtube_key_clears_error_cache(self):
        l=Live(self.f.call,self.f.clock,'','client')
        r1=l.read(1,'youtube_video',VID);self.assertEqual(r1['status'],'error')
        l.set_youtube_key('valid-key')
        r2=l.read(1,'youtube_video',VID);self.assertEqual(r2['status'],'fresh')
if __name__=='__main__':unittest.main()
