import tempfile, unittest, json, threading, urllib.request
from streamquiet.core import Store
from streamquiet.live import Live, ProviderError
from streamquiet.universal import request
from streamquiet.server import LocalServer
from streamquiet import catalog

class UniversalTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.store=Store(self.tmp.name);self.p=self.store.profiles()[0]['id'];self.calls=[]
        self.store.save(self.p,'Piano cổ điển','https://youtu.be/abcdefghijk')
        self.store.add_profile('Other');self.other=self.store.profiles()[-1]['id'];self.store.save(self.other,'Piano bí mật','https://youtu.be/1234567890a')
        self.live=Live(self.transport,yt_key='',spotify_client='')
    def tearDown(self):self.store.close();self.tmp.cleanup()
    def transport(self,url,headers=None,form=None):
        self.calls.append(url)
        if 'spotify.com' in url:return {'tracks':{'items':[{'name':'Piano Spotify','external_urls':{'spotify':'https://open.spotify.com/track/abc123'}}]}}
        return {'items':[{'id':{'videoId':'abcdefghijk'},'snippet':{'title':'Piano YouTube'}}]}
    def test_no_key_and_isolation(self):
        r=request(self.store,self.live,self.p,'piano');self.assertEqual(len(r['local']['library']),1);self.assertEqual(r['local']['library'][0]['title'],'Piano cổ điển');self.assertEqual([g['status'] for g in r['groups']],['web']*4);self.assertEqual(self.calls,[]);self.assertIn('music.youtube.com/search',r['groups'][1]['url']);self.assertIn('soundcloud.com/search',r['groups'][2]['url']);self.assertIn('nhaccuatui.com/tim-kiem',r['groups'][3]['url']);self.assertEqual(catalog.suggestions(self.store,self.p,'piano','all'),['piano']);self.assertEqual(catalog.suggestions(self.store,self.other,'piano','all'),[])
    def test_configured_and_cache(self):
        self.live.yt_key='test';self.live.tokens[self.p]={'access_token':'test','expires':self.live.clock()+3600};r=request(self.store,self.live,self.p,'piano');self.assertEqual([g['status'] for g in r['groups']],['fresh','web','web','web']);self.assertEqual(r['groups'][0]['items'][0]['title'],'Piano YouTube');request(self.store,self.live,self.p,'piano');self.assertEqual(len(self.calls),1)
    def test_provider_error_fallback(self):
        self.live.yt_key='test';self.live.transport=lambda *a,**kw:(_ for _ in ()).throw(ProviderError('HTTP 429',60));r=request(self.store,self.live,self.p,'piano');self.assertEqual(r['groups'][0]['status'],'error');self.assertIn('youtube.com/results',r['groups'][0]['url']);self.assertEqual(len(r['local']['library']),1)
    def test_page_only_local(self):
        self.live.yt_key='test';r=request(self.store,self.live,self.p,'piano',offset=30);self.assertEqual(self.calls,[]);self.assertEqual(r['offset'],30)
    def test_subset_validation(self):
        self.live.yt_key='test';self.assertEqual(len(request(self.store,self.live,self.p,'piano',['music'])['groups']),1);self.assertEqual(self.calls,[])
        for query,sources,offset in [('',[],0),('x'*161,[],0),('piano',['bad'],0),('piano',['spotify'],0),('piano',['music','music'],0),('piano',[],True),('piano',[],-1)]:
            with self.assertRaises(ValueError):request(self.store,self.live,self.p,query,sources,offset)
    def test_http(self):
        server=LocalServer(self.tmp.name,self.live);t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
        try:
            req=urllib.request.Request(server.origin+'/api',data=json.dumps({'action':'universal_search','profile':self.p,'query':'piano'}).encode(),headers={'Origin':server.origin,'X-StreamQuiet-Token':server.token,'Content-Type':'application/json'})
            with urllib.request.urlopen(req,timeout=5) as response:self.assertEqual(len(json.load(response)['groups']),4)
        finally:server.shutdown();server.server_close();t.join()
